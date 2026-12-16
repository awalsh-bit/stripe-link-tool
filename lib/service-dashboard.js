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
//   Age        (12/15: "a median ticket age and turn time metric") how many
//              days an open ticket has been on the clock, today included.
//   Turn time  how many days a finished ticket was on the clock, through the
//              day it was finished. Both are shown as medians.
//   The clock  (12/16) "the clock should start when the business is open and
//              the service ticket exists in the queue - so a ticket submitted
//              at 3pm counts the day it is submitted, anything within the
//              last hour of operation or over the weekend waits until the
//              next business day to start the count of day 1". From day 1
//              every calendar day counts: "waiting on parts is time the
//              client waits, so it counts". See clockStart below.
//   Canceled   (12/16) "every finished SV ticket except canceled status SO9
//              should count - that should mean that we never ran the call".
//              A ticket with job status SO9 has no age and no turn time.
//   Created (date, time) and job status come from the service catalogue
//   (epass_service_catalogue) for a finished ticket and from the open list
//   (epass_open_service) for an open one.
// Types are the ones that report uses: COD, Manufacturer Warranty, WACA
// Warranty (serviceTypeForTicket). See docs/service/service-dashboard.md.
// ---------------------------------------------------------------------------

import { getPostgresPool } from "./data-postgres.js";
import { serviceTypeForTicket } from "./salesperson-activity.js";
import { svTicketsBetween, getServiceCompSettings, DEFAULT_LOST_PAYMENT_TYPES } from "./service-commissions-postgres.js";
import { getPtoPolicy, holidayDates, PTO_POLICY_DEFAULTS } from "./employee-profiles-postgres.js";
import { listShopClosedDays } from "./shop-closed-days.js";

export const SERVICE_TYPES = ["COD", "Manufacturer Warranty", "WACA Warranty"];
export const NO_TECH = "(none)";

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const pct = (n, of) => (of > 0 ? Math.round((n / of) * 1000) / 10 : 0);
const baseInvoice = (inv) => String(inv || "").toUpperCase().split("-")[0];
const pad2 = (n) => String(n).padStart(2, "0");

// "YYYY-MM-DD" from an ePASS date, whichever way it was sent; "" if it is not one.
const isoDay = (v) => {
  const s = String(v == null ? "" : v).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return m ? `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}` : "";
};
const dayNumber = (iso) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / 86400000;

// Calendar days from one date to a later one: the same day is 0. Null when
// either date is missing, or the second is before the first (a date keyed
// wrong in ePASS), so a bad date never moves a median.
export function daysBetween(from, to) {
  const a = isoDay(from), b = isoDay(to);
  if (!a || !b || a < "1990-01-01") return null;
  const d = Math.round(dayNumber(b) - dayNumber(a));
  return d < 0 ? null : d;
}

// The service department's hours, as the service request forms tell a client:
// "staffed Monday through Friday from 8:30am - 5pm". The last hour of
// operation starts at 4:00 PM. days: 0 is Sunday.
export const SERVICE_HOURS = Object.freeze({ days: Object.freeze([1, 2, 3, 4, 5]), open: "08:30", close: "17:00", lastHour: "16:00" });
// The ePASS job status for a canceled ticket: the call was never run.
export const CANCELED_JOB_STATUS = "SO9";

// "HH:MM" on a 24-hour clock from the time ePASS keeps as text ("2:32 PM",
// "14:32:05", "1899-12-30 14:32:00"); "" when there is none.
export function clockTime(v) {
  const t = String(v == null ? "" : v).trim();
  let m = t.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*([AP])\.?M?\.?$/i);
  if (m) {
    if (Number(m[1]) < 1 || Number(m[1]) > 12 || Number(m[2]) > 59) return "";
    const h = (Number(m[1]) % 12) + (/p/i.test(m[3]) ? 12 : 0);
    return `${String(h).padStart(2, "0")}:${m[2]}`;
  }
  m = t.match(/(?:^|[ T])(\d{1,2}):(\d{2})(?::\d{2})?$/);
  return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? `${m[1].padStart(2, "0")}:${m[2]}` : "";
}

const addDays = (iso, n) => new Date((dayNumber(iso) + n) * 86400000).toISOString().slice(0, 10);
// A day the service department is staffed: a weekday that is not a closed day.
export const isBusinessDay = (iso, closed = new Set()) => SERVICE_HOURS.days.includes(new Date(dayNumber(iso) * 86400000).getUTCDay()) && !closed.has(iso);

// Day 1 for a ticket (Andrew 12/16). Created on a business day before the
// last hour of operation: that day. Created in the last hour, after closing,
// on a weekend or on a closed day: the next business day. A ticket with no
// time of day is taken as created before the last hour. "" with no date.
export function clockStart(created, time, closed = new Set()) {
  let d = isoDay(created);
  if (!d || d < "1990-01-01") return "";
  const t = clockTime(time);
  if (isBusinessDay(d, closed) && (!t || t < SERVICE_HOURS.lastHour)) return d;
  for (let i = 0; i < 60; i++) { d = addDays(d, 1); if (isBusinessDay(d, closed)) return d; }
  return d;
}

