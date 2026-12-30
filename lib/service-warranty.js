// Brands with a warranty longer than the first year, for the service request form and the Service Request Queue.
//
// Andrew 12/29/2026, 9:45 AM: "turn off credit card capture when the brand selected stays speed Queen only for three
// years and subzero, wolf, cove, Miele, Jenn air, monogram, Thermador for two. Mixed brand submissions that contain
// an only one year brand still need it". 10:03 AM: "leave the first question, no doubt. then 'are you submitting for
// one of these brands with a drop down' and when the user selects the brand, it asks was this X brand appliance
// purchased in the last Y months? Yes / No" ... "add to the service request queue a drawer that allow us to add and
// remove a mapping of brand and warranty so Jack can change it. Allow the warranty months entry ... to be entered in
// years by default but allow a months entry too. ... always present to the client in months".
//
// The list is kept in months (service_warranty_brands) and starts as Andrew's eight. The form reads it from
// GET /api/service/warranty-brands. A request's "card required" is worked out here, on the server, from the brands
// on the request and the list as it stands when the request arrives: never from the months the page sends.
//
// 12/30/2026: the brands themselves now come from NetSuite's Brand list, less the ones the office unticks
// (lib/service-brands.js). The form is sent that list with the warranty list, and the drawer's routes are here.
// A brand is compared by serviceBrandKey, so a name the form used to spell its own way ("True Manufacturing") and
// NetSuite's name for it ("True") are one brand: a request on file, or a form left open, loses nothing.
import fs from "fs";
import { getPostgresPool } from "./data-postgres.js";
import { serviceBrandKey, listServiceBrands, refreshServiceBrands, setBrandServiced, renamedBrands } from "./service-brands.js";

export const DEFAULT_WARRANTY_BRANDS = [["Cove", 24], ["JennAir", 24], ["Miele", 24], ["Monogram", 24], ["Speed Queen", 36], ["Sub-Zero", 24], ["Thermador", 24], ["Wolf", 24]].map(([brand, months]) => ({ brand, months }));
export const WARRANTY_MIN_MONTHS = 13;    // every brand already has 12: the first question on the form
export const WARRANTY_MAX_MONTHS = 240;
const KEEP_MS = 30 * 1000;
const clean = (v, max = 60) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
export const warrantyBrandKey = (brand) => String(brand == null ? "" : brand).toLowerCase().replace(/[^a-z0-9]/g, "");
// A sentence for the person at the screen.
const say = (message) => Object.assign(new Error(message), { plain: true });

// ---- the rule, on a list handed in --------------------------------------------------------------------------
export const warrantyMapOf = (list) => new Map((Array.isArray(list) ? list : []).filter((w) => serviceBrandKey(w?.brand) && Number(w?.months) > 12).map((w) => [serviceBrandKey(w.brand), Math.round(Number(w.months))]));

// The months a request can be asked about: every unit's brand has to be on the list, and it is the shortest of
// them (and of the brand named in the form's drop-down, when that is on the list). 0 when any unit's brand is not
// on the list, or has no brand. The second unit counts only on a request for more than one.
export function requestWarrantyMonths(serviceRequest, map) {
  const units = Array.isArray(serviceRequest?.units) ? serviceRequest.units : [];
  const counted = serviceRequest?.unitCount === "Multiple" ? units.slice(0, 2) : units.slice(0, 1);
  if (!counted.length || !(map instanceof Map)) return 0;
  const months = counted.map((u) => map.get(serviceBrandKey(u?.brand)) || 0);
  const named = map.get(serviceBrandKey(serviceRequest?.warrantyBrand));
  if (named) months.push(named);
  return Math.min(...months);
}

// What the queue row keeps. Blank when the question did not apply, so a row sent again without it loses an old answer.
export function serviceWarrantyAnswer(serviceRequest, map) {
  const months = requestWarrantyMonths(serviceRequest, map), said = serviceRequest?.purchasedWithinWarranty;
  if (!months || serviceRequest?.purchasedWithin12Months === "Yes" || (said !== "Yes" && said !== "No")) return { purchasedWithinWarranty: "", warrantyMonths: 0, warrantyBrand: "" };
  return { purchasedWithinWarranty: said, warrantyMonths: months, warrantyBrand: clean(serviceRequest?.warrantyBrand) };
}

// Is a card asked for on this appliance request? Not inside the first year, as before, and not inside a longer
// warranty that every brand on the request has.
export function serviceCardRequired(serviceRequest, map) {
  if (serviceRequest?.purchasedWithin12Months === "Yes") return false;
  return serviceWarrantyAnswer(serviceRequest, map).purchasedWithinWarranty !== "Yes";
}

// What a person typed on the queue: years by default, or months. Whole months only, more than 12.
export function parseWarranty({ amount, unit } = {}) {
  const n = Number(String(amount == null ? "" : amount).trim());
  if (!String(amount == null ? "" : amount).trim() || !Number.isFinite(n) || n <= 0) throw say("Enter how long the warranty is.");
  const months = unit === "months" ? n : n * 12;
  if (Math.abs(months - Math.round(months)) > 1e-9) throw say(unit === "months" ? "Enter whole months." : "That is not a whole number of months. Enter it in months instead.");
  const whole = Math.round(months);
  if (whole < WARRANTY_MIN_MONTHS) throw say("Every brand already has 12 months. Enter more than 12 months.");
  if (whole > WARRANTY_MAX_MONTHS) throw say("Enter 20 years or less.");
  return whole;
}

