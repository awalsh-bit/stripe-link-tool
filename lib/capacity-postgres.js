import crypto from "crypto";
import { getPostgresPool } from "./data-postgres.js";
import { normalizePolicy, isDay, isoDay, toMin, WEEK } from "./capacity-engine.js";

// ---------------------------------------------------------------------------
// Capacity engine: what it keeps, and how it reads booked work (Andrew 12/2:
// "now that we have schedule, we need to build the capacity engine ... I
// don't want the route board yet").
//
// The math is lib/capacity-engine.js; this file is the storage around it.
//
//   cap_people       who can be put on a crew, the skillsets each holds and
//                    whether they drive. Their days come from Work Schedules
//                    and Time Off, never from here.
//   cap_crews        standing crews: a name, the weekdays it runs, its people
//                    and its usual truck (a Fleet Management vehicle)
//   cap_crew_days    one crew on one date, when the day differs: other
//                    people, other hours, another truck, or not running
//   cap_adjustments  Dispatch adding or taking minutes on a date, with a
//                    reason. Never edited: removed and added again.
//   cap_blockers     holds (Andrew: "a manual option to place a schedule
//                    blocker that clears overnight"). A hold keeps minutes on
//                    a date until the order is in ePASS: it ends at the next
//                    midnight, or as soon as its order shows up scheduled in
//                    the feed, or when someone releases it.
//   cap_settings     the policy (every number in the math)
//
// Booked work is NOT kept here. It is read from the 15-minute ePASS pull
// (epass_open_orders and its lines): Andrew, "We are going to set dates in
// ePASS based on Agility's capacity engine. The user finds space in agility
// and places their order in ePASS based on it. The next 15 minute feed puts
// it into place." Agility never writes a date to ePASS.
// ---------------------------------------------------------------------------

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS cap_people (
  code TEXT PRIMARY KEY,
  skillsets JSONB NOT NULL DEFAULT '[]'::jsonb,
  can_drive BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS cap_crews (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  members JSONB NOT NULL DEFAULT '[]'::jsonb,
  days JSONB NOT NULL DEFAULT '["mon","tue","wed","thu","fri"]'::jsonb,
  start_time TEXT NOT NULL DEFAULT '',
  end_time TEXT NOT NULL DEFAULT '',
  min_people INTEGER,
  sort INTEGER NOT NULL DEFAULT 0,
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS cap_crew_days (
  crew_id TEXT NOT NULL REFERENCES cap_crews(id) ON DELETE CASCADE,
  day DATE NOT NULL,
  off BOOLEAN NOT NULL DEFAULT FALSE,
  members JSONB NOT NULL DEFAULT '[]'::jsonb,
  start_time TEXT NOT NULL DEFAULT '',
  end_time TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (crew_id, day)
);
CREATE INDEX IF NOT EXISTS cap_crew_days_day_idx ON cap_crew_days (day);
-- The truck layer (12/2). A truck is its own thing, paired with a crew: vehicle_id is the crew's usual truck
-- (a fleet_vehicles id, '' = none); on one date, vehicle is '' (the usual one), 'none', or another truck's id.
ALTER TABLE cap_crews ADD COLUMN IF NOT EXISTS vehicle_id TEXT NOT NULL DEFAULT '';
ALTER TABLE cap_crew_days ADD COLUMN IF NOT EXISTS vehicle TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS cap_adjustments (
  id TEXT PRIMARY KEY,
  day DATE NOT NULL,
  scope TEXT NOT NULL,
  crew_id TEXT NOT NULL DEFAULT '',
  skillset_id TEXT NOT NULL DEFAULT '',
  minutes INTEGER NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT '',
  created_by_name TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  removed_at TIMESTAMPTZ,
  removed_by TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS cap_adjustments_day_idx ON cap_adjustments (day);
CREATE TABLE IF NOT EXISTS cap_blockers (
  id TEXT PRIMARY KEY,
  day DATE NOT NULL,
  minutes INTEGER NOT NULL,
  skillsets JSONB NOT NULL DEFAULT '[]'::jsonb,
  ticket TEXT NOT NULL DEFAULT '',
  label TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  forced BOOLEAN NOT NULL DEFAULT FALSE,
  force_reason TEXT NOT NULL DEFAULT '',
  snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by TEXT NOT NULL DEFAULT '',
  created_by_name TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  released_at TIMESTAMPTZ,
  released_by TEXT NOT NULL DEFAULT '',
  release_reason TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS cap_blockers_day_idx ON cap_blockers (day);
-- a hold also keeps truck space: the Points of what is going
ALTER TABLE cap_blockers ADD COLUMN IF NOT EXISTS points NUMERIC(7,1) NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS cap_blockers_ticket_idx ON cap_blockers (ticket) WHERE ticket <> '';
CREATE TABLE IF NOT EXISTS cap_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  policy JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- Things done once and never again (12/3): the name of the job, when it ran, and what it did.
CREATE TABLE IF NOT EXISTS cap_once (
  name TEXT PRIMARY KEY,
  done_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  detail JSONB NOT NULL DEFAULT '{}'::jsonb
);
`;

let ensurePromise = null;
async function getReadyPool() {
  const pool = await getPostgresPool();
  if (!pool) throw new Error("DATABASE_URL is not configured.");
  if (!ensurePromise) ensurePromise = pool.query(SCHEMA_SQL).catch((err) => { ensurePromise = null; throw err; });
  await ensurePromise;
  return pool;
}

export const CAPACITY_TIMEZONE = "America/Chicago";
const text = (v, max) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, max);
const codeOf = (v) => String(v || "").trim().toUpperCase().slice(0, 40);
const idList = (v, max = 40) => [...new Set((Array.isArray(v) ? v : []).map((x) => text(x, 60)).filter(Boolean))].slice(0, max);
const iso = (d) => d?.toISOString?.() || null;
const newId = (prefix) => `${prefix}_${crypto.randomBytes(6).toString("hex")}`;
const fail = (message, status = 400, extra = {}) => Object.assign(new Error(message), { status, ...extra });
const dayOrThrow = (v) => { const d = String(v || "").trim(); if (!isDay(d)) throw fail("Pick a date."); return d; };
const clock = (v, label) => { const s = String(v || "").trim(); if (!s) return ""; if (toMin(s) == null) throw fail(`${label} must be a time, like 08:30.`); return s; };

// ---- the policy --------------------------------------------------------------
export async function getCapacityPolicy() {
  const pool = await getReadyPool();
  const r = (await pool.query(`SELECT policy, updated_by, updated_at FROM cap_settings WHERE id = 1`)).rows[0];
  return { policy: normalizePolicy(r?.policy || {}), saved: Boolean(r), updatedBy: r?.updated_by || "", updatedAt: iso(r?.updated_at) };
}
// Saved strictly: a number out of range is an error with a sentence, not a silent default.
export async function saveCapacityPolicy(input, by = "") {
  const policy = normalizePolicy(input, { strict: true });
  const pool = await getReadyPool();
  await pool.query(`INSERT INTO cap_settings (id, policy, updated_by) VALUES (1, $1::jsonb, $2) ON CONFLICT (id) DO UPDATE SET policy = EXCLUDED.policy, updated_by = EXCLUDED.updated_by, updated_at = NOW()`, [JSON.stringify(policy), text(by, 160)]);
  return policy;
}
export async function resetCapacityPolicy() {
  const pool = await getReadyPool();
  await pool.query(`DELETE FROM cap_settings WHERE id = 1`);
  return normalizePolicy({});
}

// ---- people ------------------------------------------------------------------
const personShape = (r) => ({ code: r.code, skillsets: Array.isArray(r.skillsets) ? r.skillsets : [], canDrive: r.can_drive !== false, updatedBy: r.updated_by || "", updatedAt: iso(r.updated_at) });
export async function listCapacityPeople() {
  const pool = await getReadyPool();
  return (await pool.query(`SELECT * FROM cap_people ORDER BY code`)).rows.map(personShape);
}
// A one-time job: has it run?
export async function capacityOnceDone(name) {
  const pool = await getReadyPool();
  return (await pool.query(`SELECT 1 FROM cap_once WHERE name = $1`, [text(name, 80)])).rowCount > 0;
}
// Put these people on the list, once (Andrew 12/3: "one time thing I don't need to manually execute"). The job's
// name is claimed and the people are added in one transaction, so it cannot run twice and cannot half-run.
// Someone already on the list is left exactly as they are. Someone taken off the list later stays off: this
// never runs again. -> null when it had already run, else { added: [codes], already: [codes] }
export async function preloadCapacityPeople(name, codes = [], detail = {}) {
  const want = [...new Set(codes.map(codeOf).filter(Boolean))];
  const pool = await getReadyPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const claim = await client.query(`INSERT INTO cap_once (name) VALUES ($1) ON CONFLICT (name) DO NOTHING RETURNING name`, [text(name, 80)]);
    if (!claim.rowCount) { await client.query("ROLLBACK"); return null; }
    const added = want.length ? (await client.query(
      `INSERT INTO cap_people (code, skillsets, can_drive, updated_by) SELECT c, '[]'::jsonb, TRUE, $2 FROM unnest($1::text[]) AS c ON CONFLICT (code) DO NOTHING RETURNING code`, [want, "one-time preload"])).rows.map((r) => r.code) : [];
    const out = { added, already: want.filter((c) => !added.includes(c)) };
    await client.query(`UPDATE cap_once SET detail = $2::jsonb WHERE name = $1`, [text(name, 80), JSON.stringify({ ...detail, ...out })]);
    await client.query("COMMIT");
    return out;
  } catch (err) { await client.query("ROLLBACK").catch(() => {}); throw err; } finally { client.release(); }
}
export async function saveCapacityPerson({ code, skillsets, canDrive } = {}, by = "") {
  const c = codeOf(code);
  if (!c) throw fail("Choose a person.");
  const pool = await getReadyPool();
  const r = await pool.query(
    `INSERT INTO cap_people (code, skillsets, can_drive, updated_by) VALUES ($1, $2::jsonb, $3, $4)
     ON CONFLICT (code) DO UPDATE SET skillsets = EXCLUDED.skillsets, can_drive = EXCLUDED.can_drive, updated_by = EXCLUDED.updated_by, updated_at = NOW() RETURNING *`,
    [c, JSON.stringify(idList(skillsets)), canDrive !== false, text(by, 160)]);
  return personShape(r.rows[0]);
}
// Off the roster: also out of every standing crew (a crew cannot count someone who is not on it).
export async function removeCapacityPerson(code, by = "") {
  const c = codeOf(code);
  const pool = await getReadyPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const gone = await client.query(`DELETE FROM cap_people WHERE code = $1 RETURNING code`, [c]);
    const crews = await client.query(`UPDATE cap_crews SET members = members - $1, updated_by = $2, updated_at = NOW() WHERE members ? $1 RETURNING name`, [c, text(by, 160)]);
    await client.query("COMMIT");
    return { removed: gone.rowCount > 0, crews: crews.rows.map((x) => x.name) };
  } catch (err) { await client.query("ROLLBACK").catch(() => {}); throw err; } finally { client.release(); }
}

// ---- crews ---------------------------------------------------------------------
const crewShape = (r) => ({ id: r.id, name: r.name, members: Array.isArray(r.members) ? r.members : [], days: Array.isArray(r.days) ? r.days : [], start: r.start_time || "", end: r.end_time || "", minPeople: r.min_people == null ? null : Number(r.min_people), vehicleId: r.vehicle_id || "", sort: r.sort, updatedBy: r.updated_by || "", updatedAt: iso(r.updated_at) });
export async function listCrews() {
  const pool = await getReadyPool();
  return (await pool.query(`SELECT * FROM cap_crews ORDER BY sort, lower(name)`)).rows.map(crewShape);
}
// vehicleId: undefined leaves the crew's truck as it is; "" takes it away. A truck is one crew's: giving it to
// this crew takes it from the crew that had it (the names come back as tookFrom).
export async function saveCrew({ id = "", name, members, days, start, end, minPeople, vehicleId } = {}, by = "") {
  const clean = text(name, 60);
  if (!clean) throw fail("Give the crew a name.");
  const who = idList(members, 12).map(codeOf);
  const on = idList(days, 7).map((d) => d.toLowerCase()).filter((d) => WEEK.includes(d));
  const s = clock(start, "Start"), e = clock(end, "End");
  if (s && e && toMin(e) <= toMin(s)) throw fail("The crew's end has to be after its start.");
  const need = minPeople == null || minPeople === "" ? null : Math.round(Number(minPeople));
  if (need != null && !(need >= 1 && need <= 6)) throw fail("The fewest people a crew can run with is between 1 and 6.");
  const pool = await getReadyPool();
  const taken = await pool.query(`SELECT 1 FROM cap_crews WHERE lower(name) = lower($1) AND id <> $2`, [clean, id || ""]);
  if (taken.rows.length) throw fail(`There is already a crew called ${clean}.`);
  if (who.length) {
    const known = new Set((await pool.query(`SELECT code FROM cap_people WHERE code = ANY($1::text[])`, [who])).rows.map((x) => x.code));
    const missing = who.filter((c) => !known.has(c));
    if (missing.length) throw fail(`${missing.join(", ")} ${missing.length === 1 ? "is" : "are"} not on the People list yet. Add them there first.`);
  }
  const args = [clean, JSON.stringify(who), JSON.stringify(WEEK.filter((d) => on.includes(d))), s, e, need, text(by, 160)];
  let row;
  if (id) {
    const r = await pool.query(`UPDATE cap_crews SET name = $2, members = $3::jsonb, days = $4::jsonb, start_time = $5, end_time = $6, min_people = $7, updated_by = $8, updated_at = NOW() WHERE id = $1 RETURNING *`, [id, ...args]);
    if (!r.rows.length) throw fail("That crew is no longer there.");
    row = r.rows[0];
  } else {
    const next = (await pool.query(`SELECT COALESCE(MAX(sort), 0) + 1 AS n FROM cap_crews`)).rows[0].n;
    row = (await pool.query(`INSERT INTO cap_crews (id, name, members, days, start_time, end_time, min_people, updated_by, sort) VALUES ($1, $2, $3::jsonb, $4::jsonb, $5, $6, $7, $8, $9) RETURNING *`, [newId("crew"), ...args, next])).rows[0];
  }
  if (vehicleId === undefined) return crewShape(row);
  const paired = await setCrewTruck(row.id, vehicleId, by);
  return { ...paired.crew, tookFrom: paired.tookFrom };
}
// Pair a truck with a crew, from either side: the crew's usual truck is this one ("" = none).
export async function setCrewTruck(crewId, vehicleId, by = "") {
  const v = text(vehicleId, 60), pool = await getReadyPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const tookFrom = v ? (await client.query(`UPDATE cap_crews SET vehicle_id = '', updated_by = $3, updated_at = NOW() WHERE vehicle_id = $1 AND id <> $2 RETURNING name`, [v, String(crewId || ""), text(by, 160)])).rows.map((x) => x.name) : [];
    const r = await client.query(`UPDATE cap_crews SET vehicle_id = $2, updated_by = $3, updated_at = NOW() WHERE id = $1 RETURNING *`, [String(crewId || ""), v, text(by, 160)]);
    if (!r.rows.length) throw fail("That crew is no longer there.");
    await client.query("COMMIT");
    return { crew: crewShape(r.rows[0]), tookFrom };
  } catch (err) { await client.query("ROLLBACK").catch(() => {}); throw err; } finally { client.release(); }
}
// A truck's size, set from Capacity. It is the vehicle's Capacity points in Fleet Management: one number, shown
// and editable in both places. Written here on its own so that setting a size never depends on the rest of what
// Fleet reads back about a vehicle (its services, renewals and receipts).
export async function setTruckPoints(vehicleId, points) {
  const p = Math.round(Number(points) * 2) / 2;
  if (!Number.isFinite(p) || p < 0 || p > 150) throw fail("A truck's size is between 0 and 150 points (a 53-foot trailer is 100).");
  const pool = await getReadyPool();
  // Saving a truck's size here is somebody saying what it is: it stops being the researched list's estimate, even when
  // the number is the same. (The columns are Fleet Management's; they are there once its tables have been read.)
  let r;
  try { r = await pool.query(`UPDATE fleet_vehicles SET capacity_points = $2, capacity_source = '', capacity_basis = '', capacity_estimate = CASE WHEN capacity_estimate = '' THEN 'by hand' ELSE capacity_estimate END, updated_at = NOW() WHERE id = $1 AND active RETURNING id, capacity_points`, [text(vehicleId, 60), p]); }
  catch (err) { if (err.code !== "42703") throw err; r = await pool.query(`UPDATE fleet_vehicles SET capacity_points = $2, updated_at = NOW() WHERE id = $1 AND active RETURNING id, capacity_points`, [text(vehicleId, 60), p]); }
  if (!r.rows.length) throw fail("That truck is not in Fleet Management.");
  return { id: r.rows[0].id, points: Number(r.rows[0].capacity_points) };
}
// Take a truck off whichever crew has it.
export async function unpairTruck(vehicleId, by = "") {
  const pool = await getReadyPool();
  return (await pool.query(`UPDATE cap_crews SET vehicle_id = '', updated_by = $2, updated_at = NOW() WHERE vehicle_id = $1 RETURNING name`, [text(vehicleId, 60), text(by, 160)])).rows.map((x) => x.name);
}
export async function orderCrews(ids = [], by = "") {
  const pool = await getReadyPool();
  const list = idList(ids, 60);
  for (let i = 0; i < list.length; i++) await pool.query(`UPDATE cap_crews SET sort = $2, updated_by = $3, updated_at = NOW() WHERE id = $1`, [list[i], i + 1, text(by, 160)]);
  return listCrews();
}
// Removing a crew takes its day changes with it (the table cascades) and
// ends the adjustments that were on it.
export async function removeCrew(id, by = "") {
  const pool = await getReadyPool();
  const r = await pool.query(`DELETE FROM cap_crews WHERE id = $1 RETURNING *`, [String(id || "")]);
  if (!r.rows.length) return null;
  await pool.query(`UPDATE cap_adjustments SET removed_at = NOW(), removed_by = $2 WHERE crew_id = $1 AND removed_at IS NULL`, [String(id), text(by, 160)]);
  return crewShape(r.rows[0]);
}

// One crew on one date, when that day differs from the standing crew.
const crewDayShape = (r) => ({ crewId: r.crew_id, day: r.day, off: r.off === true, members: Array.isArray(r.members) ? r.members : [], start: r.start_time || "", end: r.end_time || "", note: r.note || "", vehicle: r.vehicle || "", updatedBy: r.updated_by || "", updatedAt: iso(r.updated_at) });
const DAY_COLS = `crew_id, to_char(day, 'YYYY-MM-DD') AS day, off, members, start_time, end_time, note, vehicle, updated_by, updated_at`;
// Does the row change the crew itself (people, hours, not running)? A row that only swaps the truck does not.
export const changesCrew = (o) => Boolean(o && (o.off || o.members.length || o.start || o.end || o.note));
export async function listCrewDays(from, to) {
  const pool = await getReadyPool();
  return (await pool.query(`SELECT ${DAY_COLS} FROM cap_crew_days WHERE day BETWEEN $1::date AND $2::date ORDER BY day`, [dayOrThrow(from), dayOrThrow(to)])).rows.map(crewDayShape);
}
// vehicle: undefined leaves the day's truck as it is; "" = the crew's usual truck; "none"; or another truck's id.
export async function setCrewDay({ crewId, day, off, members, start, end, note, vehicle } = {}, by = "") {
  const d = dayOrThrow(day);
  const who = idList(members, 12).map(codeOf);
  const s = clock(start, "Start"), e = clock(end, "End");
  if (s && e && toMin(e) <= toMin(s)) throw fail("The end has to be after the start.");
  const pool = await getReadyPool();
  if (!(await pool.query(`SELECT 1 FROM cap_crews WHERE id = $1`, [String(crewId || "")])).rows.length) throw fail("That crew is no longer there.");
  if (who.length) {
    const known = new Set((await pool.query(`SELECT code FROM cap_people WHERE code = ANY($1::text[])`, [who])).rows.map((x) => x.code));
    const missing = who.filter((c) => !known.has(c));
    if (missing.length) throw fail(`${missing.join(", ")} ${missing.length === 1 ? "is" : "are"} not on the People list yet. Add them there first.`);
  }
  const r = await pool.query(
    `INSERT INTO cap_crew_days (crew_id, day, off, members, start_time, end_time, note, updated_by) VALUES ($1, $2::date, $3, $4::jsonb, $5, $6, $7, $8)
     ON CONFLICT (crew_id, day) DO UPDATE SET off = EXCLUDED.off, members = EXCLUDED.members, start_time = EXCLUDED.start_time, end_time = EXCLUDED.end_time, note = EXCLUDED.note, updated_by = EXCLUDED.updated_by, updated_at = NOW()
     RETURNING ${DAY_COLS}`,
    [String(crewId), d, off === true, JSON.stringify(off === true ? [] : who), off === true ? "" : s, off === true ? "" : e, text(note, 200), text(by, 160)]);
  return vehicle === undefined ? crewDayShape(r.rows[0]) : setCrewDayTruck({ crewId, day: d, vehicle }, by);
}
// The truck a crew has on one date, from either side. A truck goes with one crew a day: putting it with this
// crew takes it off any other crew's day. A row left with nothing in it is removed.
export async function setCrewDayTruck({ crewId, day, vehicle } = {}, by = "") {
  const d = dayOrThrow(day), v = text(vehicle, 60), id = String(crewId || "");
  const pool = await getReadyPool();
  if (!(await pool.query(`SELECT 1 FROM cap_crews WHERE id = $1`, [id])).rows.length) throw fail("That crew is no longer there.");
  if (v && v !== "none") await pool.query(`UPDATE cap_crew_days SET vehicle = '', updated_by = $4, updated_at = NOW() WHERE day = $1::date AND vehicle = $2 AND crew_id <> $3`, [d, v, id, text(by, 160)]);
  const r = await pool.query(
    `INSERT INTO cap_crew_days (crew_id, day, vehicle, updated_by) VALUES ($1, $2::date, $3, $4)
     ON CONFLICT (crew_id, day) DO UPDATE SET vehicle = EXCLUDED.vehicle, updated_by = EXCLUDED.updated_by, updated_at = NOW() RETURNING ${DAY_COLS}`, [id, d, v, text(by, 160)]);
  await pool.query(`DELETE FROM cap_crew_days WHERE day = $1::date AND NOT off AND members = '[]'::jsonb AND start_time = '' AND end_time = '' AND note = '' AND vehicle = ''`, [d]);
  return crewDayShape(r.rows[0]);
}
// Day rows left saying nothing (the usual people, the usual hours, the usual truck) are removed.
export async function tidyCrewDays(day) {
  const pool = await getReadyPool();
  return (await pool.query(`DELETE FROM cap_crew_days WHERE day = $1::date AND NOT off AND members = '[]'::jsonb AND start_time = '' AND end_time = '' AND note = '' AND vehicle = ''`, [dayOrThrow(day)])).rowCount;
}
export async function clearCrewDay(crewId, day) {
  const pool = await getReadyPool();
  const r = await pool.query(`DELETE FROM cap_crew_days WHERE crew_id = $1 AND day = $2::date RETURNING ${DAY_COLS}`, [String(crewId || ""), dayOrThrow(day)]);
  return r.rows[0] ? crewDayShape(r.rows[0]) : null;
}

// ---- adjustments ---------------------------------------------------------------
export const ADJUSTMENT_SCOPES = ["crew", "skillset", "day"];
const ADJ_COLS = `id, to_char(day, 'YYYY-MM-DD') AS day, scope, crew_id, skillset_id, minutes, reason, created_by, created_by_name, created_at, removed_at, removed_by`;
const adjShape = (r) => ({ id: r.id, day: r.day, scope: r.scope, crewId: r.crew_id || "", skillsetId: r.skillset_id || "", minutes: Number(r.minutes), reason: r.reason || "", by: r.created_by_name || r.created_by || "", at: iso(r.created_at), removedAt: iso(r.removed_at), removedBy: r.removed_by || "" });
export async function listAdjustments(from, to) {
  const pool = await getReadyPool();
  return (await pool.query(`SELECT ${ADJ_COLS} FROM cap_adjustments WHERE removed_at IS NULL AND day BETWEEN $1::date AND $2::date ORDER BY day, created_at`, [dayOrThrow(from), dayOrThrow(to)])).rows.map(adjShape);
}
export async function addAdjustment({ day, scope, crewId = "", skillsetId = "", minutes, reason } = {}, { by = "", byName = "" } = {}) {
  const d = dayOrThrow(day);
  if (!ADJUSTMENT_SCOPES.includes(scope)) throw fail("Choose what the adjustment is on.");
  const m = Math.round(Number(minutes));
  if (!Number.isFinite(m) || m === 0 || Math.abs(m) > 1440) throw fail("Enter the minutes to add or take away (up to a day's worth).");
  const why = text(reason, 200);
  if (why.length < 3) throw fail("Say why, so the next person knows.");
  if (scope === "crew" && !crewId) throw fail("Choose the crew.");
  if (scope === "skillset" && !skillsetId) throw fail("Choose the skillset.");
  const pool = await getReadyPool();
  const r = await pool.query(`INSERT INTO cap_adjustments (id, day, scope, crew_id, skillset_id, minutes, reason, created_by, created_by_name) VALUES ($1, $2::date, $3, $4, $5, $6, $7, $8, $9) RETURNING ${ADJ_COLS}`,
    [newId("adj"), d, scope, scope === "crew" ? String(crewId) : "", scope === "skillset" ? String(skillsetId) : "", m, why, text(by, 160), text(byName, 120)]);
  return adjShape(r.rows[0]);
}
export async function removeAdjustment(id, by = "") {
  const pool = await getReadyPool();
  const r = await pool.query(`UPDATE cap_adjustments SET removed_at = NOW(), removed_by = $2 WHERE id = $1 AND removed_at IS NULL RETURNING ${ADJ_COLS}`, [String(id || ""), text(by, 160)]);
  return r.rows[0] ? adjShape(r.rows[0]) : null;
}

// ---- holds -------------------------------------------------------------------
const HOLD_COLS = `id, to_char(day, 'YYYY-MM-DD') AS day, minutes, points, skillsets, ticket, label, note, forced, force_reason, snapshot, created_by, created_by_name, created_at, expires_at, released_at, released_by, release_reason, (released_at IS NULL AND expires_at > NOW()) AS standing`;
const holdShape = (r) => ({
  id: r.id, day: r.day, minutes: Number(r.minutes), points: Number(r.points) || 0, skillsets: Array.isArray(r.skillsets) ? r.skillsets : [], ticket: r.ticket || "", label: r.label || "", note: r.note || "",
  forced: r.forced === true, forceReason: r.force_reason || "", snapshot: r.snapshot || {}, by: r.created_by_name || r.created_by || "", byEmail: r.created_by || "", at: iso(r.created_at), expiresAt: iso(r.expires_at),
  releasedAt: iso(r.released_at), releasedBy: r.released_by || "", releaseReason: r.release_reason || "",
  state: r.standing ? "standing" : r.released_at ? "released" : "ended"
});
// Holds still standing between two dates.
export async function listHolds(from, to, client = null) {
  const db = client || await getReadyPool();
  return (await db.query(`SELECT ${HOLD_COLS} FROM cap_blockers WHERE released_at IS NULL AND expires_at > NOW() AND day BETWEEN $1::date AND $2::date ORDER BY day, created_at`, [dayOrThrow(from), dayOrThrow(to)])).rows.map(holdShape);
}
// Every hold placed for a date, standing or not (the day's own record).
export async function listHoldHistory(day) {
  const pool = await getReadyPool();
  return (await pool.query(`SELECT ${HOLD_COLS} FROM cap_blockers WHERE day = $1::date ORDER BY created_at DESC LIMIT 60`, [dayOrThrow(day)])).rows.map(holdShape);
}
export async function getHold(id) {
  const pool = await getReadyPool();
  const r = await pool.query(`SELECT ${HOLD_COLS} FROM cap_blockers WHERE id = $1`, [String(id || "")]);
  return r.rows[0] ? holdShape(r.rows[0]) : null;
}
// Place a hold. Two people holding the last room on a day at the same moment
// are taken one at a time: the date is locked, the standing holds are read
// under the lock and handed to check(), which answers whether it still fits.
//   check(standingHolds) -> { ok, message, snapshot }
// A hold that does not fit is refused unless it is forced (Dispatch, with a reason).
// It ends at the next midnight, Central time.
export async function placeHold({ day, minutes, points = 0, skillsets, ticket = "", label = "", note = "", forced = false, forceReason = "" } = {}, { by = "", byName = "", check = null } = {}) {
  const d = dayOrThrow(day);
  const m = Math.round(Number(minutes));
  if (!Number.isFinite(m) || m < 5 || m > 1440) throw fail("A hold is between 5 minutes and a day.");
  const pts = points === "" || points == null ? 0 : Math.round(Number(points) * 10) / 10;
  if (!Number.isFinite(pts) || pts < 0 || pts > 300) throw fail("Points are between 0 and 300.");
  const tk = codeOf(ticket), why = text(forceReason, 200);
  if (forced && why.length < 3) throw fail("Say why this is going on a day it does not fit.");
  const pool = await getReadyPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, ["capacity-day:" + d]);
    if (tk) {
      await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, ["capacity-ticket:" + tk]);
      const dup = (await client.query(`SELECT ${HOLD_COLS} FROM cap_blockers WHERE ticket = $1 AND released_at IS NULL AND expires_at > NOW() LIMIT 1`, [tk])).rows[0];
      if (dup) throw fail(`${tk} already has a hold on ${dup.day}${dup.created_by_name ? `, placed by ${dup.created_by_name}` : ""}. Release that one first.`, 409);
    }
    const standing = await listHolds(d, d, client);
    const verdict = check ? await check(standing) : { ok: true };
    if (!verdict.ok && !forced) throw fail(verdict.message || "That does not fit on this day.", 409, { fit: verdict.snapshot || null });
    const r = await client.query(
      `INSERT INTO cap_blockers (id, day, minutes, skillsets, ticket, label, note, forced, force_reason, snapshot, created_by, created_by_name, expires_at, points)
       VALUES ($1, $2::date, $3, $4::jsonb, $5, $6, $7, $8, $9, $10::jsonb, $11, $12, ((NOW() AT TIME ZONE '${CAPACITY_TIMEZONE}')::date + 1)::timestamp AT TIME ZONE '${CAPACITY_TIMEZONE}', $13)
       RETURNING ${HOLD_COLS}`,
      [newId("hold"), d, m, JSON.stringify(idList(skillsets)), tk, text(label, 120), text(note, 300), Boolean(forced && !verdict.ok), forced && !verdict.ok ? why : "", JSON.stringify(verdict.snapshot || {}), text(by, 160), text(byName, 120), pts]);
    await client.query("COMMIT");
    return holdShape(r.rows[0]);
  } catch (err) { await client.query("ROLLBACK").catch(() => {}); throw err; } finally { client.release(); }
}
export async function releaseHold(id, { by = "", reason = "" } = {}) {
  const pool = await getReadyPool();
  const r = await pool.query(`UPDATE cap_blockers SET released_at = NOW(), released_by = $2, release_reason = $3 WHERE id = $1 AND released_at IS NULL AND expires_at > NOW() RETURNING ${HOLD_COLS}`, [String(id || ""), text(by, 160), text(reason, 200) || "released by hand"]);
  return r.rows[0] ? holdShape(r.rows[0]) : null;
}
// The order number, added to a hold after the order is written, so the hold
// lets go by itself when the order shows up scheduled.
export async function setHoldTicket(id, ticket) {
  const tk = codeOf(ticket);
  if (!tk) throw fail("Enter the ePASS order number.");
  const pool = await getReadyPool();
  const dup = await pool.query(`SELECT 1 FROM cap_blockers WHERE ticket = $1 AND id <> $2 AND released_at IS NULL AND expires_at > NOW()`, [tk, String(id || "")]);
  if (dup.rows.length) throw fail(`${tk} already has another hold.`, 409);
  const r = await pool.query(`UPDATE cap_blockers SET ticket = $2 WHERE id = $1 AND released_at IS NULL AND expires_at > NOW() RETURNING ${HOLD_COLS}`, [String(id || ""), tk]);
  if (!r.rows.length) throw fail("That hold has already ended.", 409);
  return holdShape(r.rows[0]);
}
// A hold's order holds time in ePASS now (dated, and D4 or D2R): the order itself
// takes the room, so the hold lets go. scheduled: Map ticket -> date
export async function releaseHoldsNowScheduled(scheduled) {
  if (!scheduled || !scheduled.size) return [];
  const pool = await getReadyPool();
  const open = (await pool.query(`SELECT id, ticket FROM cap_blockers WHERE ticket <> '' AND released_at IS NULL AND expires_at > NOW()`)).rows.filter((x) => scheduled.has(x.ticket));
  const out = [];
  for (const h of open) {
    const r = await pool.query(`UPDATE cap_blockers SET released_at = NOW(), released_by = 'ePASS feed', release_reason = $2 WHERE id = $1 AND released_at IS NULL RETURNING ${HOLD_COLS}`, [h.id, `the order is scheduled in ePASS for ${scheduled.get(h.ticket)}`]);
    if (r.rows[0]) out.push(holdShape(r.rows[0]));
  }
  return out;
}

// Holds on these orders are let go: the route board has a plan for them now, which counts them on its own day.
export async function releaseHoldsForTickets(tickets = [], by = "", reason = "") {
  const list = [...new Set(tickets.map(codeOf).filter(Boolean))];
  if (!list.length) return [];
  const pool = await getReadyPool();
  const r = await pool.query(`UPDATE cap_blockers SET released_at = NOW(), released_by = $2, release_reason = $3 WHERE ticket = ANY($1::text[]) AND released_at IS NULL AND expires_at > NOW() RETURNING ${HOLD_COLS}`, [list, text(by, 120), text(reason, 200)]);
  return r.rows.map(holdShape);
}

// ---- booked work, read from the 15-minute ePASS pull ------------------------------
// Only the columns the engine uses are read out of each row, whatever their
// letter case (ePASS's column case varies between tables and versions).
const ORDER_KEYS = ["scheduledate", "soldtoaddress1", "soldtoaddress2", "soldtocity", "soldtozipcode", "soldtolatitude", "soldtolongitude", "soldtofirstname", "soldtolastname", "salesperson1code", "dispatchrequestedroutecode", "dispatchunits", "dispatchtimeam", "dispatchtime"];
const LINE_KEYS = ["qtyordered", "qtyreserved", "pocode", "model_productcode", "productcode", "description", "model_description", "modeldesc"];
const MISC_KEYS = ["misccode", "miscdesc", "qty", "sellingprice"];
const some = (keys) => `(SELECT jsonb_object_agg(lower(e.k), e.v) FROM jsonb_each_text(raw) AS e(k, v) WHERE lower(e.k) = ANY(${keys}))`;
// A date before 2000 is a database's way of saying "none" (1899-12-30, 1900-01-01), not a schedule date.
const scheduleDay = (v) => { const d = isoDay(v); return d >= "2000-01-01" ? d : ""; };
const orderFrom = (r) => {
  const f = r.f || {};
  return { code: String(r.code || "").trim().toUpperCase(), type: String(r.inv_type || "").trim().toUpperCase(), jobStatus: String(r.job_status || "").trim().toUpperCase(), scheduleDate: scheduleDay(f.scheduledate),
    customer: [f.soldtolastname, f.soldtofirstname].map((x) => String(x || "").trim()).filter(Boolean).join(", ") || String(r.sold_to_name || "").trim(), salesperson: String(f.salesperson1code || r.salesperson || "").trim(),
    address1: String(f.soldtoaddress1 || "").trim(), address2: String(f.soldtoaddress2 || "").trim(), city: String(f.soldtocity || "").trim(), zip: String(f.soldtozipcode || "").trim().slice(0, 5),
    lat: Number(f.soldtolatitude), lng: Number(f.soldtolongitude), route: String(f.dispatchrequestedroutecode || "").trim(),
    // the route board's: the morning or afternoon window, when the dispatch time says one
    window: String(f.dispatchtimeam || f.dispatchtime || "").trim(),
    // ePASS's own figure for the invoice. Not used in the math: Settings shows it beside the points worked out here, as a check.
    units: Number(f.dispatchunits) > 0 ? Number(f.dispatchunits) : 0 };
};
const lineFrom = (r) => { const f = r.f || {}; return { model: String(r.model_code || "").trim(), productCode: String(f.model_productcode || f.productcode || "").trim().toUpperCase(), description: String(f.description || f.model_description || f.modeldesc || "").trim(), qty: f.qtyordered == null || f.qtyordered === "" ? 1 : Number(f.qtyordered),
  // ePASS's own count of the units on this line that have a serial reserved, and the purchase order the line was put on
  reserved: Number(f.qtyreserved) > 0 ? Number(f.qtyreserved) : 0, po: String(f.pocode || "").trim().toUpperCase() }; };
const miscFrom = (r) => { const f = r.f || {}; return { code: String(f.misccode || "").trim().toUpperCase(), description: String(f.miscdesc || "").trim(), qty: f.qty == null || f.qty === "" ? 1 : Number(f.qty), amount: f.sellingprice == null || f.sellingprice === "" ? 1 : Number(f.sellingprice) }; };
const group = (rows, shape) => { const m = new Map(); for (const r of rows) { const k = String(r.invoice_code || "").trim().toUpperCase(); if (!m.has(k)) m.set(k, []); m.get(k).push(shape(r)); } return m; };
async function linesFor(pool, codes) {
  if (!codes.length) return { linesByInvoice: new Map(), miscByInvoice: new Map() };
  const [lines, misc] = await Promise.all([
    pool.query(`SELECT invoice_code, model_code, ${some("$2::text[]")} AS f FROM epass_open_order_lines WHERE upper(invoice_code) = ANY($1::text[]) ORDER BY id`, [codes, LINE_KEYS]),
    pool.query(`SELECT invoice_code, ${some("$2::text[]")} AS f FROM epass_open_order_misc WHERE upper(invoice_code) = ANY($1::text[]) ORDER BY id`, [codes, MISC_KEYS])
  ]);
  return { linesByInvoice: group(lines.rows, lineFrom), miscByInvoice: group(misc.rows, miscFrom) };
}
export async function capacityFeedStamp() {
  const pool = await getReadyPool();
  const r = (await pool.query(`SELECT pulled_at, received_at FROM epass_open_orders_meta WHERE id = 1`).catch(() => ({ rows: [] }))).rows[0];
  return { receivedAt: iso(r?.received_at), pulledAt: String(r?.pulled_at || "") };
}
// Every open order of these invoice types that carries a schedule date, with its lines; and the ones the route
// board has placed (also), dated or not.
// -> { orders, linesByInvoice, miscByInvoice, open: how many open orders of those types there are,
//      all: Map code -> { scheduleDate, jobStatus } for every open order of those types }
export async function readScheduledOrders(departments = [], also = []) {
  const pool = await getReadyPool();
  const types = departments.map((d) => String(d).toUpperCase());
  const want = new Set(also.map(codeOf));
  const r = await pool.query(`SELECT code, inv_type, job_status, sold_to_name, salesperson, ${some("$2::text[]")} AS f FROM epass_open_orders WHERE upper(inv_type) = ANY($1::text[])`, [types, ORDER_KEYS]).catch(() => ({ rows: [] }));
  const every = r.rows.map(orderFrom).filter((o) => o.code);
  const orders = every.filter((o) => o.scheduleDate || want.has(o.code));
  return { orders, open: r.rows.length, all: new Map(every.map((o) => [o.code, { scheduleDate: o.scheduleDate, jobStatus: o.jobStatus }])), ...(await linesFor(pool, orders.map((o) => o.code))) };
}
// What the pull says is reserved to each of these orders, and what is still to come for it (the route board's
// D4 check and the D2R watch). All three are in the 15-minute pull already:
//   serials   serial numbers on the invoice (InvoiceSerial), not returned
//   onHand    units in stock promised to the invoice (the Serial master's invoice / ordered-for invoice)
//   pos       purchase-order lines not received yet that are tied to the invoice, or to a PO named on one of its lines
// -> Map code -> { serials: Map MODEL -> n, onHand: Map MODEL -> n, pos: [{ po, model, eta, open }] }
export async function readProductState(codes = [], poByInvoice = new Map()) {
  const list = [...new Set(codes.map(codeOf).filter(Boolean))];
  const out = new Map(list.map((c) => [c, { serials: new Map(), onHand: new Map(), pos: [] }]));
  if (!list.length) return out;
  const pool = await getReadyPool();
  const up = (v) => String(v || "").trim().toUpperCase();
  const bump = (m, k) => m.set(k, (m.get(k) || 0) + 1);
  const pos = [...new Set([...poByInvoice.values()].flat().map(up).filter(Boolean))];
  const [serials, onHand, lines] = await Promise.all([
    pool.query(`SELECT upper(invoice_code) AS code, upper(model_code) AS model, upper(serial_code) AS serial, ${some("$2::text[]")} AS f FROM epass_open_order_serials WHERE upper(invoice_code) = ANY($1::text[]) AND btrim(serial_code) <> ''`, [list, ["returned"]]).catch(() => ({ rows: [] })),
    pool.query(`SELECT upper(ordered_for) AS code, upper(model_code) AS model, upper(serial_code) AS serial FROM epass_on_hand_serials WHERE upper(ordered_for) = ANY($1::text[])`, [list]).catch(() => ({ rows: [] })),
    pool.query(`SELECT upper(back_order_invoice) AS code, upper(po_code) AS po, upper(model_code) AS model, eta, ${some("$3::text[]")} AS f FROM epass_open_po_lines WHERE upper(back_order_invoice) = ANY($1::text[]) OR upper(po_code) = ANY($2::text[])`, [list, pos, ["qtyordered", "qtyreceived"]]).catch(() => ({ rows: [] }))
  ]);
  const seen = new Set();
  for (const r of serials.rows) {
    if (/^(1|true|t|y|yes)$/i.test(String(r.f?.returned ?? "").trim())) continue;
    const k = `${r.code}|${r.model}|${r.serial}`; if (seen.has(k)) continue; seen.add(k);
    bump(out.get(r.code).serials, r.model);
  }
  for (const r of onHand.rows) bump(out.get(r.code).onHand, r.model);
  const eta = (v) => { const d = isoDay(v); return d >= "2000-01-01" ? d : ""; };
  for (const [code, o] of out) {
    const named = new Set((poByInvoice.get(code) || []).map(up));
    const mine = lines.rows.filter((r) => r.code === code || named.has(r.po));
    const dedupe = new Set();
    for (const r of mine) {
      const k = `${r.po}|${r.model}|${r.eta}`; if (dedupe.has(k)) continue; dedupe.add(k);
      const ordered = Number(r.f?.qtyordered), received = Number(r.f?.qtyreceived);
      o.pos.push({ po: r.po, model: r.model, eta: eta(r.eta), open: Number.isFinite(ordered) ? Math.max(0, ordered - (Number.isFinite(received) ? received : 0)) : 0 });
    }
  }
  return out;
}
// Open orders found by their number or the customer's name, for bringing one onto the route board.
export async function searchOpenOrders(q, departments = [], limit = 12) {
  const pool = await getReadyPool();
  const term = String(q || "").trim().slice(0, 60);
  if (term.length < 2) return [];
  const types = departments.map((d) => String(d).toUpperCase());
  const like = `%${term.replace(/[\\%_]/g, (c) => "\\" + c)}%`;
  const r = await pool.query(
    `SELECT code, inv_type, job_status, sold_to_name, salesperson, ${some("$2::text[]")} AS f FROM epass_open_orders
     WHERE upper(inv_type) = ANY($1::text[]) AND (code ILIKE $3 OR sold_to_name ILIKE $3) ORDER BY (upper(code) = upper($4)) DESC, code LIMIT $5`, [types, ORDER_KEYS, like, term, Math.max(1, Math.min(30, limit))]).catch(() => ({ rows: [] }));
  const orders = r.rows.map(orderFrom).filter((o) => o.code);
  const { linesByInvoice, miscByInvoice } = await linesFor(pool, orders.map((o) => o.code));
  return orders.map((order) => ({ order, lines: linesByInvoice.get(order.code) || [], misc: miscByInvoice.get(order.code) || [] }));
}
// One open order by its number, scheduled or not, of any type (Find a date).
export async function readOpenOrder(code) {
  const pool = await getReadyPool();
  const c = codeOf(code);
  if (!c) return null;
  const r = await pool.query(`SELECT code, inv_type, job_status, sold_to_name, salesperson, ${some("$2::text[]")} AS f FROM epass_open_orders WHERE upper(code) = $1`, [c, ORDER_KEYS]).catch(() => ({ rows: [] }));
  if (!r.rows.length) return null;
  const order = orderFrom(r.rows[0]);
  const { linesByInvoice, miscByInvoice } = await linesFor(pool, [order.code]);
  return { order, lines: linesByInvoice.get(order.code) || [], misc: miscByInvoice.get(order.code) || [] };
}

// The ePASS service-code master: what each misc charge is called, its minutes
// and ePASS's own figure for it, which the calibration curve reads ("units"
// here; in ePASS the column may be called Points, which is not the Points of
// a box). The column is found by name unless the policy names one; which
// column was used comes back so Settings can say so.
const UNITS_COLUMNS = ["Points", "DispatchUnits", "DispatchPoints"];
export async function readServiceCodes(unitsColumn = "") {
  const pool = await getReadyPool();
  const r = await pool.query(`SELECT code, description, list, raw FROM epass_misc_charges ORDER BY code`).catch(() => ({ rows: [] }));
  const columns = new Map();
  for (const row of r.rows) for (const k of Object.keys(row.raw || {})) if (!columns.has(k.toLowerCase())) columns.set(k.toLowerCase(), k);
  const wanted = String(unitsColumn || "").trim().toLowerCase();
  const used = wanted ? columns.get(wanted) || "" : UNITS_COLUMNS.map((c) => columns.get(c.toLowerCase())).find(Boolean) || "";
  const get = (raw, ...names) => { for (const n of names) { const k = columns.get(String(n).toLowerCase()); if (k && raw[k] != null && raw[k] !== "") return raw[k]; } return ""; };
  const truthy = (v) => /^(1|true|t|y|yes)$/i.test(String(v ?? "").trim());
  const codes = r.rows.map((row) => {
    const raw = row.raw || {};
    const pts = used ? Number(raw[used]) : 0;
    return { code: String(row.code || "").trim().toUpperCase(), description: String(row.description || get(raw, "Description") || "").trim(), list: row.list == null ? null : Number(row.list),
      type: String(get(raw, "MiscTypeCode") || ""), typeName: String(get(raw, "MiscType_Description") || ""), minutes: Number(get(raw, "Time", "TimeInMinutes", "Minutes")) || 0,
      units: Number.isFinite(pts) && pts > 0 ? pts : 0, obsolete: truthy(get(raw, "Obsolete")) };
  }).filter((c) => c.code);
  return { codes, unitsColumn: used, unitsColumnAsked: wanted && !used ? String(unitsColumn).trim() : "", columns: [...columns.values()].sort((a, b) => a.localeCompare(b)), withUnits: codes.filter((c) => c.units > 0).length };
}
