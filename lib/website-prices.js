// ---------------------------------------------------------------------------
// Brand Pricing Strategy on the website (Andrew 12/27: "I think we should
// control pricing on the brand pricing strategy page"; "however we were
// getting pricing over to the website, I'd like to see brand pricing strategy
// files send instead of the current catalog pricing"; 12/27, 11:57 PM, on a
// model the brand's rules give no Online Price: "if not set, go with request
// for quote to start").
//
// Brand by brand, switched on by an executive on Brand Pricing Strategy. Every
// brand starts off, and a brand that is off is priced exactly as before.
//
// For a brand that is on:
//   - a model's selling price on the website and at the checkout is the brand's
//     Online Price, worked from its price file by its saved rules
//     (lib/brand-pricing-file.js). ePASS's price and the Store Catalog's own
//     price for the model are not looked at;
//   - a model the rules give no Online Price has no price: request a quote;
//   - an Online Price under the model's cost is used all the same, and only counted for the page (Andrew
//     12/28: "Online prices can be under standard cost. That just means there is a retail SPA or other off
//     invoice deal Agility isn't aware of, but I'll use NMG retail for a lot of brands and that often shows
//     below standard cost");
//   - the Strikethrough price is a column of the file or another level, as it
//     is. It is kept only where it is above the Online Price;
//   - every item NetSuite lists under the brand is covered, in the file or not.
// Open-box, floor-model and closeout units keep their own ePASS prices: the
// shop prices those unit by unit, and this never touches them.
//
// The manufacturers' advertising rules are not decided here. The shop applies
// them to this price the way it applied them to the old one (server.js).
//
// Tables (made on first use):
//   website_price_settings  one row per brand: on or off, the strikethrough pick, the last working
//   website_prices          one row per item of a brand that is on: its price and strikethrough, or neither
// Neither table holds a cost. Nothing here writes to NetSuite, ePASS or the website.
// ---------------------------------------------------------------------------

import { getPostgresPool } from "./data-postgres.js";
import { brandPricingKey, brandPricingRule, looseBrandRule, netsuiteBrandName, brandPricingFeed, headKey, srcHead, srcLevel, say, clean } from "./brand-pricing.js";
import { brandFile, workPrices, needsMarketPrices } from "./brand-pricing-file.js";

export const modelKey = (v) => String(v || "").toUpperCase().replace(/[^0-9A-Z]/g, ""); // the shop's own key for a model
export const STRIKE_ID = "web-strike"; // the strikethrough is worked as one more level, under an id NetSuite never uses
const cents = (v) => Math.round(Number(v) * 100) / 100;

let ready = null;
async function db() {
  const pool = await getPostgresPool();
  if (!pool) throw new Error("DATABASE_URL is not configured.");
  if (!ready) {
    ready = pool.query(`
      CREATE TABLE IF NOT EXISTS website_price_settings (
        brand_key TEXT PRIMARY KEY,
        brand TEXT NOT NULL,
        is_on BOOLEAN NOT NULL DEFAULT FALSE,
        strike TEXT NOT NULL DEFAULT '',
        set_by TEXT NOT NULL DEFAULT '',
        set_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        worked_at TIMESTAMPTZ,
        counts JSONB NOT NULL DEFAULT '{}'::jsonb,
        problem TEXT NOT NULL DEFAULT ''
      );
      CREATE TABLE IF NOT EXISTS website_prices (
        brand_key TEXT NOT NULL,
        model_key TEXT NOT NULL,
        model TEXT NOT NULL DEFAULT '',
        price NUMERIC(12,2),
        strike NUMERIC(12,2),
        PRIMARY KEY (brand_key, model_key)
      );`).catch((err) => { ready = null; throw err; });
  }
  await ready;
  return pool;
}

// The level the website sells at: the one NetSuite names "Online ...", as Brand Pricing Strategy finds it.
export const onlineLevel = (rule) => (rule?.levels || []).find((l) => /^online\b/i.test(String(l.name || "").trim())) || null;