// Days on the clock from day 1 through `to`, counting both: started and ended
// the same day is 1. 0 when `to` is before day 1 (the clock has not started).
// Every calendar day after day 1 counts. Null without both dates.
export function daysOnClock(start, to) {
  const a = isoDay(start), b = isoDay(to);
  if (!a || !b) return null;
  return Math.max(0, Math.round(dayNumber(b) - dayNumber(a)) + 1);
}

// The days Wilson is closed: the paid holidays in the Time Off policy and the
// extra days on Online Shop Orders' Closed days list, the same two lists the
// shop and the capacity engine use. If either cannot be read the standard
// holidays stand in, so the dashboard still loads.
export async function serviceClosedDays(now = new Date()) {
  const out = new Set(), lastYear = Number(todayCentral(now).slice(0, 4)) + 1;
  let keys = PTO_POLICY_DEFAULTS.holidays;
  try { const p = await getPtoPolicy(); if (Array.isArray(p?.holidays)) keys = p.holidays; } catch { /* the standard holidays */ }
  for (let y = 2000; y <= lastYear; y++) for (const day of holidayDates(y, keys).keys()) out.add(day);
  try { for (const d of await listShopClosedDays({ from: "2000-01-01" })) if (d?.date) out.add(d.date); } catch { /* no extra days */ }
  return out;
}

// The middle value: half the list is at or under it. With an even count it is
// halfway between the two middle values, so it can end in .5. Null for none.
export function median(list) {
  const a = (Array.isArray(list) ? list : []).filter((n) => Number.isFinite(n)).sort((x, y) => x - y);
  if (!a.length) return null;
  const mid = a.length >> 1;
  return a.length % 2 ? a[mid] : (a[mid - 1] + a[mid]) / 2;
}

