// ---------------------------------------------------------------------------
// Brand Pricing Strategy (Andrew 12/26: "I think we need a brand pricing
// strategy page", "I want to pull the price levels from NetSuite that we've
// created by brand and then set either Builder UMRP, or cost plus, or discount
// from MAP, etc."; 12/27: "add the import for each brand with all of the
// pricing columns and then I can choose which columns to use for price and or
// cost, markup or discount for each price level").
//
// One row per NetSuite brand: where its cost comes from, and for each of its
// price levels how the price is arrived at. THIS FILE HOLDS THE RULES. The
// brand's price file, and the prices a rule makes from it, are in
// lib/brand-pricing-file.js. Nothing here changes a price in NetSuite, in
// ePASS or on the shop. A rule can hold a percent over cost, which is why the
// page is for executives only.
//
// Table (made on first use): brand_pricing_rules.
// See docs/netsuite/brand-pricing-strategy.md.
// ---------------------------------------------------------------------------

import { getPostgresPool } from "./data-postgres.js";
import { NO_BRAND } from "./netsuite-reads.js";

export const say = (message) => Object.assign(new Error(message), { plain: true });
export const clean = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
// A brand is the same brand whatever its capitals, spaces and punctuation ("Fisher & Paykel", "FISHER AND PAYKEL").
export const brandPricingKey = (v) => String(v || "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
// A heading is the same heading whatever its capitals, spaces and punctuation, so a rule outlives the next edition of a file.
export const headKey = (v) => String(v || "").toLowerCase().replace(/[^a-z0-9%$#]/g, "");

// A PICK is where a number starts and what is done to it: { src, how, pct }.
//   src  "col:<heading>"  a column of the brand's price file, by its heading
//        "cost"           our cost: the level's own where it has one, otherwise the brand's
//        "level:<number>" another of the brand's price levels
//   how  as       as it is
//        off      a discount: x (1 - percent)
//        over     a markup:   x (1 + percent)
//        margin   a margin:   / (1 - percent), Trey's way for an accessory with no MAP
export const PICK_HOW = ["as", "off", "over", "margin"];
const MOST = { off: 99.99, over: 500, margin: 99.99 }; // the ones that take a percent, and the most each may be
// How a worked price is rounded: to the cent, to the dollar, to a whole dollar ending in 9, to .99. Always to the nearest.
export const PRICE_ROUND = ["", "1", "9", "99"];
// The headings a brand's price file is built with (ns-data/EPASS-IMPORT-METHODS.md, section 11). Offered for a brand
// that has no file yet, so its rules can be set first. Once it has one, the file's own headings are what is offered.
export const USUAL_HEADS = ["MSRP", "UMRP", "MAP", "List Price", "Program Price", "Net Price", "Cost"];

// Levels a feed fills, not a rule (Andrew 12/26: "NMG Retail, Best Buy, and Home Depot are auto pulled from the RWS
// Retail deck feed. NetSuite integrated it in a similar way that we already did, so those shouldn't have
// conflicting options in the strategy, just pull the info out of retail deck"). They are shown, another level may
// follow one, and no rule is kept for them. Known by NetSuite's name for the level.
const FEED_LEVELS = [/^nmg retail\b/i, /^home depot\b/i, /^best buy\b/i];
export const brandPricingFeed = (name) => (FEED_LEVELS.some((re) => re.test(String(name || "").trim())) ? "RetailDeck" : "");

const byId = (a, b) => Number(a.id) - Number(b.id) || String(a.id).localeCompare(String(b.id));
const natural = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
const alpha = (a, b) => natural(a.brand, b.brand);
export const srcHead = (src) => (/^col:/.test(src || "") ? src.slice(4) : "");
export const srcLevel = (src) => (/^level:/.test(src || "") ? src.slice(6) : "");

// Everything kept has its parts in one order, so two rules can be compared as text (the database hands a row's
// parts back in an order of its own).
const tidyPick = (p) => (p && typeof p === "object" ? { src: String(p.src || ""), how: PICK_HOW.includes(p.how) ? p.how : "as", ...(p.how in MOST ? { pct: Number(p.pct) || 0 } : {}) } : null);
const tidyCost = (c) => ({ pick: tidyPick(c?.pick), or: tidyPick(c?.or), low: String(c?.low || ""), less: String(c?.less || "") });
const tidy = (l) => {
  const use = l.use === "none" ? "none" : l.use === "set" && l.pick ? "set" : "";
  const set = use === "set";
  return { id: String(l.id), name: String(l.name || ""), use, pick: set ? tidyPick(l.pick) : null, or: set ? tidyPick(l.or) : null, round: set && PRICE_ROUND.includes(l.round) ? l.round : "", floor: set ? String(l.floor || "") : "", cost: tidyPick(l.cost) };
};

// Rules saved on 12/26, before a brand could have a file, named a sheet price (msrp, umrp, map, program) instead of a
// heading and had their own words for each way of pricing. Read as today's; kept as today's the next time they are saved.
const WAS_SHEET = { msrp: "MSRP", umrp: "UMRP", map: "MAP", program: "Program Price" };
function levelFrom1226(l) {
  const pct = Number(l.pct) || 0, level = `level:${l.base || ""}`;
  const pick = { sheet: { src: `col:${WAS_SHEET[l.sheet] || ""}`, how: "as" }, same: { src: level, how: "as" }, off: { src: level, how: "off", pct }, over: { src: level, how: "over", pct }, plus: { src: "cost", how: "over", pct }, margin: { src: "cost", how: "margin", pct } }[l.kind] || null;
  const known = pick && pick.src !== "col:"; // a sheet price that never said which one is left to set
  return { id: l.id, name: l.name, use: l.kind === "none" ? "none" : known ? "set" : "", pick: known ? pick : null, cost: l.ownCost === true ? { src: "", how: "as" } : null }; // "has its own cost" never said where from: still to pick
}
const costFrom1226 = (c) => ({ pick: c.from ? { src: "col:Cost", how: "as" } : null, or: null, low: c.from === "lowest" ? "col:Quote Cost" : "", less: c.lessSpa === true ? "col:SPA" : "" });

const shape = (r) => {
  const d = r.data && typeof r.data === "object" ? r.data : {};
  const cost = d.cost && typeof d.cost === "object" ? d.cost : {};
  return {
    brand: r.brand,
    cost: tidyCost("from" in cost ? costFrom1226(cost) : cost),
    levels: Array.isArray(d.levels) ? d.levels.filter((l) => l && l.id).map((l) => tidy("kind" in l ? levelFrom1226(l) : l)).sort(byId) : [],
    note: typeof d.note === "string" ? d.note : "",
    updatedBy: r.updated_by || "",
    updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : ""
  };
};

let ready = null;
async function db() {
  const pool = await getPostgresPool();
  if (!pool) throw new Error("DATABASE_URL is not configured.");
  if (!ready) {
    ready = pool.query(`CREATE TABLE IF NOT EXISTS brand_pricing_rules (
      brand_key TEXT PRIMARY KEY,
      brand TEXT NOT NULL,
      data JSONB NOT NULL DEFAULT '{}'::jsonb,
      updated_by TEXT NOT NULL DEFAULT '',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`)
      .catch((err) => { ready = null; throw err; });
  }
  await ready;
  return pool;
}

export async function listBrandPricing() {
  const pool = await db();
  return (await pool.query(`SELECT brand, data, updated_by, updated_at FROM brand_pricing_rules ORDER BY LOWER(brand)`)).rows.map(shape);
}
export async function brandPricingRule(brand) {
  const pool = await db();
  const row = (await pool.query(`SELECT brand, data, updated_by, updated_at FROM brand_pricing_rules WHERE brand_key = $1`, [brandPricingKey(clean(brand, 80))])).rows[0];
  return row ? shape(row) : null;
}

// The brand as NetSuite spells it, or "" when NetSuite does not have it. One with items and no prices yet counts.
const netsuiteBrands = (netsuite) => [...(netsuite?.brands || []), ...(netsuite?.unpriced || [])].filter((b) => b.brand !== NO_BRAND);
export const netsuiteBrandName = (netsuite, brand) => netsuiteBrands(netsuite).find((b) => brandPricingKey(b.brand) === brandPricingKey(brand))?.brand || "";

const levelsOf = (l) => [l.pick?.src, l.or?.src, l.floor].map(srcLevel).filter(Boolean); // the levels one level leans on
const ruleSources = (rule) => [rule.cost.pick?.src, rule.cost.or?.src, rule.cost.low, rule.cost.less, ...rule.levels.flatMap((l) => [l.pick?.src, l.or?.src, l.floor, l.cost?.src])].filter(Boolean);
export const ruleHeads = (rule) => [...new Set(ruleSources(rule).map(srcHead).filter(Boolean))];

// One brand's rules as they may be kept.
//   names  NetSuite's levels by number (null when NetSuite is not answering)
//   prev   what is kept for the brand now. A level has to be one NetSuite has, or one already kept, and takes
//          NetSuite's name for it.
//   heads  the headings of the brand's price file (null when it has none). A heading has to be one of them, or one the
//          kept rules already use: that one is shown as missing until it is picked again.
//   loose  for the preview while someone is still picking: a pick that is not finished counts as not set, and nothing is refused
function cleanRule(input, { names, prev, heads = null, loose = false }) {
  const src = input && typeof input === "object" ? input : {};
  const known = new Map([...(heads || USUAL_HEADS), ...(prev ? ruleHeads(prev) : [])].reverse().map((h) => [headKey(h), h]));
  // The file's own spelling of a heading; "" when it is not one that can be picked.
  const source = (raw, { cost = true, level = true } = {}) => {
    const s = clean(raw, 140);
    if (s === "cost") return cost ? s : "";
    if (srcLevel(s)) return level ? s : "";
    const h = known.get(headKey(srcHead(s)));
    return srcHead(s) && h ? `col:${h}` : "";
  };
  const pick = (raw, what, allow, need = true) => {
    if (!raw || typeof raw !== "object" || (!raw.src && !need)) return null;
    const from = source(raw.src, allow);
    if (!from) { if (loose) return null; throw say(`${what}: pick a column.`); }
    const how = raw.how || "as";
    if (!PICK_HOW.includes(how)) { if (loose) return null; throw say(`${what}: pick one of the choices.`); }
    const pct = Math.round(Number(raw.pct) * 100) / 100;
    if (how in MOST && (!(pct > 0) || pct > MOST[how])) { if (loose) return null; throw say(`${what}: enter a percent ${MOST[how] < 100 ? "between 0 and 100" : "above 0"}.`); }
    return tidyPick({ src: from, how, pct });
  };
  const columns = { cost: false, level: false };

  const c = src.cost && typeof src.cost === "object" ? src.cost : {};
  const cost = tidyCost({ pick: pick(c.pick, "Cost", columns, false), or: pick(c.or, "Cost, if blank", columns, false), low: source(c.low, columns), less: source(c.less, columns) });
  if (!cost.pick) { if ((cost.or || cost.low || cost.less) && !loose) throw say("Cost: pick a column."); cost.or = null; cost.low = ""; cost.less = ""; }

  const list = Array.isArray(src.levels) ? src.levels : [];
  if (list.length > 60) throw say("That is more levels than a brand can have.");
  const kept = new Map((prev?.levels || []).map((l) => [String(l.id), l.name]));
  const seen = new Set(), levels = [];
  for (const raw of list) {
    const id = clean(raw?.id, 20);
    const name = (names && names.get(id)) || kept.get(id) || "";
    if (!id || !name) throw say("That level is not one NetSuite has.");
    if (seen.has(id)) throw say(`${name} is listed twice.`);
    seen.add(id);
    if (brandPricingFeed(name)) { levels.push(tidy({ id, name, use: "" })); continue; }   // RetailDeck fills it: no rule is kept
    const use = String(raw?.use || "");
    if (!["", "none", "set"].includes(use)) throw say(`${name}: pick one of the choices.`);
    const own = raw?.cost ? pick(raw.cost, `${name} cost`, columns) : null;
    if (use !== "set") { levels.push(tidy({ id, name, use, cost: own })); continue; }
    if (raw.round && !PRICE_ROUND.includes(String(raw.round))) throw say(`${name}: pick one of the choices.`);
    const main = pick(raw.pick, name, {});
    if (!main) { if (!loose) throw say(`${name}: pick a column.`); levels.push(tidy({ id, name, use: "", cost: own })); continue; }
    levels.push(tidy({ id, name, use, pick: main, or: pick(raw.or, `${name}, if blank`, {}, false), round: String(raw.round || ""), floor: source(raw.floor), cost: own }));
  }
  if (!loose) {
    const at = new Map(levels.map((l) => [l.id, l]));
    for (const l of levels) for (const id of levelsOf(l)) {
      const b = at.get(id);
      if (!b || b.id === l.id) throw say(`${l.name}: pick the level it follows.`);
      if (b.use === "none") throw say(`${l.name} follows ${b.name}, which is not used.`);
    }
    const done = new Set(), open = [];
    const walk = (l) => { // a circle: one follows another that follows it back
      if (done.has(l.id)) return;
      if (open.includes(l)) throw say(`${l.name} and ${open[open.length - 1].name} follow each other. One of them needs a price of its own.`);
      open.push(l); for (const id of levelsOf(l)) walk(at.get(id)); open.pop(); done.add(l.id);
    };
    levels.forEach(walk);
  }
  // Kept: a level with a rule, a level with its own cost, and a level another one follows.
  const followed = new Set(levels.flatMap(levelsOf));
  return { cost, levels: levels.filter((l) => l.use || l.cost || followed.has(l.id)).sort(byId), note: clean(src.note, 500) };
}
const levelNames = (netsuite) => (netsuite ? new Map((netsuite.levels || []).map((l) => [String(l.id), clean(l.name, 80) || `Level ${l.id}`])) : null);
// The rules as they stand in the drawer, for the preview: whatever is finished counts, the rest is left out.
export const looseBrandRule = (input, { netsuite = null, prev = null, heads = null } = {}) => cleanRule(input, { names: levelNames(netsuite), prev, heads, loose: true });

// Save one brand's rules whole. netsuite: the price levels as last read (lib/netsuite-reads.js), or null when
// NetSuite is not answering; then only a brand already kept can be changed, with the levels it already has.
// heads: the headings of its price file, or null. A brand left with nothing set is taken off the table.
export async function saveBrandPricing({ brand, rule, by = "", netsuite = null, heads = null }) {
  const key = brandPricingKey(clean(brand, 80));
  if (!key) throw say("Pick a brand.");
  const pool = await db();
  const prev = await brandPricingRule(brand);
  const theirs = netsuiteBrandName(netsuite, brand);
  if (!prev && !theirs) throw say(netsuite ? "That brand is not one NetSuite has." : "NetSuite is not answering, so a new brand cannot be set right now.");
  const name = theirs || prev.brand; // as NetSuite spells it
  const now = cleanRule(rule, { names: levelNames(netsuite), prev, heads });
  const empty = !now.cost.pick && !now.levels.length && !now.note;
  const was = prev ? { cost: prev.cost, levels: prev.levels, note: prev.note } : null;
  if (JSON.stringify(was) === JSON.stringify(empty ? null : now)) return { brand: name, changed: false, removed: false, was, now: was };
  if (empty) await pool.query(`DELETE FROM brand_pricing_rules WHERE brand_key = $1`, [key]);
  else await pool.query(`INSERT INTO brand_pricing_rules (brand_key, brand, data, updated_by, updated_at) VALUES ($1, $2, $3::jsonb, $4, NOW())
    ON CONFLICT (brand_key) DO UPDATE SET brand = EXCLUDED.brand, data = EXCLUDED.data, updated_by = EXCLUDED.updated_by, updated_at = NOW()`, [key, name, JSON.stringify(now), clean(by, 160)]);
  return { brand: name, changed: true, removed: empty, was, now: empty ? null : now };
}

// What the page shows: NetSuite's brands under their suppliers, each with its levels, its price file and the rules kept for it.
//   netsuite  the price levels as last read, or null when NetSuite is not answering
//   rows      listBrandPricing()
//   files     listBrandFiles() (lib/brand-pricing-file.js): names, headings and counts, never a price
//   problem   { message, detail } when netsuite is null
// Each brand's levels are the ones NetSuite has a price or a cost row at for it, the ones a rule is kept for, and
// Base Price, the online level and Employee Price on every brand (Andrew 12/26: "every product needs a base price",
// "same with employee price, every item needs one"), in NetSuite's own order. A level RetailDeck fills carries feed and no rule. A brand that has items and
// no prices yet is listed too, so its file has somewhere to go. toSet counts what is still open: the file, the cost,
// every level with no rule that a feed does not fill, and every rule whose heading the file does not have
// (null when NetSuite is not answering or no longer lists the brand: then it cannot be known).
export function brandPricingView({ netsuite = null, rows = [], files = [], problem = null } = {}) {
  const saved = new Map(rows.map((r) => [brandPricingKey(r.brand), r]));
  const loaded = new Map(files.map((f) => [brandPricingKey(f.brand), f]));
  const levels = netsuite ? (netsuite.levels || []).map((l) => ({ id: String(l.id), name: clean(l.name, 80) || `Level ${l.id}` })).map((l) => ({ ...l, feed: brandPricingFeed(l.name) })).sort(byId) : [];
  const names = new Map(levels.map((l) => [l.id, l.name]));
  const online = (levels.find((l) => /^online\b/i.test(l.name)) || {}).id || null;
  const base = (levels.find((l) => /\bbase price\b/i.test(l.name)) || levels.find((l) => l.id === "1") || {}).id || null; // NetSuite's base level is number 1
  const employee = (levels.find((l) => /^employee\b/i.test(l.name)) || {}).id || null;
  const used = new Set();
  const entry = (brand, theirs, extra = {}) => {
    const key = brandPricingKey(brand), row = saved.get(key) || null, file = loaded.get(key) || null;
    used.add(key);
    const map = new Map();
    for (const c of theirs) map.set(String(c.id), { id: String(c.id), name: names.get(String(c.id)) || clean(c.name, 80) || `Level ${c.id}`, priced: Number(c.priced) || 0, costItems: Number(c.costItems) || 0 });
    for (const l of row?.levels || []) if (!map.has(String(l.id))) map.set(String(l.id), { id: String(l.id), name: names.get(String(l.id)) || l.name, priced: 0, costItems: 0 });
    for (const every of [base, online, employee]) if (every && !map.has(every)) map.set(every, { id: every, name: names.get(every), priced: 0, costItems: 0 });
    const rules = new Map((row?.levels || []).map((l) => [String(l.id), l]));
    const list = [...map.values()].sort(byId).map((l) => {
      const feed = brandPricingFeed(l.name), r = feed ? null : rules.get(l.id);   // a rule saved on a feed level before 12/26 afternoon is not shown
      return { ...l, feed, use: r?.use || "", pick: r?.pick || null, or: r?.or || null, round: r?.round || "", floor: r?.floor || "", cost: r?.cost || null };
    });
    const cost = row?.cost || tidyCost(null);
    // Headings the rules use that the brand's file does not have.
    const have = file ? new Set(file.heads.map(headKey)) : null;
    const lost = (srcs) => (have ? srcs.some((s) => srcHead(s) && !have.has(headKey(srcHead(s)))) : false);
    const missing = have && row ? ruleHeads(row).filter((h) => !have.has(headKey(h))) : [];
    // What is still open can only be counted against NetSuite's own list of the brand's levels.
    const toSet = netsuite && !extra.gone
      ? (file ? 0 : 1) + (cost.pick && !lost([cost.pick.src, cost.or?.src, cost.low, cost.less]) ? 0 : 1) + list.filter((l) => !l.feed && (!l.use || (l.cost && !l.cost.src) || lost([l.pick?.src, l.or?.src, l.floor, l.cost?.src]))).length
      : null;
    return { brand, key, cost, note: row?.note || "", levels: list, file, missing, set: !!row, toSet, updatedBy: row?.updatedBy || "", updatedAt: row?.updatedAt || "", ...extra };
  };

  let suppliers = [];
  const orphans = () => { // brands with rules or a file that are not on NetSuite's list
    const by = new Map([...rows, ...files].map((r) => [brandPricingKey(r.brand), r.brand]));
    return [...by].filter(([k]) => !used.has(k)).map(([, brand]) => brand);
  };
  if (netsuite) {
    const real = (list) => (list || []).filter((b) => b.brand !== NO_BRAND);
    const groups = (netsuite.suppliers || []).length ? netsuite.suppliers.map((g) => ({ code: g.code || "", name: g.name || "", brands: real(g.brands) })) : [{ code: "", name: "", brands: real(netsuite.brands).sort(alpha) }];
    for (const b of real(netsuite.unpriced)) { // items in NetSuite, no prices yet
      let g = groups.find((x) => (x.code || x.name) === (b.code || b.name || ""));
      if (!g) { g = { code: b.code || "", name: b.name || "", brands: [] }; groups.push(g); }
      g.brands.push({ brand: b.brand, levels: [] });
    }
    groups.forEach((g) => g.brands.sort(alpha));
    groups.sort((a, b) => !(a.code || a.name) - !(b.code || b.name) || natural(a.name || a.code, b.name || b.code));
    suppliers = groups.map((g) => ({ code: g.code, name: g.name, brands: g.brands.map((b) => entry(b.brand, b.levels || [])) })).filter((g) => g.brands.length);
    // A brand NetSuite no longer lists (renamed there, or its items taken off): kept in view, last.
    const gone = orphans().map((brand) => entry(brand, [], { gone: true }));
    if (gone.length) {
      let last = suppliers.find((g) => !g.code && !g.name);
      if (!last) { last = { code: "", name: "", brands: [] }; suppliers.push(last); }
      last.brands.push(...gone);
    }
  } else {
    const list = orphans().map((brand) => entry(brand, [])).sort(alpha);
    if (list.length) suppliers = [{ code: "", name: "", brands: list }];
  }
  const all = suppliers.flatMap((g) => g.brands);
  return {
    netsuite: netsuite ? { ok: true, readAt: netsuite.readAt, complete: netsuite.complete === true } : { ok: false, message: problem?.message || "NetSuite is not answering.", detail: problem?.detail || "" },
    grouped: !!netsuite && ((netsuite.suppliers || []).length > 0 || (netsuite.unpriced || []).length > 0),
    usualHeads: USUAL_HEADS,
    levels,
    base,
    online,
    employee,
    suppliers,
    counts: { brands: all.length, finished: all.filter((b) => b.toSet === 0).length, files: all.filter((b) => b.file).length }
  };
}