// A strikethrough pick: "" (none), "col:<a heading of the file>" or "level:<another level of the brand>". It is
// used as it is: no percent. Refused, in words, when it names something the brand does not have.
export function cleanStrike(value, { rule = null, heads = null, netsuite = null } = {}) {
  const src = clean(value, 120);
  if (!src) return "";
  if (srcHead(src)) {
    const head = (heads || []).find((h) => headKey(h) === headKey(srcHead(src)));
    if (!head) throw say("That column is not in the brand's price file.");
    return `col:${head}`;
  }
  if (srcLevel(src)) {
    // One of the brand's own levels with a rule, or a level RetailDeck fills (NetSuite's list names those).
    const level = (rule?.levels || []).find((l) => String(l.id) === srcLevel(src)) || (netsuite?.levels || []).map((l) => ({ id: String(l.id), name: l.name, use: "" })).find((l) => l.id === srcLevel(src) && brandPricingFeed(l.name));
    if (!level || String(level.id) === String(onlineLevel(rule)?.id) || !(level.use === "set" || brandPricingFeed(level.name))) throw say("Pick a level of this brand that has a price, other than the Online Price.");
    return `level:${level.id}`;
  }
  throw say("Pick a column of the price file or another level.");
}
// The strikethrough in a few words, for a screen: "MSRP", "Wilson Price (Base Price)", or "".
export const strikeText = (src, rule, netsuite = null) => (srcHead(src) ? srcHead(src) : srcLevel(src) ? [...(rule?.levels || []), ...(netsuite?.levels || [])].find((l) => String(l.id) === srcLevel(src))?.name || "" : "");
// A strikethrough that follows a level RetailDeck fills needs that level among the brand's, so it can be read.
const withFeedLevel = (rule, pick, netsuite) => {
  const id = srcLevel(pick);
  if (!id || rule.levels.some((l) => String(l.id) === id)) return rule;
  const theirs = (netsuite?.levels || []).find((l) => String(l.id) === id);
  return theirs ? { ...rule, levels: [...rule.levels, { id, name: clean(theirs.name, 80), use: "", pick: null, or: null, round: "", floor: "", cost: null }] } : rule;
};

// Every item's website price, from the brand's saved rules and its file. No database.
//   rule    a brand's cleaned rules; file  brandFile(brand, { rows: true }); now  NetSuite's prices today, or null
//   strike  a cleaned strikethrough pick, or ""
// Returns { rows: [{ key, model, price, strike }], counts }. A price is null when the rules give none. One under
// the item's cost is kept and counted (counts.under). A strikethrough is kept only beside a price, and only when
// it is above it.
export function websitePriceRows({ rule, file, now = null, strike = "" }) {
  const online = onlineLevel(rule);
  const counts = { items: file?.rows?.length || 0, priced: 0, none: 0, under: 0, struck: 0, online: online ? online.name : "", set: Boolean(online && online.use === "set") };
  if (!file || !online || online.use !== "set") {
    counts.none = counts.items;
    return { rows: (file?.rows || []).map((r) => ({ key: modelKey(r.m), model: r.m, price: null, strike: null })).filter((r) => r.key), counts };
  }
  const levels = strike ? [...rule.levels, { id: STRIKE_ID, name: "Strikethrough", use: "set", pick: { src: strike, how: "as" }, or: null, round: "", floor: "", cost: null }] : rule.levels;
  const worked = workPrices({ rule: { ...rule, levels }, file, now, rows: true });
  const rows = [], seen = new Set();
  for (const r of worked.rows) {
    const key = modelKey(r.m);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const cell = r.l[online.id] || {}, cost = cell.c ?? r.c;
    const price = cell.p != null && cell.p > 0 ? cents(cell.p) : null;
    if (price == null) counts.none += 1;
    else if (cost != null && price < cost) counts.under += 1; // sold at all the same; the page says how many
    const high = strike ? r.l[STRIKE_ID]?.p : null;
    const struck = price != null && high != null && high > price ? cents(high) : null;
    if (price != null) counts.priced += 1;
    if (struck != null) counts.struck += 1;
    rows.push({ key, model: r.m, price, strike: struck });
  }
  return { rows, counts };
}

const shape = (r) => ({ key: r.brand_key, brand: r.brand, on: !!r.is_on, strike: r.strike || "", by: r.set_by || "", at: r.set_at ? new Date(r.set_at).toISOString() : "", workedAt: r.worked_at ? new Date(r.worked_at).toISOString() : "", counts: r.counts || {}, problem: r.problem || "" });
export async function websitePricing(brand) {
  const pool = await db();
  const r = (await pool.query(`SELECT * FROM website_price_settings WHERE brand_key = $1`, [brandPricingKey(clean(brand, 80))])).rows[0];
  return r ? shape(r) : null;
}
export async function listWebsitePricing() {
  const pool = await db();
  return (await pool.query(`SELECT * FROM website_price_settings ORDER BY LOWER(brand)`)).rows.map(shape);
}

