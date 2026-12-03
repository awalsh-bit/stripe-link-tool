// ---------------------------------------------------------------------------
// Route board storage (12/2). See lib/route-board.js for what the words mean.
//
//   rb_plans   one row per ticket Dispatch has placed: the day and the crew
//              it is on. The crew is never in ePASS. The day is in ePASS once
//              someone keys it (from_day is the date ePASS had when Dispatch
//              placed it, which is how a later change in ePASS is told apart
//              from a plan still waiting). A ticket whose date changed in
//              ePASS keeps a row with no crew that says where it was.
//              Removed when the order closes, when a plan's day passes, or
//              when it has nothing left to say.
//   rb_seqs    the stop order Dispatch set for one crew on one day: ticket
//              codes in route order.
//   rb_undo    what a change replaced, so the person who made it can take it
//              back. Kept two days.
//   rb_visits  who was routed to which house on which day: one row per crew,
//              house and day, written on the day. This is how "who has been
//              here before" is answered for installers; service techs come
//              from ePASS's finished service tickets.
//
// Agility never writes any of this to ePASS.
// ---------------------------------------------------------------------------
import crypto from "crypto";
import { getPostgresPool } from "./data-postgres.js";
import { isDay } from "./capacity-engine.js";
import { houseKey } from "./route-board.js";

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS rb_plans (
  ticket TEXT PRIMARY KEY,
  day DATE NOT NULL,
  crew_id TEXT NOT NULL DEFAULT '',
  from_day TEXT NOT NULL DEFAULT '',
  from_route TEXT NOT NULL DEFAULT '',
  by_email TEXT NOT NULL DEFAULT '',
  by_name TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE rb_plans ADD COLUMN IF NOT EXISTS from_crew_id TEXT NOT NULL DEFAULT '';
ALTER TABLE rb_plans ADD COLUMN IF NOT EXISTS redated_from_day TEXT NOT NULL DEFAULT '';
ALTER TABLE rb_plans ADD COLUMN IF NOT EXISTS redated_from_crew TEXT NOT NULL DEFAULT '';
ALTER TABLE rb_plans ADD COLUMN IF NOT EXISTS redated_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS rb_plans_day_idx ON rb_plans (day);
CREATE TABLE IF NOT EXISTS rb_seqs (
  day DATE NOT NULL,
  crew_id TEXT NOT NULL,
  tickets JSONB NOT NULL DEFAULT '[]'::jsonb,
  by_email TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (day, crew_id)
);
CREATE TABLE IF NOT EXISTS rb_undo (
  id TEXT PRIMARY KEY,
  by_email TEXT NOT NULL DEFAULT '',
  label TEXT NOT NULL DEFAULT '',
  snapshot JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS rb_visits (
  day DATE NOT NULL,
  house TEXT NOT NULL,
  crew_id TEXT NOT NULL,
  crew_name TEXT NOT NULL DEFAULT '',
  people JSONB NOT NULL DEFAULT '[]'::jsonb,
  truck TEXT NOT NULL DEFAULT '',
  tickets JSONB NOT NULL DEFAULT '[]'::jsonb,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (day, house, crew_id)
);
CREATE INDEX IF NOT EXISTS rb_visits_house_idx ON rb_visits (house, day DESC);
`;
let ensurePromise = null;
async function getReadyPool() {
  const pool = await getPostgresPool();
  if (!pool) throw new Error("DATABASE_URL is not configured.");
  if (!ensurePromise) ensurePromise = pool.query(SCHEMA_SQL).catch((err) => { ensurePromise = null; throw err; });
  await ensurePromise;
  return pool;
}
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const text = (v, max) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, max);
const codeOf = (v) => String(v || "").trim().toUpperCase().slice(0, 40);
const iso = (d) => d?.toISOString?.() || null;
const PLAN_COLS = `ticket, to_char(day, 'YYYY-MM-DD') AS day, crew_id, from_day, from_crew_id, redated_from_day, redated_from_crew, redated_at, by_email, by_name, created_at, updated_at`;
// epassDay: the date ePASS had when Dispatch placed it. fromCrewId: the crew it was on then, for Put back.
const planShape = (r) => ({ ticket: r.ticket, day: r.day, crewId: r.crew_id || "", epassDay: r.from_day || "", fromCrewId: r.from_crew_id || "",
  redated: r.redated_from_day ? { day: r.redated_from_day, crewId: r.redated_from_crew || "", at: iso(r.redated_at) } : null,
  byEmail: r.by_email || "", by: r.by_name || r.by_email || "", at: iso(r.created_at), updatedAt: iso(r.updated_at) });
// One row written whole (a placement, or a row put back by Undo).
const putRow = (client, p, touch = true) => client.query(
  `INSERT INTO rb_plans (ticket, day, crew_id, from_day, from_crew_id, redated_from_day, redated_from_crew, redated_at, by_email, by_name) VALUES ($1, $2::date, $3, $4, $5, $6, $7, $8, $9, $10)
   ON CONFLICT (ticket) DO UPDATE SET day = EXCLUDED.day, crew_id = EXCLUDED.crew_id, from_day = EXCLUDED.from_day, from_crew_id = EXCLUDED.from_crew_id, redated_from_day = EXCLUDED.redated_from_day, redated_from_crew = EXCLUDED.redated_from_crew,
     redated_at = EXCLUDED.redated_at, by_email = EXCLUDED.by_email, by_name = EXCLUDED.by_name${touch ? ", updated_at = NOW()" : ""}`,
  [p.ticket, p.day, text(p.crewId, 60), text(p.epassDay, 10), text(p.fromCrewId, 60), text(p.redated?.day, 10), text(p.redated?.crewId, 60), p.redated?.at || null, text(p.byEmail, 160), text(p.by, 120)]);

export async function listPlans() {
  const pool = await getReadyPool();
  return (await pool.query(`SELECT ${PLAN_COLS} FROM rb_plans ORDER BY day, ticket`)).rows.map(planShape);
}
// Dispatch's stop orders between two dates: Map "day|crewId" -> [ticket]
export async function listSeqs(from, to) {
  const pool = await getReadyPool();
  const r = await pool.query(`SELECT to_char(day, 'YYYY-MM-DD') AS day, crew_id, tickets FROM rb_seqs WHERE day BETWEEN $1::date AND $2::date`, [from, to]);
  return new Map(r.rows.map((x) => [`${x.day}|${x.crew_id}`, Array.isArray(x.tickets) ? x.tickets.map(codeOf) : []]));
}

// One change to the board, all or nothing, with what it replaced kept for Undo.
//   plans  [{ ticket, day, crewId, epassDay, fromCrewId }]   this ticket is on this day and crew
//          [{ ticket, clear: true }]                         nothing kept for it: it sits on its ePASS date with no crew
//   seqs   [{ day, crewId, tickets: [code] | null }]         this lane-day's stop order (null = automatic again)
// -> { undoId }
export async function applyBoardChange({ plans = [], seqs = [], label = "" } = {}, { by = "", byName = "" } = {}) {
  const P = plans.map((p) => ({ ...p, ticket: codeOf(p.ticket) })).filter((p) => p.ticket);
  for (const p of P) if (!p.clear && !isDay(p.day)) throw fail("Pick a date.");
  const Q = seqs.filter((s) => isDay(s.day)).map((s) => ({ day: s.day, crewId: text(s.crewId, 60), tickets: s.tickets == null ? null : [...new Set(s.tickets.map(codeOf).filter(Boolean))].slice(0, 80) }));
  if (!P.length && !Q.length) throw fail("Nothing to change.");
  const pool = await getReadyPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`SELECT pg_advisory_xact_lock(hashtext('route-board'))`);
    const tickets = P.map((p) => p.ticket);
    const hadPlans = tickets.length ? (await client.query(`SELECT ${PLAN_COLS} FROM rb_plans WHERE ticket = ANY($1::text[])`, [tickets])).rows.map(planShape) : [];
    const hadSeqs = [];
    for (const s of Q) { const r = (await client.query(`SELECT tickets FROM rb_seqs WHERE day = $1::date AND crew_id = $2`, [s.day, s.crewId])).rows[0]; hadSeqs.push({ day: s.day, crewId: s.crewId, tickets: r ? r.tickets : null }); }
    const undoId = `undo_${crypto.randomBytes(8).toString("hex")}`;
    await client.query(`INSERT INTO rb_undo (id, by_email, label, snapshot) VALUES ($1, $2, $3, $4::jsonb)`, [undoId, text(by, 160), text(label, 200), JSON.stringify({ tickets, plans: hadPlans, seqs: hadSeqs })]);
    for (const p of P) {
      if (p.clear) { await client.query(`DELETE FROM rb_plans WHERE ticket = $1`, [p.ticket]); continue; }
      // placed by Dispatch: whatever it said about a change in ePASS has been seen to
      await putRow(client, { ticket: p.ticket, day: p.day, crewId: p.crewId, epassDay: p.epassDay, fromCrewId: p.fromCrewId, redated: null, byEmail: by, by: byName });
    }
    for (const s of Q) {
      if (s.tickets == null || !s.tickets.length) await client.query(`DELETE FROM rb_seqs WHERE day = $1::date AND crew_id = $2`, [s.day, s.crewId]);
      else await client.query(`INSERT INTO rb_seqs (day, crew_id, tickets, by_email) VALUES ($1::date, $2, $3::jsonb, $4) ON CONFLICT (day, crew_id) DO UPDATE SET tickets = EXCLUDED.tickets, by_email = EXCLUDED.by_email, updated_at = NOW()`, [s.day, s.crewId, JSON.stringify(s.tickets), text(by, 160)]);
    }
    await client.query(`DELETE FROM rb_undo WHERE created_at < NOW() - INTERVAL '2 days'`);
    await client.query(`DELETE FROM rb_seqs WHERE day < (NOW() - INTERVAL '21 days')::date`);
    await client.query("COMMIT");
    return { undoId };
  } catch (err) { await client.query("ROLLBACK").catch(() => {}); throw err; } finally { client.release(); }
}
// Take a change back: only the person who made it, and only once.
export async function undoBoardChange(id, by = "") {
  const pool = await getReadyPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`SELECT pg_advisory_xact_lock(hashtext('route-board'))`);
    const u = (await client.query(`DELETE FROM rb_undo WHERE id = $1 AND by_email = $2 RETURNING label, snapshot`, [String(id || ""), text(by, 160)])).rows[0];
    if (!u) throw fail("That change can no longer be undone.", 409);
    const snap = u.snapshot || {};
    const keep = new Map((snap.plans || []).map((p) => [p.ticket, p]));
    for (const t of snap.tickets || []) {
      const p = keep.get(t);
      if (!p) { await client.query(`DELETE FROM rb_plans WHERE ticket = $1`, [t]); continue; }
      await putRow(client, p);
    }
    for (const s of snap.seqs || []) {
      if (s.tickets == null) await client.query(`DELETE FROM rb_seqs WHERE day = $1::date AND crew_id = $2`, [s.day, s.crewId]);
      else await client.query(`INSERT INTO rb_seqs (day, crew_id, tickets, by_email) VALUES ($1::date, $2, $3::jsonb, $4) ON CONFLICT (day, crew_id) DO UPDATE SET tickets = EXCLUDED.tickets, updated_at = NOW()`, [s.day, s.crewId, JSON.stringify(s.tickets), text(by, 160)]);
    }
    await client.query("COMMIT");
    return { label: u.label || "" };
  } catch (err) { await client.query("ROLLBACK").catch(() => {}); throw err; } finally { client.release(); }
}
// What a pull does to the rows (lib/route-board.js reconcile). Each row is handed back as it was, with what was
// done to it, for the audit log.
//   actions  [{ ticket, act: "clear" | "confirm" | "redate", to }]
export async function reconcilePlans(actions = []) {
  const list = actions.filter((a) => codeOf(a.ticket));
  if (!list.length) return [];
  const pool = await getReadyPool();
  const client = await pool.connect();
  const out = [];
  try {
    await client.query("BEGIN");
    await client.query(`SELECT pg_advisory_xact_lock(hashtext('route-board'))`);
    for (const a of list) {
      const t = codeOf(a.ticket);
      const was = (await client.query(`SELECT ${PLAN_COLS} FROM rb_plans WHERE ticket = $1`, [t])).rows.map(planShape)[0];
      if (!was) continue;
      if (a.act === "clear") await client.query(`DELETE FROM rb_plans WHERE ticket = $1`, [t]);
      // the planned day is in ePASS now: the plan is done and the crew stays
      else if (a.act === "confirm") await client.query(`UPDATE rb_plans SET from_day = to_char(day, 'YYYY-MM-DD'), from_crew_id = '' WHERE ticket = $1`, [t]);
      // ePASS moved it: it goes to that date with no crew, and remembers where Dispatch had it
      else if (a.act === "redate" && isDay(a.to)) await client.query(
        `UPDATE rb_plans SET redated_from_day = to_char(day, 'YYYY-MM-DD'), redated_from_crew = crew_id, redated_at = NOW(), day = $2::date, crew_id = '', from_day = $2, from_crew_id = '' WHERE ticket = $1`, [t, a.to]);
      else continue;
      out.push({ ...a, ticket: t, was });
    }
    await client.query(`DELETE FROM rb_plans WHERE day < (NOW() - INTERVAL '60 days')::date`);
    await client.query("COMMIT");
    return out;
  } catch (err) { await client.query("ROLLBACK").catch(() => {}); throw err; } finally { client.release(); }
}

// ---- who has been to a house ---------------------------------------------------
// Today's routes as they stand, written each time they are worked out. A stop that has since left the lane is
// taken back out, unless its order has closed (it was delivered: that visit happened).
//   rows   [{ house, crewId, crewName, people: [{ code, name }], truck, tickets: [code] }]
//   open   Set of ticket codes still open in ePASS
export async function recordVisits(day, rows = [], open = new Set()) {
  if (!isDay(day)) return 0;
  const pool = await getReadyPool();
  const keep = rows.filter((r) => r.house && r.crewId);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const had = (await client.query(`SELECT house, crew_id, tickets FROM rb_visits WHERE day = $1::date`, [day])).rows;
    const now = new Set(keep.map((r) => `${r.house}|${r.crewId}`));
    for (const h of had) {
      if (now.has(`${h.house}|${h.crew_id}`)) continue;
      const tickets = Array.isArray(h.tickets) ? h.tickets : [];
      if (tickets.some((t) => open.has(codeOf(t)))) await client.query(`DELETE FROM rb_visits WHERE day = $1::date AND house = $2 AND crew_id = $3`, [day, h.house, h.crew_id]);
    }
    for (const r of keep) await client.query(
      `INSERT INTO rb_visits (day, house, crew_id, crew_name, people, truck, tickets) VALUES ($1::date, $2, $3, $4, $5::jsonb, $6, $7::jsonb)
       ON CONFLICT (day, house, crew_id) DO UPDATE SET crew_name = EXCLUDED.crew_name, people = EXCLUDED.people, truck = EXCLUDED.truck, tickets = EXCLUDED.tickets, recorded_at = NOW()`,
      [day, text(r.house, 200), text(r.crewId, 60), text(r.crewName, 120), JSON.stringify((r.people || []).map((p) => ({ code: codeOf(p.code), name: text(p.name, 120) }))), text(r.truck, 120), JSON.stringify((r.tickets || []).map(codeOf))]);
    await client.query(`DELETE FROM rb_visits WHERE day < (NOW() - INTERVAL '800 days')::date`);
    await client.query("COMMIT");
    return keep.length;
  } catch (err) { await client.query("ROLLBACK").catch(() => {}); throw err; } finally { client.release(); }
}
// ---------------------------------------------------------------------------
// The last year of finished service tickets, by house, kept in memory (12/3).
//
// "Who has been to this house" used to ask the service catalogue on every
// lookup, filtered by ZIP and by COALESCE(date_finished, date_created). No
// index can answer that, so each lookup read the whole catalogue (about
// 119,000 tickets back to 2006) to find the few thousand of the last year.
// That was the Route Board's long load.
//
// Now the year is read once, by the finished-date index, into a map from
// house to the techs who were there. It is read again after half an hour (the
// catalogue is topped up hourly), and the reading happens behind whoever
// asked: they get the map as it stood. Only the very first lookup after the
// server starts waits for it.
// ---------------------------------------------------------------------------
const SERVICE_YEAR_MS = 30 * 60 * 1000;
let serviceYear = { since: "", at: 0, byHouse: new Map(), names: new Map(), loading: null };
async function readServiceYear(pool, since) {
  const [calls, roster, directory] = await Promise.all([
    pool.query(
      `SELECT c.address1, c.zip, c.tech_code AS head, to_char(COALESCE(c.date_finished, c.date_created), 'YYYY-MM-DD') AS day, l.tech_code AS tech, to_char(l.service_date, 'YYYY-MM-DD') AS service_day
         FROM epass_service_catalogue c LEFT JOIN epass_service_catalogue_labor l ON l.code = c.code
        WHERE c.date_finished >= $1::date OR (c.date_finished IS NULL AND c.date_created >= $1::date)`, [since]),
    pool.query(`SELECT sp_code, name FROM sj_techs`).catch(() => ({ rows: [] })),
    pool.query(`SELECT code, name FROM employee_directory`).catch(() => ({ rows: [] }))]);
  const byHouse = new Map(), seen = new Set();
  for (const c of calls.rows) {
    const house = houseKey(c.address1, c.zip), code = codeOf(c.tech || c.head), day = c.service_day || c.day;
    if (!house || !code || !day) continue;
    const k = `${house}|${code}|${day}`; if (seen.has(k)) continue; seen.add(k);
    if (!byHouse.has(house)) byHouse.set(house, []);
    byHouse.get(house).push({ code, day });
  }
  return { byHouse, names: new Map([...directory.rows.map((r) => [codeOf(r.code), r.name]), ...roster.rows.map((r) => [codeOf(r.sp_code), r.name])]) };
}
function serviceYearSince(pool, since) {
  const fresh = serviceYear.at && serviceYear.since === since && Date.now() - serviceYear.at < SERVICE_YEAR_MS;
  if (!fresh && !serviceYear.loading) {
    serviceYear.loading = readServiceYear(pool, since)
      .then((v) => { serviceYear = { ...v, since, at: Date.now(), loading: null }; return serviceYear; })
      .catch((err) => { serviceYear.loading = null; console.error("Route board service history failed:", err.message); return serviceYear; });
  }
  // something on file, even a little old: use it now and let the new reading finish behind
  return serviceYear.at ? Promise.resolve(serviceYear) : serviceYear.loading;
}
// Read it now if it is not on file or has gone stale. Called after each ePASS pull so nobody's page waits for it.
export async function warmVisitors(since) { if (isDay(since)) { const pool = await getReadyPool(); serviceYearSince(pool, since); await serviceYear.loading; } }

// Everyone who has been to these houses since a date.
//   houses  [{ house, address1, zip }]     house = lib/route-board.js houseKey()
// -> Map house -> [{ kind: "installer" | "tech", code, name, last: "YYYY-MM-DD", times, with }]   most recent first
// Installers come from rb_visits (the board's own record). Service techs come from ePASS's finished service
// tickets at the same street line and ZIP (epass_service_catalogue, the last year of it held in memory: above), named
// from the service roster or the directory.
export async function visitorsAt(houses = [], since = "", before = "") {
  const want = new Map(houses.filter((h) => h.house).map((h) => [h.house, h]));
  const out = new Map();
  if (!want.size || !isDay(since)) return out;
  const pool = await getReadyPool();
  const until = isDay(before) ? before : "9999-12-31";
  const add = (house, kind, code, name, day, extra = "") => {
    if (!day || day < since || day >= until) return;
    if (!out.has(house)) out.set(house, new Map());
    const k = `${kind}|${code || name}`, m = out.get(house), e = m.get(k) || { kind, code, name: name || code, last: "", days: new Set(), with: "" };
    e.days.add(day); if (day > e.last) { e.last = day; e.with = extra; } if (name && e.name === e.code) e.name = name;
    m.set(k, e);
  };
  const visits = await pool.query(`SELECT to_char(day, 'YYYY-MM-DD') AS day, house, crew_name, people FROM rb_visits WHERE house = ANY($1::text[]) AND day >= $2::date`, [[...want.keys()], since]).catch(() => ({ rows: [] }));
  for (const v of visits.rows) for (const p of Array.isArray(v.people) ? v.people : []) add(v.house, "installer", codeOf(p.code), text(p.name, 120), v.day, v.crew_name || "");
  // service: the last year of finished tickets, by house, from memory (a house is its street line and ZIP)
  const service = await serviceYearSince(pool, since);
  for (const house of want.keys()) for (const c of service.byHouse.get(house) || []) add(house, "tech", c.code, text(service.names.get(c.code) || "", 120), c.day);
  return new Map([...out].map(([house, m]) => [house, [...m.values()].map((e) => ({ kind: e.kind, code: e.code, name: e.name, last: e.last, times: e.days.size, with: e.with })).sort((a, b) => b.last.localeCompare(a.last) || a.name.localeCompare(b.name))]));
}