// ---- the list ------------------------------------------------------------------------------------------------
let ready = null, kept = null;
async function db() {
  const pool = await getPostgresPool();
  if (!pool) return null;
  if (!ready) ready = (async () => {
    await pool.query(`CREATE TABLE IF NOT EXISTS service_warranty_brands (brand_key TEXT PRIMARY KEY, brand TEXT NOT NULL, months INTEGER NOT NULL, set_by TEXT NOT NULL DEFAULT '', set_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
      CREATE TABLE IF NOT EXISTS service_warranty_started (id INTEGER PRIMARY KEY)`);
    // Andrew's eight go in once, the first time. Two copies of the server can start together: only one gets the row.
    const first = await pool.query(`INSERT INTO service_warranty_started (id) VALUES (1) ON CONFLICT DO NOTHING RETURNING id`);
    if (first.rows.length) for (const w of DEFAULT_WARRANTY_BRANDS) await pool.query(`INSERT INTO service_warranty_brands (brand_key, brand, months, set_by) VALUES ($1, $2, $3, 'start') ON CONFLICT DO NOTHING`, [warrantyBrandKey(w.brand), w.brand, w.months]);
  })().catch((err) => { ready = null; throw err; });
  await ready;
  return pool;
}
export function forgetWarrantyBrands() { kept = null; }
// [{ brand, months }], A to Z. Held 30 seconds. Never throws: the last list read stands, and before any read
// (or with no database) Andrew's eight do.
export async function listWarrantyBrands({ fresh = false } = {}) {
  if (!fresh && kept && Date.now() - kept.at < KEEP_MS) return kept.list;
  try {
    const pool = await db();
    if (!pool) return DEFAULT_WARRANTY_BRANDS;
    const r = await pool.query(`SELECT brand, months FROM service_warranty_brands ORDER BY LOWER(brand)`);
    kept = { at: Date.now(), list: r.rows.map((x) => ({ brand: x.brand, months: Number(x.months) })) };
    return kept.list;
  } catch (err) {
    console.error("Warranty brands could not be read:", err.message);
    return kept ? kept.list : DEFAULT_WARRANTY_BRANDS;
  }
}
export const serviceWarrantyMap = async () => warrantyMapOf(await listWarrantyBrands());

export async function saveWarrantyBrand({ brand, amount, unit, by = "" } = {}) {
  const name = clean(brand), key = warrantyBrandKey(name);
  if (!key) throw say("Pick a brand.");
  const months = parseWarranty({ amount, unit });
  const pool = await db();
  if (!pool) throw new Error("DATABASE_URL is not configured.");
  const had = (await pool.query(`SELECT months FROM service_warranty_brands WHERE brand_key = $1`, [key])).rows[0];
  await pool.query(`INSERT INTO service_warranty_brands (brand_key, brand, months, set_by, set_at) VALUES ($1, $2, $3, $4, NOW())
    ON CONFLICT (brand_key) DO UPDATE SET brand = EXCLUDED.brand, months = EXCLUDED.months, set_by = EXCLUDED.set_by, set_at = NOW()`, [key, name, months, clean(by, 120)]);
  // The same brand kept under another spelling (the form's old name for it) is this brand: one row stands.
  const same = (await pool.query(`SELECT brand_key, brand FROM service_warranty_brands WHERE brand_key <> $1`, [key])).rows.filter((r) => serviceBrandKey(r.brand) === serviceBrandKey(name)).map((r) => r.brand_key);
  if (same.length) await pool.query(`DELETE FROM service_warranty_brands WHERE brand_key = ANY($1::text[])`, [same]);
  forgetWarrantyBrands();
  return { brand: name, months, was: had ? Number(had.months) : null };
}
export async function removeWarrantyBrand(brand) {
  const key = warrantyBrandKey(brand);
  const pool = await db();
  if (!pool) throw new Error("DATABASE_URL is not configured.");
  const r = await pool.query(`DELETE FROM service_warranty_brands WHERE brand_key = $1 RETURNING brand, months`, [key]);
  forgetWarrantyBrands();
  return r.rows[0] ? { brand: r.rows[0].brand, months: Number(r.rows[0].months) } : null;
}

// The brands the request form offers, read from the form itself (its rawBrands list), so the queue's drawer offers
// the same names. [] when the list cannot be found: the drawer then takes a typed name.
export function formBrandsFrom(html) {
  const block = /const rawBrands = \[([\s\S]*?)\];/.exec(String(html || ""));
  if (!block) return [];
  return [...new Set([...block[1].matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => clean(m[1].replace(/\\(.)/g, "$1"))).filter(Boolean))].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
}
let formBrandsKept = null;
function formBrands(formPage) {
  if (formBrandsKept) return formBrandsKept;
  try { formBrandsKept = formBrandsFrom(fs.readFileSync(formPage, "utf8")); } catch { return []; }
  return formBrandsKept;
}

