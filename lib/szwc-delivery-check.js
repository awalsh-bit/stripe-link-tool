// ---------------------------------------------------------------------------
// Sub-Zero · Wolf · Cove delivery check (12/10), shown once at the top of the
// PO ETA Import Builder's review when the vendor is Sub-Zero. Andrew:
//   "which ePASS dates are more than seven days away from the Thursday
//    delivery day ... flag me to move the RDD with SZWC to the Thursday
//    before it is actually needed" and "highlight lines to be cancelled if I
//    have unassigned inventory on hand or likely available inventory from the
//    Inventory Lookup definition".
//
// Inputs are what the builder already has: the matched rows (each with the
// day the line lands at Wilson — the truck Sub-Zero's date makes, holiday
// trucks included, see szwcTruckFor in lib/po-eta-import.js — and the ePASS PO lines it matched,
// each carrying the order it was bought for), the delivery / pickup date of
// those orders, and the Inventory Lookup index. Nothing is stored; prices
// from the file are never read.
// See docs/purchasing/szwc-delivery-check.md.
// ---------------------------------------------------------------------------

import { getPostgresPool } from "./data-postgres.js";
import { readVendorWorkbook, guessMapping, extractRows, matchRows, szwcTruckBefore } from "./po-eta-import.js";
import { marginRate } from "./written-models.js";

export const MOVE_AFTER_DAYS = 7;

const isIso = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ""));
const isoDay = (v) => { const s = String(v || "").trim(); let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return m[0]; m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m ? `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}` : ""; };
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
const normModel = (v) => String(v || "").toUpperCase().replace(/[^0-9A-Z]/g, "");
const baseInvoice = (v) => String(v || "").trim().toUpperCase().replace(/-\d+$/, "");

const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ""));

// ---- Holiday trucks (12/10) ------------------------------------------------
// Sub-Zero's holiday schedule: order cutoff, ship day, delivery day. Each one
// replaces the Thursday truck of the week it delivers in (lib/po-eta-import.js
// szwcTruckFor / szwcTruckBefore). Kept here so the Ordering Report can edit
// it and the PO ETA Import Builder reads the same list. This year's two come
// from Sub-Zero's notice of 12/10 and are put in once.
const HOLIDAY_SQL = `
CREATE TABLE IF NOT EXISTS szwc_holiday_trucks (
  delivery_date TEXT PRIMARY KEY,
  ship_date TEXT NOT NULL,
  cutoff_date TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS szwc_holiday_trucks_seeded (id INTEGER PRIMARY KEY);
`;
const HOLIDAY_SEED = [
  { cutoff: "2026-12-18", ship: "2026-12-21", delivery: "2026-12-22" },
  { cutoff: "2026-12-23", ship: "2026-12-28", delivery: "2026-12-29" }
];
let holidayReady = null;
async function holidayPool() {
  const pool = await getPostgresPool();
  if (!pool) throw new Error("DATABASE_URL is not configured.");
  if (!holidayReady) {
    holidayReady = (async () => {
      await pool.query(HOLIDAY_SQL);
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const first = await client.query(`INSERT INTO szwc_holiday_trucks_seeded (id) VALUES (1) ON CONFLICT DO NOTHING RETURNING id`);
        if (first.rowCount) for (const h of HOLIDAY_SEED) {
          await client.query(`INSERT INTO szwc_holiday_trucks (delivery_date, ship_date, cutoff_date, updated_by) VALUES ($1,$2,$3,'Sub-Zero notice 12/10') ON CONFLICT DO NOTHING`, [h.delivery, h.ship, h.cutoff]);
        }
        await client.query("COMMIT");
      } catch (err) { await client.query("ROLLBACK").catch(() => {}); throw err; }
      finally { client.release(); }
    })().catch((err) => { holidayReady = null; throw err; });
  }
  await holidayReady;
  return pool;
}
export async function listHolidayTrucks() {
  const pool = await holidayPool();
  const r = await pool.query(`SELECT delivery_date, ship_date, cutoff_date, updated_by, updated_at FROM szwc_holiday_trucks ORDER BY delivery_date`);
  return r.rows.map((x) => ({ delivery: x.delivery_date, ship: x.ship_date, cutoff: x.cutoff_date, updatedBy: x.updated_by, updatedAt: x.updated_at?.toISOString?.() || null }));
}
export async function saveHolidayTruck({ cutoff = "", ship, delivery, by = "" }) {
  if (!isDay(ship) || !isDay(delivery)) throw new Error("Enter the ship day and the delivery day.");
  if (cutoff && !isDay(cutoff)) throw new Error("The order cutoff is not a date.");
  if (delivery < ship) throw new Error("The delivery day can't be before the ship day.");
  if (cutoff && cutoff > ship) throw new Error("The order cutoff can't be after the ship day.");
  const pool = await holidayPool();
  await pool.query(`INSERT INTO szwc_holiday_trucks (delivery_date, ship_date, cutoff_date, updated_by, updated_at) VALUES ($1,$2,$3,$4,NOW())
    ON CONFLICT (delivery_date) DO UPDATE SET ship_date = EXCLUDED.ship_date, cutoff_date = EXCLUDED.cutoff_date, updated_by = EXCLUDED.updated_by, updated_at = NOW()`, [delivery, ship, cutoff || "", String(by).slice(0, 120)]);
  return listHolidayTrucks();
}
export async function removeHolidayTruck(delivery) {
  const pool = await holidayPool();
  await pool.query(`DELETE FROM szwc_holiday_trucks WHERE delivery_date = $1`, [String(delivery || "")]);
  return listHolidayTrucks();
}

