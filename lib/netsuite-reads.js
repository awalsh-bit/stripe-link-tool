// ---------------------------------------------------------------------------
// What Agility reads through the NetSuite link (lib/netsuite.js). Each read is
// a few SELECTs. Kept for ten minutes so a page can be reopened without asking
// NetSuite again. The price levels come back as counts. One read, for Brand
// Pricing Strategy, brings back prices: a brand's selling prices as they are in
// NetSuite today, to set beside the ones its file would make. Another, for a
// send from that page (12/27), brings back what a list of items is, their
// prices and their cost rows: dealer cost, so executives only. Two more, for
// Model Replacements (12/27): the items that go by a list of models, with
// their Lifecycle Status and Replacement Model, and the Lifecycle Status list
// itself. No price or cost in those two. No customer is read here.
//
// Price levels (Andrew 12/26: "I want to pull the price levels from NetSuite
// that we've created by brand"): every level, how many items carry a price at
// it, how many have a cost row in Purchase Rate Mapping, and the same by brand.
// Brands are grouped by their assigned supplier (Andrew 12/26: "group the brand
// view by assigned supplier"): the Primary Supplier most of the brand's items carry.
// ---------------------------------------------------------------------------
import { suiteql, NetSuiteError } from "./netsuite.js";

const KEEP_MS = 10 * 60 * 1000;
export const NO_BRAND = "No brand"; // items with no brand; lib/brand-pricing.js leaves them out
// A failure that only means "this role cannot read that": the read carries on without it.
const soft = (err) => err instanceof NetSuiteError && !["not_configured", "sign_in", "unreachable", "busy"].includes(err.kind);
const num = (v) => Number(v) || 0;
const text = (v) => String(v ?? "").trim();

let kept = null; // { at, data }
let reading = null;

