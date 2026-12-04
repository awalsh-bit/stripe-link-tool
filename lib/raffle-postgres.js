import crypto from "crypto";
import { getPostgresPool } from "./data-postgres.js";

// ---------------------------------------------------------------------------
// Raffle Prizes (Andrew 12/4): one page every signed-in employee can open,
// showing the prizes and the rules through midnight on the day it is set to
// close. There is one raffle at a time: one row. An executive sets the title,
// the rules, the closing day and the prizes (each a name, a short note and a
// picture) on the page itself. Nobody enters here: employees enter with
// their tickets at the event.
// ---------------------------------------------------------------------------

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS raffle_page (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  title TEXT NOT NULL DEFAULT '',
  rules TEXT NOT NULL DEFAULT '',
  through_date DATE,
  prizes JSONB NOT NULL DEFAULT '[]',
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS raffle_photos (
  id TEXT PRIMARY KEY,
  content_type TEXT NOT NULL DEFAULT 'image/jpeg',
  bytes BYTEA NOT NULL,
  uploaded_by TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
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

export const RAFFLE_LIMITS = { title: 120, rules: 4000, prizes: 40, name: 120, note: 300 };
const PHOTO_ID = /^[0-9a-f]{24}$/;
const clean = (value, max) => String(value ?? "").replace(/\r\n?/g, "\n").trim().slice(0, max);
const isDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value || "")) && !Number.isNaN(Date.parse(`${value}T12:00:00Z`)) && new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value;

// What may be stored for a prize, whatever was sent. A prize needs a name or a picture.
export function cleanRafflePrizes(prizes) {
  const out = [], seen = new Set();
  for (const p of Array.isArray(prizes) ? prizes.slice(0, RAFFLE_LIMITS.prizes * 2) : []) {
    if (!p || typeof p !== "object") continue;
    const name = clean(p.name, RAFFLE_LIMITS.name).replace(/\s+/g, " ");
    const note = clean(p.note, RAFFLE_LIMITS.note).replace(/\s+/g, " ");
    const photoId = PHOTO_ID.test(String(p.photoId || "")) ? String(p.photoId) : "";
    if (!name && !photoId) continue;
    let id = /^[0-9a-f]{12}$/.test(String(p.id || "")) && !seen.has(String(p.id)) ? String(p.id) : crypto.randomBytes(6).toString("hex");
    seen.add(id);
    out.push({ id, name, note, photoId });
    if (out.length >= RAFFLE_LIMITS.prizes) break;
  }
  return out;
}

function rowOut(r) {
  return {
    title: r.title || "",
    rules: r.rules || "",
    throughDate: r.through_date || "", // "YYYY-MM-DD": open through midnight at the end of this day
    prizes: cleanRafflePrizes(r.prizes),
    updatedBy: r.updated_by || "",
    updatedAt: r.updated_at?.toISOString?.() || null
  };
}

// The raffle as it stands, or null when none has been set up.
export async function getRaffle() {
  const pool = await getReadyPool();
  const { rows } = await pool.query(`SELECT title, rules, to_char(through_date, 'YYYY-MM-DD') AS through_date, prizes, updated_by, updated_at FROM raffle_page WHERE id = 1`);
  return rows[0] ? rowOut(rows[0]) : null;
}

// Saves the whole page. Throws a plain sentence when something is missing or a picture is not on file.
export async function saveRaffle({ title, rules, throughDate, prizes }, { byName = "" } = {}) {
  const cleanTitle = clean(title, RAFFLE_LIMITS.title).replace(/\s+/g, " ");
  if (!cleanTitle) throw new Error("Give the page a title.");
  if (!isDate(throughDate)) throw new Error("Pick the day the page stays open through.");
  const list = cleanRafflePrizes(prizes);
  const pool = await getReadyPool();
  const wanted = list.map((p) => p.photoId).filter(Boolean);
  if (wanted.length) {
    const { rows } = await pool.query(`SELECT id FROM raffle_photos WHERE id = ANY($1::text[])`, [wanted]);
    const have = new Set(rows.map((r) => r.id));
    const missing = list.find((p) => p.photoId && !have.has(p.photoId));
    if (missing) throw new Error(`The picture for ${missing.name || "a prize"} is no longer on file. Please add it again.`);
  }
  const { rows } = await pool.query(
    `INSERT INTO raffle_page (id, title, rules, through_date, prizes, updated_by, updated_at)
     VALUES (1, $1, $2, $3::date, $4::jsonb, $5, NOW())
     ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, rules = EXCLUDED.rules, through_date = EXCLUDED.through_date,
       prizes = EXCLUDED.prizes, updated_by = EXCLUDED.updated_by, updated_at = NOW()
     RETURNING title, rules, to_char(through_date, 'YYYY-MM-DD') AS through_date, prizes, updated_by, updated_at`,
    [cleanTitle, clean(rules, RAFFLE_LIMITS.rules), throughDate, JSON.stringify(list), String(byName || "").slice(0, 160)]
  );
  // Pictures no prize uses any more, once they are an hour old (a picture just added on someone's screen is kept).
  await pool.query(`DELETE FROM raffle_photos WHERE NOT (id = ANY($1::text[])) AND created_at < NOW() - INTERVAL '1 hour'`, [wanted]).catch(() => {});
  return rowOut(rows[0]);
}

export async function saveRafflePhoto({ contentType, bytes, byName = "" }) {
  if (!bytes || !bytes.length) throw new Error("No picture was received.");
  const pool = await getReadyPool();
  const id = crypto.randomBytes(12).toString("hex");
  await pool.query(`INSERT INTO raffle_photos (id, content_type, bytes, uploaded_by) VALUES ($1, $2, $3, $4)`,
    [id, String(contentType || "image/jpeg").split(";")[0].trim().toLowerCase().slice(0, 60), bytes, String(byName || "").slice(0, 160)]);
  return { id };
}

export async function getRafflePhoto(id) {
  if (!PHOTO_ID.test(String(id || ""))) return null;
  const pool = await getReadyPool();
  const { rows } = await pool.query(`SELECT content_type, bytes FROM raffle_photos WHERE id = $1`, [String(id)]);
  return rows[0] ? { contentType: rows[0].content_type, bytes: rows[0].bytes } : null;
}
