// ---------------------------------------------------------------------------
// Service Dashboard (service-dashboard.html, Client Care). Andrew, 12/10:
// "# of open service orders - # of warranty and # of COD orders with %.
//  # of finished service orders for the month - $ of each type billed and $
//  actually collected for each type billed."
//
// Reads only what the ePASS feed already keeps; writes nothing.
//   Open      epass_open_service (SV/WTY tickets not finished, not void),
//             less "NOT POSTED" ones, which the finished feed already counts.
//   Finished  sales_order_detail SV rows finished in the month.
//   Collected billed less what is still owed and anything written off, using
//             the same per-ticket balance the service commission report uses
//             (invoicePaidStatus via svTicketsBetween).
// Types are the ones that report uses: COD, Manufacturer Warranty, WACA
// Warranty (serviceTypeForTicket). See docs/service/service-dashboard.md.
// ---------------------------------------------------------------------------

import { getPostgresPool } from "./data-postgres.js";
import { serviceTypeForTicket } from "./salesperson-activity.js";
import { svTicketsBetween, getServiceCompSettings, DEFAULT_LOST_PAYMENT_TYPES } from "./service-commissions-postgres.js";

export const SERVICE_TYPES = ["COD", "Manufacturer Warranty", "WACA Warranty"];

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const pct = (n, of) => (of > 0 ? Math.round((n / of) * 1000) / 10 : 0);
const baseInvoice = (inv) => String(inv || "").toUpperCase().split("-")[0];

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

async function finishedSection(pool, month) {
  const b = monthBounds(month);
  const settings = await getServiceCompSettings().catch(() => ({ lostPaymentTypes: DEFAULT_LOST_PAYMENT_TYPES }));
  const lostPattern = settings.lostPaymentTypes || DEFAULT_LOST_PAYMENT_TYPES;
  const tickets = await svTicketsBetween(pool, b.from, b.to, { lostPattern });
  const invoices = tickets.map((t) => String(t.invoice).toUpperCase());

  const totals = {};
  if (invoices.length) {
    const r = await pool.query(`SELECT UPPER(invoice) AS invoice, invoice_total::float AS total FROM sales_order_detail WHERE UPPER(invoice) = ANY($1)`, [invoices]);
    for (const x of r.rows) totals[x.invoice] = Number(x.total) || 0;
  }

  // What was written off on a written-off ticket's family (never counted as collected).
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

  const byType = Object.fromEntries(SERVICE_TYPES.map((t) => [t, { type: t, count: 0, billed: 0, collected: 0 }]));
  const paidCheck = Boolean(tickets.paidCheck);
  for (const t of tickets) {
    const type = SERVICE_TYPES.includes(t.serviceType) ? t.serviceType : "COD";
    const inv = String(t.invoice).toUpperCase();
    const billed = totals[inv] || 0;
    const owed = Math.max(0, Number(t.balance) || 0);
    const lost = t.lost ? Math.max(0, writtenOff[inv] || 0) : 0;
    const collected = Math.min(billed, Math.max(0, billed - owed - lost));
    const row = byType[type];
    row.count += 1;
    row.billed += billed;
    row.collected += collected;
  }
  const types = SERVICE_TYPES.map((t) => ({
    type: t,
    count: byType[t].count,
    billed: r2(byType[t].billed),
    collected: paidCheck ? r2(byType[t].collected) : null
  }));
  return {
    month,
    total: tickets.length,
    types,
    billed: r2(types.reduce((a, t) => a + t.billed, 0)),
    collected: paidCheck ? r2(types.reduce((a, t) => a + t.collected, 0)) : null
  };
}

export async function buildServiceDashboard({ month } = {}) {
  const pool = await getPostgresPool();
  if (!pool) throw new Error("DATABASE_URL is not configured.");
  const thisMonth = currentMonth();
  const chosen = monthBounds(month) && String(month) <= thisMonth ? String(month) : thisMonth;
  // The month list: this month and the twelve before it (payments go back 13 months).
  const months = [];
  const [y, m] = thisMonth.split("-").map(Number);
  for (let i = 0; i < 13; i += 1) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    months.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  const [open, finished] = await Promise.all([openSection(pool), finishedSection(pool, chosen)]);
  return { open, finished, months };
}
