// ---------------------------------------------------------------------------
// Google's second product file: the models wilsonappliance.com lists (Andrew
// 12/27: "we need to build the second one for all of the products that
// wilsonappliance.com has"). Merchant Center fetches
// https://shop.wilsonappliance.com/merchant-feed-website.xml, and Agility builds
// it fresh on each fetch, the way it builds the shop's own file.
//
// Two things are put together:
//   the website's list   each model's page address, photo, title, brand, category and
//                        barcode (lib/website-catalog.js; docs/shop/website-integration.md, 1e)
//   the flag list        what the stock lookup says about every model with a unit to sell: in
//                        stock, and a price only where it may be advertised (shopFlagList in server.js)
//
// What goes in: a model the website lists with a page and a photo, with sealed stock sold online, at
// a price the manufacturer lets us advertise. That is the price its page shows and the checkout
// charges, so the file, the page and the checkout agree.
//
// What stays out, and why:
//   "See price in cart"            Google lists nothing without a price, and that price may not be advertised.
//   Shown at the advertised floor  the page shows the floor and the cart charges less: the two would disagree.
//   Open-box units                 the Outlet's, not the website's new-in-box product.
//   Not in stock                   special orders and quotes. Google lists a special order only with an expected
//                                  date, in the file and on the page. None is on file, so none is sent.
//   A brand quoted in person       it has no sealed stock sold online, so it is never in the flag list.
//
// No cost, no stock count and nothing about a customer is in the file. Nothing here writes anywhere.
// ---------------------------------------------------------------------------

import { getPostgresPool } from "./data-postgres.js";
import { websiteListedPages, normModel, WEBSITE_HOSTS } from "./website-catalog.js";
import { gtinOf } from "./shop-product-page.js";

export const WEBSITE_FEED_PATH = "/merchant-feed-website.xml";
const MAX_ITEMS = 60000;

const tidy = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const xmlEsc = (s) => String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[ch])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
// A whole word of the title ("GE" is not in "Range"); a model number is matched with its spacing and dashes ignored.
const hasWord = (text, word) => { const w = String(word || "").trim(); return Boolean(w) && new RegExp(`(^|[^A-Za-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^A-Za-z0-9])`, "i").test(String(text || "")); };
const hasModel = (text, model) => { const m = normModel(model); return m.length >= 4 && normModel(text).includes(m); };

// The price a model's sealed units may be advertised at, or null. Exactly the flag list's own words:
// in stock, a number, and neither "see price in cart" nor "lower in the cart".
export function websiteFeedPrice(flag) {
  const flags = Array.isArray(flag?.flags) ? flag.flags : [];
  const price = Number(flag?.price);
  if (!flags.includes("in_stock") || flags.includes("price_in_cart") || flags.includes("lower_in_cart")) return null;
  return Number.isFinite(price) && price > 0 ? Math.round(price * 100) / 100 : null;
}

// A page on the website itself, never the test site or anywhere else.
function pageOnWebsite(url) {
  try { const u = new URL(String(url || "")); return u.protocol === "https:" && WEBSITE_HOSTS.includes(u.hostname.toLowerCase()) ? u.toString() : ""; } catch { return ""; }
}

// "ASKO 24" Classic Washer W2084": the brand first and the model number last, each added only when the
// website's title does not already carry it.
export function websiteFeedTitle({ title = "", brand = "", model = "" } = {}) {
  let t = tidy(title, 150) || tidy(model, 60);
  if (brand && !hasWord(t, brand)) t = `${tidy(brand, 60)} ${t}`;
  if (model && !hasModel(t, model) && !hasWord(t, model)) t = `${t} ${tidy(model, 60)}`;
  return tidy(t, 150);
}

