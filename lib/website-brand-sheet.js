// ---------------------------------------------------------------------------
// The brand sheet on Website Brand Rules (Andrew 12/21: "I want the brand rules
// page to have all of the columns from Trey's spreadsheet including the links
// to the brand page and the distributor sites and I want to control pricing
// like all of those columns").
//
// One row per brand, holding every column of Trey's workbook EXCEPT the
// sign-in names and passwords for the makers' asset libraries, which are never
// read, stored or shown (Andrew agreed, 12/21). The four pricing columns are
// not taken from the workbook either: every brand starts with pricing on and
// MAP ticked ("START THEM ALL ON AND WITH MAP CHECKED AND WE'LL EDIT FROM THERE").
//
// Table (made on first use): website_brand_sheet. Nothing here changes what
// the shop, the checkout or the website's lookup show: the pricing switches
// are kept for the day they are wired to the lookup.
// ---------------------------------------------------------------------------

import { getPostgresPool } from "./data-postgres.js";

const say = (message) => Object.assign(new Error(message), { plain: true });
const key = (v) => String(v || "").toUpperCase().replace(/[^0-9A-Z]/g, "");
const clean = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

// The columns, in the order the page shows them. kind: flag (a tick box), pick (one of a few), text, link.
export const BRAND_SHEET_FIELDS = [
  { id: "netsuiteBrand", label: "NetSuite brand", group: "Source", kind: "text", max: 80 },
  { id: "distributor", label: "Distributor / direct", group: "Source", kind: "text", max: 80 },
  { id: "imagesApproved", label: "Lifestyle images approved", group: "Website", kind: "pick", options: ["", "Yes", "Pending", "No"] },
  { id: "needsLandingPage", label: "Needs landing page", group: "Website", kind: "flag" },
  { id: "addToSite", label: "Add to site", group: "Website", kind: "flag" },
  { id: "brandPage", label: "Brand page", group: "Website", kind: "link" },
  { id: "appliancesIndoor", label: "Appliances indoor", group: "Carries", kind: "flag" },
  { id: "appliancesOutdoor", label: "Appliances outdoor", group: "Carries", kind: "flag" },
  { id: "cabinetryIndoor", label: "Cabinetry indoor", group: "Carries", kind: "flag" },
  { id: "cabinetryOutdoor", label: "Cabinetry outdoor", group: "Carries", kind: "flag" },
  { id: "sinksFaucets", label: "Sinks / faucets", group: "Carries", kind: "flag" },
  { id: "countertops", label: "Countertops", group: "Carries", kind: "flag" },
  { id: "hardware", label: "Hardware", group: "Carries", kind: "flag" },
  { id: "pricingOnSite", label: "Display pricing on site", group: "Pricing", kind: "flag" },
  { id: "strikePrice", label: "Strikethrough price", group: "Pricing", kind: "pick", options: ["", "MSRP", "UMRP"] },
  { id: "sellPrice", label: "Selling price", group: "Pricing", kind: "pick", options: ["MSRP", "UMRP", "MAP"] },
  { id: "assetLink", label: "Digital asset link", group: "Links", kind: "link" },
  { id: "assetLink2", label: "2nd digital asset link", group: "Links", kind: "link" },
  { id: "note", label: "Note", group: "Links", kind: "text", max: 500 },
  { id: "repName", label: "Sales rep", group: "Sales rep", kind: "text", max: 80 },
  { id: "repEmail", label: "Rep email", group: "Sales rep", kind: "text", max: 120 },
  { id: "repPhone", label: "Rep phone", group: "Sales rep", kind: "text", max: 40 }
];
const FIELD = new Map(BRAND_SHEET_FIELDS.map((f) => [f.id, f]));
// Where every brand starts on pricing (Andrew, 12/21): on, with MAP ticked. Later that day the three ticks
// (Display MSRP, UMRP, MAP) became two choices: "we can choose a strikethrough price (from MSRP / UMRP) for the
// high price and then a selling price (from MSRP / UMRP / MAP)". So a brand starts on selling price MAP, nothing
// struck through.
export const PRICING_START = { pricingOnSite: true, strikePrice: "", sellPrice: "MAP" };
// The high price has to be the higher of the two: MSRP over UMRP over MAP. A strikethrough that is not above the
// selling price is no strikethrough.
const PRICE_RANK = { MSRP: 3, UMRP: 2, MAP: 1 };
const strikeFits = (strike, sell) => !strike || (PRICE_RANK[strike] || 0) > (PRICE_RANK[sell] || 0);
// A row saved while there were three ticks, read as the two choices those ticks meant.
const OLD_TICKS = ["showMsrp", "showUmrp", "showMap"];
function fromTicks(d) {
  if (!d || typeof d !== "object" || "sellPrice" in d || !OLD_TICKS.some((k) => k in d)) return {};
  const sell = d.showMap !== false ? "MAP" : d.showUmrp ? "UMRP" : d.showMsrp ? "MSRP" : "MAP";
  const strike = d.showMsrp && strikeFits("MSRP", sell) ? "MSRP" : d.showUmrp && strikeFits("UMRP", sell) ? "UMRP" : "";
  return { sellPrice: sell, strikePrice: strike };
}
const PRICING = Object.keys(PRICING_START);

