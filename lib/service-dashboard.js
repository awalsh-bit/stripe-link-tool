// ---------------------------------------------------------------------------
// Service Dashboard (service-dashboard.html, Client Care). Andrew, 12/10:
// "# of open service orders - # of warranty and # of COD orders with %.
//  # of finished service orders for the month - $ of each type billed and $
//  actually collected for each type billed."
// Later 12/10: "a count of the number of zero dollar service tickets where
// there was a call run", finished results by technician, month and year
// (each its own filter, applied by a Run button), and a technician report
// whose rows open the calls that tech gets credit for, $0 tickets included.
//
// Reads only what the ePASS feed already keeps; writes nothing.
//   Open       epass_open_service (SV/WTY tickets not finished, not void),
//              less "NOT POSTED" ones, which the finished feed already counts.
//   Finished   sales_order_detail SV rows finished in the period.
//   Technician the ticket's Salesperson 1 - the one the service commission
//              report credits (salesperson_code).
//   Collected  billed less what is still owed and anything written off, using
//              the same per-ticket balance the service commission report uses
//              (invoicePaidStatus via svTicketsBetween).
//   Call run   at least one trip on the ticket (detail.trips, counted from
//              ePASS's labor lines by the finished-orders feed). A ticket the
//              feed has not re-read since trips were counted falls back to
//              "labor cost recorded".
// Types are the ones that report uses: COD, Manufacturer Warranty, WACA
// Warranty (serviceTypeForTicket). See docs/service/service-dashboard.md.
// ---------------------------------------------------------------------------

import { getPostgresPool } from "./data-postgres.js";
import { serviceTypeForTicket } from "./salesperson-activity.js";
import { svTicketsBetween, getServiceCompSettings, DEFAULT_LOST_PAYMENT_TYPES } from "./service-commissions-postgres.js";

export const SERVICE_TYPES = ["COD", "Manufacturer Warranty", "WACA Warranty"];
export const NO_TECH = "(none)";

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const pct = (n, of) => (of > 0 ? Math.round((n / of) * 1000) / 10 : 0);
const baseInvoice = (inv) => String(inv || "").toUpperCase().split("-")[0];
const pad2 = (n) => String(n).padStart(2, "0");

// An open ticket's type. The bill-to decides, as it does for finished tickets;
// a WTY ticket whose bill-to has not been moved to the maker yet still counts
// as warranty.
export function openTicketType({ code, invType, billToCode, soldToCode }) {
  const type = serviceTypeForTicket({ invoice: code, customerNumber: String(billToCode || soldToCode || "").trim() });
  if (type && type !== "COD") return type;
  if (String(invType || "").toUpperCase() === "WTY") return "Manufacturer Warranty";
  return "COD";
}

// "YYYY-MM" for today in Central time.
export function currentMonth(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit" }).formatToParts(now);
  return `${parts.find((p) => p.type === "year").value}-${parts.find((p) => p.type === "month").value}`;
}

export function monthBounds(month) {
  const m = String(month || "").match(/^(\d{4})-(\d{2})$/);
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) return null;
  const last = new Date(Date.UTC(Number(m[1]), Number(m[2]), 0)).getUTCDate();
  return { from: `${m[1]}-${m[2]}-01`, to: `${m[1]}-${m[2]}-${String(last).padStart(2, "0")}` };
}

// The filters, each on its own: year ("2026" or "" for every year), month
// ("12" or "" for every month), technician (a code, NO_TECH, or "" for all).
// Anything not understood falls back to this month of this year.
export function readFilters({ year, month, tech } = {}, years = []) {
  const [cy, cm] = currentMonth().split("-");
  const y = String(year ?? "").trim(), m = String(month ?? "").trim();
  const yearOk = y === "" || (/^\d{4}$/.test(y) && (years.includes(y) || y === cy));
  const monthOk = m === "" || (/^\d{1,2}$/.test(m) && Number(m) >= 1 && Number(m) <= 12);
  const usedDefault = year == null && month == null;
  return {
    year: usedDefault ? cy : yearOk ? y : cy,
    month: usedDefault ? cm : monthOk ? (m ? pad2(Number(m)) : "") : cm,
    tech: String(tech ?? "").trim().toLowerCase() === NO_TECH ? NO_TECH : String(tech ?? "").trim().toUpperCase().slice(0, 20)
  };
}

