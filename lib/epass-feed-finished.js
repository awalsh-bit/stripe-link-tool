import { getPostgresPool } from "./data-postgres.js";
import { departmentForInvoice, serviceTypeForTicket, VALUE_COLUMNS } from "./salesperson-activity.js";

// ---------------------------------------------------------------------------
// Finished orders straight from the ePASS ODBC feed (Andrew, 2026-09-22:
// "we need to replace the OE-23 warehouse too"). The pull script's sales
// bundle now carries every invoice finished since the 1st of the previous
// month (header + the cost columns of its lines) plus the Salesperson master.
// This module turns that into the exact ticket shape the OE-23 parser
// (lib/salesperson-activity.js parseActivityGrid) produced, so everything
// downstream — sales_order_detail, Performance vs Target, the sales and
// service commission reports, quote conversions, builder accounts, aging
// inventory — keeps reading the same rows, fifteen minutes fresh instead of
// once a day by hand.
//
// OE-23 row ↔ feed:
//   invoice        Code                     salesperson   Salesperson master name for
//   finish date    InvFinishDate ‖ DateFinished            Salesperson1Code, upper-cased
//   reference      Reference                customer #    BillToCode ‖ SoldToCode
//   customer name  BillTo LAST FIRST ‖ SoldTo LAST FIRST (warranty tickets bill the maker)
//   L: Product     SerialTotal              C: Product    Σ InvoiceSerial.UnitCost (not returned)
//   L: Parts       ItemTotal                C: Parts      Σ InvoiceItem.UnitCost × qty shipped
//   L: Labor       LaborTotal               C: Labor      Σ InvoiceLabor.Cost ‖ ActualCost ‖ StandardCost
//   L: Wty         WtyTotal                 C: Wty        Σ InvoiceWarranty.UnitCost
//   L: Misc        MiscTotal                C: Misc       Σ InvoiceMisc.UnitCost × Qty
//   L: Taxes       0 (sic)                  C: Taxes      Tax1 + Tax2 + Tax3 (where OE-23 prints it)
//   L: Total (no Tax) = the five list columns; Invoice TOTAL = that + taxes
//   P: (profit)    list − cost, column by column
// /api/epass/feed-vs-oe23?month=YYYY-MM shows how the feed's tickets line up
// against the last OE-23 upload of that month, invoice by invoice, so any
// systematic gap (a cost column ePASS books differently) is visible.
// ---------------------------------------------------------------------------

