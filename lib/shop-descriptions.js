// Product descriptions for wilsonappliance.com (Andrew 12/29/2026: "how can we offer the long descriptions to the
// website and have them fill some of this out for SEO?" ... "Yes").
//
// The website's product pages were specifications only, and its listing pages had no words about the products.
// NetSuite holds a Long Description for most items, in Wilson's own words, and Agility already keeps them in line
// with NetSuite (netsuite_items, lib/netsuite-items.js). This hands them to the website the way stock is handed
// over, split the way the Outlet's own product pages split them (lib/shop-product-details.js):
//
//   GET /api/shop/descriptions?models=A,B,C   up to 200 model numbers
//   GET /api/shop/descriptions/all            every model on the website's own list that has a description
//
// A model's answer: { model, brand, headline, features: [up to 3], more: [...], text, summary }.
//   headline  the first part of the description: what the product is
//   features  the three parts that say the most about this model
//   more      the remaining parts, in the description's order
//   text      the whole description, as NetSuite has it
//   summary   one line of 155 characters or fewer for a page's description tag, made from the parts by rule
//
// Words only. No price, no cost, no stock and no supplier is read or sent, and nothing here writes anything.
import { getPostgresPool } from "./data-postgres.js";
import { longDescriptionParts, productDetailsFromLong } from "./shop-product-details.js";
import { websiteListedModels } from "./website-catalog.js";

export const DESCRIPTIONS_MAX = 200;   // model numbers in one call
export const SUMMARY_MAX = 155;        // what a search result shows of a description tag, give or take
const KEEP_MS = 5 * 60 * 1000;
const clean = (v) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
export const descriptionKey = (v) => String(v || "").toUpperCase().replace(/[^0-9A-Z]/g, "");

// "LG WM4000HWA 27" Front Load Washer: 4.5 Cu. Ft., TurboWash 360, Steam." Whole parts only, never one cut short:
// the three features first, then as many of the rest as fit. A headline that is itself too long is given alone.
export function descriptionSummary({ model = "", brand = "", headline = "", features = [], more = [] } = {}, max = SUMMARY_MAX) {
  const head = clean(headline), b = clean(brand), m = clean(model);
  if (!head) return "";
  const said = head.toLowerCase();
  const lead = [b && !said.includes(b.toLowerCase()) ? b : "", m && !descriptionKey(head).includes(descriptionKey(m)) ? m : "", head].filter(Boolean).join(" ");
  const parts = [...features, ...more].map(clean).filter(Boolean);
  let out = lead;
  for (let n = 0; n < parts.length; n += 1) {
    const next = out + (n === 0 ? ": " : ", ") + parts[n];
    if (next.length + 1 > max) break;
    out = next;
  }
  if (out.length + 1 > max) return head.length + 1 <= max ? head + "." : "";
  return /[.!?]$/.test(out) ? out : out + ".";
}

// One model's answer from its long description, or null when there is no description.
export function describeFromLong({ model = "", brand = "", long = "" } = {}) {
  const parts = longDescriptionParts(long);
  if (!parts.length) return null;
  const split = productDetailsFromLong(model, long) || { headline: parts[0], features: [], more: [] };   // one part: a headline alone
  const out = { model: clean(model), brand: clean(brand), headline: split.headline, features: split.features, more: split.more, text: parts.join(", ") };
  return { ...out, summary: descriptionSummary(out) };
}

async function rowsFor(keys) {
  const pool = await getPostgresPool();
  if (!pool) throw new Error("DATABASE_URL is not configured.");
  const want = [...new Set(keys.filter(Boolean))];
  if (!want.length) return new Map();
  const r = await pool.query(`SELECT model_key, model_number, brand, long_description FROM netsuite_items WHERE model_key = ANY($1::text[]) AND long_description <> ''`, [want]);
  return new Map(r.rows.map((x) => [x.model_key, x]));
}

