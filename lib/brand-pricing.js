// ---------------------------------------------------------------------------
// Brand Pricing Strategy (Andrew 12/26: "I think we need a brand pricing
// strategy page", "I want to pull the price levels from NetSuite that we've
// created by brand and then set either Builder UMRP, or cost plus, or discount
// from MAP, etc. I think we should use an online price too that could be
// flexible by brand depending on their restrictions.")
//
// One row per NetSuite brand: where its cost comes from, and for each of its
// price levels how the price is arrived at. RULES ONLY. Nothing here changes a
// price in NetSuite, in ePASS or on the shop, and no price or cost is kept
// here. A rule can hold a percent over cost, which is why the page is for
// executives only.
//
// Table (made on first use): brand_pricing_rules.
// See docs/netsuite/brand-pricing-strategy.md.
// ---------------------------------------------------------------------------

import { getPostgresPool } from "./data-postgres.js";
import { NO_BRAND } from "./netsuite-reads.js";

const say = (message) => Object.assign(new Error(message), { plain: true });
const clean = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
// A brand is the same brand whatever its capitals, spaces and punctuation ("Fisher & Paykel", "FISHER AND PAYKEL").
export const brandPricingKey = (v) => String(v || "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");

// How a level's price is arrived at.
//   sheet   the manufacturer's price sheet gives it. The rule says which of the sheet's prices (SHEET_PRICES), so
//           nobody has to guess what "the price sheet price" of Base or of a builder level is (Andrew 12/26:
//           "I'm confused where the price sheet price is going to come from?")
//   same    the same as another of the brand's levels ("Builder UMRP")
//   off     a percent under another level ("discount from MAP")
//   over    a percent above another level
//   plus    cost plus a percent: cost x (1 + percent)
//   margin  a margin: cost / (1 - percent), Trey's way for an accessory with no MAP
//   none    the level is not used for this brand
export const PRICE_KINDS = ["sheet", "same", "off", "over", "plus", "margin", "none"];
// The prices a manufacturer's sheet can carry: MSRP, UMRP, MAP, or the price of a builder or trade program.
export const SHEET_PRICES = ["msrp", "umrp", "map", "program"];
// Levels a feed fills, not a rule (Andrew 12/26: "NMG Retail, Best Buy, and Home Depot are auto pulled from the RWS
// Retail deck feed. NetSuite integrated it in a similar way that we already did, so those shouldn't have
// conflicting options in the strategy, just pull the info out of retail deck"). They are shown, another level may
// follow one, and no rule is kept for them. Known by NetSuite's name for the level.
const FEED_LEVELS = [/^nmg retail\b/i, /^home depot\b/i, /^best buy\b/i];
export const brandPricingFeed = (name) => (FEED_LEVELS.some((re) => re.test(String(name || "").trim())) ? "RetailDeck" : "");
const FOLLOWS = new Set(["same", "off", "over"]); // kinds that follow another level
const MOST = { off: 99.99, over: 500, plus: 500, margin: 99.99 }; // kinds that take a percent, and the most each may be
// Where the brand's cost comes from: the price sheet, or the lower of the sheet and a quote (Whirlpool's AO3, GE's
// meet-comp). lessSpa: an off-invoice allowance comes off after that (GE's SPA).
export const COST_FROM = ["sheet", "lowest"];