const pick = (row, ...names) => {
  for (const n of names) {
    const k = Object.keys(row || {}).find((x) => x.toLowerCase() === n.toLowerCase());
    if (k != null && row[k] != null && String(row[k]).trim() !== "") return row[k];
  }
  return null;
};
const text = (v, max = 200) => String(v == null ? "" : v).trim().slice(0, max);
const num = (v) => { if (v == null || v === "") return 0; const n = Number(String(v).replace(/[$,\s]/g, "")); return Number.isFinite(n) ? n : 0; };
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const money2 = (n) => (Number(n) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const truthy = (v) => v === true || /^(true|1|y|yes)$/i.test(String(v == null ? "" : v).trim());
const isoDate = (v) => {
  const s = String(v == null ? "" : v).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return m ? `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}` : "";
};
const emptyValues = () => Object.fromEntries(VALUE_COLUMNS.map((k) => [k, 0]));

// Salesperson master rows → { CODE: "NAME" } (OE-23 printed the master's
// description in capitals).
export function salespersonNamesFromFeed(rows) {
  const out = {};
  for (const r of rows || []) {
    const code = text(pick(r, "Code"), 20).toUpperCase();
    const name = text(pick(r, "Description"), 120);
    if (code && name) out[code] = name.toUpperCase().replace(/\s+/g, " ");
  }
  return out;
}

function sumByInvoice(rows, fn) {
  const out = new Map();
  for (const r of rows || []) {
    const inv = text(pick(r, "InvoiceCode"), 40).toUpperCase();
    if (!inv) continue;
    const v = fn(r);
    if (!Number.isFinite(v)) continue;
    out.set(inv, (out.get(inv) || 0) + v);
  }
  return out;
}

// Discounts (Andrew 9/26): ePASS's Invoice Discount writes one Misc line per
// chosen model line, stamped with that line (InvoiceMisc.InvoiceModel-
// InvoiceCode + InvoiceModelLineTimeStamp = InvoiceModel.InvoiceCode +
// LineTimeStamp; a 5% program discount on four models = four Misc lines).
// The model line keeps its full SellingPrice, so every report that reads
// model prices overstates them unless the linked Misc is netted back.
// Returns { [invoice]: [{ model, lineTimeStamp, qty, sellingPrice, total,
// discount, net, miscCodes }] } for every model line that has a linked Misc.
// A Misc line's signed amount: Total when ePASS filled it; else price × qty.
// A discount keyed with Qty -1 and a positive price must still read negative.
const miscTotal = (r) => {
  const qty = pick(r, "Qty") == null ? 1 : num(pick(r, "Qty"));
  let t = r2(pick(r, "Total"));
  if (!t) t = r2(num(pick(r, "SellingPrice")) * qty);
  if (qty < 0 && t > 0) t = -t;
  return t;
};
export function modelDiscountsFromFeed(datasets) {
  const d = datasets || {};
  const models = new Map(); // invoice|lineTs -> model line
  const byInvoiceModel = new Map(); // invoice|MODEL -> [model lines] (fallback when the stamp is missing)
  for (const r of d["finished-models"] || []) {
    const invoice = text(pick(r, "InvoiceCode"), 40).toUpperCase();
    const ts = text(pick(r, "LineTimeStamp"), 60);
    const model = text(pick(r, "ModelCode"), 80);
    if (!invoice || !model) continue;
    const line = { invoice, lineTimeStamp: ts, model, qty: num(pick(r, "QtyShipped")) || num(pick(r, "QtyOrdered")) || 1,
      sellingPrice: r2(pick(r, "SellingPrice")), total: r2(pick(r, "Total")), discount: 0, miscCodes: [], parts: [] };
    if (ts) models.set(invoice + "|" + ts, line);
    const mk = invoice + "|" + model.toUpperCase();
    if (!byInvoiceModel.has(mk)) byInvoiceModel.set(mk, []);
    byInvoiceModel.get(mk).push(line);
  }
  let unmatched = 0;
  for (const r of d["finished-misc"] || []) {
    const linkTs = text(pick(r, "InvoiceModelLineTimeStamp"), 60);
    const linkModel = text(pick(r, "InvoiceModelCode"), 80);
    if (!linkTs && !linkModel) continue; // an ordinary Misc line (delivery, install, parts)
    const invoice = (text(pick(r, "InvoiceModelInvoiceCode"), 40) || text(pick(r, "InvoiceCode"), 40)).toUpperCase();
    const total = miscTotal(r);
    if (!invoice || !total) continue;
    let line = linkTs ? models.get(invoice + "|" + linkTs) : null;
    if (!line && linkModel) {
      const cands = byInvoiceModel.get(invoice + "|" + linkModel.toUpperCase()) || [];
      line = cands.length === 1 ? cands[0] : cands.find((l) => !l.discount) || cands[0] || null;
    }
    if (!line) { unmatched++; continue; }
    line.discount = r2(line.discount + total);
    const code = text(pick(r, "MiscCode"), 40);
    if (code && !line.miscCodes.includes(code)) line.miscCodes.push(code);
    line.parts.push({ code, desc: text(pick(r, "MiscDesc"), 120), amount: total, how: "linked" });
  }
  // UNLINKED discounts (Andrew 10/19: S00063725's "JENINFLUENCER25 Curate
  // Influencer 25% Off", -2,249.75, keyed as a plain Misc line - no stamp,
  // so nothing above caught it and the rep was paid on the full $8,999).
  // A negative Misc line that reads like a discount is attributed:
  //   1. to the one model line it is an exact percentage of (25% of 8,999);
  //   2. else to the one model line whose code appears in its description;
  //   3. else pro rata across the invoice's model lines by price.
  const DISCOUNT_RE = /discount|% ?off|promo|influencer|rebate|allowance|price ?adj|markdown|coupon|instant|savings/i;
  const linesByInvoice = new Map();
  for (const line of new Set([...models.values(), ...[...byInvoiceModel.values()].flat()])) { (linesByInvoice.get(line.invoice) || linesByInvoice.set(line.invoice, []).get(line.invoice)).push(line); }
  let inferred = 0;
  for (const r of d["finished-misc"] || []) {
    const invoice = text(pick(r, "InvoiceCode"), 40).toUpperCase();
    const total = miscTotal(r);
    // linked AND matched above - done; a link that found no line falls through here
    const linkTs = text(pick(r, "InvoiceModelLineTimeStamp"), 60), linkModel = text(pick(r, "InvoiceModelCode"), 80);
    if (linkTs && models.get(((text(pick(r, "InvoiceModelInvoiceCode"), 40) || invoice).toUpperCase()) + "|" + linkTs)) continue;
    if (!linkTs && linkModel && (byInvoiceModel.get(((text(pick(r, "InvoiceModelInvoiceCode"), 40) || invoice).toUpperCase()) + "|" + linkModel.toUpperCase()) || []).length) continue;
    const code = text(pick(r, "MiscCode"), 40), desc = text(pick(r, "MiscDesc"), 200);
    if (!invoice || !(total < 0) || !DISCOUNT_RE.test(code + " " + desc)) continue;
    const cands = (linesByInvoice.get(invoice) || []).filter((l) => l.total > 0);
    if (!cands.length) continue;
    const amt = Math.abs(total);
    // The percent the Misc says it is ("Curate Influencer 25% Off") pins the
    // match; without one, any whole percent 1-35 of a line counts. Andrew
    // 10/20: four JENINFLUENCER25 lines on one ticket - the $899.75 one is
    // 25% of the ice machine AND 9.9994% of the fridge, so it used to tie and
    // get spread over the whole ticket (hitting the BlueStar range).
    const hint = (desc.match(/(\d{1,2}(?:\.\d+)?)\s*%/) || code.match(/(\d{1,2}(?:\.\d+)?)\s*%/) || [])[1];
    const isPct = (l, pct) => Math.abs(amt / l.total * 100 - pct) < 0.02;
    let targets = hint
      ? cands.filter((l) => isPct(l, Number(hint)))
      : cands.filter((l) => { const pct = amt / l.total * 100; const near = Math.round(pct); return near >= 1 && near <= 35 && isPct(l, near); });
    if (!targets.length && hint) targets = cands.filter((l) => { const pct = amt / l.total * 100; const near = Math.round(pct); return near >= 1 && near <= 35 && isPct(l, near); });
    // one discount line per unit: a line that already carries this code yields to one that doesn't
    if (targets.length > 1) { const fresh = targets.filter((l) => !l.miscCodes.includes(code)); if (fresh.length) targets = fresh; }
    if (targets.length > 1) { const untouched = targets.filter((l) => !l.discount); if (untouched.length) targets = untouched; }
    if (targets.length !== 1) { const byCode = cands.filter((l) => l.model && new RegExp(l.model.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i").test(desc)); if (byCode.length === 1) targets = byCode; }
    if (targets.length === 1) {
      const line = targets[0]; line.discount = r2(line.discount + total); if (code && !line.miscCodes.includes(code)) line.miscCodes.push(code);
      line.parts.push({ code, desc, amount: total, how: Math.abs(amt / line.total * 100 - Math.round(amt / line.total * 100)) < 0.02 ? `${Math.round(amt / line.total * 100)}% of this line` : "named in the description" });
      inferred++; continue;
    }
    const pool = targets.length > 1 ? targets : cands;
    const sum = pool.reduce((a, l) => a + l.total, 0);
    if (!(sum > 0)) continue;
    let left = total;
    pool.forEach((l, i) => { const part = i === pool.length - 1 ? r2(left) : r2(total * l.total / sum); l.discount = r2(l.discount + part); left = r2(left - part); if (code && !l.miscCodes.includes(code)) l.miscCodes.push(code); l.parts.push({ code, desc, amount: part, how: `${money2(total)} spread over ${pool.length} lines by price` }); });
    inferred++;
  }
  const out = {};
  for (const line of new Set([...models.values(), ...[...byInvoiceModel.values()].flat()])) {
    if (!line.discount) continue;
    line.net = r2(line.total + line.discount);
    (out[line.invoice] ||= []).push(line);
  }
  out._unmatched = unmatched;
  out._inferred = inferred;
  return out;
}

// The bundle's finished-* datasets → OE-23 tickets. `since` (yyyy-mm-dd)
// drops anything finished before the window the pull covered; `until`
// (exclusive) closes it — a monthly backfill bundle carries both.
export function finishedTicketsFromFeed(datasets, { names = {}, since = "", until = "" } = {}) {
  const d = datasets || {};
  const discounts = modelDiscountsFromFeed(d);
  const serialCost = sumByInvoice(d["finished-serials"], (r) => (truthy(pick(r, "Returned")) ? 0 : num(pick(r, "UnitCost"))));
  const itemCost = sumByInvoice(d["finished-items"], (r) => {
    const qty = pick(r, "QtyShipped") != null ? num(pick(r, "QtyShipped")) : num(pick(r, "QtyOrdered"));
    return num(pick(r, "UnitCost")) * (qty || 0);
  });
  const laborCost = sumByInvoice(d["finished-labor"], (r) => num(pick(r, "Cost") ?? pick(r, "ActualCost") ?? pick(r, "StandardCost")));
  const miscCost = sumByInvoice(d["finished-misc"], (r) => num(pick(r, "UnitCost")) * (pick(r, "Qty") != null ? num(pick(r, "Qty")) : 1));
  const wtyCost = sumByInvoice(d["finished-warranty"], (r) => num(pick(r, "UnitCost")));
  // Trips (12/10): how many times a technician went out on the ticket - its
  // distinct InvoiceLabor trip numbers (a labor line with no trip number
  // counts as one). Null when the bundle carries no labor lines at all, so
  // an older pull reads "unknown", not "no trip". The Service Dashboard uses
  // it for $0 tickets that still had a call run.
  const hasLabor = Array.isArray(d["finished-labor"]);
  const tripsByInvoice = new Map();
  for (const r of d["finished-labor"] || []) {
    const inv = text(pick(r, "InvoiceCode"), 40).toUpperCase();
    if (!inv) continue;
    if (!tripsByInvoice.has(inv)) tripsByInvoice.set(inv, new Set());
    const trip = pick(r, "TripNo");
    tripsByInvoice.get(inv).add(trip == null || String(trip).trim() === "" ? "line" : String(trip).trim());
  }

  const tickets = [];
  const seen = new Set();
  for (const raw of d["finished-orders"] || []) {
    const invoice = text(pick(raw, "Code"), 40).toUpperCase();
    if (!invoice || seen.has(invoice)) continue;
    const finishDate = isoDate(pick(raw, "InvFinishDate")) || isoDate(pick(raw, "DateFinished"));
    if (!finishDate || (since && finishDate < since) || (until && finishDate >= until)) continue;
    seen.add(invoice);

    const list = emptyValues();
    list.product = r2(pick(raw, "SerialTotal"));
    list.parts = r2(pick(raw, "ItemTotal"));
    list.labor = r2(pick(raw, "LaborTotal"));
    list.wty = r2(pick(raw, "WtyTotal"));
    list.misc = r2(pick(raw, "MiscTotal"));
    list.taxAdj = 0;
    // OE-23 quirk (checked against a real report, 9/22): the invoice tax is
    // printed on the C: row's Taxes column, the L: row shows 0.00, and only
    // the L: Invoice TOTAL includes it. Stored the same way so feed rows and
    // upload rows are identical.
    const taxes = r2(num(pick(raw, "Tax1Total")) + num(pick(raw, "Tax2Total")) + num(pick(raw, "Tax3Total")));
    list.taxes = 0;
    list.totalNoTax = r2(list.product + list.parts + list.labor + list.wty + list.misc + list.taxAdj);
    list.invoiceTotal = r2(list.totalNoTax + taxes);

    const cost = emptyValues();
    cost.product = r2(serialCost.get(invoice) || 0);
    cost.parts = r2(itemCost.get(invoice) || 0);
    cost.labor = r2(laborCost.get(invoice) || 0);
    cost.wty = r2(wtyCost.get(invoice) || 0);
    cost.misc = r2(miscCost.get(invoice) || 0);
    cost.taxes = taxes;
    cost.totalNoTax = r2(cost.product + cost.parts + cost.labor + cost.wty + cost.misc);
    cost.invoiceTotal = cost.totalNoTax;

    const profit = emptyValues();
    for (const k of VALUE_COLUMNS) profit[k] = r2(list[k] - cost[k]);

    // What's been paid against the ticket (ePASS's own "Balance" column is
    // Total - committed - open payments). Service commissions hold a ticket
    // until this reaches zero (Andrew 10/8). Missing payment columns (an
    // older pull script) leave it null rather than claiming "paid".
    const committed = pick(raw, "CommittedPaymentTotal"), open = pick(raw, "OpenPaymentTotal");
    const paid = committed == null && open == null ? null : r2(num(committed) + num(open));
    const balance = paid == null ? null : r2(list.invoiceTotal - paid);

    const spCode = text(pick(raw, "Salesperson1Code"), 20).toUpperCase();
    const customerNumber = text(pick(raw, "BillToCode") || pick(raw, "SoldToCode"), 40);
    const billName = [text(pick(raw, "BillToLastName"), 80), text(pick(raw, "BillToFirstName"), 60)].filter(Boolean).join(" ");
    const soldName = [text(pick(raw, "SoldToLastName"), 80), text(pick(raw, "SoldToFirstName"), 60)].filter(Boolean).join(" ");
    tickets.push({
      invoice,
      department: departmentForInvoice(invoice),
      serviceType: serviceTypeForTicket({ invoice, customerNumber }),
      salesperson: names[spCode] || spCode || "(no salesperson)",
      salespersonCode: spCode,
      finishDate,
      reference: text(pick(raw, "Reference"), 120),
      customerNumber,
      customerName: (billName || soldName).slice(0, 160),
      invType: text(pick(raw, "InvTypeCode"), 10).toUpperCase(),
      paymentType: text(pick(raw, "PaymentTypeCode"), 10).toUpperCase(),
      status: text(pick(raw, "Status"), 20).toUpperCase(),
      jobStatus: text(pick(raw, "JobStatusCode"), 30).toUpperCase(),
      list, cost, profit, paid, balance,
      // Linked discounts: negative, already inside list.misc (MiscTotal).
      // Reports move them from misc to product; the invoice total is unchanged.
      discountLines: discounts[invoice] || [],
      productDiscount: r2((discounts[invoice] || []).reduce((s, l) => s + l.discount, 0)),
      trips: hasLabor ? (tripsByInvoice.get(invoice)?.size || 0) : null
    });
  }
  tickets.sort((a, b) => (a.finishDate < b.finishDate ? -1 : a.finishDate > b.finishDate ? 1 : a.invoice < b.invoice ? -1 : 1));
  return tickets;
}

// Group tickets by calendar month of finish date → { "2026-09": [tickets] }.
export function ticketsByMonth(tickets) {
  const out = {};
  for (const t of tickets) (out[t.finishDate.slice(0, 7)] ||= []).push(t);
  return out;
}

// The OE-23 "open orders" run (Report by: Invoice Start Date) that fed
// open_sales_orders, rebuilt from the open-orders feed already on file.
export async function openOrderTicketsFromFeed({ names = {} } = {}) {
  const pool = await getPostgresPool();
  if (!pool) throw new Error("DATABASE_URL is not configured.");
  const r = await pool.query(`SELECT code, raw FROM epass_open_orders ORDER BY code`);
  const tickets = [];
  let from = "", to = "";
  for (const row of r.rows) {
    const raw = row.raw || {};
    const invoice = text(pick(raw, "Code") || row.code, 40).toUpperCase();
    if (!invoice) continue;
    const spCode = text(pick(raw, "Salesperson1Code"), 20).toUpperCase();
    const start = isoDate(pick(raw, "InvStartDate")) || isoDate(pick(raw, "DateCreated"));
    const total = ["SerialTotal", "ItemTotal", "LaborTotal", "MiscTotal", "WtyTotal", "Tax1Total", "Tax2Total", "Tax3Total"].reduce((a, c) => a + num(pick(raw, c)), 0);
    const billName = [text(pick(raw, "BillToLastName"), 80), text(pick(raw, "BillToFirstName"), 60)].filter(Boolean).join(" ");
    const soldName = [text(pick(raw, "SoldToLastName"), 80), text(pick(raw, "SoldToFirstName"), 60)].filter(Boolean).join(" ");
    if (start && (!from || start < from)) from = start;
    if (start && (!to || start > to)) to = start;
    tickets.push({
      invoice, department: departmentForInvoice(invoice),
      salesperson: names[spCode] || spCode, salespersonCode: spCode,
      finishDate: start,
      customerNumber: text(pick(raw, "BillToCode") || pick(raw, "SoldToCode"), 40),
      customerName: (billName || soldName).slice(0, 160),
      list: { invoiceTotal: r2(total) }
    });
  }
  return { tickets, periodFrom: from, periodTo: to };
}

// Flatten a ticket for the field-by-field compare (feed vs the last OE-23
// upload). Money fields compare within half a cent, text case-insensitively.
export function flattenTicket(t) {
  return {
    invoice: t.invoice, salesperson: t.salesperson, finishDate: t.finishDate, customerNumber: t.customerNumber, customerName: t.customerName,
    reference: t.reference, department: t.department, serviceType: t.serviceType,
    listProduct: Number(t.list?.product) || 0, listParts: Number(t.list?.parts) || 0, listLabor: Number(t.list?.labor) || 0, listWty: Number(t.list?.wty) || 0, listMisc: Number(t.list?.misc) || 0,
    listTaxes: Number(t.list?.taxes) || 0, listTotalNoTax: Number(t.list?.totalNoTax) || 0, listInvoiceTotal: Number(t.list?.invoiceTotal) || 0,
    costProduct: Number(t.cost?.product) || 0, costParts: Number(t.cost?.parts) || 0, costLabor: Number(t.cost?.labor) || 0, costWty: Number(t.cost?.wty) || 0, costMisc: Number(t.cost?.misc) || 0,
    costTotalNoTax: Number(t.cost?.totalNoTax) || 0, profitTotalNoTax: Number(t.profit?.totalNoTax) || 0
  };
}

export function compareTickets(feedTickets, uploadTickets) {
  const FIELDS = ["salesperson", "finishDate", "customerNumber", "customerName", "reference", "department", "serviceType",
    "listProduct", "listParts", "listLabor", "listWty", "listMisc", "listTaxes", "listTotalNoTax", "listInvoiceTotal",
    "costProduct", "costParts", "costLabor", "costWty", "costMisc", "costTotalNoTax", "profitTotalNoTax"];
  const up = new Map((uploadTickets || []).map(flattenTicket).map((r) => [r.invoice, r]));
  const out = { feedTickets: (feedTickets || []).length, uploadTickets: (uploadTickets || []).length, inBoth: 0, onlyInFeed: [], onlyInUpload: [], fields: {}, totals: { feed: 0, upload: 0 } };
  for (const f of FIELDS) out.fields[f] = { same: 0, differ: 0, feedSum: 0, uploadSum: 0, samples: [] };
  const seen = new Set();
  for (const ft of (feedTickets || []).map(flattenTicket)) {
    seen.add(ft.invoice);
    out.totals.feed = r2(out.totals.feed + ft.listTotalNoTax);
    const ur = up.get(ft.invoice);
    if (!ur) { if (out.onlyInFeed.length < 40) out.onlyInFeed.push({ invoice: ft.invoice, finishDate: ft.finishDate, revenue: ft.listTotalNoTax, status: (feedTickets.find((t) => t.invoice === ft.invoice) || {}).status || "" }); continue; }
    out.inBoth += 1;
    for (const f of FIELDS) {
      const a = ft[f], b = ur[f];
      const numeric = typeof a === "number" || typeof b === "number";
      if (numeric) { out.fields[f].feedSum = r2(out.fields[f].feedSum + (Number(a) || 0)); out.fields[f].uploadSum = r2(out.fields[f].uploadSum + (Number(b) || 0)); }
      const same = numeric ? Math.abs((Number(a) || 0) - (Number(b) || 0)) < 0.005 : String(a ?? "").trim().toUpperCase() === String(b ?? "").trim().toUpperCase();
      if (same) out.fields[f].same += 1; else { out.fields[f].differ += 1; if (out.fields[f].samples.length < 8) out.fields[f].samples.push({ invoice: ft.invoice, feed: a, upload: b }); }
    }
  }
  for (const [k, ur] of up) { out.totals.upload = r2(out.totals.upload + ur.listTotalNoTax); if (!seen.has(k) && out.onlyInUpload.length < 40) out.onlyInUpload.push({ invoice: k, finishDate: ur.finishDate, revenue: ur.listTotalNoTax }); }
  return out;
}