// ePASS orders and service tickets -> the date the job needs the unit.
export async function orderNeedDates() {
  const pool = await getPostgresPool();
  const out = new Map();
  if (!pool) return out;
  const put = (code, rec) => {
    const c = String(code || "").trim().toUpperCase(); if (!c) return;
    out.set(c, rec);
    if (!out.has(baseInvoice(c))) out.set(baseInvoice(c), rec);
  };
  try {
    const r = await pool.query(`SELECT code, sold_to_name, raw->>'ScheduleDate' AS schedule_date, raw->>'PickUpDate' AS pickup_date FROM epass_open_orders`);
    for (const o of r.rows) {
      const sched = isoDay(o.schedule_date), pick = isoDay(o.pickup_date);
      // ePASS writes 1899-12-30 for "no date".
      const date = [sched, pick].find((d) => d && d > "1900-01-01") || "";
      put(o.code, { date, kind: date && date === sched ? "delivery" : date ? "pickup" : "", customer: o.sold_to_name || "" });
    }
  } catch { /* feed not there yet */ }
  try {
    const r = await pool.query(`SELECT code, sold_to_name, schedule_date FROM epass_open_service`);
    for (const o of r.rows) {
      const date = isoDay(o.schedule_date);
      put(o.code, { date: date > "1900-01-01" ? date : "", kind: "service", customer: o.sold_to_name || "" });
    }
  } catch { /* feed not there yet */ }
  return out;
}

// Inventory Lookup's own statuses, sealed units only (serial type ALL): an
// open-box or display unit does not replace a new unit on order.
export function spareStock(index, model) {
  const m = index?.models?.get?.(normModel(model));
  if (!m) return { free: 0, likely: 0, likelyFor: [] };
  const sealed = (m.units || []).filter((u) => String(u.serialType || "").toUpperCase() === "ALL");
  const free = sealed.filter((u) => u.status === "available").length;
  const likelyUnits = sealed.filter((u) => u.status === "likely");
  return { free, likely: likelyUnits.length, likelyFor: likelyUnits.map((u) => ({ order: u.writtenTo, date: u.scheduleDate || u.pickupDate || "" })) };
}

