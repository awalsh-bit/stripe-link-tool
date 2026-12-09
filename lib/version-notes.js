import { getPostgresPool } from "./data-postgres.js";

// ---------------------------------------------------------------------------
// Version notes (Andrew 12/7): "auto-versioning where major features have a
// basic 26.12.001 style code for year and month they went live and then a
// number for the feature, bug-fix, etc. Users should get a notification of
// all version numbers as a one time alert if they have access to the page
// that changed."
//
// The notes themselves are written in lib/version-notes-list.js. This file
// gives each one its number and remembers who has seen what.
//   - A note is numbered the first time a server starts with it: the year and
//     month of that moment in the shop's time zone, then the next number for
//     that month, in the order the notes are listed. The number is stored and
//     never changes or gets reused, whatever happens to the list afterwards.
//   - "Seen" is one row per person per note.
// ---------------------------------------------------------------------------

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS version_notes (
  note_id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  period TEXT NOT NULL,
  seq INT NOT NULL,
  live_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (period, seq)
);
CREATE TABLE IF NOT EXISTS version_note_seen (
  user_id TEXT NOT NULL,
  note_id TEXT NOT NULL,
  seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, note_id)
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

export const VERSION_NOTE_KINDS = { new: "New", improved: "Improved", fixed: "Fixed" };
// A note is brought to someone's attention for this long after it goes live. After that it is only in the full list,
// so a person given a page months later is not handed its whole history.
export const VERSION_NOTE_ALERT_DAYS = 45;