// ---- what the form is sent ------------------------------------------------------------------------------------
// With a brand list from NetSuite: the brands we service, the warranty brands among them under NetSuite's names,
// and the old names the form may still hold with what each is called now. With no list yet: the warranty list as
// it always was, and no brands, so the form keeps the list written into it.
export function formBrandAnswer(warranty, serviceRows) {
  const serviced = (Array.isArray(serviceRows) ? serviceRows : []).filter((r) => r?.serviced).map((r) => r.brand);
  if (!serviced.length) return { brands: Array.isArray(warranty) ? warranty : [], serviceBrands: [], renamed: {} };
  const name = new Map(serviced.map((b) => [serviceBrandKey(b), b])), seen = new Map();
  for (const w of Array.isArray(warranty) ? warranty : []) {
    const key = serviceBrandKey(w?.brand);
    // one row a brand: the one already spelled NetSuite's way when there are two
    if (name.has(key) && (!seen.has(key) || w.brand === name.get(key))) seen.set(key, { brand: name.get(key), months: w.months });
  }
  return { brands: [...seen.values()].sort((a, b) => a.brand.localeCompare(b.brand, "en", { sensitivity: "base" })), serviceBrands: serviced, renamed: renamedBrands(serviced) };
}
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

// ---- the routes ----------------------------------------------------------------------------------------------
//   GET  /api/service/warranty-brands            the request form (no sign-in): { brands: [{ brand, months }], serviceBrands: [name], renamed: { old: new } }
//   GET  /api/service-warranty/brands            the queue's drawer: the warranty list, the brands to pick from, and NetSuite's brands with their ticks
//   POST /api/service-warranty/brands            { brand, amount, unit: "years" | "months" }  add, or change a brand's months
//   POST /api/service-warranty/brands/remove     { brand }
//   POST /api/service-warranty/brands/serviced   { brand, serviced: true | false }  on or off the request form
export function addServiceWarrantyRoutes(app, { requireQueue, recordAudit = async () => {}, limiter = (req, res, next) => next(), formPage = new URL("../applianceservice.html", import.meta.url) } = {}) {
  const failed = (res, err, fallback) => { if (err?.plain) return res.status(400).json({ error: err.message }); console.error("Warranty brands failed:", err?.message || err); return res.status(500).json({ error: fallback }); };
  const audit = (req, action, detail) => { Promise.resolve(recordAudit({ ip: req.ip, actorUserId: req.authUser?.id || null, action, targetUserId: null, detail })).catch(() => {}); };
  // What the drawer shows. The brands to pick from are the ones we service, or the form's own list before NetSuite's has been read.
  const drawer = async () => {
    const service = await listServiceBrands({ fresh: true }), serviced = service.rows.filter((r) => r.serviced).map((r) => r.brand);
    return { brands: await listWarrantyBrands({ fresh: true }), formBrands: serviced.length ? serviced : formBrands(formPage), serviceBrands: service.rows };
  };
  app.get("/api/service/warranty-brands", limiter, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    refreshServiceBrands();   // NetSuite is asked again at most every half hour, and the form does not wait for it
    return res.json(formBrandAnswer(await listWarrantyBrands(), (await listServiceBrands()).rows));
  });
  app.get("/api/service-warranty/brands", requireQueue, async (req, res) => {
    await Promise.race([refreshServiceBrands({ force: true }), wait(6000)]);   // opening the drawer asks NetSuite now
    return res.json(await drawer());
  });
  app.post("/api/service-warranty/brands/serviced", requireQueue, async (req, res) => {
    try {
      const out = await setBrandServiced({ brand: req.body?.brand, serviced: req.body?.serviced === true, by: req.authUser?.email || "" });
      if (out.was !== out.serviced) audit(req, out.serviced ? "service_brand_serviced" : "service_brand_not_serviced", { brand: out.brand });
      return res.json({ ok: true, ...(await drawer()) });
    } catch (err) { return failed(res, err, "Unable to save the brand."); }
  });
  app.post("/api/service-warranty/brands", requireQueue, async (req, res) => {
    try {
      const out = await saveWarrantyBrand({ brand: req.body?.brand, amount: req.body?.amount, unit: req.body?.unit === "months" ? "months" : "years", by: req.authUser?.email || "" });
      audit(req, out.was == null ? "service_warranty_brand_added" : "service_warranty_brand_changed", out);
      return res.json({ ok: true, brands: await listWarrantyBrands({ fresh: true }) });
    } catch (err) { return failed(res, err, "Unable to save the brand."); }
  });
  app.post("/api/service-warranty/brands/remove", requireQueue, async (req, res) => {
    try {
      const out = await removeWarrantyBrand(req.body?.brand);
      if (out) audit(req, "service_warranty_brand_removed", out);
      return res.json({ ok: true, brands: await listWarrantyBrands({ fresh: true }) });
    } catch (err) { return failed(res, err, "Unable to remove the brand."); }
  });
}