const byId = (a, b) => Number(a.id) - Number(b.id) || String(a.id).localeCompare(String(b.id));
const alpha = (a, b) => a.brand.localeCompare(b.brand, undefined, { numeric: true, sensitivity: "base" });
// A level's rule with its parts always in the same order, so two rules can be compared as text (the database
// hands a row's parts back in an order of its own).
const tidy = (l) => {
  const out = { id: String(l.id), name: String(l.name || ""), kind: PRICE_KINDS.includes(l.kind) ? l.kind : "", ownCost: l.ownCost === true };
  if (out.kind === "sheet") out.sheet = SHEET_PRICES.includes(l.sheet) ? l.sheet : ""; // "" on a rule saved before 12/26 afternoon
  if (out.kind in MOST) out.pct = Number(l.pct) || 0;
  if (FOLLOWS.has(out.kind)) out.base = String(l.base || "");
  return out;
};
const shape = (r) => {
  const d = r.data && typeof r.data === "object" ? r.data : {};
  return {
    brand: r.brand,
    cost: { from: COST_FROM.includes(d.cost?.from) ? d.cost.from : "", lessSpa: d.cost?.lessSpa === true },
    levels: Array.isArray(d.levels) ? d.levels.filter((l) => l && l.id).map(tidy).sort(byId) : [],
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

// One brand's rules as they may be kept. names: NetSuite's levels by id (null when NetSuite is not answering);
// prev: what is kept for the brand now. A level has to be one NetSuite has, or one already kept, and takes
// NetSuite's name for it.
function cleanRule(input, { names, prev }) {
  const src = input && typeof input === "object" ? input : {};
  const from = String(src.cost?.from || "");
  if (from && !COST_FROM.includes(from)) throw say("Cost: pick one of the choices.");
  const cost = { from, lessSpa: src.cost?.lessSpa === true };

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
    if (brandPricingFeed(name)) { levels.push(tidy({ id, name, kind: "" })); continue; }   // RetailDeck fills it: no rule is kept
    const kind = String(raw?.kind || "");
    if (kind && !PRICE_KINDS.includes(kind)) throw say(`${name}: pick one of the choices.`);
    if (kind === "sheet" && !SHEET_PRICES.includes(raw?.sheet)) throw say(`${name}: pick which price on the sheet.`);
    const pct = Math.round(Number(raw?.pct) * 100) / 100;
    if (kind in MOST && (!(pct > 0) || pct > MOST[kind])) throw say(`${name}: enter a percent ${MOST[kind] < 100 ? "between 0 and 100" : "above 0"}.`);
    levels.push(tidy({ id, name, kind, ownCost: raw?.ownCost, sheet: raw?.sheet, pct, base: clean(raw?.base, 20) }));
  }
  const at = new Map(levels.map((l) => [l.id, l]));
  for (const l of levels) {
    if (!FOLLOWS.has(l.kind)) continue;
    const b = at.get(l.base);
    if (!b || b.id === l.id) throw say(`${l.name}: pick the level it follows.`);
    if (b.kind === "none") throw say(`${l.name} follows ${b.name}, which is not used.`);
  }
  for (const l of levels) { // a circle: one follows another that follows it back
    const walked = new Set([l.id]);
    for (let x = l; FOLLOWS.has(x.kind); ) {
      const next = at.get(x.base);
      if (walked.has(next.id)) throw say(`${next.name} and ${x.name} follow each other. One of them needs a price of its own.`);
      walked.add(next.id); x = next;
    }
  }
  // Kept: a level with a rule, a level with its own cost, and a level another one follows.
  const followed = new Set(levels.filter((l) => FOLLOWS.has(l.kind)).map((l) => l.base));
  return { cost, levels: levels.filter((l) => l.kind || l.ownCost || followed.has(l.id)).sort(byId), note: clean(src.note, 500) };
}

// Save one brand's rules whole. netsuite: the price levels as last read (lib/netsuite-reads.js), or null when
// NetSuite is not answering; then only a brand already kept can be changed, with the levels it already has.
// A brand left with nothing set is taken off the table.
export async function saveBrandPricing({ brand, rule, by = "", netsuite = null }) {
  const key = brandPricingKey(clean(brand, 80));
  if (!key) throw say("Pick a brand.");
  const pool = await db();
  const row = (await pool.query(`SELECT brand, data, updated_by, updated_at FROM brand_pricing_rules WHERE brand_key = $1`, [key])).rows[0];
  const prev = row ? shape(row) : null;
  const theirs = netsuite ? (netsuite.brands || []).find((b) => b.brand !== NO_BRAND && brandPricingKey(b.brand) === key) : null;
  if (!prev && !theirs) throw say(netsuite ? "That brand is not one NetSuite has." : "NetSuite is not answering, so a new brand cannot be set right now.");
  const name = theirs ? theirs.brand : prev.brand; // as NetSuite spells it
  const names = netsuite ? new Map((netsuite.levels || []).map((l) => [String(l.id), clean(l.name, 80) || `Level ${l.id}`])) : null;
  const now = cleanRule(rule, { names, prev });
  const empty = !now.cost.from && !now.cost.lessSpa && !now.levels.length && !now.note;
  const was = prev ? { cost: prev.cost, levels: prev.levels, note: prev.note } : null;
  if (JSON.stringify(was) === JSON.stringify(empty ? null : now)) return { brand: name, changed: false, removed: false, was, now: was };
  if (empty) await pool.query(`DELETE FROM brand_pricing_rules WHERE brand_key = $1`, [key]);
  else await pool.query(`INSERT INTO brand_pricing_rules (brand_key, brand, data, updated_by, updated_at) VALUES ($1, $2, $3::jsonb, $4, NOW())
    ON CONFLICT (brand_key) DO UPDATE SET brand = EXCLUDED.brand, data = EXCLUDED.data, updated_by = EXCLUDED.updated_by, updated_at = NOW()`, [key, name, JSON.stringify(now), clean(by, 160)]);
  return { brand: name, changed: true, removed: empty, was, now: empty ? null : now };
}

// What the page shows: NetSuite's brands under their suppliers, each with its levels and the rules kept for it.
//   netsuite  the price levels as last read, or null when NetSuite is not answering
//   rows      listBrandPricing()
//   problem   { message, detail } when netsuite is null
// Each brand's levels are the ones NetSuite has a price or a cost row at for it, the ones a rule is kept for, and
// Base Price, the online level and Employee Price on every brand (Andrew 12/26: "every product needs a base price",
// "same with employee price, every item needs one"), in NetSuite's own order. A level RetailDeck fills carries feed and no rule. toSet counts what is
// still open: the cost, and every level with no rule that a feed does not fill
// (null when NetSuite is not answering or no longer lists the brand: then it cannot be known).
export function brandPricingView({ netsuite = null, rows = [], problem = null } = {}) {
  const saved = new Map(rows.map((r) => [brandPricingKey(r.brand), r]));
  const levels = netsuite ? (netsuite.levels || []).map((l) => ({ id: String(l.id), name: clean(l.name, 80) || `Level ${l.id}` })).map((l) => ({ ...l, feed: brandPricingFeed(l.name) })).sort(byId) : [];
  const names = new Map(levels.map((l) => [l.id, l.name]));
  const online = (levels.find((l) => /^online\b/i.test(l.name)) || {}).id || null;
  const base = (levels.find((l) => /\bbase price\b/i.test(l.name)) || levels.find((l) => l.id === "1") || {}).id || null; // NetSuite's base level is number 1
  const employee = (levels.find((l) => /^employee\b/i.test(l.name)) || {}).id || null;
  const used = new Set();
  const entry = (brand, theirs, extra = {}) => {
    const key = brandPricingKey(brand), row = saved.get(key) || null;
    used.add(key);
    const map = new Map();
    for (const c of theirs) map.set(String(c.id), { id: String(c.id), name: names.get(String(c.id)) || clean(c.name, 80) || `Level ${c.id}`, priced: Number(c.priced) || 0, costItems: Number(c.costItems) || 0 });
    for (const l of row?.levels || []) if (!map.has(String(l.id))) map.set(String(l.id), { id: String(l.id), name: names.get(String(l.id)) || l.name, priced: 0, costItems: 0 });
    for (const every of [base, online, employee]) if (every && !map.has(every)) map.set(every, { id: every, name: names.get(every), priced: 0, costItems: 0 });
    const rules = new Map((row?.levels || []).map((l) => [String(l.id), l]));
    const list = [...map.values()].sort(byId).map((l) => {
      const feed = brandPricingFeed(l.name), r = feed ? null : rules.get(l.id);   // a rule saved on a feed level before 12/26 afternoon is not shown
      return { ...l, feed, kind: r?.kind || "", sheet: r?.sheet || "", pct: r?.pct ?? null, base: r?.base || "", ownCost: r?.ownCost === true };
    });
    const cost = row?.cost || { from: "", lessSpa: false };
    // What is still open can only be counted against NetSuite's own list of the brand's levels.
    const toSet = netsuite && !extra.gone ? (cost.from ? 0 : 1) + list.filter((l) => !l.kind && !l.feed).length : null;
    return { brand, key, cost, note: row?.note || "", levels: list, set: !!row, toSet, updatedBy: row?.updatedBy || "", updatedAt: row?.updatedAt || "", ...extra };
  };

  let suppliers = [];
  if (netsuite) {
    const real = (list) => (list || []).filter((b) => b.brand !== NO_BRAND);
    const groups = (netsuite.suppliers || []).length ? netsuite.suppliers.map((g) => ({ code: g.code || "", name: g.name || "", brands: real(g.brands) })) : [{ code: "", name: "", brands: real(netsuite.brands).sort(alpha) }];
    suppliers = groups.map((g) => ({ code: g.code, name: g.name, brands: g.brands.map((b) => entry(b.brand, b.levels || [])) })).filter((g) => g.brands.length);
    // A brand with rules that NetSuite no longer lists (renamed there, or its prices taken off): kept in view, last.
    const gone = rows.filter((r) => !used.has(brandPricingKey(r.brand))).map((r) => entry(r.brand, [], { gone: true }));
    if (gone.length) {
      let last = suppliers.find((g) => !g.code && !g.name);
      if (!last) { last = { code: "", name: "", brands: [] }; suppliers.push(last); }
      last.brands.push(...gone);
    }
  } else {
    const list = rows.map((r) => entry(r.brand, [])).sort(alpha);
    if (list.length) suppliers = [{ code: "", name: "", brands: list }];
  }
  const all = suppliers.flatMap((g) => g.brands);
  return {
    netsuite: netsuite ? { ok: true, readAt: netsuite.readAt, complete: netsuite.complete === true } : { ok: false, message: problem?.message || "NetSuite is not answering.", detail: problem?.detail || "" },
    grouped: !!netsuite && (netsuite.suppliers || []).length > 0,
    levels,
    base,
    online,
    employee,
    suppliers,
    counts: { brands: all.length, finished: all.filter((b) => b.toSet === 0).length }
  };
}