async function readNow() {
  // 1. Every level NetSuite has. Needs the Accounting Lists permission; without it only the levels in use are known.
  let all = null;
  try { all = await suiteql("SELECT id, name, isinactive FROM pricelevel"); }
  catch (err) { if (!soft(err)) throw err; }
  // 2. Prices on items, by level and by brand.
  const priced = await suiteql("SELECT p.pricelevel AS id, p.pricelevelname AS name, COUNT(*) AS item_rows, SUM(CASE WHEN p.price > 0 THEN 1 ELSE 0 END) AS priced FROM itemprice p GROUP BY p.pricelevel, p.pricelevelname");
  const pricedByBrand = await suiteql("SELECT BUILTIN.DF(i.custitem_waca_brand) AS brand, p.pricelevel AS id, COUNT(DISTINCT CASE WHEN p.price > 0 THEN i.id END) AS priced FROM itemprice p JOIN item i ON i.id = p.item GROUP BY BUILTIN.DF(i.custitem_waca_brand), p.pricelevel");
  // 3. Cost rows (Purchase Rate Mapping), by level and by brand.
  const cost = await suiteql("SELECT m.custrecord_prm_pricelevel AS id, BUILTIN.DF(m.custrecord_prm_pricelevel) AS name, COUNT(DISTINCT m.custrecord_prm_item) AS items FROM customrecord_ns_prm m WHERE m.custrecord_prm_item IS NOT NULL GROUP BY m.custrecord_prm_pricelevel, BUILTIN.DF(m.custrecord_prm_pricelevel)");
  const costByBrand = await suiteql("SELECT BUILTIN.DF(i.custitem_waca_brand) AS brand, m.custrecord_prm_pricelevel AS id, COUNT(DISTINCT m.custrecord_prm_item) AS items FROM customrecord_ns_prm m JOIN item i ON i.id = m.custrecord_prm_item GROUP BY BUILTIN.DF(i.custitem_waca_brand), m.custrecord_prm_pricelevel");

  // 4. Each brand's suppliers, with how many of its items carry each. Named from the supplier record where the
  //    role can read it; otherwise only the supplier's number is known (the item shows "0013").
  let supplied = [];
  try { supplied = await suiteql("SELECT BUILTIN.DF(i.custitem_waca_brand) AS brand, v.entityid AS code, v.companyname AS name, COUNT(*) AS items FROM item i JOIN vendor v ON v.id = i.custitem8 GROUP BY BUILTIN.DF(i.custitem_waca_brand), v.entityid, v.companyname"); }
  catch (err) {
    if (!soft(err)) throw err;
    try { supplied = await suiteql("SELECT BUILTIN.DF(i.custitem_waca_brand) AS brand, BUILTIN.DF(i.custitem8) AS code, COUNT(*) AS items FROM item i WHERE i.custitem8 IS NOT NULL GROUP BY BUILTIN.DF(i.custitem_waca_brand), BUILTIN.DF(i.custitem8)"); }
    catch (err2) { if (!soft(err2)) throw err2; }
  }
  const supplierOf = new Map(); // brand -> { code, name, items }: the supplier most of its items carry
  for (const r of supplied) {
    const b = text(r.brand) || NO_BRAND, name = text(r.name);
    let code = text(r.code);
    if (name && code.toLowerCase().endsWith(name.toLowerCase())) code = code.slice(0, code.length - name.length).trim(); // "0013 Sub-Zero Group" -> "0013"
    if ((code || name) && (!supplierOf.has(b) || num(r.items) > supplierOf.get(b).items)) supplierOf.set(b, { code, name, items: num(r.items) });
  }

  const levels = new Map();
  const level = (id, name) => {
    const key = text(id);
    if (!key) return null;
    if (!levels.has(key)) levels.set(key, { id: key, name: text(name), inactive: false, priced: 0, costItems: 0, brands: [] });
    const l = levels.get(key);
    if (!l.name && text(name)) l.name = text(name);
    return l;
  };
  for (const r of all || []) { const l = level(r.id, r.name); if (l) l.inactive = text(r.isinactive) === "T"; }
  for (const r of priced) { const l = level(r.id, r.name); if (l) l.priced = num(r.priced); }
  for (const r of cost) { const l = level(r.id, r.name); if (l) l.costItems = num(r.items); }

  const brands = new Map();
  const cell = (brand, id) => {
    const b = text(brand) || NO_BRAND, key = text(id);
    if (!levels.has(key)) return null;
    if (!brands.has(b)) brands.set(b, new Map());
    if (!brands.get(b).has(key)) brands.get(b).set(key, { id: key, name: levels.get(key).name, priced: 0, costItems: 0 });
    return brands.get(b).get(key);
  };
  for (const r of pricedByBrand) { const c = cell(r.brand, r.id); if (c) c.priced = num(r.priced); }
  for (const r of costByBrand) { const c = cell(r.brand, r.id); if (c) c.costItems = num(r.items); }

  const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
  const brandList = [...brands.entries()]
    .map(([brand, cells]) => ({ brand, levels: [...cells.values()].filter((c) => c.priced || c.costItems).sort((a, b) => b.priced - a.priced || (Number(a.id) - Number(b.id)) || byName(a, b)) })) // ties in NetSuite's own order: Base Price first
    .filter((b) => b.levels.length)
    .map((b) => ({ ...b, supplier: supplierOf.get(b.brand)?.name || supplierOf.get(b.brand)?.code || "", items: Math.max(...b.levels.map((c) => Math.max(c.priced, c.costItems))) }))
    .sort((a, b) => (a.brand === NO_BRAND) - (b.brand === NO_BRAND) || b.items - a.items || a.brand.localeCompare(b.brand));
  for (const b of brandList) for (const c of b.levels) levels.get(c.id).brands.push({ brand: b.brand, priced: c.priced, costItems: c.costItems });

  const levelList = [...levels.values()].sort((a, b) => b.priced - a.priced || b.costItems - a.costItems || byName(a, b));
  // By supplier: suppliers A to Z, brands A to Z under each, brands with no supplier last.
  const natural = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
  const groups = new Map();
  for (const b of brandList) {
    const s = supplierOf.get(b.brand) || { code: "", name: "" }, key = s.code || s.name;
    if (!groups.has(key)) groups.set(key, { code: s.code, name: s.name, brands: [] });
    groups.get(key).brands.push(b);
  }
  const supplierList = [...groups.values()]
    .map((g) => ({ ...g, brands: [...g.brands].sort((a, b) => (a.brand === NO_BRAND) - (b.brand === NO_BRAND) || natural(a.brand, b.brand)) }))
    .sort((a, b) => !(a.code || a.name) - !(b.code || b.name) || natural(a.name || a.code, b.name || b.code));
  // Brands with items and no price at any level yet (SKS, True). Not on the lists above, which count prices; Brand
  // Pricing Strategy needs them, since their first price file has to go somewhere.
  const unpriced = [...supplierOf].filter(([b]) => b !== NO_BRAND && !brandList.some((x) => x.brand === b)).map(([brand, s]) => ({ brand, code: s.code, name: s.name, items: s.items }));
  // Nothing known about suppliers (the role can read neither): no groups, and the page lists brands as before.
  if (!supplierOf.size) supplierList.length = 0;
  return {
    readAt: new Date().toISOString(),
    complete: Array.isArray(all), // false: the role cannot list levels, so one with no price and no cost row is missing
    levels: levelList,
    brands: brandList,
    suppliers: supplierList,
    unpriced
  };
}

