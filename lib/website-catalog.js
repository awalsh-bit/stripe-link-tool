// ---------------------------------------------------------------------------
// Website vs NetSuite (Andrew 12/21: "We need a wilsonappliance.com <-->
// NetSuite catalog mismatch alert function for sure"). He chose three things
// to be told about:
//   site_not_in_netsuite   the website lists a model NetSuite has no item for
//   stock_not_on_site      a model in stock and sold online that the website does not list
//   brand_differs          the website and NetSuite name a different brand
//   category_differs       the website files it under a category whose models are
//                          nearly all in another NetSuite merch class
//   brand_not_in_netsuite  a brand on Website Brand Rules that NetSuite has no brand for
//                          (Andrew 12/21: "I need the brands to sync against the brands in
//                          NetSuite and a flag for when the brand doesn't exist in NetSuite",
//                          then "brand sync things should happen on the catalog sync")
//
// How Agility knows what the website lists, best first:
//   1. The website's own list: a JSON file the site publishes, read once a
//      day (and on request) from an address an executive sets. It carries the
//      brand and category, so it is the only source for the last two. Since
//      12/27 it may also carry each model's page address, photo, title and
//      barcode, which Google's second product file is made from
//      (lib/website-merchant-feed.js).
//   2. Until there is one: the model numbers the website asks the stock
//      lookup about (/api/shop/stock), remembered here.
//
// Tables (made on first use): website_models, website_catalog_settings.
// Nothing here writes to NetSuite, ePASS or the website.
// ---------------------------------------------------------------------------

import { getPostgresPool } from "./data-postgres.js";
import { brandsAgree } from "./catalog-check.js";
import { listBrandSheet, listNetsuiteBrands, matchBrandSheet } from "./website-brand-sheet.js";

export const WEBSITE_ISSUES = {
  site_not_in_netsuite: "On the website, not in NetSuite",
  stock_not_on_site: "In stock, not on the website",
  brand_differs: "Brand differs",
  category_differs: "Category differs",
  brand_not_in_netsuite: "Brand not in NetSuite"
};

export const LIST_FRESH_DAYS = 3;     // the website's own list is believed this long after it was last read
export const LOOKUP_WINDOW_DAYS = 30; // without a list: a model asked about in this many days is "on the website"
export const LOOKUP_WARMUP_DAYS = 7;  // ...and "not on the website" is only said after this many days of lookups
const CATEGORY_MIN_MODELS = 5;        // a website category is judged once it has this many models NetSuite classifies
const CATEGORY_MIN_SHARE = 0.8;       // ...and this share of them sit in one merch class
const MAX_LIST_ROWS = 60000, MAX_TABLE_ROWS = 80000, MAX_PENDING = 5000;
const DAY = 24 * 60 * 60 * 1000;