// pages: the website's listed models (websiteListedPages().rows). flags: the flag list. facts: Map of
// NetSuite's item key -> { long, brand }. Returns the items, one per model, sorted by id.
export function websiteFeedItems({ pages = [], flags = [], facts = new Map() } = {}) {
  const byKey = new Map();
  for (const f of Array.isArray(flags) ? flags : []) {
    const key = normModel(f?.model);
    if (!key) continue;
    byKey.set(key, f);
    const shown = normModel(f?.displayModel); // the model number swap (Miele): the name the website knows it by
    if (shown && !byKey.has(shown)) byKey.set(shown, f);
  }
  const out = new Map();
  for (const p of Array.isArray(pages) ? pages : []) {
    const f = byKey.get(normModel(p?.model)) || byKey.get(normModel(p?.itemModel));
    if (!f) continue;
    const price = websiteFeedPrice(f);
    if (price == null) continue;
    const link = pageOnWebsite(p.url);
    const image = /^https:\/\//i.test(String(p.image || "")) ? String(p.image) : "";
    if (!link || !image) continue;
    const id = normModel(f.model);
    if (out.has(id) || out.size >= MAX_ITEMS) continue;
    const fact = facts.get(id) || {};
    const brand = tidy(p.brand || fact.brand, 70);
    const title = websiteFeedTitle({ title: p.title, brand, model: p.model });
    out.set(id, {
      id, title, description: tidy(fact.long, 5000) || title, link, image,
      price: `${price.toFixed(2)} USD`, brand, mpn: tidy(f.model, 70), gtin: gtinOf({ upc: p.gtin }),
      productType: [tidy(p.category, 80), tidy(p.type, 80)].filter(Boolean).join(" > ")
    });
  }
  return [...out.values()].sort((a, b) => a.id.localeCompare(b.id));
}

export function websiteFeedXml(items) {
  const tag = (n, v) => (v ? `      <g:${n}>${xmlEsc(v)}</g:${n}>\n` : "");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">\n  <channel>\n` +
    `    <title>Wilson AC &amp; Appliance</title>\n    <link>https://www.wilsonappliance.com/</link>\n    <description>Appliances in stock at Wilson AC &amp; Appliance, Dripping Springs, Texas.</description>\n` +
    (Array.isArray(items) ? items : []).map((it) => `    <item>\n` + tag("id", it.id) + tag("title", it.title) + tag("description", it.description) + tag("link", it.link) + tag("image_link", it.image) +
      tag("availability", "in_stock") + tag("price", it.price) + tag("brand", it.brand) + tag("gtin", it.gtin) + tag("mpn", it.mpn) +
      tag("condition", "new") + tag("product_type", it.productType) + `    </item>\n`).join("") +
    `  </channel>\n</rss>\n`;
}

// NetSuite's long description and brand for these item keys. A table or column that is not there yet
// (a server that has never read NetSuite's items) gives nothing, and the title stands in for the description.
async function itemFacts(keys) {
  const facts = new Map();
  if (!keys.length) return facts;
  try {
    const pool = await getPostgresPool();
    if (!pool) return facts;
    for (let i = 0; i < keys.length; i += 5000) {
      const r = await pool.query(`SELECT model_key, long_description, brand FROM netsuite_items WHERE model_key = ANY($1::text[])`, [keys.slice(i, i + 5000)]);
      for (const row of r.rows) facts.set(row.model_key, { long: row.long_description || "", brand: row.brand || "" });
    }
  } catch { /* the title stands in */ }
  return facts;
}

// The file's items and what they were made from.
//   ready false  there is nothing to go on (no list read in three days, or a list with no page addresses):
//                the address answers "try again", so Google keeps what it has instead of dropping every product.
//   ready true   the items are the whole truth, even when there are none.
//   lists(model) whether a model is in the file, so the shop's own file can leave it out (never twice).
export async function buildWebsiteFeed({ flags = [], now = new Date() } = {}) {
  const listed = await websiteListedPages({ now });
  if (!listed.fresh || !listed.rows.length) {
    return { ready: false, why: !listed.readAt ? "no_list" : !listed.fresh ? "stale_list" : "no_pages", items: [], lists: () => false, basis: { listReadAt: listed.readAt, listed: listed.listed, withPage: 0, offered: 0 } };
  }
  const offered = websiteFeedItems({ pages: listed.rows, flags });
  const items = websiteFeedItems({ pages: listed.rows, flags, facts: await itemFacts(offered.map((i) => i.id)) });
  const ids = new Set(items.map((i) => i.id));
  return { ready: true, why: "", items, lists: (model) => ids.has(normModel(model)), basis: { listReadAt: listed.readAt, listed: listed.listed, withPage: listed.rows.length, offered: items.length } };
}