// rows: the builder's matched rows. szOrders: rowNumber -> Sub-Zero order #.
export function buildSzwcDeliveryCheck({ rows = [], needDates = new Map(), inventory = null, szOrders = new Map(), today = "", holidays = [] } = {}) {
  const moves = [];
  const live = rows.filter((r) => (r.state === "changed" || r.state === "same" || r.state === "no-eta") && Array.isArray(r.lines) && r.lines.length);
  const szOf = (r) => [...new Set((r.rows || []).map((n) => szOrders.get(n)).filter(Boolean))].join(", ");

  // 1. Dates more than seven days from the day it lands.
  for (const r of live) {
    const lands = isIso(r.newEta) ? r.newEta : "";
    if (!lands) continue;
    const seen = new Set();
    for (const l of r.lines) {
      const so = String(l.for_invoice || "").trim().toUpperCase();
      if (!so || seen.has(so)) continue;
      seen.add(so);
      const need = needDates.get(so) || needDates.get(baseInvoice(so));
      if (!need?.date) continue;
      const gap = daysBetween(lands, need.date);
      if (Math.abs(gap) <= MOVE_AFTER_DAYS) continue;
      // The last truck that lands before the job: a Thursday, or that week's
      // holiday truck. Ask for it by its request date (the Tuesday pick), or
      // for a holiday truck by Sub-Zero's order cutoff.
      const t = szwcTruckBefore(need.date, holidays);
      const askDate = t.holiday ? (t.cutoff || t.pick) : t.pick;
      moves.push({
        szOrder: szOf(r), po: r.epassPo, model: r.epassModel, salesOrder: so, customer: need.customer || "", needKind: need.kind,
        lands, needed: need.date, gapDays: gap, direction: gap > 0 ? "later" : "sooner",
        truck: t.delivery, holidayTruck: t.holiday, askKind: t.holiday && t.cutoff ? "cutoff" : "request", askDate,
        askPassed: Boolean(today) && askDate < today
      });
    }
  }
  moves.sort((a, b) => (a.direction === b.direction ? 0 : a.direction === "sooner" ? -1 : 1) || a.lands.localeCompare(b.lands) || a.po.localeCompare(b.po));

  // 2. Lines that stock on hand could cover. Lines with no customer order go
  // first, then the ones needed furthest out.
  const cancels = [];
  if (inventory) {
    const byModel = new Map();
    for (const r of live) { const k = normModel(r.epassModel); if (!k) continue; if (!byModel.has(k)) byModel.set(k, []); byModel.get(k).push(r); }
    for (const [k, list] of byModel) {
      const spare = spareStock(inventory, k);
      let left = spare.free + spare.likely;
      if (left <= 0) continue;
      const cands = list.map((r) => {
        const orders = [...new Set(r.lines.map((l) => String(l.for_invoice || "").trim().toUpperCase()).filter(Boolean))];
        const needs = orders.map((o) => needDates.get(o)?.date || "").filter(Boolean).sort();
        return { r, orders, need: needs[needs.length - 1] || "" };
      }).sort((a, b) => (a.orders.length ? 1 : 0) - (b.orders.length ? 1 : 0) || (b.need || "9999").localeCompare(a.need || "9999") || (b.r.newEta || "").localeCompare(a.r.newEta || ""));
      for (const c of cands) {
        if (left <= 0) break;
        const qty = Math.max(1, Math.round(Number(c.r.qtyOpen) || Number(c.r.qty) || 1));
        const take = Math.min(qty, left);
        left -= take;
        cancels.push({
          szOrder: szOf(c.r), po: c.r.epassPo, model: c.r.epassModel, qty: take, lineQty: qty,
          salesOrders: c.orders, needed: c.need, lands: c.r.newEta || "",
          free: spare.free, likely: spare.likely, likelyFor: spare.likelyFor.slice(0, 3)
        });
      }
    }
    cancels.sort((a, b) => a.model.localeCompare(b.model) || a.po.localeCompare(b.po));
  }
  return { moves, cancels, moveAfterDays: MOVE_AFTER_DAYS, inventoryAt: inventory?.snapshotAt || null };
}

// The whole check from a Sub-Zero export (Ordering Report, 12/10): read it
// with the PO ETA builder's Sub-Zero parser, match it to ePASS's open PO
// lines, then build the check. Sub-Zero order numbers come from the file's
// "Order" column.
export function readSzwcFile(buffer, filename = "", openLines = [], holidays = []) {
  const parsed = readVendorWorkbook(buffer, filename);
  const sheet = parsed.sheets.reduce((best, s) => (s.rowCount > (best?.rowCount || -1) ? s : best), null);
  if (!sheet) throw new Error("That file has no rows.");
  const mapping = guessMapping(sheet.headers, "szwc", sheet.rows);
  if (mapping.po == null || mapping.model == null || mapping.eta == null) throw new Error("This doesn't look like a Sub-Zero Delivery Date Details export.");
  const rows = extractRows(sheet, mapping, "szwc", { szwcHolidays: holidays });
  const matched = matchRows({ rows, openLines, vendorKey: "szwc" });
  const orderCol = sheet.headers.findIndex((h) => /^order$/i.test(String(h == null ? "" : h).trim()));
  const szOrders = new Map();
  if (orderCol >= 0) sheet.rows.forEach((row, i) => { const v = String(row[orderCol] == null ? "" : row[orderCol]).trim(); if (v) szOrders.set(sheet.rowNumbers ? sheet.rowNumbers[i] : sheet.headerRow + i + 2, v); });
  return { filename: parsed.filename, lineCount: rows.length, matched, szOrders };
}