const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`)) && new Date(`${v}T12:00:00Z`).toISOString().slice(0, 10) === v;
const words = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

// "26.12" for a moment, as the shop's calendar reads it.
export function versionPeriod(date, timeZone = "America/Chicago") {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone, year: "2-digit", month: "2-digit" }).formatToParts(date).map((p) => [p.type, p.value]));
  return `${parts.year}.${parts.month}`;
}
export const versionCode = (period, seq) => `${period}.${String(seq).padStart(3, "0")}`;

// The list as it may be used: each entry tidied, and anything wrong with an entry said in a sentence. A bad
// entry is left out and reported; it never stops the server or the other notes.
export function checkVersionNotes(list) {
  const notes = [], problems = [], seen = new Set();
  (Array.isArray(list) ? list : []).forEach((raw, i) => {
    const where = `Version note ${i + 1}${raw && raw.id ? ` (${raw.id})` : ""}`;
    if (!raw || typeof raw !== "object") return problems.push(`${where} is not an entry.`);
    const id = String(raw.id || "");
    if (!/^[a-z0-9][a-z0-9-]{1,59}$/.test(id)) return problems.push(`${where}: the id must be lower-case letters, digits and hyphens.`);
    if (seen.has(id)) return problems.push(`${where}: that id is already used by an earlier note.`);
    if (!VERSION_NOTE_KINDS[raw.kind]) return problems.push(`${where}: kind must be new, improved or fixed.`);
    const title = words(raw.title, 80), text = words(raw.text, 600);
    if (!title || !text) return problems.push(`${where}: it needs a title and a text.`);
    const pages = [...new Set((Array.isArray(raw.pages) ? raw.pages : []).map((p) => String(p || "").trim()).filter((p) => p === "*" || /^\/[\w./-]+\.html$/.test(p)))];
    if (!pages.length) return problems.push(`${where}: it needs at least one page, or ["*"] for everyone.`);
    if (raw.live !== undefined && !isDay(raw.live)) return problems.push(`${where}: live must be a date like 2026-12-07.`);
    const link = /^\/[\w./-]+\.html$/.test(String(raw.link || "")) ? String(raw.link) : "";
    seen.add(id);
    notes.push({ id, kind: raw.kind, title, text, pages, link, live: raw.live || "" });
  });
  return { notes, problems };
}

// Numbers every note that has none yet and returns the whole list, newest first, each with its code and the
// moment it went live. Safe to call from two servers starting at once: one waits for the other.
export async function registerVersionNotes(list, { now = new Date(), timeZone = "America/Chicago" } = {}) {
  const { notes, problems } = checkVersionNotes(list);
  for (const problem of problems) console.error(problem);
  const pool = await getReadyPool();
  const client = await pool.connect();
  let rows;
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(726120701)");
    const have = new Map((await client.query(`SELECT note_id, code, period, seq, live_at FROM version_notes`)).rows.map((r) => [r.note_id, r]));
    const top = new Map(); // period -> highest number given out so far
    for (const r of have.values()) top.set(r.period, Math.max(top.get(r.period) || 0, Number(r.seq)));
    for (const note of notes) {
      if (have.has(note.id)) continue;
      // A date in the note files it under that month; a date that has not come yet counts as now.
      const dated = note.live && Date.parse(`${note.live}T18:00:00Z`) <= now.getTime() ? new Date(`${note.live}T18:00:00Z`) : null;
      const liveAt = dated || now;
      const period = versionPeriod(liveAt, timeZone);
      const seq = (top.get(period) || 0) + 1;
      top.set(period, seq);
      const made = await client.query(`INSERT INTO version_notes (note_id, code, period, seq, live_at) VALUES ($1, $2, $3, $4, $5) RETURNING note_id, code, period, seq, live_at`, [note.id, versionCode(period, seq), period, seq, liveAt]);
      have.set(note.id, made.rows[0]);
    }
    await client.query("COMMIT");
    rows = have;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
  return notes
    .map((note) => { const r = rows.get(note.id); return { ...note, code: r.code, period: r.period, seq: Number(r.seq), liveAt: r.live_at?.toISOString?.() || String(r.live_at) }; })
    .sort((a, b) => (a.period === b.period ? b.seq - a.seq : a.period < b.period ? 1 : -1));
}

// Who has seen what. Kept in memory for five minutes per person so that opening a page does not ask the
// database every time; marking a note seen updates the memory at once.
const SEEN_KEEP_MS = 5 * 60 * 1000;
const seenCache = new Map(); // user id -> { at, ids: Set }
export async function versionNoteSeenIds(userId) {
  const key = String(userId || "");
  if (!key) return new Set();
  const kept = seenCache.get(key);
  if (kept && Date.now() - kept.at < SEEN_KEEP_MS) return kept.ids;
  const pool = await getReadyPool();
  const ids = new Set((await pool.query(`SELECT note_id FROM version_note_seen WHERE user_id = $1`, [key])).rows.map((r) => r.note_id));
  seenCache.set(key, { at: Date.now(), ids });
  return ids;
}
export async function markVersionNotesSeen(userId, noteIds) {
  const key = String(userId || "");
  const ids = [...new Set((Array.isArray(noteIds) ? noteIds : []).map((x) => String(x || "")).filter(Boolean))].slice(0, 500);
  if (!key || !ids.length) return 0;
  const pool = await getReadyPool();
  const made = await pool.query(`INSERT INTO version_note_seen (user_id, note_id) SELECT $1, unnest($2::text[]) ON CONFLICT DO NOTHING`, [key, ids]);
  const kept = seenCache.get(key);
  if (kept) for (const id of ids) kept.ids.add(id); else seenCache.delete(key);
  return made.rowCount || 0;
}

// When the person's account was made. A note that went live before then is history to them, not news.
// null when it cannot be told, which means no limit.
const sinceCache = new Map();
export async function versionNoteUserSince(userId) {
  const key = String(userId || "");
  if (!key) return null;
  if (sinceCache.has(key)) return sinceCache.get(key);
  let since = null;
  try {
    const pool = await getReadyPool();
    const row = (await pool.query(`SELECT created_at FROM app_users WHERE id::text = $1`, [key])).rows[0];
    since = row?.created_at ? new Date(row.created_at) : null;
  } catch { since = null; }
  sinceCache.set(key, since);
  return since;
}