// "YYYY-MM-DD" for today in Central time.
export function todayCentral(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (t) => parts.find((p) => p.type === t).value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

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

async function openSection(pool, now = new Date(), closed = new Set()) {
  let rows = [], asOf = "";
  try {
    rows = (await pool.query(
      `SELECT code, inv_type, raw->>'BillToCode' AS bill_to, sold_to_code, date_created, raw->>'TimeCreated' AS time_created, job_status
         FROM epass_open_service
        WHERE UPPER(COALESCE(status, '')) <> 'NOT POSTED'`
    )).rows;
    const meta = (await pool.query(`SELECT pulled_at, received_at FROM epass_open_service_meta WHERE id = 1`)).rows[0];
    asOf = meta ? (meta.received_at?.toISOString?.() || String(meta.received_at || "")) : "";
  } catch {
    return { available: false, total: 0, types: SERVICE_TYPES.map((type) => ({ type, count: 0, pct: 0, medianAge: null })), asOf: "", medianAge: null, aged: 0 };
  }
  const counts = Object.fromEntries(SERVICE_TYPES.map((t) => [t, 0]));
  // Age: days on the clock through today (clockStart, daysOnClock); 0 while
  // the clock has not started. A ticket with no created date, one dated after
  // today or a canceled one is counted as open but left out of the median.
  const today = todayCentral(now);
  const ages = Object.fromEntries(SERVICE_TYPES.map((t) => [t, []]));
  for (const r of rows) {
    const type = openTicketType({ code: r.code, invType: r.inv_type, billToCode: r.bill_to, soldToCode: r.sold_to_code });
    counts[type] += 1;
    if (String(r.job_status || "").trim().toUpperCase() === CANCELED_JOB_STATUS) continue;
    if (daysBetween(r.date_created, today) == null) continue;
    ages[type].push(daysOnClock(clockStart(r.date_created, r.time_created, closed), today));
  }
  const total = rows.length;
  const allAges = SERVICE_TYPES.flatMap((t) => ages[t]);
  return {
    available: Boolean(asOf) || total > 0,
    total,
    types: SERVICE_TYPES.map((type) => ({ type, count: counts[type], pct: pct(counts[type], total), medianAge: median(ages[type]) })),
    asOf,
    medianAge: median(allAges),
    aged: allAges.length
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
async function finishedTickets(pool, f, years, techNames = new Map(), closed = new Set()) {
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

  // When each ticket was created in ePASS and its job status, for turn time.
  // The service catalogue has them for every finished ticket; one finished
  // but not yet posted is still in the open list, which has them too. The
  // time of day is there once the pull sends it (TimeCreated, 12/16).
  const createdOn = new Map();
  if (invoices.length) {
    const c = await pool.query(
      `SELECT code, date_created::text AS created, raw->>'TimeCreated' AS time_created, job_status
         FROM epass_service_catalogue WHERE code = ANY($1) AND date_created IS NOT NULL`, [invoices]).catch(() => ({ rows: [] }));
    for (const x of c.rows) createdOn.set(String(x.code).toUpperCase(), x);
    const o = await pool.query(
      `SELECT UPPER(code) AS code, date_created AS created, raw->>'TimeCreated' AS time_created, job_status
         FROM epass_open_service WHERE UPPER(code) = ANY($1) AND date_created <> ''`, [invoices]).catch(() => ({ rows: [] }));
    for (const x of o.rows) if (!createdOn.has(x.code)) createdOn.set(x.code, x);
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
    // Turn time: the days on the clock through the finish date, at least 1.
    // None for a canceled ticket, one with no created date, or one whose
    // created date is after its finish date (a date keyed wrong in ePASS).
    const made = createdOn.get(inv) || {};
    const created = isoDay(made.created), createdTime = created ? clockTime(made.time_created) : "";
    const canceled = String(made.job_status || "").trim().toUpperCase() === CANCELED_JOB_STATUS;
    const start = daysBetween(created, t.finishDate) == null ? "" : clockStart(created, createdTime, closed);
    return {
      invoice: t.invoice, finishDate: t.finishDate, customer: x.customer_name || "",
      type: SERVICE_TYPES.includes(t.serviceType) ? t.serviceType : "COD",
      tech: t.tech || NO_TECH, techName: t.tech ? (techNames.get(t.tech) || t.techName || t.tech) : "No technician",
      billed, collected, trips, ran, zero: Math.abs(billed) < 0.005, zeroRun: Math.abs(billed) < 0.005 && ran,
      created, createdTime, clockStart: start, canceled,
      turnDays: canceled || !start ? null : Math.max(1, daysOnClock(start, t.finishDate))
    };
  }).sort((a, b) => b.finishDate.localeCompare(a.finishDate) || a.invoice.localeCompare(b.invoice));
  return { rows, paidCheck, from, to };
}

function summarize(rows, paidCheck) {
  // turn: the turn time of each ticket that has one, for the medians.
  const byType = Object.fromEntries(SERVICE_TYPES.map((t) => [t, { type: t, count: 0, zeroRun: 0, billed: 0, collected: 0, turn: [] }]));
  const byTech = new Map();
  for (const r of rows) {
    const a = byType[r.type];
    a.count += 1; a.billed += r.billed; a.collected += r.collected || 0; if (r.zeroRun) a.zeroRun += 1;
    if (!byTech.has(r.tech)) byTech.set(r.tech, { tech: r.tech, name: r.techName, count: 0, zeroRun: 0, billed: 0, collected: 0, turn: [] });
    const b = byTech.get(r.tech);
    b.count += 1; b.billed += r.billed; b.collected += r.collected || 0; if (r.zeroRun) b.zeroRun += 1;
    if (r.turnDays != null) { a.turn.push(r.turnDays); b.turn.push(r.turnDays); }
  }
  const money = ({ turn, ...o }) => ({ ...o, billed: r2(o.billed), collected: paidCheck ? r2(o.collected) : null, turnMedian: median(turn), turnCount: turn.length });
  const allTurn = rows.filter((r) => r.turnDays != null).map((r) => r.turnDays);
  return {
    total: rows.length,
    zeroRun: rows.filter((r) => r.zeroRun).length,
    billed: r2(rows.reduce((a, r) => a + r.billed, 0)),
    collected: paidCheck ? r2(rows.reduce((a, r) => a + (r.collected || 0), 0)) : null,
    turnMedian: median(allTurn),
    turnCount: allTurn.length,
    types: SERVICE_TYPES.map((t) => money(byType[t])),
    techs: [...byTech.values()].map(money).sort((a, b) => (a.tech === NO_TECH) - (b.tech === NO_TECH) || b.count - a.count || a.name.localeCompare(b.name))
  };
}

export async function buildServiceDashboard(query = {}, { now = new Date() } = {}) {
  const pool = await getPostgresPool();
  if (!pool) throw new Error("DATABASE_URL is not configured.");
  const options = await filterOptions(pool);
  const filters = readFilters(query, options.years);
  const techNames = new Map(options.techs.map((t) => [t.code, t.name]));
  const closed = await serviceClosedDays(now);
  const [open, fin] = await Promise.all([openSection(pool, now, closed), finishedTickets(pool, filters, options.years, techNames, closed)]);
  return { open, filters, options, finished: { ...summarize(fin.rows, fin.paidCheck), from: fin.from, to: fin.to } };
}

// One technician's calls in the filters, $0 tickets included.
export async function serviceDashboardTickets(query = {}) {
  const pool = await getPostgresPool();
  if (!pool) throw new Error("DATABASE_URL is not configured.");
  const options = await filterOptions(pool);
  const filters = readFilters(query, options.years);
  if (!filters.tech) throw new Error("Pick a technician.");
  const fin = await finishedTickets(pool, filters, options.years, new Map(options.techs.map((t) => [t.code, t.name])), await serviceClosedDays());
  return { filters, tickets: fin.rows };
}