// Each move / cancel gets the Ordering Report's own facts for its line, so
// the page can draw it exactly like the report's rows: the written line for
// that sales order + model (sell price, ePASS STD cost, margin, SP, status,
// deposit, delivery date) and the item's brand and description. A line
// bought for stock has no written line; it gets the model's STD cost only.
export async function addOrderingReportFacts(check) {
  const pool = await getPostgresPool();
  const rowsAll = [...check.moves, ...check.cancels];
  if (!pool || !rowsAll.length) return check;
  let lines = [], models = [];
  try {
    const s = (await pool.query(`SELECT lines, models FROM written_models_snapshot WHERE id = 1`)).rows[0];
    lines = Array.isArray(s?.lines) ? s.lines : []; models = Array.isArray(s?.models) ? s.models : [];
  } catch { /* no report yet */ }
  const keys = [...new Set(rowsAll.map((r) => normModel(r.model)).filter(Boolean))];
  const items = new Map();
  try {
    const r = await pool.query(`SELECT model_key, brand, display_name, short_description FROM netsuite_items WHERE model_key = ANY($1)`, [keys]);
    for (const x of r.rows) items.set(x.model_key, { brand: x.brand || "", description: x.short_description || (x.display_name && normModel(x.display_name) !== x.model_key ? x.display_name : "") });
  } catch { /* no items yet */ }
  const stdByKey = new Map();
  for (const m of models) if (m?.key && m.stdCost != null) stdByKey.set(m.key, Number(m.stdCost));
  for (const l of lines) if (l?.key && l.stdCost != null && !stdByKey.has(l.key)) stdByKey.set(l.key, Number(l.stdCost));
  const byInvKey = new Map();
  for (const l of lines) {
    if (!l?.key || !l.invoice) continue;
    for (const inv of new Set([String(l.invoice).toUpperCase(), baseInvoice(l.invoice)])) {
      const k = `${inv}|${l.key}`;
      if (!byInvKey.has(k)) byInvKey.set(k, []);
      byInvKey.get(k).push(l);
    }
  }
  const pick = (so, key, po) => {
    const list = byInvKey.get(`${String(so).toUpperCase()}|${key}`) || byInvKey.get(`${baseInvoice(so)}|${key}`) || [];
    return list.find((l) => po && String(l.po || "").trim().toUpperCase() === String(po).trim().toUpperCase()) || list[0] || null;
  };
  const shape = (l) => l ? {
    invoice: l.invoice, customerName: l.customerName || "", billTo: l.billTo || "", sp: l.sp || "", status: l.status || "", deposit: l.deposit || null,
    reference: l.reference || "", invoiceDate: l.invoiceDate || "", delDate: l.delDate || "", pickup: !!l.pickup, qty: l.qty ?? 1, po: l.po || "",
    sellPrice: l.sellPrice ?? null, stdCost: l.stdCost ?? null, marginRate: marginRate(l.sellPrice, l.stdCost),
    marginDollars: l.sellPrice != null && l.stdCost != null ? Math.round((l.sellPrice - l.stdCost) * 100) / 100 : null
  } : null;
  for (const r of rowsAll) {
    const key = normModel(r.model);
    const so = r.salesOrder || (r.salesOrders || [])[0] || "";
    r.key = key;
    r.item = items.get(key) || null;
    r.line = so ? shape(pick(so, key, r.po)) : null;
    if (!r.line) r.stdCost = stdByKey.has(key) ? stdByKey.get(key) : null;
  }
  return check;
}
