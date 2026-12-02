import crypto from "crypto";
import { getPostgresPool } from "./data-postgres.js";

// ---------------------------------------------------------------------------
// Skillsets (Andrew 12/2: "we need to assign the services a skillset level
// name. I'd like us to be able to name the skillset level and then group
// them."). Skillsets are SEPARATE qualifications, not a ladder (his answer the
// same day): holding one says nothing about another.
//
//   skillsets        the names, each with an optional group ("Install",
//                    "Delivery") and an order
//   skillset_items   one skillset per service. A service is either a shop
//                    service (the id in data/shop-addons.json) or an ePASS
//                    service code, written misc:CODE (misc:REFRIG1)
//
// Kept on Services, Connectors & Accessories (the Skillsets tab). Read by the
// capacity engine: the service codes on an order say which skillsets the
// crew that takes it must hold (lib/capacity-engine.js). People's skillsets
// are kept with the crews (lib/capacity-postgres.js, cap_people).
//
// ePASS codes and NetSuite services are two lists of the same work (REFRIG1
// "Ref - Freestanding Install" / "Refrigerator - Freestanding Install").
// Which NetSuite service an ePASS code is, is kept in service_code_links
// (12/2, Andrew: "time in minutes already coming from Netsuite item record
// ... joined to the items coming from the ePASS tickets"). The list starts
// from the 62 matches marked Sure in the draft match file
// (data/epass-service-links.json); a row here, linked or deliberately not,
// replaces the file's answer for that code. A code with no link at all still
// follows a service of exactly the same name, once ePASS's abbreviations are
// spelled out (serviceNameKey).
//
// Through its link a code takes the service's NetSuite minutes and, unless
// it has a skillset of its own, the service's skillset.
// ---------------------------------------------------------------------------

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS skillsets (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  group_name TEXT NOT NULL DEFAULT '',
  sort INTEGER NOT NULL DEFAULT 0,
  created_by TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS skillsets_name_idx ON skillsets (lower(name));
CREATE TABLE IF NOT EXISTS skillset_items (
  item_id TEXT PRIMARY KEY,
  skillset_id TEXT NOT NULL REFERENCES skillsets(id) ON DELETE CASCADE,
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS skillset_items_skillset_idx ON skillset_items (skillset_id);
CREATE TABLE IF NOT EXISTS service_code_links (
  code TEXT PRIMARY KEY,
  service_key TEXT NOT NULL DEFAULT '',
  service_name TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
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

export const MISC_ITEM_PREFIX = "misc:";
export const miscItemId = (code) => MISC_ITEM_PREFIX + String(code || "").trim().toUpperCase();
// A NetSuite service that is not one of the shop's services is known by its name's letters and digits.
export const NS_ITEM_PREFIX = "ns:";
export const serviceKey = (name) => String(name || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const text = (v, max) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, max);
const shape = (r) => ({ id: r.id, name: r.name, group: r.group_name || "", sort: r.sort, updatedBy: r.updated_by || "", updatedAt: r.updated_at?.toISOString?.() || null });

// A service name with ePASS's abbreviations spelled out, so "Ref U/C B/I
// w/Panel Install" and "Refrigerator - Undercounter Built-In, With Panel
// Install" are the same key. Only exact keys match: a near miss is left alone.
const SPELLED = [
  [/\bw\/\s*/g, "with "], [/\bb\/i\b/g, "built in"], [/\bu\/c\b/g, "undercounter"], [/\bbuilt-in\b/g, "built in"],
  [/\bref\b/g, "refrigerator"], [/\bmw\b/g, "microwave"], [/\bod\b/g, "outdoor"], [/\belec\b\.?/g, "electric"],
  [/\binst\b\.?/g, "install"], [/\bbi\b/g, "built in"], [/\bstd\b\.?/g, "standard"], [/\bdw\b/g, "dishwasher"], [/\bh2o\b/g, "water"]
];
export function serviceNameKey(name) {
  let s = String(name || "").toLowerCase();
  for (const [re, to] of SPELLED) s = s.replace(re, to);
  return s.replace(/[^a-z0-9]+/g, " ").trim();
}

export async function listSkillsets() {
  const pool = await getReadyPool();
  const r = await pool.query(`SELECT * FROM skillsets ORDER BY sort, lower(name)`);
  return r.rows.map(shape);
}
// item id -> skillset id
export async function listSkillsetItems() {
  const pool = await getReadyPool();
  const r = await pool.query(`SELECT item_id, skillset_id FROM skillset_items`);
  return Object.fromEntries(r.rows.map((x) => [x.item_id, x.skillset_id]));
}

// Add a skillset, or rename / regroup one. Names are unique whatever their case.
export async function saveSkillset({ id = "", name, group = "" } = {}, by = "") {
  const clean = text(name, 60), grp = text(group, 60);
  if (!clean) throw new Error("Give the skillset a name.");
  const pool = await getReadyPool();
  const taken = await pool.query(`SELECT id FROM skillsets WHERE lower(name) = lower($1) AND id <> $2`, [clean, id || ""]);
  if (taken.rows.length) throw new Error(`There is already a skillset called ${clean}.`);
  if (id) {
    const r = await pool.query(`UPDATE skillsets SET name = $2, group_name = $3, updated_by = $4, updated_at = NOW() WHERE id = $1 RETURNING *`, [id, clean, grp, text(by, 160)]);
    if (!r.rows.length) throw new Error("That skillset is no longer there.");
    return shape(r.rows[0]);
  }
  const next = (await pool.query(`SELECT COALESCE(MAX(sort), 0) + 1 AS n FROM skillsets`)).rows[0].n;
  const r = await pool.query(`INSERT INTO skillsets (id, name, group_name, sort, created_by, updated_by) VALUES ($1, $2, $3, $4, $5, $5) RETURNING *`,
    ["sk_" + crypto.randomBytes(5).toString("hex"), clean, grp, next, text(by, 160)]);
  return shape(r.rows[0]);
}
// The order they are shown in: every id, in the order wanted.
export async function orderSkillsets(ids = [], by = "") {
  const pool = await getReadyPool();
  const list = [...new Set((Array.isArray(ids) ? ids : []).map((x) => String(x)))];
  for (let i = 0; i < list.length; i++) await pool.query(`UPDATE skillsets SET sort = $2, updated_by = $3, updated_at = NOW() WHERE id = $1`, [list[i], i + 1, text(by, 160)]);
  return listSkillsets();
}
// Removing a skillset takes it off every service that had it (the table cascades).
export async function removeSkillset(id) {
  const pool = await getReadyPool();
  const n = (await pool.query(`SELECT COUNT(*)::int AS n FROM skillset_items WHERE skillset_id = $1`, [id])).rows[0].n;
  const r = await pool.query(`DELETE FROM skillsets WHERE id = $1 RETURNING *`, [id]);
  return r.rows.length ? { ...shape(r.rows[0]), services: n } : null;
}
// Give services a skillset, or with skillsetId "" take theirs away.
export async function assignSkillset(itemIds = [], skillsetId = "", by = "") {
  const pool = await getReadyPool();
  const ids = [...new Set((Array.isArray(itemIds) ? itemIds : []).map((x) => text(x, 160)).filter(Boolean))].slice(0, 500);
  if (!ids.length) throw new Error("Choose at least one service.");
  if (!skillsetId) { const r = await pool.query(`DELETE FROM skillset_items WHERE item_id = ANY($1::text[])`, [ids]); return { changed: r.rowCount, skillsetId: "" }; }
  const ok = await pool.query(`SELECT 1 FROM skillsets WHERE id = $1`, [skillsetId]);
  if (!ok.rows.length) throw new Error("That skillset is no longer there.");
  await pool.query(
    `INSERT INTO skillset_items (item_id, skillset_id, updated_by) SELECT x, $2, $3 FROM unnest($1::text[]) AS x
     ON CONFLICT (item_id) DO UPDATE SET skillset_id = EXCLUDED.skillset_id, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
    [ids, skillsetId, text(by, 160)]);
  return { changed: ids.length, skillsetId };
}

// ---- which NetSuite service an ePASS code is ---------------------------------------
// The links kept in the database: code -> { key, name, by, at }. key "" = deliberately not linked.
export async function listServiceCodeLinks() {
  const pool = await getReadyPool();
  const r = await pool.query(`SELECT code, service_key, service_name, updated_by, updated_at FROM service_code_links`);
  return new Map(r.rows.map((x) => [x.code, { key: x.service_key || "", name: x.service_name || "", by: x.updated_by || "", at: x.updated_at?.toISOString?.() || null }]));
}
// Link a code to a service (by the service's name), or with an empty name say it is none of them.
export async function setServiceCodeLink(code, serviceName, by = "") {
  const c = String(code || "").trim().toUpperCase().slice(0, 40), name = text(serviceName, 160);
  if (!c) throw new Error("Choose an ePASS code.");
  const pool = await getReadyPool();
  await pool.query(`INSERT INTO service_code_links (code, service_key, service_name, updated_by) VALUES ($1, $2, $3, $4)
    ON CONFLICT (code) DO UPDATE SET service_key = EXCLUDED.service_key, service_name = EXCLUDED.service_name, updated_by = EXCLUDED.updated_by, updated_at = NOW()`, [c, serviceKey(name), name, text(by, 160)]);
  return { code: c, key: serviceKey(name), name };
}
// Forget what was chosen here for a code: it goes back to the match file's answer, if the file has one.
export async function clearServiceCodeLink(code) {
  const pool = await getReadyPool();
  return (await pool.query(`DELETE FROM service_code_links WHERE code = $1`, [String(code || "").trim().toUpperCase()])).rowCount > 0;
}
// The link for every ePASS code, best answer first: what was chosen here; the match file; a service of exactly
// the same name.
//   chosen    Map code -> { key, name }           (listServiceCodeLinks)
//   seeds     { CODE: "NetSuite service name" }   (data/epass-service-links.json)
//   services  [{ key, name, itemId, minutes, aliases }]   every NetSuite service; itemId = what a skillset is kept
//                                                 under; aliases = other keys it goes by (its item number)
//   codes     [{ code, name }]                    ePASS service codes (name = the misc charge's description)
// -> (code) => { key, name, via: "chosen" | "file" | "name", service } | { via: "none" } | null
export function serviceLinkResolver({ chosen = new Map(), seeds = {}, services = [], codes = [] } = {}) {
  const byKey = new Map();
  for (const s of services) for (const k of [s.key, ...(s.aliases || [])]) if (k && !byKey.has(k)) byKey.set(k, s);
  const byName = new Map();
  for (const s of services) { const k = serviceNameKey(s.name); if (k && !byName.has(k)) byName.set(k, s); }
  const nameOf = new Map(codes.map((c) => [String(c.code || "").trim().toUpperCase(), c.name || ""]));
  return (codeRaw) => {
    const code = String(codeRaw || "").trim().toUpperCase();
    if (!code) return null;
    const mine = chosen.get(code);
    if (mine) return mine.key ? { key: mine.key, name: mine.name, via: "chosen", service: byKey.get(mine.key) || null } : { via: "none" };
    const seed = seeds[code];
    if (seed) { const key = serviceKey(seed); return { key, name: seed, via: "file", service: byKey.get(key) || null }; }
    const twin = byName.get(serviceNameKey(nameOf.get(code) || ""));
    return twin ? { key: twin.key, name: twin.name, via: "name", service: twin } : null;
  };
}

// Which skillset an ePASS service code calls for: its own, else its service's.
//   assignments   { itemId: skillsetId }
//   linkOf        serviceLinkResolver(...)
// -> (code) => { id, via: "own" | "service", from: itemId, service: name } | null
export function codeSkillsetResolver({ assignments = {}, linkOf = () => null } = {}) {
  return (codeRaw) => {
    const code = String(codeRaw || "").trim().toUpperCase();
    if (!code) return null;
    const own = assignments[miscItemId(code)];
    if (own) return { id: own, via: "own", from: "", service: "" };
    const link = linkOf(code);
    const itemId = link?.service?.itemId;
    if (itemId && assignments[itemId]) return { id: assignments[itemId], via: "service", from: itemId, service: link.service.name };
    return null;
  };
}