async function openSection(pool) {
  let rows = [], asOf = "";
  try {
    rows = (await pool.query(
      `SELECT code, inv_type, raw->>'BillToCode' AS bill_to, sold_to_code
         FROM epass_open_service
        WHERE UPPER(COALESCE(status, '')) <> 'NOT POSTED'`
    )).rows;
    const meta = (await pool.query(`SELECT pulled_at, received_at FROM epass_open_service_meta WHERE id = 1`)).rows[0];
    asOf = meta ? (meta.received_at?.toISOString?.() || String(meta.received_at || "")) : "";
  } catch {
    return { available: false, total: 0, types: SERVICE_TYPES.map((type) => ({ type, count: 0, pct: 0 })), asOf: "" };
  }
  const counts = Object.fromEntries(SERVICE_TYPES.map((t) => [t, 0]));
  for (const r of rows) counts[openTicketType({ code: r.code, invType: r.inv_type, billToCode: r.bill_to, soldToCode: r.sold_to_code })] += 1;
  const total = rows.length;
  return {
    available: Boolean(asOf) || total > 0,
    total,
    types: SERVICE_TYPES.map((type) => ({ type, count: counts[type], pct: pct(counts[type], total) })),
    asOf
  };
}

// Years with finished service tickets, newest first, and every technician
// who has one, for the filter lists.
async function filterOptions(pool) {
  const out = { years: [], techs: [] };
  try {
    out.years = (await pool.query(
      `SELECT DISTINCT substr(finish_date, 1, 4) AS y FROM sales_order_detail WHERE invoice LIKE 'SV%' AND finish_date ~ '^\\d{4}-' ORDER BY 1 DESC`
    )).rows.map((r) => r.y);
    // Each technician's name as it reads on their latest ticket.
    const t = (await pool.query(
      `SELECT DISTINCT ON (code) code, name, last FROM (
         SELECT UPPER(COALESCE(NULLIF(salesperson_code, ''), '')) AS code, salesperson AS name, finish_date AS last
           FROM sales_order_detail WHERE invoice LIKE 'SV%') x
        ORDER BY code, last DESC`
    )).rows;
    out.techs = t.map((r) => ({ code: r.code || NO_TECH, name: r.code ? (r.name || r.code) : "No technician", last: r.last || "" }))
      .sort((a, b) => (a.code === NO_TECH) - (b.code === NO_TECH) || a.name.localeCompare(b.name));
  } catch { /* no finished tickets yet */ }
  const cy = currentMonth().slice(0, 4);
  if (!out.years.includes(cy)) out.years.unshift(cy);
  return out;
}

// Every finished SV ticket in the filters, one row each, with billed,
// collected and trips. The span is read in one go and then narrowed, so a
// month across every year and a whole year cost the same.
async function finishedTickets(pool, f, years, techNames = new Map()) {
  const today = new Date().toISOString().slice(0, 10);
  let from, to;
  if (f.year && f.month) ({ from, to } = monthBounds(`${f.year}-${f.month}`));
  else if (f.year) { from = `${f.year}-01-01`; to = `${f.year}-12-31`; }
  else { from = `${years[years.length - 1] || today.slice(0, 4)}-01-01`; to = today; }

  const settings = await getServiceCompSettings().catch(() => ({ lostPaymentTypes: DEFAULT_LOST_PAYMENT_TYPES }));
  const lostPattern = settings.lostPaymentTypes || DEFAULT_LOST_PAYMENT_TYPES;
  let tickets = await svTicketsBetween(pool, from, to, { lostPattern });
  const paidCheck = Boolean(tickets.paidCheck);
  tickets = tickets.filter((t) => (!f.month || String(t.finishDate).slice(5, 7) === f.month)
    && (!f.tech || (f.tech === NO_TECH ? !t.tech : t.tech === f.tech)));
  const invoices = tickets.map((t) => String(t.invoice).toUpperCase());

  const facts = new Map();
  if (invoices.length) {
    const r = await pool.query(
      `SELECT UPPER(invoice) AS invoice, invoice_total::float AS total, customer_name,
              CASE WHEN detail ? 'trips' THEN (detail->>'trips')::int END AS trips,
              COALESCE((detail->'cost'->>'labor')::float, 0) AS labor_cost
         FROM sales_order_detail WHERE UPPER(invoice) = ANY($1)`, [invoices]);
    for (const x of r.rows) facts.set(x.invoice, x);
  }

  // What was written off on a written-off ticket's family (never collected).
  const writtenOff = {};
  const lostBases = [...new Set(tickets.filter((t) => t.lost).map((t) => baseInvoice(t.invoice)))];
  if (lostBases.length) {
    let lostRe; try { lostRe = new RegExp(lostPattern, "i"); } catch { lostRe = new RegExp(DEFAULT_LOST_PAYMENT_TYPES, "i"); }
    const r = await pool.query(
      `SELECT p.invoice, p.payment_type, p.amount::float AS amount, p.status, t.description
         FROM epass_payments p LEFT JOIN epass_payment_types t ON t.code = p.payment_type
        WHERE split_part(UPPER(p.invoice), '-', 1) = ANY($1)`, [lostBases]).catch(() => ({ rows: [] }));
    for (const x of r.rows) {
      if (/void|revers|cancel|declin/i.test(String(x.status || ""))) continue;
      if (!lostRe.test(String(x.payment_type || "")) && !lostRe.test(String(x.description || ""))) continue;
      const k = String(x.invoice || "").toUpperCase();
      writtenOff[k] = (writtenOff[k] || 0) + (Number(x.amount) || 0);
    }
  }

  const rows = tickets.map((t) => {
    const inv = String(t.invoice).toUpperCase();
    const x = facts.get(inv) || {};
    const billed = r2(x.total || 0);
    const owed = Math.max(0, Number(t.balance) || 0);
    const lost = t.lost ? Math.max(0, writtenOff[inv] || 0) : 0;
    const collected = paidCheck ? r2(Math.min(billed, Math.max(0, billed - owed - lost))) : null;
    const trips = x.trips == null ? null : Number(x.trips);
    const ran = trips != null ? trips > 0 : Number(x.labor_cost) > 0;
    return {
      invoice: t.invoice, finishDate: t.finishDate, customer: x.customer_name || "",
      type: SERVICE_TYPES.includes(t.serviceType) ? t.serviceType : "COD",
      tech: t.tech || NO_TECH, techName: t.tech ? (techNames.get(t.tech) || t.techName || t.tech) : "No technician",
      billed, collected, trips, ran, zero: Math.abs(billed) < 0.005, zeroRun: Math.abs(billed) < 0.005 && ran
    };
  }).sort((a, b) => b.finishDate.localeCompare(a.finishDate) || a.invoice.localeCompare(b.invoice));
  return { rows, paidCheck, from, to };
}