export async function netsuitePriceLevels({ refresh = false } = {}) {
  if (!refresh && kept && Date.now() - kept.at < KEEP_MS) return kept.data;
  if (reading) return reading; // two people opening the page share one read
  reading = (async () => { const data = await readNow(); kept = { at: Date.now(), data }; return data; })();
  try { return await reading; } finally { reading = null; }
}

// The last read, however old, or null. For a save that only needs to know which brands and levels NetSuite has
// (lib/brand-pricing.js): it should not wait on NetSuite.
export const netsuitePriceLevelsKept = () => (kept ? kept.data : null);

// One brand's selling prices as NetSuite has them today: { at, prices: { "<item>": { "<level>": price } } }.
// brand is NetSuite's own spelling. Kept ten minutes. For executives' eyes (Brand Pricing Strategy).
const brandPrices = new Map(); // brand -> { at, data } or { reading }
export async function netsuiteBrandPrices(brand, { refresh = false } = {}) {
  const had = brandPrices.get(brand);
  if (had?.reading) return had.reading;
  if (!refresh && had && Date.now() - had.at < KEEP_MS) return had.data;
  const reading = (async () => {
    const rows = await suiteql(`SELECT p.item AS item, p.pricelevel AS id, p.price AS price FROM itemprice p JOIN item i ON i.id = p.item WHERE BUILTIN.DF(i.custitem_waca_brand) = '${text(brand).replace(/'/g, "''")}' AND p.price > 0 ORDER BY p.item, p.pricelevel`, { maxRows: 100000 });
    const prices = {};
    for (const r of rows) (prices[text(r.item)] ||= {})[text(r.id)] = num(r.price);
    return { at: new Date().toISOString(), prices };
  })();
  brandPrices.set(brand, { reading });
  try { const data = await reading; brandPrices.set(brand, { at: Date.now(), data }); return data; }
  catch (err) { if (had?.data) brandPrices.set(brand, had); else brandPrices.delete(brand); throw err; }
}

// For a send (lib/brand-pricing-send.js): what NetSuite holds this minute for a list of items. Never kept: a send
// starts from what is there now, and checks itself against what is there afterwards.
//   items   { "<item>": { name, type, inactive } }   type: the kind of record a price is sent to, "" when it is neither
//           an inventory item nor a serialized one
//   prices  { "<item>": { "<level>": price } }        prices above zero
//   costs   { "<item>": { "<level>": [{ row, rate }] } }   Purchase Rate Mapping. More than one row is NetSuite's own muddle.
// ids: NetSuite item numbers. Anything that is not a number is left out, so nothing typed can reach the question.
const listsOf = (ids) => { const all = [...new Set((ids || []).map(text).filter((v) => /^[1-9]\d{0,11}$/.test(v)))], out = []; for (let k = 0; k < all.length; k += 900) out.push(all.slice(k, k + 900).join(", ")); return out; }; // NetSuite takes 1,000 in a list
export async function netsuiteCostRowsNow(ids) {
  const costs = {};
  for (const list of listsOf(ids)) for (const r of await suiteql(`SELECT m.id AS id, m.custrecord_prm_item AS item, m.custrecord_prm_pricelevel AS lvl, m.custrecord_prm_porate AS rate FROM customrecord_ns_prm m WHERE m.custrecord_prm_item IN (${list}) ORDER BY m.id`, { maxRows: 100000 })) (((costs[text(r.item)] ||= {})[text(r.lvl)]) ||= []).push({ row: text(r.id), rate: num(r.rate) });
  return costs;
}
export async function netsuiteItemsNow(ids) {
  const items = {}, prices = {};
  for (const list of listsOf(ids)) {
    for (const r of await suiteql(`SELECT i.id AS id, i.itemid AS name, i.itemtype AS itemtype, i.isserialitem AS serial, i.islotitem AS lot, i.isinactive AS inactive FROM item i WHERE i.id IN (${list})`)) {
      const plain = text(r.itemtype) === "InvtPart" && text(r.lot) !== "T";
      items[text(r.id)] = { name: text(r.name), type: !plain ? "" : text(r.serial) === "T" ? "serializedInventoryItem" : "inventoryItem", inactive: text(r.inactive) === "T" };
    }
    for (const r of await suiteql(`SELECT p.item AS item, p.pricelevel AS id, p.price AS price FROM itemprice p WHERE p.item IN (${list}) ORDER BY p.item, p.pricelevel`, { maxRows: 100000 })) if (num(r.price) > 0) (prices[text(r.item)] ||= {})[text(r.id)] = num(r.price);
  }
  return { at: new Date().toISOString(), items, prices, costs: await netsuiteCostRowsNow(ids) };
}