// Work one brand's website prices from what is saved, and keep them when the brand is on.
//   reads  { levels(): the price levels as last read or null, prices(brand): NetSuite's prices today for the brand }
//          Both may throw or give null; prices() is asked only when a rule follows a level RetailDeck fills.
//   keep   false: only count (a brand that is off, or a look before switching on)
// A working that cannot be finished (NetSuite not answering for a rule that needs it) keeps what was there and
// says why: the website goes on with the last prices rather than none.
export async function workWebsitePrices(brand, { reads = {}, keep = true, strike = null, now = new Date() } = {}) {
  const pool = await db();
  const key = brandPricingKey(clean(brand, 80));
  const [prev, file, had] = await Promise.all([brandPricingRule(brand), brandFile(brand, { rows: true }), websitePricing(brand)]);
  const name = prev?.brand || file?.brand || had?.brand || clean(brand, 80);
  let levels = null;
  try { levels = reads.levels ? await reads.levels() : null; } catch { levels = null; }
  let rule = prev ? looseBrandRule(prev, { netsuite: levels, prev, heads: file?.heads || null }) : { cost: { pick: null, or: null, low: "", less: "" }, levels: [], note: "" };
  let pick = "";
  try { pick = cleanStrike(strike ?? had?.strike ?? "", { rule, heads: file?.heads || null, netsuite: levels }); } catch (err) { if (strike != null) throw err; pick = ""; } // a saved pick the brand no longer has is dropped
  rule = withFeedLevel(rule, pick, levels);
  const withStrike = { ...rule, levels: pick ? [...rule.levels, { id: STRIKE_ID, name: "Strikethrough", use: "set", pick: { src: pick, how: "as" }, or: null, round: "", floor: "", cost: null }] : rule.levels };
  let market = null, problem = "";
  if (file && needsMarketPrices(withStrike)) {
    try { market = reads.prices ? (await reads.prices(netsuiteBrandName(levels, name) || name))?.prices || null : null; } catch (err) { market = null; problem = clean(err?.message || "NetSuite is not answering.", 200); }
    if (!market && !problem) problem = "NetSuite is not answering.";
  }
  if (problem) { // nothing is replaced: the last working stands
    if (keep && had) await pool.query(`UPDATE website_price_settings SET problem = $2 WHERE brand_key = $1`, [key, problem]);
    return { brand: name, key, strike: pick, counts: had?.counts || {}, problem, kept: false };
  }
  const { rows, counts } = websitePriceRows({ rule, file, now: market, strike: pick });
  if (!keep) return { brand: name, key, strike: pick, counts, problem: "", kept: false };
  // Every item NetSuite lists under the brand is covered: one that is not in the file has no price.
  const inFile = new Set(rows.map((r) => r.key));
  let others = [];
  try {
    const all = (await pool.query(`SELECT model_key, model_number, brand FROM netsuite_items WHERE brand <> ''`)).rows;
    others = all.filter((r) => brandPricingKey(r.brand) === key).map((r) => ({ key: modelKey(r.model_key || r.model_number), model: r.model_number || r.model_key, price: null, strike: null })).filter((r) => r.key && !inFile.has(r.key));
  } catch { others = []; } // no item list on file: the brand's file is all that is known
  const seen = new Set(), list = [...rows, ...others].filter((r) => (seen.has(r.key) ? false : seen.add(r.key)));
  counts.notInFile = others.length;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`DELETE FROM website_prices WHERE brand_key = $1`, [key]);
    for (let i = 0; i < list.length; i += 1000) {
      const part = list.slice(i, i + 1000);
      await client.query(`INSERT INTO website_prices (brand_key, model_key, model, price, strike)
        SELECT $1, k, m, p, s FROM unnest($2::text[], $3::text[], $4::numeric[], $5::numeric[]) AS t(k, m, p, s) ON CONFLICT (brand_key, model_key) DO NOTHING`,
        [key, part.map((r) => r.key), part.map((r) => r.model), part.map((r) => r.price), part.map((r) => r.strike)]);
    }
    await client.query(`UPDATE website_price_settings SET worked_at = $2::timestamptz, counts = $3::jsonb, problem = '', strike = $4 WHERE brand_key = $1`, [key, now.toISOString(), JSON.stringify(counts), pick]);
    await client.query("COMMIT");
  } catch (err) { await client.query("ROLLBACK").catch(() => {}); throw err; } finally { client.release(); }
  forgetWebsitePrices();
  return { brand: name, key, strike: pick, counts, problem: "", kept: true };
}

