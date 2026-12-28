// The shop's product details come from NetSuite's own Long Description (Andrew 12/27/2026: "Yes, let's get
// everything off the old export"). Until then they were data/shop-product-details.json, a one-time mapping (11/12)
// of the Long Description column of an items export, for 161 models.
//
// A long description is a list: `27" Electric Dryer, 7.0 Cu. Ft., 6 Dry Cycles, 4 Temperatures, Sensor Dry, ...`.
// As in the mapping: the headline is its first part, three parts are the features, and the rest are "more". The
// 11/12 mapping picked its three by eye; this picks them by rule, the way that eye did: the first three parts that
// say something about this model (a capacity, a sound level, a named feature), passing over the plain ones every
// model of its kind has (how many cycles, temperatures or speeds; the controls; the handle; a reversible door).
// A description with too few of the first kind is filled from the plain ones, in order.
//
// The long descriptions are on netsuite_items (lib/written-models.js), which lib/netsuite-items.js keeps in line
// with NetSuite. With none on file (no NetSuite link, or before the first read) this answers null and the shop
// uses the file as before. No price and no cost is read or sent. See docs/netsuite/items-live.md.
import { getPostgresPool } from "./data-postgres.js";

const PLAIN = new RegExp([
  String.raw`^\d+(\.\d+)?\s+((wash|dry|cook|cooking|cycle|auto|preset)\s+)?(cycles?|cycle programs?|programs?|options?|temps?|temperatures?|temperature settings?|soil levels?|spin speeds?|speeds?|fan speeds?|load sizes?|water levels?|rack positions?|settings?)\b`,
  String.raw`\bcontrols?\b`, String.raw`\bhandles?$`, String.raw`^reversible door`, String.raw`^drum light`, String.raw`\btubs?$`, String.raw`^(energy star|e-star)`,
  String.raw`\bhinged?\b`, String.raw`\bdoor swing\b`, String.raw`^led lighting$`, String.raw`^\d+(\.\d+)?$`, String.raw`\brpm\b`, String.raw`^ada compliant`, String.raw`^delay start$`, String.raw`^time remaining display$`
].join("|"), "i");
const clean = (v) => String(v == null ? "" : v).replace(/\s+/g, " ").trim();

// The parts of a long description: split on commas, but not inside brackets ("Warranty (Kit, Sold Separately)").
export function longDescriptionParts(long) {
  return clean(long).split(/,\s*(?![^()]*\))/).map(clean).filter(Boolean);
}
// -> { model, headline, description, features: [up to 3], more: [...] }, or null when there is nothing to show
// beyond the headline.
export function productDetailsFromLong(model, long) {
  const parts = longDescriptionParts(long);
  if (parts.length < 2) return null;
  const [headline, ...rest] = parts;
  const told = rest.map((p, n) => n).filter((n) => !PLAIN.test(rest[n])), plain = rest.map((p, n) => n).filter((n) => PLAIN.test(rest[n]));
  const pick = [...told, ...plain].slice(0, 3).sort((a, b) => a - b);
  return { model: clean(model), headline, description: parts.join(", "), features: pick.map((n) => rest[n]), more: rest.filter((p, n) => !pick.includes(n)) };
}

// Every model's details, keyed as the shop keys a model (letters and digits). Kept five minutes, and dropped when
// the item list changes. null when no long description is on file.
const KEEP_MS = 5 * 60 * 1000;
let kept = null, building = null;
export function forgetShopProductDetails() { kept = null; }
export async function shopProductDetailsLive() {
  if (kept && Date.now() - kept.at < KEEP_MS) return kept.value;
  if (!building) building = (async () => {
    const pool = await getPostgresPool();
    if (!pool) return null;
    let rows;
    try { rows = (await pool.query(`SELECT model_key, model_number, long_description FROM netsuite_items WHERE long_description <> ''`)).rows; }
    catch { return null; } // the column arrives with the first start after 12/27
    if (!rows.length) return null;
    const out = {};
    for (const r of rows) { const d = productDetailsFromLong(r.model_number || r.model_key, r.long_description); if (d) out[r.model_key] = d; }
    return out;
  })().then((value) => { kept = { at: Date.now(), value }; return value; }).finally(() => { building = null; });
  return building;
}
// What the shop sends for product details: NetSuite's when any is on file, otherwise the 11/12 file's (handed in).
export async function shopProductDetails(fromFile = {}) {
  return (await shopProductDetailsLive().catch(() => null)) || fromFile || {};
}