// For Model Replacements (12/27/2026): the items NetSuite has for a list of models, each with its Lifecycle Status
// and Replacement Model. A model is matched the way a pointer is, on its letters and digits alone (UC-15IP is
// UC15IP), so nothing but A to Z and 0 to 9 goes into that question. A model NetSuite writes with some other mark
// in it (a plus, a bracket) is then asked for by its own spelling, when that spelling is plain. Never kept.
//   { "<KEY>": [{ id, name, type, inactive, status, statusName, replacement }] }
//   type: the kind of record a change is sent to, "" when it is not a plain inventory or serialized item.
//   Two entries under one key: two items in NetSuite go by that model.
const modelKey = (v) => text(v).toUpperCase().replace(/[^0-9A-Z]/g, "");
const BARE_NAME = "REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(UPPER(i.itemid), '-', ''), ' ', ''), '/', ''), '.', ''), '_', '')";
const MODEL_ITEMS = "SELECT i.id AS id, i.itemid AS name, i.itemtype AS itemtype, i.isserialitem AS serial, i.islotitem AS lot, i.isinactive AS inactive, i.custitem34 AS status, BUILTIN.DF(i.custitem34) AS statusname, i.custitemwaca_replacement_model AS replacement FROM item i WHERE";
const PLAIN_SPELLING = /^[A-Z0-9][A-Z0-9 ._\/+#&()-]{0,79}$/; // no quote, nothing that could end the text it is put in
export async function netsuiteModelItems(models) {
  const spelled = new Map(); // key -> the spellings asked for
  for (const m of models || []) { const key = modelKey(m); if (key && key.length <= 80) { if (!spelled.has(key)) spelled.set(key, new Set()); spelled.get(key).add(text(m).toUpperCase()); } }
  const out = {}, seen = new Set();
  const take = (rows) => {
    for (const r of rows) {
      const key = modelKey(r.name), id = text(r.id);
      if (!spelled.has(key) || seen.has(id)) continue;
      seen.add(id);
      const plain = text(r.itemtype) === "InvtPart" && text(r.lot) !== "T";
      (out[key] ||= []).push({ id, name: text(r.name), type: !plain ? "" : text(r.serial) === "T" ? "serializedInventoryItem" : "inventoryItem", inactive: text(r.inactive) === "T", status: text(r.status), statusName: text(r.statusname), replacement: text(r.replacement) });
    }
  };
  const keys = [...spelled.keys()];
  let bare = true; // false: NetSuite would not answer the letters-and-digits question, so every model is asked for by its spelling
  for (let k = 0; k < keys.length && bare; k += 400) {
    try { take(await suiteql(`${MODEL_ITEMS} ${BARE_NAME} IN (${keys.slice(k, k + 400).map((x) => `'${x}'`).join(", ")})`)); }
    catch (err) { if (!(err instanceof NetSuiteError) || err.kind !== "bad_answer") throw err; bare = false; }
  }
  const names = [...new Set(keys.filter((key) => !out[key]).flatMap((key) => [...spelled.get(key)]).filter((n) => PLAIN_SPELLING.test(n) && (!bare || modelKey(n) !== n)))];
  for (let k = 0; k < names.length; k += 400) take(await suiteql(`${MODEL_ITEMS} UPPER(i.itemid) IN (${names.slice(k, k + 400).map((x) => `'${x}'`).join(", ")})`));
  return out;
}

// NetSuite's Lifecycle Status list, the list behind an item's Lifecycle Status field: [{ id, name }], live values
// only. Kept ten minutes. If the role cannot read the list itself, the three statuses a retired model can be given
// are used as they stood on 12/27/2026. A send reads the item back afterwards, so a list that has changed since
// shows at once.
const LIFECYCLE_LIST = "customlist1280";
const LIFECYCLE_AS_READ = [{ id: "5", name: "Discontinued" }, { id: "6", name: "Limited Supply" }, { id: "7", name: "Obsolete" }];
let lifecycle = null; // { at, data }
export async function netsuiteLifecycleStatuses({ refresh = false } = {}) {
  if (!refresh && lifecycle && Date.now() - lifecycle.at < KEEP_MS) return lifecycle.data;
  let data = null;
  try { data = (await suiteql(`SELECT id, name, isinactive FROM ${LIFECYCLE_LIST}`)).filter((r) => text(r.isinactive) !== "T").map((r) => ({ id: text(r.id), name: text(r.name) })).filter((s) => /^[1-9]\d{0,3}$/.test(s.id) && s.name); }
  catch (err) { if (!soft(err)) throw err; }
  if (!data || !data.length) data = LIFECYCLE_AS_READ.map((s) => ({ ...s }));
  lifecycle = { at: Date.now(), data };
  return data;
}

// Tests only.
export function netsuiteReadsForget() { kept = null; reading = null; brandPrices.clear(); lifecycle = null; }