// Switch a brand on or off, or change its strikethrough. Switching on works its prices first, and refuses, in
// words, when there is nothing to sell at: no file, no Online Price rule, or a working that could not be finished.
// Switching off takes its prices away at once: the brand is priced as before.
export async function setWebsitePricing({ brand, on = null, strike = null, by = "", reads = {}, now = new Date() }) {
  const pool = await db();
  const key = brandPricingKey(clean(brand, 80));
  if (!key) throw say("Pick a brand.");
  const [prev, file, had] = await Promise.all([brandPricingRule(brand), brandFile(brand), websitePricing(brand)]);
  if (!prev && !file && !had) throw say("That brand has no price file and no rules yet.");
  const name = prev?.brand || file?.brand || had.brand;
  const turnOn = on == null ? Boolean(had?.on) : Boolean(on);
  const look = await workWebsitePrices(name, { reads, keep: false, strike: strike == null ? had?.strike ?? "" : strike, now }); // also refuses a strikethrough the brand does not have
  if (turnOn) {
    if (!file) throw say("Add the brand's price file first.");
    if (!look.counts.set) throw say("Set the Online Price first, and save.");
    if (look.problem) throw say(`${look.problem} The website's prices could not be worked out, so nothing was switched.`);
    if (!look.counts.priced) throw say("The saved rules give no item an Online Price, so there is nothing to switch on.");
  }
  await pool.query(`INSERT INTO website_price_settings (brand_key, brand, is_on, strike, set_by, set_at) VALUES ($1, $2, $3, $4, $5, $6::timestamptz)
    ON CONFLICT (brand_key) DO UPDATE SET brand = EXCLUDED.brand, is_on = EXCLUDED.is_on, strike = EXCLUDED.strike, set_by = EXCLUDED.set_by, set_at = EXCLUDED.set_at`,
    [key, name, turnOn, look.strike, clean(by, 160), now.toISOString()]);
  let out = look;
  if (turnOn) out = await workWebsitePrices(name, { reads, keep: true, now });
  else {
    await pool.query(`DELETE FROM website_prices WHERE brand_key = $1`, [key]);
    await pool.query(`UPDATE website_price_settings SET counts = $2::jsonb, problem = '', worked_at = NULL WHERE brand_key = $1`, [key, JSON.stringify(look.counts)]);
    forgetWebsitePrices();
  }
  return { brand: name, key, on: turnOn, was: { on: Boolean(had?.on), strike: had?.strike || "" }, strike: out.strike, counts: out.counts, problem: out.problem || "" };
}

// Work again every brand that is on (after its rules or file change, and on the hour). One brand failing does not
// stop the rest. Safe when two copies of the server run: each brand's prices are replaced whole, in one step.
export async function refreshWebsitePrices({ brand = "", reads = {}, now = new Date() } = {}) {
  const only = brand ? brandPricingKey(clean(brand, 80)) : "";
  const done = [];
  for (const b of (await listWebsitePricing()).filter((x) => x.on && (!only || x.key === only))) {
    try { done.push(await workWebsitePrices(b.brand, { reads, keep: true, now })); }
    catch (err) { console.error("Website prices not worked for a brand:", err.message); done.push({ brand: b.brand, key: b.key, problem: "Could not be worked out.", kept: false }); }
  }
  return done;
}

// For the shop: model key -> { price, strike } for every item of a brand that is on. price null = no price.
// Kept a few seconds. It never throws: if it cannot be read, the last good read stands, and before there has
// been one (the server has only just started) there are none, which is every brand priced as before.
let memo = { at: 0, map: null }, lastGood = null;
export function forgetWebsitePrices() { memo = { at: 0, map: null }; }
export async function listWebsitePrices({ maxAgeMs = 15000 } = {}) {
  if (memo.map && Date.now() - memo.at < maxAgeMs) return memo.map;
  try {
    const pool = await db();
    const rows = (await pool.query(`SELECT p.model_key, p.price, p.strike FROM website_prices p JOIN website_price_settings s ON s.brand_key = p.brand_key WHERE s.is_on ORDER BY p.brand_key, p.model_key`)).rows;
    const map = new Map();
    for (const r of rows) if (!map.has(r.model_key)) map.set(r.model_key, { price: r.price == null ? null : Number(r.price), strike: r.strike == null ? null : Number(r.strike) });
    memo = { at: Date.now(), map }; lastGood = map;
    return map;
  } catch (err) {
    console.error("Website prices unreadable:", err.message);
    return lastGood || new Map();
  }
}