// A link as it may be kept: http or https, no name or password in it, and the real address when Outlook wrapped it.
// Anything else typed in a link box is kept as plain words (the workbook has a few, "Portals - Retailer Digital Showroom").
export function cleanLink(value) {
  let text = clean(value, 600);
  if (!/^https?:\/\//i.test(text)) return text.slice(0, 200);
  try {
    let u = new URL(text);
    if (/\.safelinks\.protection\.outlook\.com$/i.test(u.hostname) && u.searchParams.get("url")) u = new URL(u.searchParams.get("url"));
    if (!/^https?:$/.test(u.protocol) || u.username || u.password) return "";
    return u.toString().slice(0, 600);
  } catch { return ""; }
}
const truthy = (v) => v === true || /^(true|yes|y|1|x|add to site)$/i.test(String(v ?? "").trim());
function cleanField(id, value) {
  const f = FIELD.get(id);
  if (!f) return undefined;
  if (f.kind === "flag") return truthy(value);
  if (f.kind === "pick") { const hit = f.options.find((o) => o.toLowerCase() === String(value ?? "").trim().toLowerCase()); if (hit === undefined) throw say(`${f.label}: pick one of the choices.`); return hit; }
  if (f.kind === "link") return cleanLink(value);
  return clean(value, f.max);
}
const blank = () => Object.fromEntries(BRAND_SHEET_FIELDS.map((f) => [f.id, f.kind === "flag" ? false : ""]));
const shape = (r) => ({ brand: r.brand, ...blank(), ...PRICING_START, ...fromTicks(r.data), ...(r.data && typeof r.data === "object" ? Object.fromEntries(Object.entries(r.data).filter(([k]) => FIELD.has(k))) : {}), archived: r.archived === true, updatedBy: r.updated_by || "", updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : null });

let ready = null;
async function db() {
  const pool = await getPostgresPool();
  if (!pool) throw new Error("DATABASE_URL is not configured.");
  if (!ready) {
    ready = pool.query(`CREATE TABLE IF NOT EXISTS website_brand_sheet (
      brand_key TEXT PRIMARY KEY,
      brand TEXT NOT NULL,
      data JSONB NOT NULL DEFAULT '{}'::jsonb,
      updated_by TEXT NOT NULL DEFAULT '',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`)
      // Archived (Andrew 12/21): the brand is kept as it is and leaves the page, the website's brand rules and
      // Catalog Check's brand flag until someone asks for archived brands.
      .then(() => pool.query(`ALTER TABLE website_brand_sheet ADD COLUMN IF NOT EXISTS archived BOOLEAN NOT NULL DEFAULT FALSE`))
      // One line each time a workbook is brought in: when, by whom, how many brands. The page offers the
      // workbook only until there is one (Andrew 12/21: the rules are kept in Agility from then on).
      .then(() => pool.query(`CREATE TABLE IF NOT EXISTS website_brand_sheet_loads (
      id BIGSERIAL PRIMARY KEY,
      loaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      loaded_by TEXT NOT NULL DEFAULT '',
      brands INTEGER NOT NULL DEFAULT 0)`))
      .catch((err) => { ready = null; throw err; });
  }
  await ready;
  return pool;
}

export async function listBrandSheet() {
  const pool = await db();
  return (await pool.query(`SELECT brand, data, archived, updated_by, updated_at FROM website_brand_sheet ORDER BY LOWER(brand)`)).rows.map(shape);
}

// ---- against NetSuite (Andrew 12/21: "I need the brands to sync against the brands in NetSuite and a flag for
// when the brand doesn't exist in NetSuite") --------------------------------------------------------------------
// The brands NetSuite's items carry, with how many models each has. Read from the same two tables Catalog Check
// reads; either may be missing on a new database.
const brandKey = (v) => String(v || "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
export async function listNetsuiteBrands() {
  const pool = await db();
  const read = async (sql) => { try { return (await pool.query(sql)).rows; } catch { return []; } };
  const [a, b] = await Promise.all([
    read(`SELECT brand, COUNT(*)::int AS n FROM model_brand_map WHERE source = 'netsuite' AND COALESCE(brand, '') <> '' GROUP BY brand`),
    read(`SELECT brand, COUNT(*)::int AS n FROM netsuite_items WHERE COALESCE(brand, '') <> '' GROUP BY brand`)]);
  // Within one table a brand spelled two ways is one brand and its models add up; across the two tables the same
  // models are counted twice over, so the larger count is the brand's. The spelling kept is the commonest one,
  // and on a tie the one that is not all capitals.
  const tally = (rows) => { const m = new Map(); for (const r of rows) { const k = brandKey(r.brand); if (!k) continue; const name = String(r.brand).trim(), n = Number(r.n) || 0, score = n * 2 + (name !== name.toUpperCase() ? 1 : 0); const cur = m.get(k) || { brand: name, models: 0, score: -1 }; cur.models += n; if (score > cur.score) { cur.brand = name; cur.score = score; } m.set(k, cur); } return m; };
  const A = tally(a), B = tally(b), byKey = new Map();
  for (const [k, v] of [...A, ...B]) { const cur = byKey.get(k); if (!cur) byKey.set(k, { brand: v.brand, models: v.models }); else cur.models = Math.max(cur.models, v.models); }
  return [...byKey.values()].sort((x, y) => x.brand.localeCompare(y.brand, "en", { sensitivity: "base" }));
}
// Each brand on the sheet beside its NetSuite brand: the one picked for it by hand, else the one with the same
// name (capitals, spaces and punctuation aside). `inNetsuite: false` is the flag. Also the NetSuite brands that no
// row of the sheet stands for. With no NetSuite brands on file nothing is flagged (`known: false`).
export function matchBrandSheet(rows, netsuite) {
  const byKey = new Map((netsuite || []).map((n) => [brandKey(n.brand), n]));
  const known = byKey.size > 0, taken = new Set();
  const out = rows.map((r) => {
    const picked = r.netsuiteBrand ? byKey.get(brandKey(r.netsuiteBrand)) : null;
    const hit = picked || byKey.get(brandKey(r.brand)) || null;
    if (hit) taken.add(brandKey(hit.brand));
    return { ...r, inNetsuite: known ? Boolean(hit) : null, netsuiteName: hit ? hit.brand : "", netsuiteModels: hit ? hit.models : 0, netsuitePicked: Boolean(picked), netsuiteMissingPick: Boolean(r.netsuiteBrand && !picked && known) };
  });
  return { known, rows: out, missing: out.filter((r) => r.inNetsuite === false && !r.archived).length, notOnSheet: (netsuite || []).filter((n) => !taken.has(brandKey(n.brand))) };
}
// One brand's row as it should now stand for the fields sent. A brand that is not on the sheet yet is added, on the
// starting pricing. Returns the row and the names of the fields that changed.
export async function saveBrandSheetRow({ brand, changes, by = "" }) {
  const name = clean(brand, 60), k = key(name);
  if (k.length < 2) throw say("Enter a brand name.");
  const pool = await db();
  const set = {};
  for (const [id, value] of Object.entries(changes && typeof changes === "object" ? changes : {})) { const v = cleanField(id, value); if (v !== undefined) set[id] = v; }
  const before = (await pool.query(`SELECT brand, data, archived, updated_by, updated_at FROM website_brand_sheet WHERE brand_key = $1`, [k])).rows[0] || null;
  const was = before ? shape(before) : { ...blank(), ...PRICING_START };
  if (!strikeFits(set.strikePrice ?? was.strikePrice, set.sellPrice ?? was.sellPrice)) set.strikePrice = "";
  const changed = Object.keys(set).filter((id) => set[id] !== was[id]);
  // A row from the days of the three ticks is written back as the two choices, and the ticks are let go.
  const data = { ...(before?.data ? { ...fromTicks(before.data), ...before.data } : PRICING_START), ...set };
  for (const old of OLD_TICKS) delete data[old];
  const row = (await pool.query(`INSERT INTO website_brand_sheet (brand_key, brand, data, updated_by, updated_at) VALUES ($1, $2, $3::jsonb, $4, NOW())
    ON CONFLICT (brand_key) DO UPDATE SET data = EXCLUDED.data, updated_by = EXCLUDED.updated_by, updated_at = NOW()
    RETURNING brand, data, archived, updated_by, updated_at`, [k, before?.brand || name, JSON.stringify(data), clean(by, 120)])).rows[0];
  return { row: shape(row), changed, added: !before };
}
// Archive a brand, or bring it back. Nothing else about it changes: its row is kept as it is, and what the shop does
// with the brand is not touched. A brand with no row yet (one the shop sells and the sheet has nothing on) gets one,
// on the starting pricing. Says whether anything changed.
export async function setBrandSheetArchived({ brand, archived, by = "" }) {
  const name = clean(brand, 60), k = key(name), want = archived === true;
  if (k.length < 2) throw say("Enter a brand name.");
  const pool = await db();
  const before = (await pool.query(`SELECT archived FROM website_brand_sheet WHERE brand_key = $1`, [k])).rows[0] || null;
  if (before ? before.archived === want : !want) return { brand: name, archived: want, changed: false };
  const row = (await pool.query(`INSERT INTO website_brand_sheet (brand_key, brand, data, archived, updated_by, updated_at) VALUES ($1, $2, $3::jsonb, $4, $5, NOW())
    ON CONFLICT (brand_key) DO UPDATE SET archived = EXCLUDED.archived, updated_by = EXCLUDED.updated_by, updated_at = NOW()
    RETURNING brand, archived`, [k, name, JSON.stringify(PRICING_START), want, clean(by, 120)])).rows[0];
  return { brand: row.brand, archived: row.archived === true, changed: true };
}
export async function removeBrandSheetRow(brand) {
  const pool = await db();
  const out = await pool.query(`DELETE FROM website_brand_sheet WHERE brand_key = $1 RETURNING brand`, [key(brand)]);
  return out.rows[0]?.brand || "";
}

// ---- Trey's workbook ----------------------------------------------------------
// Which column of the workbook fills which field, by the column's heading with spaces, case and punctuation dropped.
const HEADING = { brand: "brand", distributordirect: "distributor", lifestyleimagesapproved: "imagesApproved", needslandingpage: "needsLandingPage", appliancesindoor: "appliancesIndoor", appliancesoutdoor: "appliancesOutdoor", cabinetryindoor: "cabinetryIndoor", cabinetryoutdoor: "cabinetryOutdoor", sinksfaucets: "sinksFaucets", countertops: "countertops", hardware: "hardware", brandtoaddtosite: "addToSite", digitalassetlink: "assetLink", "2nddigitalassetlink": "assetLink2", note: "note", notes: "note", salesrepname: "repName", salesrepnameemail: "repEmail", salesrepemail: "repEmail", salesrepphone: "repPhone", brandpage: "brandPage" };
// A sign-in or password column, whatever it is called. These are never read.
const SECRET_HEADING = /login|user ?name|password|passcode|\bpw\b|\bpwd\b/i;
const PRICING_HEADING = /^display(pricingonsite|msrp|umrp|map)$/;
// rows: the sheet as rows of cells, the headings first. Gives back the brands with the fields to keep, and says which
// columns were left out and why. No cell of a left-out column is ever looked at.
export function brandRowsFromWorkbook(rows) {
  const table = (Array.isArray(rows) ? rows : []).filter((r) => Array.isArray(r));
  const at = table.findIndex((r) => r.some((c) => String(c ?? "").trim().toLowerCase() === "brand"));
  if (at < 0) throw say("That workbook has no Brand column.");
  const use = [], left = { secret: [], pricing: [], unknown: [] };
  table[at].forEach((cell, i) => {
    const title = clean(cell, 60); if (!title) return;
    const k = title.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (SECRET_HEADING.test(title) || /pw$/.test(k) || k === "pw") left.secret.push(title);
    else if (PRICING_HEADING.test(k)) left.pricing.push(title);
    else if (HEADING[k]) use.push([i, HEADING[k]]);
    else left.unknown.push(title);
  });
  const brandAt = use.find(([, id]) => id === "brand")[0];
  const out = [], seen = new Set();
  for (const r of table.slice(at + 1)) {
    const brand = clean(r[brandAt], 60), k = key(brand);
    if (k.length < 2 || seen.has(k)) continue;
    seen.add(k);
    const fields = {};
    for (const [i, id] of use) { if (id === "brand") continue; try { fields[id] = cleanField(id, r[i]); } catch { fields[id] = ""; } }
    out.push({ brand, fields });
  }
  if (!out.length) throw say("That workbook has no brands in it.");
  return { rows: out, left };
}
// Puts the workbook's brands on the sheet. A brand already there keeps its pricing switches, its brand page and
// anything the workbook has no column for; a new one starts on the starting pricing.
export async function importBrandSheet({ rows, by = "" }) {
  let added = 0, updated = 0;
  for (const r of rows) { const out = await saveBrandSheetRow({ brand: r.brand, changes: r.fields, by }); if (out.added) added += 1; else if (out.changed.length) updated += 1; }
  await (await db()).query(`INSERT INTO website_brand_sheet_loads (loaded_by, brands) VALUES ($1, $2)`, [clean(by, 120), rows.length]);
  return { added, updated, brands: rows.length };
}
// Has a workbook ever been brought in?
export async function brandSheetLoaded() {
  const pool = await db();
  return (await pool.query(`SELECT 1 FROM website_brand_sheet_loads LIMIT 1`)).rows.length > 0;
}
