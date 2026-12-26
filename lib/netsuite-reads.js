// ---------------------------------------------------------------------------
// What Agility reads through the NetSuite link (lib/netsuite.js). Each read is
// a few SELECTs and comes back as counts: no price, no cost and no customer is
// read here. Kept for ten minutes so a page can be reopened without asking
// NetSuite again.
//
// Price levels (Andrew 12/26: "I want to pull the price levels from NetSuite
// that we've created by brand"): every level, how many items carry a price at
// it, how many have a cost row in Purchase Rate Mapping, and the same by brand.
// ---------------------------------------------------------------------------
import { suiteql, NetSuiteError } from "./netsuite.js";

const KEEP_MS = 10 * 60 * 1000;
const NO_BRAND = "No brand";
const num = (v) => Number(v) || 0;
const text = (v) => String(v ?? "").trim();

let kept = null; // { at, data }
let reading = null;

async function readNow() {
  // 1. Every level NetSuite has. Needs the Accounting Lists permission; without it only the levels in use are known.
  let all = null;
  try { all = await suiteql("SELECT id, name, isinactive FROM pricelevel"); }
  catch (err) { if (!(err instanceof NetSuiteError) || err.kind === "not_configured" || err.kind === "sign_in" || err.kind === "unreachable" || err.kind === "busy") throw err; }
  // 2. Prices on items, by level and by brand.
  const priced = await suiteql("SELECT p.pricelevel AS id, p.pricelevelname AS name, COUNT(*) AS item_rows, SUM(CASE WHEN p.price > 0 THEN 1 ELSE 0 END) AS priced FROM itemprice p GROUP BY p.pricelevel, p.pricelevelname");
  const pricedByBrand = await suiteql("SELECT BUILTIN.DF(i.custitem_waca_brand) AS brand, p.pricelevel AS id, COUNT(DISTINCT CASE WHEN p.price > 0 THEN i.id END) AS priced FROM itemprice p JOIN item i ON i.id = p.item GROUP BY BUILTIN.DF(i.custitem_waca_brand), p.pricelevel");
  // 3. Cost rows (Purchase Rate Mapping), by level and by brand.
  const cost = await suiteql("SELECT m.custrecord_prm_pricelevel AS id, BUILTIN.DF(m.custrecord_prm_pricelevel) AS name, COUNT(DISTINCT m.custrecord_prm_item) AS items FROM customrecord_ns_prm m WHERE m.custrecord_prm_item IS NOT NULL GROUP BY m.custrecord_prm_pricelevel, BUILTIN.DF(m.custrecord_prm_pricelevel)");
  const costByBrand = await suiteql("SELECT BUILTIN.DF(i.custitem_waca_brand) AS brand, m.custrecord_prm_pricelevel AS id, COUNT(DISTINCT m.custrecord_prm_item) AS items FROM customrecord_ns_prm m JOIN item i ON i.id = m.custrecord_prm_item GROUP BY BUILTIN.DF(i.custitem_waca_brand), m.custrecord_prm_pricelevel");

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
    .map((b) => ({ ...b, items: Math.max(...b.levels.map((c) => Math.max(c.priced, c.costItems))) }))
    .sort((a, b) => (a.brand === NO_BRAND) - (b.brand === NO_BRAND) || b.items - a.items || a.brand.localeCompare(b.brand));
  for (const b of brandList) for (const c of b.levels) levels.get(c.id).brands.push({ brand: b.brand, priced: c.priced, costItems: c.costItems });

  const levelList = [...levels.values()].sort((a, b) => b.priced - a.priced || b.costItems - a.costItems || byName(a, b));
  return {
    readAt: new Date().toISOString(),
    complete: Array.isArray(all), // false: the role cannot list levels, so one with no price and no cost row is missing
    levels: levelList,
    brands: brandList
  };
}

export async function netsuitePriceLevels({ refresh = false } = {}) {
  if (!refresh && kept && Date.now() - kept.at < KEEP_MS) return kept.data;
  if (reading) return reading; // two people opening the page share one read
  reading = (async () => { const data = await readNow(); kept = { at: Date.now(), data }; return data; })();
  try { return await reading; } finally { reading = null; }
}

// Tests only.
export function netsuiteReadsForget() { kept = null; reading = null; }
