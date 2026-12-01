import { getPostgresPool } from "./data-postgres.js";
import { MERCH_CLASSES, MERCH_SUBCLASSES, MERCH_CATEGORIES, MERCH_CATEGORY_BY_CLASS, addonsBySubclass } from "./merch-classes.js";

// ---------------------------------------------------------------------------
// Services & accessories by merch class (Andrew 11/10): which installs and
// install accessories the shop (and the website) offer with a product is set
// on Online Shop Orders, not in a file. An item — a NetSuite service item or
// an ePASS misc charge — is assigned to a whole Merch Class (every subclass
// in it gets it) or to one Subclass; a subclass can also opt out of an item
// its class carries.
//
//   effective(subclass) = class items − this subclass's opt-outs + its own
//
// Until the first edit the map is whatever data/shop-addons.json says
// (`bySubclass`, with `byProduct` behind it). The first edit copies that
// starting point into the table — lifting an item to its class when every
// subclass in the class already had it — and from then on the table is the
// map. Brand/model exceptions (`variants`) and the panel / no-panel choice by
// NetSuite finish stay where they were and apply on top.
//
// Three kinds (Andrew 12/1). Every item is one of:
//   service    the installation or labor            (the shop's type "install")
//   connector  a generic, unbranded part the connection needs ("connector")
//   accessory  anything else that goes with the product, generic or branded ("accessory");
//              an accessory PRODUCT sold by model number is always one
// The kind belongs to the item, wherever it is assigned, and can be changed
// (shop_addon_kinds). An item can be related to any meeting of brand and
// class or subclass: a class, a subclass, a brand's class, a brand's
// subclass. At a brand's level an item can also be taken away (mode
// 'exclude'): that brand doesn't get what the class gives everyone else.
// Which parts a service can't happen without (`requires`) is set per service
// (shop_service_requires) and replaces the file's entry for it.
// ---------------------------------------------------------------------------

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS shop_service_map (
  scope TEXT NOT NULL,                 -- 'class' | 'subclass' | 'meta'
  code TEXT NOT NULL,                  -- merch class / subclass code ('seeded' for meta)
  item_id TEXT NOT NULL,               -- add-on id, or 'misc:<ePASS misc code>'
  mode TEXT NOT NULL DEFAULT 'add',    -- 'add' | 'exclude' (subclass opting out of a class item)
  kind TEXT NOT NULL DEFAULT '',       -- 'install' | 'connector' — how an ePASS misc item is offered
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  seq BIGSERIAL,                       -- assignment order = the order the shop lists them in
  PRIMARY KEY (scope, code, item_id)
);
-- The second, independent layer (Andrew 11/10): by BRAND, down to the merch
-- subclass. Adds to whatever the class layer gives — the LG pedestal and
-- stacking kit with LG front-load washers, a maker's detergent with its
-- dishwashers. Items may be accessory PRODUCTS ('model:<MODELKEY>') as well
-- as service items and ePASS misc charges.
CREATE TABLE IF NOT EXISTS shop_brand_service_map (
  brand_key TEXT NOT NULL,             -- brand, upper-case letters and digits only
  brand_name TEXT NOT NULL DEFAULT '',
  scope TEXT NOT NULL,                 -- 'class' | 'subclass'
  code TEXT NOT NULL,
  item_id TEXT NOT NULL,               -- add-on id | 'misc:<code>' | 'model:<MODELKEY>'
  kind TEXT NOT NULL DEFAULT '',       -- 'install' | 'connector' for a misc item
  label TEXT NOT NULL DEFAULT '',      -- a product's model number as written
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  seq BIGSERIAL,
  PRIMARY KEY (brand_key, scope, code, item_id)
);
-- 12/1: an accessory product can be given to a class or subclass for every brand (its model number as written
-- is the label); a brand can be opted out of an item (mode 'exclude'); an item's kind and a service's required
-- parts are settings of their own.
ALTER TABLE shop_service_map ADD COLUMN IF NOT EXISTS label TEXT NOT NULL DEFAULT '';
ALTER TABLE shop_brand_service_map ADD COLUMN IF NOT EXISTS mode TEXT NOT NULL DEFAULT 'add';
CREATE TABLE IF NOT EXISTS shop_addon_kinds (
  item_id TEXT PRIMARY KEY,            -- add-on id or 'misc:<code>'
  kind TEXT NOT NULL,                  -- 'service' | 'connector' | 'accessory'
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS shop_service_requires (
  install_id TEXT PRIMARY KEY,         -- the service
  groups JSONB NOT NULL DEFAULT '[]',  -- [[itemId, ...], ...]: one of each group goes with the service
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

export const MISC_PREFIX = "misc:";
export const isMiscId = (id) => String(id || "").startsWith(MISC_PREFIX);
const subsOfClass = (cls) => Object.keys(MERCH_SUBCLASSES).filter((s) => MERCH_SUBCLASSES[s].cls === cls);
const cleanKind = (k) => (k === "install" || k === "service" ? "install" : "connector");
export const KINDS = ["service", "connector", "accessory"];
export const kindToType = (kind) => (kind === "service" ? "install" : kind === "accessory" ? "accessory" : "connector");
export const typeToKind = (type) => (type === "install" ? "service" : type === "accessory" ? "accessory" : "connector");

// ---- the file's map, as the starting point ----
export function fileBySubclass(addonsFile) {
  const base = addonsBySubclass(addonsFile?.byProduct);
  const out = {};
  for (const sub of Object.keys(MERCH_SUBCLASSES)) {
    const e = addonsFile?.bySubclass?.[sub] || base[sub];
    out[sub] = e ? [...(e.installs || []), ...(e.connectors || [])] : [];
  }
  return out;
}
// Rows that reproduce the file exactly: an item every subclass of a class
// carries becomes one class row; the rest stay on their subclasses.
export function seedRowsFromFile(addonsFile) {
  const bySub = fileBySubclass(addonsFile);
  const rows = [];
  for (const cls of Object.keys(MERCH_CLASSES)) {
    const subs = subsOfClass(cls);
    if (!subs.length) continue;
    const common = bySub[subs[0]].filter((id) => subs.every((s) => bySub[s].includes(id)));
    for (const id of common) rows.push({ scope: "class", code: cls, itemId: id, mode: "add", kind: "" });
    for (const s of subs) for (const id of bySub[s]) if (!common.includes(id)) rows.push({ scope: "subclass", code: s, itemId: id, mode: "add", kind: "" });
  }
  return rows;
}

// ---- reading ----
export async function listServiceMapRows() {
  const pool = await getReadyPool();
  const r = await pool.query(`SELECT scope, code, item_id, mode, kind, label, updated_by, updated_at FROM shop_service_map ORDER BY seq`);
  return r.rows.map((x) => ({ scope: x.scope, code: x.code, itemId: x.item_id, mode: x.mode, kind: x.kind || "", label: x.label || "", by: x.updated_by || "", at: x.updated_at?.toISOString?.() || "" }));
}
export const isSeeded = (rows) => rows.some((r) => r.scope === "meta" && r.code === "seeded");

// rows -> { classItems, subOwn, subExcluded, kinds } (plain objects of arrays)
export function resolveRows(rows) {
  const classItems = {}, subOwn = {}, subExcluded = {}, kinds = {};
  for (const r of rows) {
    if (r.kind) kinds[r.itemId] = cleanKind(r.kind);
    if (r.scope === "class" && r.mode === "add" && MERCH_CLASSES[r.code]) (classItems[r.code] ||= []).push(r.itemId);
    else if (r.scope === "subclass" && MERCH_SUBCLASSES[r.code]) ((r.mode === "exclude" ? subExcluded : subOwn)[r.code] ||= []).push(r.itemId);
  }
  return { classItems, subOwn, subExcluded, kinds };
}
// Every subclass's effective item ids (class − opt-outs + own), de-duplicated.
export function effectiveIds(resolved) {
  const out = {};
  for (const [sub, def] of Object.entries(MERCH_SUBCLASSES)) {
    const ex = new Set(resolved.subExcluded[sub] || []);
    const ids = [...(resolved.classItems[def.cls] || []).filter((id) => !ex.has(id)), ...(resolved.subOwn[sub] || [])];
    out[sub] = [...new Set(ids)];
  }
  return out;
}

// An ePASS misc charge as a shop add-on. Offered only while ePASS still has
// it, active, with a list price.
export function miscAsAddon(m, kind) {
  if (!m || m.obsolete || !(Number(m.list) > 0)) return null;
  const type = cleanKind(kind);
  return { id: MISC_PREFIX + m.code, name: String(m.description || m.code).trim(), price: Math.round(Number(m.list) * 100) / 100, type, taxable: m.taxable !== false,
    ...(type === "install" && Number(m.minutes) > 0 ? { durationMin: Number(m.minutes) } : {}), epassCode: m.code, source: "epass-misc" };
}
// Best guess at how a misc charge should be offered, for the picker's default.
export const suggestMiscKind = (m) => (Number(m?.minutes) > 0 || /install|labor|service|haul|removal|hook.?up|conversion|reversal/i.test(`${m?.description || ""} ${m?.typeName || ""}`) ? "install" : "connector");

// The add-on data the shop runs on: the file, with the table's map laid over
// it once the table has been started. Mapped ePASS misc charges join the
// catalog so carts can price them.
export function overlayAddons(addonsFile, rows, miscCharges = []) {
  if (!addonsFile || !Array.isArray(rows) || !isSeeded(rows)) return addonsFile;
  const resolved = resolveRows(rows);
  const eff = effectiveIds(resolved);
  const installs = [...(addonsFile.installs || [])], connectors = [...(addonsFile.connectors || [])];
  const typeOf = new Map([...installs.map((a) => [a.id, "install"]), ...connectors.map((a) => [a.id, "connector"])]);
  const miscByCode = new Map((miscCharges || []).map((m) => [String(m.code), m]));
  const used = new Set(Object.values(eff).flat());
  for (const id of used) {
    if (!isMiscId(id) || typeOf.has(id)) continue;
    const addon = miscAsAddon(miscByCode.get(id.slice(MISC_PREFIX.length)), resolved.kinds[id] || "connector");
    if (!addon) continue; // gone from ePASS, obsolete or unpriced — not offered
    (addon.type === "install" ? installs : connectors).push(addon);
    typeOf.set(id, addon.type);
  }
  const bySubclass = {};
  // accessory products given to a class or subclass for every brand (12/1): real units, like a brand's products
  const labels = {}; for (const r of rows) if (r.label) labels[r.itemId] = r.label;
  const accessoryModels = {};
  for (const [sub, ids] of Object.entries(eff)) {
    const known = ids.filter((id) => typeOf.has(id)); // class items first, then the subclass's own, each in the order assigned
    const products = ids.filter(isModelId).map((id) => ({ key: id.slice(MODEL_PREFIX.length), model: labels[id] || id.slice(MODEL_PREFIX.length) }));
    for (const p of products) accessoryModels[p.key] = p.model;
    bySubclass[sub] = { installs: known.filter((id) => typeOf.get(id) === "install"), connectors: known.filter((id) => typeOf.get(id) === "connector"), ...(products.length ? { products } : {}) };
  }
  return { ...addonsFile, installs, connectors, bySubclass, baseBySubclass: addonsFile.bySubclass || {}, serviceMap: true, ...(Object.keys(accessoryModels).length ? { accessoryModels } : {}) };
}

// ---- the editor's view ----
export function serviceMapView(addonsFile, rows, miscCharges = []) {
  const seeded = isSeeded(rows);
  const liveRows = seeded ? rows : seedRowsFromFile(addonsFile);
  const resolved = resolveRows(liveRows);
  const eff = effectiveIds(resolved);
  const items = {};
  for (const a of addonsFile?.installs || []) items[a.id] = { id: a.id, name: a.name, price: a.price, type: "install", source: "netsuite" };
  for (const a of addonsFile?.connectors || []) items[a.id] = { id: a.id, name: a.name, price: a.price, type: "connector", source: "accessory" };
  const miscByCode = new Map((miscCharges || []).map((m) => [String(m.code), m]));
  const usedMisc = new Set(liveRows.filter((r) => isMiscId(r.itemId) && r.mode === "add").map((r) => r.itemId));
  for (const id of usedMisc) {
    const m = miscByCode.get(id.slice(MISC_PREFIX.length));
    const addon = miscAsAddon(m, resolved.kinds[id] || "connector");
    items[id] = addon ? { id, name: addon.name, price: addon.price, type: addon.type, source: "epass-misc", code: m.code }
      : { id, name: m?.description || id.slice(MISC_PREFIX.length), price: null, type: cleanKind(resolved.kinds[id]), source: "epass-misc", code: id.slice(MISC_PREFIX.length), unavailable: m ? (m.obsolete ? "obsolete in ePASS" : "no list price in ePASS") : "not in the ePASS feed" };
  }
  const classes = Object.keys(MERCH_CLASSES).map((cls) => ({
    code: cls, name: MERCH_CLASSES[cls], category: MERCH_CATEGORY_BY_CLASS[cls] || "", items: resolved.classItems[cls] || [],
    subclasses: subsOfClass(cls).map((sub) => ({ code: sub, name: MERCH_SUBCLASSES[sub].name, own: resolved.subOwn[sub] || [], excluded: (resolved.subExcluded[sub] || []).filter((id) => (resolved.classItems[cls] || []).includes(id)), effective: eff[sub] }))
  }));
  const last = rows.filter((r) => r.scope !== "meta" && r.at).sort((a, b) => b.at.localeCompare(a.at))[0];
  return {
    seeded, categories: Object.entries(MERCH_CATEGORIES).map(([code, name]) => ({ code, name })), classes, items,
    misc: (miscCharges || []).filter((m) => !m.obsolete && Number(m.list) > 0 && !m.rebate && !m.lineDiscount && !m.pctOfLine)
      .map((m) => ({ code: m.code, description: m.description, list: Number(m.list), taxable: m.taxable !== false, typeName: m.typeName || "", minutes: Number(m.minutes) || 0, suggestedKind: suggestMiscKind(m) })),
    lastChange: last ? { by: last.by, at: last.at } : null
  };
}

// ---- writing ----
// action: 'add' | 'remove'; scope: 'class' | 'subclass'. Starts the table
// from the file on the first call.
export async function applyServiceMapOp({ scope, code, itemId, action, kind = "", label = "", by = "" }, addonsFile) {
  scope = scope === "class" ? "class" : "subclass";
  code = String(code || "").trim();
  itemId = String(itemId || "").trim().slice(0, 120);
  if (isModelId(itemId)) itemId = MODEL_PREFIX + modelKeyOf(itemId.slice(MODEL_PREFIX.length));
  if (scope === "class" ? !MERCH_CLASSES[code] : !MERCH_SUBCLASSES[code]) throw new Error("Unknown merch class or subclass.");
  if (!itemId || itemId === MODEL_PREFIX) throw new Error("Pick an item to assign.");
  if (!["add", "remove"].includes(action)) throw new Error("Unknown action.");
  const known = new Set([...(addonsFile?.installs || []), ...(addonsFile?.connectors || [])].map((a) => a.id));
  if (action === "add" && !known.has(itemId) && !isMiscId(itemId) && !isModelId(itemId)) throw new Error("That item isn't a product, a service item or an ePASS misc charge.");
  const who = String(by || "").slice(0, 120);
  const pool = await getReadyPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const seeded = (await client.query(`SELECT 1 FROM shop_service_map WHERE scope = 'meta' AND code = 'seeded'`)).rowCount > 0;
    if (!seeded) {
      for (const r of seedRowsFromFile(addonsFile)) await client.query(`INSERT INTO shop_service_map (scope, code, item_id, mode, kind, updated_by) VALUES ($1,$2,$3,$4,$5,'seed') ON CONFLICT DO NOTHING`, [r.scope, r.code, r.itemId, r.mode, r.kind]);
      await client.query(`INSERT INTO shop_service_map (scope, code, item_id, mode, updated_by) VALUES ('meta','seeded','-','add',$1) ON CONFLICT DO NOTHING`, [who]);
    }
    const upsert = (sc, cd, mode) => client.query(
      `INSERT INTO shop_service_map (scope, code, item_id, mode, kind, label, updated_by, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,NOW())
       ON CONFLICT (scope, code, item_id) DO UPDATE SET mode = EXCLUDED.mode, kind = CASE WHEN EXCLUDED.kind <> '' THEN EXCLUDED.kind ELSE shop_service_map.kind END, label = CASE WHEN EXCLUDED.label <> '' THEN EXCLUDED.label ELSE shop_service_map.label END, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
      [sc, cd, itemId, mode, isMiscId(itemId) && kind ? cleanKind(kind) : "", isModelId(itemId) ? String(label || "").slice(0, 60) : "", who]);
    const del = (sc, codes, mode) => client.query(`DELETE FROM shop_service_map WHERE scope = $1 AND code = ANY($2::text[]) AND item_id = $3${mode ? ` AND mode = '${mode}'` : ""}`, [sc, codes, itemId]);
    if (scope === "class") {
      const subs = subsOfClass(code);
      if (action === "add") { await upsert("class", code, "add"); await del("subclass", subs, "add"); } // the class row covers them now
      else { await del("class", [code]); await del("subclass", subs, "exclude"); }                      // opt-outs of a class item that is gone are moot
    } else {
      const cls = MERCH_SUBCLASSES[code].cls;
      const onClass = (await client.query(`SELECT 1 FROM shop_service_map WHERE scope = 'class' AND code = $1 AND item_id = $2 AND mode = 'add'`, [cls, itemId])).rowCount > 0;
      if (action === "add") { if (onClass) await del("subclass", [code]); else await upsert("subclass", code, "add"); }
      else { if (onClass) await upsert("subclass", code, "exclude"); else await del("subclass", [code]); }
    }
    // an ePASS misc item's kind is one setting for the item, wherever it is assigned
    if (isMiscId(itemId) && kind) await client.query(`UPDATE shop_service_map SET kind = $2 WHERE item_id = $1`, [itemId, cleanKind(kind)]);
    await client.query("COMMIT");
  } catch (err) { await client.query("ROLLBACK").catch(() => {}); throw err; } finally { client.release(); }
}

// Back to the file's map (drops every row, including the 'seeded' marker).
export async function resetServiceMap() {
  const pool = await getReadyPool();
  const r = await pool.query(`DELETE FROM shop_service_map`);
  return r.rowCount;
}

// ===========================================================================
// Layer two — by brand, down to the subclass. Additive only: it never removes
// what the class layer offers.
//
//   offered(unit) = class layer(subclass)  +  brand layer(brand, class)  +  brand layer(brand, subclass)
//
// Products are data even when they can't be bought today: the shop's setup
// prompt hides one until a sealed unit is in stock, the website's services
// list always carries it (with inStock) so its cart can route an out-of-stock
// accessory to the quote path.
// ===========================================================================
export const MODEL_PREFIX = "model:";
export const isModelId = (id) => String(id || "").startsWith(MODEL_PREFIX);
export const brandKeyOf = (v) => String(v || "").toUpperCase().replace(/[^0-9A-Z]/g, "");
const modelKeyOf = (v) => String(v || "").toUpperCase().replace(/[^0-9A-Z]/g, "");
export const brandServicesKey = (brand, subclass) => (brandKeyOf(brand) && subclass ? `${brandKeyOf(brand)}|${String(subclass).split("-")[0]}` : "");

export async function listBrandMapRows() {
  const pool = await getReadyPool();
  const r = await pool.query(`SELECT brand_key, brand_name, scope, code, item_id, mode, kind, label, updated_by, updated_at FROM shop_brand_service_map ORDER BY seq`);
  return r.rows.map((x) => ({ brandKey: x.brand_key, brandName: x.brand_name || x.brand_key, scope: x.scope, code: x.code, itemId: x.item_id, mode: x.mode === "exclude" ? "exclude" : "add", kind: x.kind || "", label: x.label || "", by: x.updated_by || "", at: x.updated_at?.toISOString?.() || "" }));
}

// Every (brand, subclass) with something assigned -> ordered item ids
// (the brand's class rows first, then its subclass rows).
// `excluded` (12/1): the same keys -> ids this brand does NOT get there, whether
// the class gives them to everyone or the brand's own class row added them.
function brandEffective(rows) {
  const byClass = {}, bySub = {}, exClass = {}, exSub = {};
  for (const r of rows) {
    const ex = r.mode === "exclude";
    if (r.scope === "class" && MERCH_CLASSES[r.code]) (((ex ? exClass : byClass)[r.brandKey] ||= {})[r.code] ||= []).push(r.itemId);
    else if (r.scope === "subclass" && MERCH_SUBCLASSES[r.code]) (((ex ? exSub : bySub)[r.brandKey] ||= {})[r.code] ||= []).push(r.itemId);
  }
  const out = {}, excluded = {};
  for (const bk of new Set([...Object.keys(byClass), ...Object.keys(bySub), ...Object.keys(exClass), ...Object.keys(exSub)])) {
    for (const [sub, def] of Object.entries(MERCH_SUBCLASSES)) {
      const ex = [...new Set([...(exClass[bk]?.[def.cls] || []), ...(exSub[bk]?.[sub] || [])])];
      const ids = [...new Set([...(byClass[bk]?.[def.cls] || []).filter((id) => !ex.includes(id)), ...(bySub[bk]?.[sub] || [])])];
      if (ids.length) out[`${bk}|${sub}`] = ids;
      if (ex.length) excluded[`${bk}|${sub}`] = ex;
    }
  }
  return { adds: out, excluded };
}

// Lay the brand layer over the add-on data: `byBrand["LG|2112"] = { installs,
// connectors, products: [{ key, model }] }`. Mapped ePASS misc charges join
// the catalog; `accessoryModels` lists every product key the layer names so
// the catalog build can carry their stock even though accessories aren't on
// the storefront grid.
export function overlayBrandLayer(addons, brandRows, miscCharges = []) {
  if (!addons || !Array.isArray(brandRows) || !brandRows.length) return addons;
  const installs = [...(addons.installs || [])], connectors = [...(addons.connectors || [])];
  const typeOf = new Map([...installs.map((a) => [a.id, "install"]), ...connectors.map((a) => [a.id, "connector"])]);
  const miscByCode = new Map((miscCharges || []).map((m) => [String(m.code), m]));
  const kinds = {}, labels = {}, brandNames = {};
  for (const r of brandRows) { if (r.kind) kinds[r.itemId] = cleanKind(r.kind); if (r.label) labels[r.itemId] = r.label; brandNames[r.brandKey] = r.brandName; }
  const { adds: eff, excluded } = brandEffective(brandRows);
  for (const id of new Set(Object.values(eff).flat())) {
    if (!isMiscId(id) || typeOf.has(id)) continue;
    const addon = miscAsAddon(miscByCode.get(id.slice(MISC_PREFIX.length)), kinds[id] || "connector");
    if (!addon) continue;
    (addon.type === "install" ? installs : connectors).push(addon);
    typeOf.set(id, addon.type);
  }
  const byBrand = {}, accessoryModels = {};
  for (const [key, ids] of Object.entries(eff)) {
    const products = ids.filter(isModelId).map((id) => ({ key: id.slice(MODEL_PREFIX.length), model: labels[id] || id.slice(MODEL_PREFIX.length) }));
    for (const p of products) accessoryModels[p.key] = p.model;
    const entry = { installs: ids.filter((id) => typeOf.get(id) === "install"), connectors: ids.filter((id) => typeOf.get(id) === "connector"), products };
    if (entry.installs.length || entry.connectors.length || products.length) byBrand[key] = entry;
  }
  // what the brand does not get: on the key's own entry, made if the opt-out is all there is
  for (const [key, ids] of Object.entries(excluded)) byBrand[key] = { ...(byBrand[key] || { installs: [], connectors: [], products: [] }), exclude: ids };
  return { ...addons, installs, connectors, byBrand, brandNames, accessoryModels: { ...(addons.accessoryModels || {}), ...accessoryModels } };
}

// ---- the brand editor's view ----
// `brands`: [{ key, name, subclasses: [codes the brand has models in] }] from
// the NetSuite model map; `productInfo(key)` -> { model, brand, description,
// available, price } for a product the layer names.
export function brandMapView(addons, brandRows, miscCharges = [], brands = [], productInfo = () => null) {
  const items = {};
  for (const a of addons?.installs || []) if (a.source !== "epass-misc") items[a.id] = { id: a.id, name: a.name, price: a.price, type: "install", source: "netsuite" };
  for (const a of addons?.connectors || []) if (a.source !== "epass-misc") items[a.id] = { id: a.id, name: a.name, price: a.price, type: "connector", source: "accessory" };
  const miscByCode = new Map((miscCharges || []).map((m) => [String(m.code), m]));
  const kinds = {}; for (const r of brandRows) if (r.kind) kinds[r.itemId] = cleanKind(r.kind);
  const assigned = {}, counts = {}, names = {};
  for (const r of brandRows) {
    names[r.brandKey] = r.brandName;
    if (r.mode === "exclude") continue; // opt-outs belong to the new editor's view (addonMapView)
    counts[r.brandKey] = (counts[r.brandKey] || 0) + 1;
    (((assigned[r.brandKey] ||= { class: {}, subclass: {} })[r.scope === "class" ? "class" : "subclass"])[r.code] ||= []).push(r.itemId);
    if (items[r.itemId]) continue;
    if (isMiscId(r.itemId)) {
      const m = miscByCode.get(r.itemId.slice(MISC_PREFIX.length));
      const addon = miscAsAddon(m, kinds[r.itemId] || "connector");
      items[r.itemId] = addon ? { id: r.itemId, name: addon.name, price: addon.price, type: addon.type, source: "epass-misc", code: m.code }
        : { id: r.itemId, name: m?.description || r.itemId.slice(MISC_PREFIX.length), price: null, type: cleanKind(kinds[r.itemId]), source: "epass-misc", code: r.itemId.slice(MISC_PREFIX.length), unavailable: m ? (m.obsolete ? "obsolete in ePASS" : "no list price in ePASS") : "not in the ePASS feed" };
    } else if (isModelId(r.itemId)) {
      const info = productInfo(r.itemId.slice(MODEL_PREFIX.length)) || {};
      items[r.itemId] = { id: r.itemId, type: "product", source: "product", model: info.model || r.label || r.itemId.slice(MODEL_PREFIX.length), name: info.description || r.label || r.itemId.slice(MODEL_PREFIX.length), brand: info.brand || "", available: Number(info.available) || 0, price: info.price ?? null };
    } else items[r.itemId] = { id: r.itemId, name: r.itemId, price: null, type: "connector", missing: true };
  }
  const known = new Map(brands.map((b) => [b.key, b]));
  for (const bk of Object.keys(names)) if (!known.has(bk)) known.set(bk, { key: bk, name: names[bk], subclasses: [] });
  const last = brandRows.filter((r) => r.at).sort((a, b) => b.at.localeCompare(a.at))[0];
  return {
    brands: [...known.values()].map((b) => ({ key: b.key, name: b.name, subclasses: b.subclasses || [], assigned: counts[b.key] || 0 })).sort((a, b) => a.name.localeCompare(b.name)),
    categories: Object.entries(MERCH_CATEGORIES).map(([code, name]) => ({ code, name })),
    classes: Object.keys(MERCH_CLASSES).map((cls) => ({ code: cls, name: MERCH_CLASSES[cls], category: MERCH_CATEGORY_BY_CLASS[cls] || "", subclasses: subsOfClass(cls).map((sub) => ({ code: sub, name: MERCH_SUBCLASSES[sub].name })) })),
    assigned, items,
    misc: (miscCharges || []).filter((m) => !m.obsolete && Number(m.list) > 0 && !m.rebate && !m.lineDiscount && !m.pctOfLine)
      .map((m) => ({ code: m.code, description: m.description, list: Number(m.list), taxable: m.taxable !== false, typeName: m.typeName || "", suggestedKind: suggestMiscKind(m) })),
    lastChange: last ? { by: last.by, at: last.at } : null
  };
}

// action: 'add' | 'remove'. `label` = a product's model number as written.
export async function applyBrandMapOp({ brand, brandName = "", scope, code, itemId, action, kind = "", label = "", by = "" }, addons) {
  const bk = brandKeyOf(brand);
  if (!bk) throw new Error("Pick a brand first.");
  scope = scope === "class" ? "class" : "subclass";
  code = String(code || "").trim();
  itemId = String(itemId || "").trim().slice(0, 120);
  if (scope === "class" ? !MERCH_CLASSES[code] : !MERCH_SUBCLASSES[code]) throw new Error("Unknown merch class or subclass.");
  if (!["add", "remove"].includes(action)) throw new Error("Unknown action.");
  if (isModelId(itemId)) itemId = MODEL_PREFIX + modelKeyOf(itemId.slice(MODEL_PREFIX.length));
  if (!itemId || itemId === MODEL_PREFIX) throw new Error("Pick an item to assign.");
  const known = new Set([...(addons?.installs || []), ...(addons?.connectors || [])].map((a) => a.id));
  if (action === "add" && !known.has(itemId) && !isMiscId(itemId) && !isModelId(itemId)) throw new Error("That item isn't a product, a service item or an ePASS misc charge.");
  const pool = await getReadyPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    if (scope === "class") {
      const subs = subsOfClass(code);
      if (action === "add") {
        await client.query(`INSERT INTO shop_brand_service_map (brand_key, brand_name, scope, code, item_id, kind, label, updated_by) VALUES ($1,$2,'class',$3,$4,$5,$6,$7)
          ON CONFLICT (brand_key, scope, code, item_id) DO UPDATE SET brand_name = EXCLUDED.brand_name, mode = 'add', kind = CASE WHEN EXCLUDED.kind <> '' THEN EXCLUDED.kind ELSE shop_brand_service_map.kind END, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
          [bk, String(brandName || brand).slice(0, 80), code, itemId, isMiscId(itemId) && kind ? cleanKind(kind) : "", String(label || "").slice(0, 60), String(by || "").slice(0, 120)]);
        await client.query(`DELETE FROM shop_brand_service_map WHERE brand_key = $1 AND scope = 'subclass' AND code = ANY($2::text[]) AND item_id = $3`, [bk, subs, itemId]); // the class row covers them
      } else await client.query(`DELETE FROM shop_brand_service_map WHERE brand_key = $1 AND scope = 'class' AND code = $2 AND item_id = $3`, [bk, code, itemId]);
    } else {
      const cls = MERCH_SUBCLASSES[code].cls;
      const onClass = (await client.query(`SELECT 1 FROM shop_brand_service_map WHERE brand_key = $1 AND scope = 'class' AND code = $2 AND item_id = $3 AND mode = 'add'`, [bk, cls, itemId])).rowCount > 0;
      if (action === "add") {
        if (!onClass) await client.query(`INSERT INTO shop_brand_service_map (brand_key, brand_name, scope, code, item_id, kind, label, updated_by) VALUES ($1,$2,'subclass',$3,$4,$5,$6,$7)
          ON CONFLICT (brand_key, scope, code, item_id) DO UPDATE SET brand_name = EXCLUDED.brand_name, mode = 'add', updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
          [bk, String(brandName || brand).slice(0, 80), code, itemId, isMiscId(itemId) && kind ? cleanKind(kind) : "", String(label || "").slice(0, 60), String(by || "").slice(0, 120)]);
      } else {
        if (onClass) throw new Error("That item is assigned to the brand's whole class — remove it on the class row.");
        await client.query(`DELETE FROM shop_brand_service_map WHERE brand_key = $1 AND scope = 'subclass' AND code = $2 AND item_id = $3`, [bk, code, itemId]);
      }
    }
    if (isMiscId(itemId) && kind) await client.query(`UPDATE shop_brand_service_map SET kind = $2 WHERE item_id = $1`, [itemId, cleanKind(kind)]);
    await client.query("COMMIT");
  } catch (err) { await client.query("ROLLBACK").catch(() => {}); throw err; } finally { client.release(); }
}

// ===========================================================================
// Three kinds, required parts, and one editor for every level (Andrew 12/1).
// ===========================================================================

// ---- an item's kind, and what a service can't happen without ----
export async function listAddonKinds() {
  const pool = await getReadyPool();
  const r = await pool.query(`SELECT item_id, kind FROM shop_addon_kinds`);
  return Object.fromEntries(r.rows.filter((x) => KINDS.includes(x.kind)).map((x) => [x.item_id, x.kind]));
}
export async function setAddonKind({ itemId, kind, by = "" }) {
  itemId = String(itemId || "").trim().slice(0, 120);
  if (!itemId) throw new Error("Pick an item.");
  if (isModelId(itemId)) throw new Error("A product sold by model number is always an accessory.");
  if (!KINDS.includes(kind)) throw new Error("Choose service, connector or accessory.");
  const pool = await getReadyPool();
  await pool.query(`INSERT INTO shop_addon_kinds (item_id, kind, updated_by) VALUES ($1,$2,$3)
    ON CONFLICT (item_id) DO UPDATE SET kind = EXCLUDED.kind, updated_by = EXCLUDED.updated_by, updated_at = NOW()`, [itemId, kind, String(by || "").slice(0, 120)]);
  // an ePASS misc charge also carries its kind on its rows (the first editors' way): keep the two in step
  if (isMiscId(itemId)) {
    await pool.query(`UPDATE shop_service_map SET kind = $2 WHERE item_id = $1`, [itemId, cleanKind(kind)]);
    await pool.query(`UPDATE shop_brand_service_map SET kind = $2 WHERE item_id = $1`, [itemId, cleanKind(kind)]);
  }
}
export async function listServiceRequires() {
  const pool = await getReadyPool();
  const r = await pool.query(`SELECT install_id, groups, updated_by, updated_at FROM shop_service_requires`);
  return Object.fromEntries(r.rows.map((x) => [x.install_id, { groups: cleanGroups(x.groups), by: x.updated_by || "", at: x.updated_at?.toISOString?.() || "" }]));
}
const cleanGroups = (groups) => (Array.isArray(groups) ? groups : []).slice(0, 6)
  .map((g) => [...new Set((Array.isArray(g) ? g : []).map((id) => String(id || "").trim().slice(0, 120)).filter(Boolean))].slice(0, 8))
  .filter((g) => g.length);
// groups = [[itemId, ...], ...] replaces the file's entry for that service ([] = it needs nothing);
// groups = null puts the file's entry back.
export async function setServiceRequires({ installId, groups, by = "" }) {
  installId = String(installId || "").trim().slice(0, 120);
  if (!installId) throw new Error("Pick a service.");
  const pool = await getReadyPool();
  if (groups === null) { await pool.query(`DELETE FROM shop_service_requires WHERE install_id = $1`, [installId]); return; }
  await pool.query(`INSERT INTO shop_service_requires (install_id, groups, updated_by) VALUES ($1,$2::jsonb,$3)
    ON CONFLICT (install_id) DO UPDATE SET groups = EXCLUDED.groups, updated_by = EXCLUDED.updated_by, updated_at = NOW()`, [installId, JSON.stringify(cleanGroups(groups)), String(by || "").slice(0, 120)]);
}

// The last step in building the shop's add-on data: put every item in the list its kind says, sort each
// class, subclass, brand and file rule's items the same way, and lay the edited "can't happen without" rules
// over the file's. With no kind changed and no rule edited this returns what it was given, plus an empty
// `accessories` list.
export function finishAddons(addons, { kinds = {}, requires = {} } = {}) {
  if (!addons) return addons;
  const all = [...(addons.installs || []), ...(addons.connectors || []), ...(addons.accessories || [])];
  const kindOf = new Map(all.map((a) => [a.id, typeToKind(a.type)]));
  for (const a of addons.installs || []) kindOf.set(a.id, "service");
  for (const a of addons.connectors || []) kindOf.set(a.id, "connector");
  let moved = false;
  for (const [id, kind] of Object.entries(kinds || {})) if (kindOf.has(id) && KINDS.includes(kind) && kindOf.get(id) !== kind) { kindOf.set(id, kind); moved = true; }
  let out = { ...addons, accessories: addons.accessories || [] };
  if (moved) {
    const ofKind = (kind) => all.filter((a) => kindOf.get(a.id) === kind).map((a) => (a.type === kindToType(kind) ? a : { ...a, type: kindToType(kind) }));
    const regroup = (e) => {
      if (!e || typeof e !== "object") return e;
      const ids = [...new Set([...(e.installs || []), ...(e.connectors || []), ...(e.accessories || [])])];
      const of = (kind) => ids.filter((id) => kindOf.get(id) === kind);
      const unknown = (list) => (list || []).filter((id) => !kindOf.has(id)); // ids the lists don't know stay where they were
      return { ...e, installs: [...of("service"), ...unknown(e.installs)], connectors: [...of("connector"), ...unknown(e.connectors)], accessories: of("accessory") };
    };
    const each = (map) => (map && typeof map === "object" ? Object.fromEntries(Object.entries(map).map(([k, e]) => [k, regroup(e)])) : map);
    out = { ...out, installs: ofKind("service"), connectors: ofKind("connector"), accessories: ofKind("accessory"),
      ...(addons.bySubclass ? { bySubclass: each(addons.bySubclass) } : {}), ...(addons.baseBySubclass ? { baseBySubclass: each(addons.baseBySubclass) } : {}),
      ...(addons.byProduct ? { byProduct: each(addons.byProduct) } : {}), ...(addons.byBrand ? { byBrand: each(addons.byBrand) } : {}),
      ...(Array.isArray(addons.variants) ? { variants: addons.variants.map(regroup) } : {}) };
  }
  const edited = Object.entries(requires || {});
  if (edited.length) {
    const req = { ...(addons.requires || {}) };
    for (const [installId, rule] of edited) {
      const groups = cleanGroups(rule?.groups ?? rule).map((g) => g.filter((id) => kindOf.has(id))).filter((g) => g.length);
      if (groups.length) req[installId] = groups; else delete req[installId];
    }
    out = { ...out, requires: req };
  }
  return out;
}

// ---- one change, at any level ----
// brand = "" -> the class layer (every brand); else the brand layer.
// action: 'assign'  put the item here
//         'remove'  take it away here: its own row goes; an item that comes from higher up is opted out here
//         'restore' undo an opt-out here
// `addonsFile` is the file as written (every service item and part is in its two lists, whatever its kind is now).
export async function applyAddonMapOp({ brand = "", brandName = "", scope, code, itemId, action, kind = "", label = "", by = "" }, addonsFile) {
  if (!["assign", "remove", "restore"].includes(action)) throw new Error("Unknown action.");
  const bk = brandKeyOf(brand);
  const itemKind = KINDS.includes(kind) ? kind : "";
  if (!bk) {
    await applyServiceMapOp({ scope, code, itemId, action: action === "remove" ? "remove" : "add", kind: itemKind, label, by }, addonsFile);
  } else {
    scope = scope === "class" ? "class" : "subclass";
    code = String(code || "").trim();
    itemId = String(itemId || "").trim().slice(0, 120);
    if (scope === "class" ? !MERCH_CLASSES[code] : !MERCH_SUBCLASSES[code]) throw new Error("Unknown merch class or subclass.");
    if (isModelId(itemId)) itemId = MODEL_PREFIX + modelKeyOf(itemId.slice(MODEL_PREFIX.length));
    if (!itemId || itemId === MODEL_PREFIX) throw new Error("Pick an item to assign.");
    const known = new Set([...(addonsFile?.installs || []), ...(addonsFile?.connectors || [])].map((a) => a.id));
    if (action === "assign" && !known.has(itemId) && !isMiscId(itemId) && !isModelId(itemId)) throw new Error("That item isn't a product, a service item or an ePASS misc charge.");
    const who = String(by || "").slice(0, 120), name = String(brandName || brand).slice(0, 80);
    const pool = await getReadyPool();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const put = (mode) => client.query(
        `INSERT INTO shop_brand_service_map (brand_key, brand_name, scope, code, item_id, mode, kind, label, updated_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         ON CONFLICT (brand_key, scope, code, item_id) DO UPDATE SET brand_name = EXCLUDED.brand_name, mode = EXCLUDED.mode, kind = CASE WHEN EXCLUDED.kind <> '' THEN EXCLUDED.kind ELSE shop_brand_service_map.kind END,
           label = CASE WHEN EXCLUDED.label <> '' THEN EXCLUDED.label ELSE shop_brand_service_map.label END, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
        [bk, name, scope, code, itemId, mode, isMiscId(itemId) && itemKind ? cleanKind(itemKind) : "", isModelId(itemId) ? String(label || "").slice(0, 60) : "", who]);
      const mine = (await client.query(`SELECT mode FROM shop_brand_service_map WHERE brand_key = $1 AND scope = $2 AND code = $3 AND item_id = $4`, [bk, scope, code, itemId])).rows[0]?.mode || "";
      if (action === "assign") {
        await put("add");
        // the brand's class row covers its subclasses: their own rows for the item (added or opted out) are moot
        if (scope === "class") await client.query(`DELETE FROM shop_brand_service_map WHERE brand_key = $1 AND scope = 'subclass' AND code = ANY($2::text[]) AND item_id = $3`, [bk, subsOfClass(code), itemId]);
      } else if (action === "remove") {
        if (mine === "add") await client.query(`DELETE FROM shop_brand_service_map WHERE brand_key = $1 AND scope = $2 AND code = $3 AND item_id = $4`, [bk, scope, code, itemId]);
        else await put("exclude"); // it comes from the class layer or the brand's class row: this brand doesn't get it here
      } else if (mine === "exclude") {
        await client.query(`DELETE FROM shop_brand_service_map WHERE brand_key = $1 AND scope = $2 AND code = $3 AND item_id = $4`, [bk, scope, code, itemId]);
      }
      await client.query("COMMIT");
    } catch (err) { await client.query("ROLLBACK").catch(() => {}); throw err; } finally { client.release(); }
  }
  // an ePASS misc charge is given its kind as it is added; that is its kind everywhere it is assigned
  if (itemKind && action === "assign" && isMiscId(String(itemId || "").trim())) await setAddonKind({ itemId: String(itemId).trim(), kind: itemKind, by });
}

// ---- the editor's view: every level at once ----
// `addons`: the shop's finished add-on data (kinds applied); `addonsFile`: the file as written;
// `brands`: [{ key, name, subclasses }]; `productInfo(key)` -> { model, brand, description, available, price }.
export function addonMapView({ addonsFile, addons, rows = [], brandRows = [], misc = [], kinds = {}, requires = {}, brands = [], productInfo = () => null }) {
  const seeded = isSeeded(rows);
  const liveRows = seeded ? rows : seedRowsFromFile(addonsFile);
  const resolved = resolveRows(liveRows);
  const miscByCode = new Map((misc || []).map((m) => [String(m.code), m]));
  const fileKind = new Map([...(addonsFile?.installs || []).map((a) => [a.id, "service"]), ...(addonsFile?.connectors || []).map((a) => [a.id, "connector"])]);
  const legacyKind = {}; for (const r of [...liveRows, ...brandRows]) if (r.kind) legacyKind[r.itemId] = typeToKind(cleanKind(r.kind));
  const labels = {}; for (const r of [...liveRows, ...brandRows]) if (r.label) labels[r.itemId] = r.label;
  const items = {};
  for (const a of [...(addonsFile?.installs || []), ...(addonsFile?.connectors || [])]) {
    const def = fileKind.get(a.id);
    items[a.id] = { id: a.id, name: a.name, price: a.price, taxable: a.taxable !== false, kind: KINDS.includes(kinds[a.id]) ? kinds[a.id] : def, defaultKind: def, source: def === "service" ? "netsuite" : "part" };
  }
  const used = new Set([...liveRows.filter((r) => r.scope !== "meta").map((r) => r.itemId), ...brandRows.map((r) => r.itemId)]);
  for (const id of used) {
    if (items[id]) continue;
    if (isMiscId(id)) {
      const m = miscByCode.get(id.slice(MISC_PREFIX.length));
      const def = legacyKind[id] || "connector";
      const live = m && !m.obsolete && Number(m.list) > 0;
      items[id] = { id, name: String(m?.description || id.slice(MISC_PREFIX.length)).trim(), price: live ? Math.round(Number(m.list) * 100) / 100 : null, taxable: m ? m.taxable !== false : true,
        kind: KINDS.includes(kinds[id]) ? kinds[id] : def, defaultKind: def, source: "epass-misc", code: id.slice(MISC_PREFIX.length),
        ...(live ? {} : { unavailable: m ? (m.obsolete ? "obsolete in ePASS" : "no list price in ePASS") : "not in the ePASS feed" }) };
    } else if (isModelId(id)) {
      const key = id.slice(MODEL_PREFIX.length), info = productInfo(key) || {};
      items[id] = { id, kind: "accessory", defaultKind: "accessory", source: "product", fixedKind: true, model: info.model || labels[id] || key, name: info.description || labels[id] || key, brand: info.brand || "", available: Number(info.available) || 0, price: info.price ?? null };
    } else items[id] = { id, name: id, price: null, kind: "connector", defaultKind: "connector", source: "part", missing: true };
  }
  // the brand layer: brandKey -> { class: { code: { add, exclude } }, subclass: { code: { add, exclude } } }
  const brandMap = {}, counts = {}, names = {};
  for (const r of brandRows) {
    names[r.brandKey] = r.brandName;
    counts[r.brandKey] = (counts[r.brandKey] || 0) + 1;
    const level = (brandMap[r.brandKey] ||= { class: {}, subclass: {} })[r.scope === "class" ? "class" : "subclass"];
    ((level[r.code] ||= { add: [], exclude: [] })[r.mode === "exclude" ? "exclude" : "add"]).push(r.itemId);
  }
  const knownBrands = new Map(brands.map((b) => [b.key, b]));
  for (const bk of Object.keys(names)) if (!knownBrands.has(bk)) knownBrands.set(bk, { key: bk, name: names[bk], subclasses: [] });
  const edits = Object.entries(requires || {});
  const stamps = [...rows.filter((r) => r.scope !== "meta"), ...brandRows, ...edits.map(([, v]) => v)].filter((r) => r?.at).sort((a, b) => b.at.localeCompare(a.at));
  return {
    seeded,
    categories: Object.entries(MERCH_CATEGORIES).map(([code, name]) => ({ code, name })),
    classes: Object.keys(MERCH_CLASSES).map((cls) => ({ code: cls, name: MERCH_CLASSES[cls], category: MERCH_CATEGORY_BY_CLASS[cls] || "", subclasses: subsOfClass(cls).map((sub) => ({ code: sub, name: MERCH_SUBCLASSES[sub].name })) })),
    brands: [...knownBrands.values()].map((b) => ({ key: b.key, name: b.name, subclasses: b.subclasses || [], assigned: counts[b.key] || 0 })).sort((a, b) => a.name.localeCompare(b.name)),
    items,
    map: { class: resolved.classItems, subOwn: resolved.subOwn, subExcluded: resolved.subExcluded },
    brandMap,
    requires: addons?.requires || {}, requiresEdited: edits.map(([id]) => id), requiresFile: addonsFile?.requires || {},
    // rules that still live in data/shop-addons.json and apply on top: shown, not edited here
    fileRules: {
      variants: (addonsFile?.variants || []).map((v) => ({ key: v.key, label: v.label || v.key, subclass: String(v.subclass || ""), brands: v.brands || [], modelPattern: v.modelPattern || "", installs: v.installs || [] })),
      panelPairs: addonsFile?.panelPairs || []
    },
    misc: (misc || []).filter((m) => !m.obsolete && Number(m.list) > 0 && !m.rebate && !m.lineDiscount && !m.pctOfLine)
      .map((m) => ({ code: m.code, description: m.description, list: Number(m.list), taxable: m.taxable !== false, typeName: m.typeName || "", minutes: Number(m.minutes) || 0, suggestedKind: typeToKind(suggestMiscKind(m)) })),
    lastChange: stamps[0] ? { by: stamps[0].by || "", at: stamps[0].at } : null
  };
}
