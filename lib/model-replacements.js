import { getPostgresPool } from "./data-postgres.js";

// ---------------------------------------------------------------------------
// Model replacements (Andrew 12/1): "I need to be able to manually point
// historical models to the new model for YoY comps. It could be a source of
// truth for the future NLA pages on the website."
//
// One row per retired model: the model that took its place. Kept by hand on
// model-replacements.html (and from the units drawer on Brand Sales).
//
//   old model  ->  new model        one replacement per old model
//   A -> B, B -> C                  chains are followed to the end (A ends at C)
//   A -> C, B -> C                  several old models may point at one new one
//   A -> B, B -> A                  refused: a model can never lead back to itself
//
// Models are matched on their letters and digits only (UC-15IP = UC15IP), the
// way the rest of Agility matches a model number. The model is stored as the
// catalog writes it when the catalog knows it.
//
// Used by: the Brand Sales YoY compare (a retired model's prior-year sales
// are counted with its replacement). Nothing public reads this table yet;
// it is shaped so the website's "no longer available" pages can.
// ---------------------------------------------------------------------------

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS model_replacements (
  old_key TEXT PRIMARY KEY,
  old_model TEXT NOT NULL,
  new_key TEXT NOT NULL,
  new_model TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS model_replacements_new_key_idx ON model_replacements (new_key);
`;

let ensurePromise = null;
async function getReadyPool() {
  const pool = await getPostgresPool();
  if (!pool) throw new Error("DATABASE_URL is not configured.");
  if (!ensurePromise) ensurePromise = pool.query(SCHEMA_SQL).catch((err) => { ensurePromise = null; throw err; });
  await ensurePromise;
  return pool;
}

export const replacementKey = (v) => String(v || "").toUpperCase().replace(/[^0-9A-Z]/g, "");
const cleanModel = (v) => String(v || "").trim().replace(/\s+/g, " ").toUpperCase().slice(0, 80);
const MAX_HOPS = 25;

const shape = (r) => ({
  oldKey: r.old_key, oldModel: r.old_model, newKey: r.new_key, newModel: r.new_model, note: r.note || "",
  createdBy: r.created_by || "", createdAt: r.created_at?.toISOString?.() || null, updatedBy: r.updated_by || "", updatedAt: r.updated_at?.toISOString?.() || null
});

export async function listModelReplacements() {
  const pool = await getReadyPool();
  const r = await pool.query(`SELECT * FROM model_replacements ORDER BY updated_at DESC, old_model`);
  return r.rows.map(shape);
}

// Lookups over the rows. finalOf(model) follows the chain to its end and
// answers null for a model that was never replaced.
export function createReplacementIndex(rows = []) {
  const byOld = new Map(rows.map((r) => [r.oldKey, r]));
  const finalOf = (model) => {
    const start = replacementKey(model);
    let row = byOld.get(start);
    if (!row) return null;
    const hops = [];
    const seen = new Set([start]);
    while (row && hops.length < MAX_HOPS) {
      hops.push(row);
      if (seen.has(row.newKey)) break; // a loop in the data (cannot be saved, but never spin on one)
      seen.add(row.newKey);
      row = byOld.get(row.newKey);
    }
    const last = hops[hops.length - 1];
    return { key: last.newKey, model: last.newModel, hops: hops.length, via: hops.slice(0, -1).map((h) => h.newModel), note: hops[0].note || "" };
  };
  const directOf = (model) => byOld.get(replacementKey(model)) || null;
  // every model whose chain passes through this one (A -> B -> C: B has A; C has A and B)
  const predecessorsOf = (model) => {
    const key = replacementKey(model);
    const leadsHere = (start) => {
      const seen = new Set([start.oldKey]);
      for (let row = start, i = 0; row && i < MAX_HOPS; i++) {
        if (row.newKey === key) return true;
        if (seen.has(row.newKey)) return false;
        seen.add(row.newKey);
        row = byOld.get(row.newKey);
      }
      return false;
    };
    return rows.filter((r) => r.oldKey !== key && leadsHere(r)).map((r) => r.oldModel);
  };
  return { finalOf, directOf, predecessorsOf, size: rows.length };
}

// Save one pointer. oldModel / newModel arrive already spelled the catalog's
// way (the route resolves what was typed). Throws an Error with a sentence a
// person can act on when the pointer cannot be kept.
export async function setModelReplacement({ oldModel, newModel, note = "", by = "" } = {}) {
  const oldM = cleanModel(oldModel), newM = cleanModel(newModel);
  const oldKey = replacementKey(oldM), newKey = replacementKey(newM);
  if (!oldKey) throw new Error("Enter the model that was replaced.");
  if (!newKey) throw new Error("Enter the model that replaced it.");
  if (oldKey === newKey) throw new Error("A model cannot replace itself.");
  const pool = await getReadyPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("LOCK TABLE model_replacements IN SHARE ROW EXCLUSIVE MODE");
    const all = (await client.query(`SELECT * FROM model_replacements`)).rows.map(shape);
    const byOld = new Map(all.map((r) => [r.oldKey, r]));
    const previous = byOld.get(oldKey) || null;
    // walk forward from the new model; arriving back at the old one is a loop
    const path = [newM];
    let k = newKey;
    for (let i = 0; i < MAX_HOPS; i++) {
      const next = byOld.get(k);
      if (!next) break;
      path.push(next.newModel);
      if (next.newKey === oldKey) throw new Error(`That would go in a circle: ${[oldM, ...path].join(" → ")}. If ${oldM} is the older model, remove the pointer on ${next.oldModel} first.`);
      k = next.newKey;
    }
    const cut = String(note || "").trim().replace(/\s+/g, " ").slice(0, 300);
    const r = await client.query(
      `INSERT INTO model_replacements (old_key, old_model, new_key, new_model, note, created_by, updated_by)
       VALUES ($1, $2, $3, $4, $5, $6, $6)
       ON CONFLICT (old_key) DO UPDATE SET old_model = EXCLUDED.old_model, new_key = EXCLUDED.new_key, new_model = EXCLUDED.new_model, note = EXCLUDED.note, updated_by = EXCLUDED.updated_by, updated_at = NOW()
       RETURNING *`,
      [oldKey, oldM, newKey, newM, cut, String(by || "").slice(0, 160)]
    );
    await client.query("COMMIT");
    return { row: shape(r.rows[0]), previous };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally { client.release(); }
}

export async function removeModelReplacement(oldModel) {
  const pool = await getReadyPool();
  const r = await pool.query(`DELETE FROM model_replacements WHERE old_key = $1 RETURNING *`, [replacementKey(oldModel)]);
  return r.rows[0] ? shape(r.rows[0]) : null;
}