// The models asked for, in the order asked, each once. `model` in an answer is the number as it was asked, so the
// website can match it to its own page; `missing` are the ones with no description on file.
export async function describeModels(models) {
  const asked = [], seen = new Set();
  for (const raw of Array.isArray(models) ? models : []) {
    const model = clean(raw).slice(0, 60), key = descriptionKey(model);
    if (!key || seen.has(key)) continue;
    seen.add(key); asked.push({ model, key });
    if (asked.length >= DESCRIPTIONS_MAX) break;
  }
  const rows = await rowsFor(asked.map((a) => a.key));
  const out = [], missing = [];
  for (const a of asked) {
    const row = rows.get(a.key), d = row ? describeFromLong({ model: a.model, brand: row.brand, long: row.long_description }) : null;
    if (d) out.push(d); else missing.push(a.model);
  }
  return { count: out.length, models: out, missing };
}

// Every model on the website's own list (lib/website-catalog.js, believed for three days after it was read) that
// has a description. `listed` is how many models the list has, `count` how many of them are answered here. Kept
// five minutes. ready false: no list to go by, which is not the same as no descriptions.
let kept = null, building = null;
export function forgetShopDescriptions() { kept = null; }
export async function describeWebsiteModels({ now = new Date() } = {}) {
  if (kept && now.getTime() - kept.at < KEEP_MS) return kept.value;
  if (!building) building = (async () => {
    const list = await websiteListedModels({ now });
    if (!list.fresh) return { ready: false, why: list.readAt ? "stale_list" : "no_list", listReadAt: list.readAt, listed: 0, count: 0, models: [] };
    // NetSuite's own name for the model first (the website shows some under another number), then the website's.
    const rows = await rowsFor(list.rows.flatMap((r) => [descriptionKey(r.itemModel), descriptionKey(r.model)]));
    const models = [];
    for (const r of list.rows) {
      const row = rows.get(descriptionKey(r.itemModel)) || rows.get(descriptionKey(r.model));
      const d = row ? describeFromLong({ model: r.model, brand: row.brand || r.brand, long: row.long_description }) : null;
      if (d) models.push(d);
    }
    return { ready: true, listReadAt: list.readAt, listed: list.rows.length, count: models.length, models };
  })().then((value) => { if (value.ready) kept = { at: now.getTime(), value }; return value; }).finally(() => { building = null; });
  return building;
}

// The two routes. `limiter` is server.js's rate limit for them: their own count, the same size as the stock lookup's.
export function addShopDescriptionRoutes(app, { limiter = (req, res, next) => next() } = {}) {
  app.get("/api/shop/descriptions/all", limiter, async (req, res) => {
    try {
      const all = await describeWebsiteModels();
      if (!all.ready) { res.setHeader("Retry-After", "3600"); return res.status(503).json({ error: "The website's model list has not been read in the last three days, so there is nothing to go by. Ask for models by number instead.", why: all.why }); }
      res.setHeader("Cache-Control", "public, max-age=300");
      return res.json({ asOf: new Date().toISOString(), listReadAt: all.listReadAt, listed: all.listed, count: all.count, models: all.models });
    } catch (err) { console.error("Descriptions for the website failed:", err.message); return res.status(503).json({ error: "Descriptions unavailable." }); }
  });
  app.get("/api/shop/descriptions", limiter, async (req, res) => {
    try {
      const models = String(req.query.models || "").split(",").map((m) => m.trim()).filter(Boolean);
      if (!models.length) return res.status(400).json({ error: `Pass ?models=A,B,C (up to ${DESCRIPTIONS_MAX} model numbers).` });
      if (models.length > DESCRIPTIONS_MAX) return res.status(400).json({ error: `Up to ${DESCRIPTIONS_MAX} model numbers a call.` });
      const out = await describeModels(models);
      res.setHeader("Cache-Control", "public, max-age=300");
      return res.json({ asOf: new Date().toISOString(), ...out });
    } catch (err) { console.error("Descriptions for the website failed:", err.message); return res.status(503).json({ error: "Descriptions unavailable." }); }
  });
}