function summarize(rows, paidCheck) {
  const byType = Object.fromEntries(SERVICE_TYPES.map((t) => [t, { type: t, count: 0, zeroRun: 0, billed: 0, collected: 0 }]));
  const byTech = new Map();
  for (const r of rows) {
    const a = byType[r.type];
    a.count += 1; a.billed += r.billed; a.collected += r.collected || 0; if (r.zeroRun) a.zeroRun += 1;
    if (!byTech.has(r.tech)) byTech.set(r.tech, { tech: r.tech, name: r.techName, count: 0, zeroRun: 0, billed: 0, collected: 0 });
    const b = byTech.get(r.tech);
    b.count += 1; b.billed += r.billed; b.collected += r.collected || 0; if (r.zeroRun) b.zeroRun += 1;
  }
  const money = (o) => ({ ...o, billed: r2(o.billed), collected: paidCheck ? r2(o.collected) : null });
  return {
    total: rows.length,
    zeroRun: rows.filter((r) => r.zeroRun).length,
    billed: r2(rows.reduce((a, r) => a + r.billed, 0)),
    collected: paidCheck ? r2(rows.reduce((a, r) => a + (r.collected || 0), 0)) : null,
    types: SERVICE_TYPES.map((t) => money(byType[t])),
    techs: [...byTech.values()].map(money).sort((a, b) => (a.tech === NO_TECH) - (b.tech === NO_TECH) || b.count - a.count || a.name.localeCompare(b.name))
  };
}

export async function buildServiceDashboard(query = {}) {
  const pool = await getPostgresPool();
  if (!pool) throw new Error("DATABASE_URL is not configured.");
  const options = await filterOptions(pool);
  const filters = readFilters(query, options.years);
  const techNames = new Map(options.techs.map((t) => [t.code, t.name]));
  const [open, fin] = await Promise.all([openSection(pool), finishedTickets(pool, filters, options.years, techNames)]);
  return { open, filters, options, finished: { ...summarize(fin.rows, fin.paidCheck), from: fin.from, to: fin.to } };
}

// One technician's calls in the filters, $0 tickets included.
export async function serviceDashboardTickets(query = {}) {
  const pool = await getPostgresPool();
  if (!pool) throw new Error("DATABASE_URL is not configured.");
  const options = await filterOptions(pool);
  const filters = readFilters(query, options.years);
  if (!filters.tech) throw new Error("Pick a technician.");
  const fin = await finishedTickets(pool, filters, options.years, new Map(options.techs.map((t) => [t.code, t.name])));
  return { filters, tickets: fin.rows };
}