export const normModel = (v) => String(v || "").toUpperCase().replace(/[^0-9A-Z]/g, "");
const clean = (v, max = 80) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
// Something that could be a model number or a model name: starts with a letter or digit, no markup, 2 to 40 long.
const MODEL_LIKE = /^[A-Za-z0-9][A-Za-z0-9 .\-\/+_#()&]{1,39}$/;

// A sentence meant for the person at the screen. Anything else that goes wrong is not shown to them.
const say = (message) => Object.assign(new Error(message), { plain: true });

let ready = null;
async function db() {
  const pool = await getPostgresPool();
  if (!pool) throw new Error("DATABASE_URL is not configured.");
  if (!ready) {
    ready = pool.query(`
      CREATE TABLE IF NOT EXISTS website_models (
        model_key TEXT PRIMARY KEY,
        model TEXT NOT NULL,
        item_model TEXT NOT NULL DEFAULT '',
        brand TEXT NOT NULL DEFAULT '',
        category TEXT NOT NULL DEFAULT '',
        type TEXT NOT NULL DEFAULT '',
        asked_first TIMESTAMPTZ,
        asked_last TIMESTAMPTZ,
        listed_at TIMESTAMPTZ
      );
      ALTER TABLE website_models ADD COLUMN IF NOT EXISTS url TEXT NOT NULL DEFAULT '';
      ALTER TABLE website_models ADD COLUMN IF NOT EXISTS image TEXT NOT NULL DEFAULT '';
      ALTER TABLE website_models ADD COLUMN IF NOT EXISTS title TEXT NOT NULL DEFAULT '';
      ALTER TABLE website_models ADD COLUMN IF NOT EXISTS gtin TEXT NOT NULL DEFAULT '';
      CREATE TABLE IF NOT EXISTS website_catalog_settings (
        key TEXT PRIMARY KEY,
        value JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );`).catch((err) => { ready = null; throw err; });
  }
  await ready;
  return pool;
}
async function getSetting(pool, key, fallback = null) {
  const r = await pool.query(`SELECT value FROM website_catalog_settings WHERE key = $1`, [key]);
  return r.rows.length ? r.rows[0].value : fallback;
}
async function setSetting(pool, key, value) {
  await pool.query(`INSERT INTO website_catalog_settings (key, value, updated_at) VALUES ($1, $2::jsonb, NOW())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`, [key, JSON.stringify(value)]);
}
async function safeRows(pool, sql, params = []) {
  try { return (await pool.query(sql, params)).rows; } catch { return []; }
}

// ---- what the website asks the stock lookup about --------------------------
// Held in memory and written in one statement a minute, so a lookup is never
// slowed and never fails because of this. A model already written in the last
// six hours is not written again. Two copies of the server may both write the
// same model: the second write only moves its "last asked" time.
const pending = new Map();   // model_key -> { model, itemModel }
const written = new Map();   // model_key -> when it was last written
const REWRITE_AFTER = 6 * 60 * 60 * 1000;
export function noteWebsiteLookup(models, { now = Date.now() } = {}) {
  try {
    for (const m of Array.isArray(models) ? models : []) {
      const model = clean(m?.model, 40), key = normModel(model);
      if (!key || key.length < 2 || !MODEL_LIKE.test(model)) continue;
      if (now - (written.get(key) || 0) < REWRITE_AFTER) continue;
      if (pending.size >= MAX_PENDING && !pending.has(key)) continue;
      pending.set(key, { model, itemModel: clean(m?.itemModel, 40) });
    }
  } catch { /* never in the way of a lookup */ }
  return pending.size;
}
export async function flushWebsiteLookups({ now = Date.now() } = {}) {
  if (!pending.size) return 0;
  const batch = [...pending.entries()];
  pending.clear();
  try {
    const pool = await db();
    const total = Number((await pool.query(`SELECT COUNT(*)::int AS n FROM website_models`)).rows[0]?.n) || 0;
    // A full table takes no new models (it still moves the "last asked" time of the ones it has).
    const sql = total >= MAX_TABLE_ROWS
      ? `UPDATE website_models w SET asked_last = NOW(), asked_first = COALESCE(w.asked_first, NOW()) FROM unnest($1::text[]) AS t(k) WHERE w.model_key = t.k`
      : `INSERT INTO website_models (model_key, model, item_model, asked_first, asked_last)
         SELECT k, m, i, NOW(), NOW() FROM unnest($1::text[], $2::text[], $3::text[]) AS t(k, m, i)
         ON CONFLICT (model_key) DO UPDATE SET asked_last = NOW(), asked_first = COALESCE(website_models.asked_first, NOW()),
           item_model = CASE WHEN EXCLUDED.item_model <> '' THEN EXCLUDED.item_model ELSE website_models.item_model END`;
    for (let i = 0; i < batch.length; i += 500) {
      const part = batch.slice(i, i + 500);
      const keys = part.map(([k]) => k);
      await pool.query(sql, total >= MAX_TABLE_ROWS ? [keys] : [keys, part.map(([, v]) => v.model), part.map(([, v]) => v.itemModel)]);
      for (const k of keys) written.set(k, now);
    }
    if (written.size > 120000) written.clear();
    return batch.length;
  } catch (err) {
    console.error("Website lookups not saved:", err.message);
    return 0;
  }
}

// ---- the website's own list ------------------------------------------------
// { "models": [ { "model": "WM4000HWA", "brand": "LG", "category": "Washers", "type": "Front Load" }, ... ] }
// A bare array is read the same way. Since 12/27 a model may also carry "url" (its page on the website),
// "image" (its main photo), "title" and "gtin" (its barcode). Nothing else in the file is kept.
//   url    kept only when it is https and on one of the website's own hosts. A path ("/asko/w2084/") is
//          taken as a page on the site the list came from.
//   image  kept only when it is an https address; it may be on another host (an image service).
// A model whose address is refused is still listed: it only stays out of Google's file.
export const WEBSITE_HOSTS = ["www.wilsonappliance.com", "wilsonappliance.com"];
function webAddress(value, { hosts = null, base = "" } = {}) {
  const text = String(value == null ? "" : value).trim();
  if (!text || text.length > 500 || /[\s<>"'`\\\u0000-\u001f\u007f]/.test(text)) return "";
  let u = null;
  try { u = text.startsWith("/") && !text.startsWith("//") && base ? new URL(text, base) : new URL(text); } catch { return ""; }
  if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443")) return "";
  if (hosts && !hosts.includes(u.hostname.toLowerCase())) return "";
  return u.toString().slice(0, 500);
}
const barcode = (v) => { const g = String(v == null ? "" : v).replace(/[\s-]/g, ""); return /^(\d{8}|\d{12,14})$/.test(g) ? g : ""; };
export function parseSiteList(json, { hosts = WEBSITE_HOSTS, base = "" } = {}) {
  const pageHosts = [...(hosts || [])].map((h) => String(h).toLowerCase());
  const list = Array.isArray(json) ? json : Array.isArray(json?.models) ? json.models : Array.isArray(json?.items) ? json.items : null;
  if (!list) throw say("The website's list has no models in it.");
  const seen = new Map();
  for (const r of list.slice(0, MAX_LIST_ROWS)) {
    const o = typeof r === "string" ? { model: r } : r && typeof r === "object" ? r : null;
    if (!o) continue;
    const model = clean(o.model ?? o.modelNumber ?? o.sku, 40), key = normModel(model);
    if (!key || key.length < 2 || !MODEL_LIKE.test(model) || seen.has(key)) continue;
    seen.set(key, { key, model, brand: clean(o.brand), category: clean(o.category), type: clean(o.type ?? o.subcategory),
      url: webAddress(o.url ?? o.link, { hosts: pageHosts, base }), image: webAddress(o.image ?? o.imageUrl ?? o.photo, { base }),
      title: clean(o.title ?? o.name, 150), gtin: barcode(o.gtin ?? o.upc) });
  }
  if (!seen.size) throw say("The website's list has no models in it.");
  return [...seen.values()];
}
export async function storeSiteList(rows, { source = "", now = new Date() } = {}) {
  const pool = await db();
  const stamp = now.toISOString();
  for (let i = 0; i < rows.length; i += 1000) {
    const part = rows.slice(i, i + 1000);
    await pool.query(`INSERT INTO website_models (model_key, model, brand, category, type, listed_at, url, image, title, gtin)
      SELECT k, m, b, c, t, $6::timestamptz, u, i, n, g FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $7::text[], $8::text[], $9::text[], $10::text[]) AS x(k, m, b, c, t, u, i, n, g)
      ON CONFLICT (model_key) DO UPDATE SET model = EXCLUDED.model, brand = EXCLUDED.brand, category = EXCLUDED.category, type = EXCLUDED.type, listed_at = EXCLUDED.listed_at,
        url = EXCLUDED.url, image = EXCLUDED.image, title = EXCLUDED.title, gtin = EXCLUDED.gtin`,
      [part.map((r) => r.key), part.map((r) => r.model), part.map((r) => r.brand), part.map((r) => r.category), part.map((r) => r.type), stamp,
        part.map((r) => r.url || ""), part.map((r) => r.image || ""), part.map((r) => r.title || ""), part.map((r) => r.gtin || "")]);
  }
  await setSetting(pool, "site_list", { readAt: stamp, count: rows.length, source: clean(source, 200) });
  await setSetting(pool, "site_list_error", null);
  return { readAt: stamp, count: rows.length };
}
// The address must be https and on one of the website's own hosts, so this can never be pointed anywhere else.
export function checkListUrl(url, allowedHosts) {
  const text = String(url || "").trim();
  if (!text) return "";
  let u = null;
  try { u = new URL(text); } catch { throw say("That is not a web address."); }
  const hosts = [...(allowedHosts || [])].map((h) => String(h).toLowerCase());
  if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443")) throw say("The address must start with https://.");
  if (!hosts.includes(u.hostname.toLowerCase())) throw say(`The address must be on the website: ${hosts.join(", ")}.`);
  return u.toString().slice(0, 300);
}
export async function readSiteListFrom(url, { allowedHosts, fetcher = fetch, now = new Date() } = {}) {
  const pool = await db();
  try {
    const address = checkListUrl(url, allowedHosts);
    if (!address) throw say("No address is set for the website's list.");
    const response = await fetcher(address, { redirect: "error", headers: { Accept: "application/json" }, signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw say(`The website answered ${Number(response.status) || 0}.`);
    const body = await response.text();
    if (body.length > 12 * 1024 * 1024) throw say("The website's list is too large to read.");
    let json = null;
    try { json = JSON.parse(body); } catch { throw say("The website's list is not JSON."); }
    return await storeSiteList(parseSiteList(json, { hosts: allowedHosts ? [...allowedHosts] : WEBSITE_HOSTS, base: address }), { source: address, now });
  } catch (err) {
    const message = clean(err?.name === "TimeoutError" ? "The website took too long to answer." : err?.plain ? err.message : "Could not reach the website's list.", 200);
    await setSetting(pool, "site_list_error", { at: now.toISOString(), message }).catch(() => {});
    throw say(message);
  }
}

// The models on the website's list that came with a page address and a photo (12/27), for Google's second
// product file. Only from a list read in the last three days, the same rule Catalog Check believes it by:
// `fresh` false means there is nothing to go on, which is not the same as nothing to list.
export async function websiteListedPages({ now = new Date() } = {}) {
  const pool = await db();
  const list = await getSetting(pool, "site_list", null);
  const age = list?.readAt ? now.getTime() - Date.parse(list.readAt) : Infinity;
  if (!(age <= LIST_FRESH_DAYS * DAY)) return { fresh: false, readAt: list?.readAt || null, listed: 0, rows: [] };
  const rows = await safeRows(pool, `SELECT model, item_model, brand, category, type, url, image, title, gtin FROM website_models
    WHERE listed_at >= $1::timestamptz AND url <> '' AND image <> '' ORDER BY model_key`, [list.readAt]);
  return { fresh: true, readAt: list.readAt, listed: Number(list.count) || 0,
    rows: rows.map((r) => ({ model: r.model, itemModel: r.item_model || "", brand: r.brand || "", category: r.category || "", type: r.type || "", url: r.url, image: r.image, title: r.title || "", gtin: r.gtin || "" })) };
}

// Every model on the website's list, with or without a page address (12/29), for the descriptions the website
// asks Agility for (lib/shop-descriptions.js). The same three-day rule as above.
export async function websiteListedModels({ now = new Date() } = {}) {
  const pool = await db();
  const list = await getSetting(pool, "site_list", null);
  const age = list?.readAt ? now.getTime() - Date.parse(list.readAt) : Infinity;
  if (!(age <= LIST_FRESH_DAYS * DAY)) return { fresh: false, readAt: list?.readAt || null, rows: [] };
  const rows = await safeRows(pool, `SELECT model, item_model, brand FROM website_models WHERE listed_at >= $1::timestamptz ORDER BY model_key`, [list.readAt]);
  return { fresh: true, readAt: list.readAt, rows: rows.map((r) => ({ model: r.model, itemModel: r.item_model || "", brand: r.brand || "" })) };
}

// ---- settings --------------------------------------------------------------
const EMAIL = /^[^\s@<>(),;:"']{1,64}@[A-Za-z0-9.-]{1,180}\.[A-Za-z]{2,}$/;
export function cleanAlertEmails(value) {
  const parts = (Array.isArray(value) ? value : String(value || "").split(/[\s,;]+/)).map((s) => String(s || "").trim().toLowerCase()).filter(Boolean);
  const bad = parts.find((p) => !EMAIL.test(p));
  if (bad) throw say(`"${clean(bad, 60)}" is not an email address.`);
  const unique = [...new Set(parts)];
  if (unique.length > 10) throw say("Ten people at most.");
  return unique;
}
export async function getWebsiteCheckSettings() {
  const pool = await db();
  const [listUrl, alertEmails, list, error, alert] = await Promise.all(["list_url", "alert_emails", "site_list", "site_list_error", "alert_last"].map((k) => getSetting(pool, k)));
  return { listUrl: listUrl || "", alertEmails: Array.isArray(alertEmails) ? alertEmails : [], list: list || null, listError: error || null, alertLast: alert || null };
}
export async function saveWebsiteCheckSettings(body, { allowedHosts } = {}) {
  const pool = await db();
  const out = {};
  if (body && "listUrl" in body) { out.listUrl = checkListUrl(body.listUrl, allowedHosts); await setSetting(pool, "list_url", out.listUrl); }
  if (body && "alertEmails" in body) { out.alertEmails = cleanAlertEmails(body.alertEmails); await setSetting(pool, "alert_emails", out.alertEmails); }
  return out;
}

// ---- the comparison (no database: everything is handed in) -------------------
// site:      [{ model, itemModel, brand, category, type, askedLast, listedAt }]
// netsuite:  Map(model key -> { model, brand, cls, subclass, discontinued })
// displayToItem: Map(key of the name people know -> key of the item number), the model number swap (Miele)
// inStock:   [{ model, displayModel }] sold online with sealed stock right now, or null when not known
// judgeStock: false while the website's models are only partly known (lookups in their first week)
export function compareWebsiteCatalog({ site = [], netsuite = new Map(), displayToItem = new Map(), inStock = null, judgeStock = true } = {}) {
  const counts = { site_not_in_netsuite: 0, stock_not_on_site: judgeStock && inStock ? 0 : null, brand_differs: 0, category_differs: 0 };
  const rows = [], siteKeys = new Set(), matched = [], byCategory = new Map();
  const find = (...names) => { for (const n of names) { const k = normModel(n); if (!k) continue; const hit = netsuite.get(k) || netsuite.get(displayToItem.get(k) || ""); if (hit) return hit; } return null; };
  for (const s of site) {
    const key = normModel(s.model); if (!key) continue;
    for (const k of [key, normModel(s.itemModel), displayToItem.get(key)]) if (k) siteKeys.add(k);
    const n = find(s.itemModel, s.model);
    const row = { model: s.model, issues: [], site: { brand: s.brand || "", category: s.category || "", type: s.type || "", askedLast: s.askedLast || null, listed: Boolean(s.listedAt) }, netsuite: n ? { model: n.model, brand: n.brand || "", cls: n.cls || "", subclass: n.subclass || "", discontinued: Boolean(n.discontinued) } : null, inStock: false };
    if (!n) row.issues.push("site_not_in_netsuite");
    else {
      siteKeys.add(normModel(n.model));
      if (s.brand && n.brand && !brandsAgree(s.brand, n.brand)) row.issues.push("brand_differs");
      if (s.category && n.cls) { const m = byCategory.get(s.category) || new Map(); m.set(n.cls, (m.get(n.cls) || 0) + 1); byCategory.set(s.category, m); matched.push(row); }
    }
    rows.push(row);
  }
  // A website category whose models nearly all sit in one NetSuite merch class: the few that sit elsewhere are the mismatch.
  const crosstab = [...byCategory.entries()].map(([category, m]) => {
    const classes = [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([cls, n]) => ({ cls, n }));
    const total = classes.reduce((sum, c) => sum + c.n, 0);
    const share = total ? classes[0].n / total : 0;
    return { category, total, classes, dominant: classes[0]?.cls || "", dominantShare: Math.round(share * 100), judged: total >= CATEGORY_MIN_MODELS && share >= CATEGORY_MIN_SHARE };
  }).sort((a, b) => b.total - a.total || a.category.localeCompare(b.category));
  const expected = new Map(crosstab.filter((c) => c.judged).map((c) => [c.category, c.dominant]));
  for (const row of matched) {
    const want = expected.get(row.site.category);
    if (want && row.netsuite.cls !== want) { row.issues.push("category_differs"); row.expectedClass = want; }
  }
  if (counts.stock_not_on_site !== null) {
    const done = new Set();
    for (const s of inStock) {
      const key = normModel(s.model), alt = normModel(s.displayModel);
      if (!key || done.has(key)) continue;
      done.add(key);
      if (siteKeys.has(key) || (alt && siteKeys.has(alt))) continue;
      const n = find(s.model, s.displayModel);
      rows.push({ model: s.displayModel || s.model, issues: ["stock_not_on_site"], site: null, netsuite: n ? { model: n.model, brand: n.brand || "", cls: n.cls || "", subclass: n.subclass || "", discontinued: Boolean(n.discontinued) } : null, inStock: true });
    }
  }
  const out = rows.filter((r) => r.issues.length);
  for (const r of out) for (const i of r.issues) counts[i] += 1;
  const order = Object.keys(WEBSITE_ISSUES);
  out.sort((a, b) => order.indexOf(a.issues[0]) - order.indexOf(b.issues[0]) || a.model.localeCompare(b.model));
  return { counts, rows: out, crosstab, siteModels: site.length };
}

// ---- the comparison, from the tables -----------------------------------------
export async function buildWebsiteCheck({ inStock = null, now = new Date() } = {}) {
  const pool = await db();
  const settings = await getWebsiteCheckSettings();
  const listAge = settings.list?.readAt ? now.getTime() - Date.parse(settings.list.readAt) : Infinity;
  const useList = listAge <= LIST_FRESH_DAYS * DAY;
  const [siteRows, firstAsked, nsRows, nsItems, nsMeta] = await Promise.all([
    useList
      ? safeRows(pool, `SELECT model, item_model, brand, category, type, asked_last, listed_at FROM website_models WHERE listed_at >= $1::timestamptz`, [settings.list.readAt])
      : safeRows(pool, `SELECT model, item_model, '' AS brand, '' AS category, '' AS type, asked_last, NULL AS listed_at FROM website_models WHERE asked_last >= $1::timestamptz`, [new Date(now.getTime() - LOOKUP_WINDOW_DAYS * DAY).toISOString()]),
    safeRows(pool, `SELECT MIN(asked_first) AS since FROM website_models`),
    safeRows(pool, `SELECT model, brand, merch_class, merch_subclass, discontinued FROM model_brand_map WHERE source = 'netsuite'`),
    safeRows(pool, `SELECT model_key, model_number, display_name, brand FROM netsuite_items`),
    safeRows(pool, `SELECT uploaded_at FROM netsuite_items_meta WHERE id = 1`)
  ]);
  const netsuite = new Map(), displayToItem = new Map();
  for (const r of nsRows) { const k = normModel(r.model); if (k) netsuite.set(k, { model: r.model, brand: r.brand || "", cls: r.merch_class || "", subclass: r.merch_subclass || "", discontinued: r.discontinued === "yes" }); }
  for (const r of nsItems) {
    const k = normModel(r.model_key || r.model_number); if (!k) continue;
    if (!netsuite.has(k)) netsuite.set(k, { model: r.model_number || r.model_key, brand: r.brand || "", cls: "", subclass: "", discontinued: false });
    // The model number swap: a display name that is not the item number, and not an item number of its own.
    const d = normModel(r.display_name);
    if (d && d !== k) displayToItem.set(d, k);
  }
  for (const d of [...displayToItem.keys()]) if (netsuite.has(d)) displayToItem.delete(d);
  const since = firstAsked[0]?.since ? new Date(firstAsked[0].since).toISOString() : null;
  const warmedUp = since ? now.getTime() - Date.parse(since) >= LOOKUP_WARMUP_DAYS * DAY : false;
  const site = siteRows.map((r) => ({ model: r.model, itemModel: r.item_model || "", brand: r.brand || "", category: r.category || "", type: r.type || "", askedLast: r.asked_last ? new Date(r.asked_last).toISOString() : null, listedAt: r.listed_at ? new Date(r.listed_at).toISOString() : null }));
  // With no NetSuite items on file (never uploaded, or the read failed) every model would look missing: say nothing instead.
  const noNetsuite = netsuite.size === 0;
  const result = compareWebsiteCatalog({ site: noNetsuite ? [] : site, netsuite, displayToItem, inStock: noNetsuite ? null : inStock, judgeStock: site.length > 0 && (useList || warmedUp) });
  // The brands on Website Brand Rules against NetSuite's brands. A brand row has the brand where a model would be.
  // If the brand sheet cannot be read, or NetSuite has no brands on file, nothing is said about brands.
  let brandSync = { known: false, sheetBrands: 0, notOnSheet: [] };
  result.counts.brand_not_in_netsuite = 0;
  try {
    const matched = matchBrandSheet(await listBrandSheet(), noNetsuite ? [] : await listNetsuiteBrands());
    // An archived brand is out of sight on Website Brand Rules, so it is not flagged here either (12/21).
    brandSync = { known: matched.known, sheetBrands: matched.rows.filter((r) => !r.archived).length, notOnSheet: matched.notOnSheet };
    for (const r of matched.rows) {
      if (r.inNetsuite !== false || r.archived) continue;
      result.rows.push({ model: r.brand, isBrand: true, issues: ["brand_not_in_netsuite"], site: { brand: r.brand, category: "", type: "", askedLast: null, listed: false }, netsuite: null, inStock: false });
      result.counts.brand_not_in_netsuite += 1;
    }
  } catch { /* brands are left out of this run */ }
  return {
    generatedAt: now.toISOString(),
    basis: { kind: !site.length ? "none" : useList ? "list" : "lookups", models: site.length, listReadAt: useList ? settings.list.readAt : null, lookupsSince: since, warmedUp, stockKnown: Boolean(inStock), noNetsuite },
    netsuite: { models: netsuite.size, uploadedAt: nsMeta[0]?.uploaded_at || null },
    inStockModels: inStock ? inStock.length : null,
    counts: result.counts, rows: result.rows, crosstab: result.crosstab, brandSync
  };
}

export function websiteCheckCsv(result, { issue = "" } = {}) {
  const cell = (v) => { let t = v == null ? "" : String(v); if (/^[=+\-@\t\r]/.test(t) && !/^-?\d+(\.\d+)?$/.test(t)) t = "'" + t; return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const lines = [["Model or Brand", "Issues", "Website Brand", "Website Category", "Website Type", "NetSuite Item", "NetSuite Brand", "Merch Class", "Merch Subclass", "Discontinued", "In Stock", "Last Asked By The Website"].join(",")];
  for (const r of result.rows) {
    if (issue && !r.issues.includes(issue)) continue;
    const s = r.site || {}, n = r.netsuite || {};
    lines.push([r.model, r.issues.map((i) => WEBSITE_ISSUES[i] || i).join("; "), s.brand || "", s.category || "", s.type || "", n.model || "", n.brand || "", n.cls || "", n.subclass || "", n.discontinued ? "yes" : "", r.inStock ? "yes" : "", s.askedLast ? s.askedLast.slice(0, 10) : ""].map(cell).join(","));
  }
  return lines.join("\r\n") + "\r\n";
}

// ---- the daily read and the alert ------------------------------------------------
const centralDay = (d) => d.toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
const centralHour = (d) => Number(d.toLocaleString("en-US", { timeZone: "America/Chicago", hour: "2-digit", hour12: false })) % 24;
const issueKeys = (result) => result.rows.flatMap((r) => r.issues.map((i) => `${i}|${normModel(r.model)}`));
// A morning when the brand sheet or NetSuite's brands could not be read must not make every brand new again the next day.
const brandKeysKept = (result, previous) => (result.brandSync?.known ? [] : (previous || []).filter((k) => k.startsWith("brand_not_in_netsuite|")));

// Read the website's list when an address is set and the last read is most of a day old.
export async function maybeReadSiteList({ allowedHosts, fetcher = fetch, now = new Date() } = {}) {
  const s = await getWebsiteCheckSettings();
  if (!s.listUrl) return { read: false, reason: "no address" };
  const lastTry = Math.max(Date.parse(s.list?.readAt || 0) || 0, Date.parse(s.listError?.at || 0) || 0);
  if (now.getTime() - lastTry < 20 * 60 * 60 * 1000) return { read: false, reason: "read today" };
  try { return { read: true, ...(await readSiteListFrom(s.listUrl, { allowedHosts, fetcher, now })) }; }
  catch (err) { return { read: false, reason: err.message }; }
}

const htmlEsc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// The email: only what is new since the last one. Model numbers and brands, nothing about a customer.
export function composeWebsiteAlert(result, previousKeys, { baseUrl = "" } = {}) {
  const before = new Set(previousKeys || []);
  const fresh = new Map(Object.keys(WEBSITE_ISSUES).map((k) => [k, []]));
  for (const r of result.rows) for (const i of r.issues) if (!before.has(`${i}|${normModel(r.model)}`)) fresh.get(i)?.push(r);
  const total = [...fresh.values()].reduce((n, list) => n + list.length, 0);
  if (!total) return null;
  const link = `${String(baseUrl || "").replace(/\/+$/, "")}/catalog-check.html#website`;
  const describe = (r) => (r.isBrand ? r.model : `${r.model}${r.netsuite?.brand || r.site?.brand ? ` (${r.netsuite?.brand || r.site?.brand})` : ""}`);
  const text = [], html = [];
  for (const [issue, list] of fresh) {
    if (!list.length) continue;
    const shown = list.slice(0, 25), more = list.length - shown.length;
    text.push(`${WEBSITE_ISSUES[issue]}: ${list.length} new`, ...shown.map((r) => `  ${describe(r)}`), ...(more ? [`  and ${more} more`] : []), "");
    html.push(`<p style="margin:14px 0 4px;"><b>${htmlEsc(WEBSITE_ISSUES[issue])}: ${list.length} new</b></p><p style="margin:0;font-family:ui-monospace,Menlo,monospace;font-size:13px;line-height:1.6;">${shown.map((r) => htmlEsc(describe(r))).join("<br>")}${more ? `<br>and ${more} more` : ""}</p>`);
  }
  const subject = `Website and NetSuite: ${total} new mismatch${total === 1 ? "" : "es"}`;
  return {
    subject, total,
    text: `${text.join("\n")}Catalog Check: ${link}\n`,
    html: `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#1f2937;">${html.join("")}<p style="margin:18px 0 0;"><a href="${htmlEsc(link)}">Open Catalog Check</a></p></div>`
  };
}
// Once a day, from 7 AM Central, to the people an executive listed. With nobody listed it does nothing.
// Two copies of the server may both get here: the day is claimed in one statement and only the first sends.
export async function runWebsiteAlert({ inStock = null, send, baseUrl = "", now = new Date() } = {}) {
  const pool = await db();
  const settings = await getWebsiteCheckSettings();
  if (!settings.alertEmails.length) return { sent: false, reason: "nobody listed" };
  if (centralHour(now) < 7) return { sent: false, reason: "before 7 AM" };
  const day = centralDay(now);
  const claim = await pool.query(`INSERT INTO website_catalog_settings (key, value, updated_at) VALUES ('alert_day', $1::jsonb, NOW())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW() WHERE website_catalog_settings.value <> EXCLUDED.value RETURNING key`, [JSON.stringify(day)]);
  if (!claim.rows.length) return { sent: false, reason: "done today" };
  let result = null, previous = [];
  try {
    result = await buildWebsiteCheck({ inStock: typeof inStock === "function" ? await inStock() : inStock, now });
    previous = (await getSetting(pool, "alert_keys", [])) || [];
  } catch (err) {
    // Could not be worked out: give the day back so the next hour tries again.
    await setSetting(pool, "alert_day", "").catch(() => {});
    throw err;
  }
  if (result.basis.noNetsuite) return { sent: false, reason: "no NetSuite items on file" };
  const mail = composeWebsiteAlert(result, previous, { baseUrl });
  // What stands today is what tomorrow's email is measured against. "In stock, not on the website" is kept from
  // the last day it could be judged, so a morning when the stock list is not ready does not announce it all again.
  const kept = result.counts.stock_not_on_site === null ? previous.filter((k) => k.startsWith("stock_not_on_site|")) : [];
  const standing = [...issueKeys(result), ...kept, ...brandKeysKept(result, previous)];
  if (!mail) { await setSetting(pool, "alert_keys", standing); await setSetting(pool, "alert_last", { day, sent: false, total: 0 }); return { sent: false, reason: "nothing new" }; }
  let delivered = 0, problem = "";
  for (const to of settings.alertEmails) {
    try { await send(to, mail.subject, mail.text, mail.html); delivered += 1; } catch (err) { problem = clean(err?.message, 160); }
  }
  // Only what somebody was actually told about stops being new.
  if (delivered > 0) await setSetting(pool, "alert_keys", standing);
  await setSetting(pool, "alert_last", { day, sent: delivered > 0, total: mail.total, to: delivered, ...(problem ? { problem } : {}) });
  return { sent: delivered > 0, total: mail.total, to: delivered, ...(problem ? { problem } : {}) };
}

// For tests only: forget what is waiting to be written.
export function _resetWebsiteLookups() { pending.clear(); written.clear(); }
