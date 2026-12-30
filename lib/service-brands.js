// The brands the service request form offers, kept on the Service Request Queue's Service brands drawer.
//
// Andrew 12/30/2026, 9:17 AM: "somehow this extra note about 'only if we sold the unit' ended up in the coding for
// AGA brand. Can we set up the brand matrix here to populate the form and to pull from the brands list in NetSuite?
// Then we need an exclusion list to omit brands we don't service".
//
// The list is NetSuite's Brand list (customlist_waca_brands, the one behind an item's Brand), spelled as NetSuite
// spells it. The office unticks the brands we do not service; the form offers the rest. Nothing is typed here: a
// brand that is missing is added in NetSuite.
//
//   The first read   The form must not change by itself the day this starts, so a NetSuite brand the form did not
//                    offer before (FORM_BRANDS_BEFORE) starts unticked. The form offered 52; all are NetSuite brands
//                    since Rheem and Sunstone Metal Products were added to NetSuite's list on 12/30.
//   After that       A brand added in NetSuite is on the form until someone unticks it (an exclusion list, as asked).
//                    A brand taken out of NetSuite's list comes off the form; its tick is remembered if it returns.
//   When NetSuite    The last list read stands. If the Brand list itself cannot be read (the link's role may not
//   cannot answer    see custom lists), the brands on NetSuite's items, which Agility already keeps, are used
//                    until it can. With no list at all the form keeps the list written into it.
//
// A copy of NetSuite's list is kept in service_brands so the public form never waits on NetSuite. It is read again
// when the drawer is opened, and otherwise at most every half hour, by whichever request comes first. Two copies
// of the server can read at once: the save is one locked step and gives the same rows either way.
import { getPostgresPool } from "./data-postgres.js";
import { netsuiteConfigured, suiteql } from "./netsuite.js";

// The request form's own list as it stood on 12/29/2026 (rawBrands in applianceservice.html).
export const FORM_BRANDS_BEFORE = ["AGA (only if we sold the unit)", "Alfresco", "Amana", "American Standard", "ASKO", "Best", "BlueStar", "Bosch", "Broan", "Café", "Carrier", "Cove", "Coyote",
  "DCS Appliances", "Faber", "Fisher & Paykel", "Fulgor Milano", "Gaggenau", "GE", "GE Profile", "Haier", "JennAir", "Janitrol / Goodman", "KitchenAid", "Kenmore", "Kalamazoo Outdoor Gourmet",
  "La Cornue", "LG", "LG Studio", "Liebherr", "Marvel", "Maytag", "Miele", "Mitsubishi", "Monogram", "Perlick", "Rheem", "Ruud", "Scotsman", "Signature Kitchen Suite", "Speed Queen", "Sub-Zero",
  "Sunstone Metal Products", "Thermador", "Trane", "True Manufacturing", "U-Line", "Viking", "Whirlpool", "Wolf", "York", "Zephyr"];
// The eight the form spelled its own way, and what NetSuite calls them. A request already on file, and a form that
// was open before the change, still say the old name: both names are one brand everywhere a brand is compared.
export const NOW_CALLED = { "AGA (only if we sold the unit)": "AGA", "Café": "Cafe", "DCS Appliances": "DCS", "Janitrol / Goodman": "Janitrol", "Kalamazoo Outdoor Gourmet": "Kalamazoo",
  "Mitsubishi": "Mitsubishi Electric", "Signature Kitchen Suite": "SKS", "True Manufacturing": "True" };
const rawKey = (b) => String(b == null ? "" : b).toLowerCase().replace(/[^a-z0-9]/g, "");
const ALIAS = new Map(Object.entries(NOW_CALLED).map(([was, now]) => [rawKey(was), rawKey(now)]));
export const serviceBrandKey = (b) => { const k = rawKey(b); return ALIAS.get(k) || k; };
const BEFORE_KEYS = new Set(FORM_BRANDS_BEFORE.map(serviceBrandKey));
export const onTheFormBefore = (brand) => BEFORE_KEYS.has(serviceBrandKey(brand));

const KEEP_MS = 30 * 1000, TRY_EVERY_MS = 30 * 60 * 1000, LOCK = 7361230;
const clean = (v, max = 60) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const say = (message) => Object.assign(new Error(message), { plain: true });
const byName = (a, b) => a.brand.localeCompare(b.brand, "en", { sensitivity: "base" });

// One row a brand, NetSuite's first spelling of it (its list has Perlick and SKS twice).
export function oneOfEach(names) {
  const seen = new Map();
  for (const n of Array.isArray(names) ? names : []) { const brand = clean(n), key = serviceBrandKey(brand); if (key && !seen.has(key)) seen.set(key, brand); }
  return [...seen.entries()].map(([key, brand]) => ({ key, brand }));
}
// Old name -> the name on the list now, for the names the form used to spell its own way.
export function renamedBrands(names) {
  const now = new Map(oneOfEach(names).map((b) => [b.key, b.brand])), out = {};
  for (const was of Object.keys(NOW_CALLED)) if (now.has(serviceBrandKey(was))) out[was] = now.get(serviceBrandKey(was));
  return out;
}

// ---- NetSuite's list ------------------------------------------------------------------------------------------
// { names, from: "list" | "items" | "" }. Never throws.
async function netsuiteBrandNames(pool) {
  if (netsuiteConfigured()) {
    try {
      const rows = await suiteql("SELECT name, isinactive FROM customlist_waca_brands", { maxRows: 2000 });
      const names = rows.filter((r) => String(r.isinactive ?? "F").toUpperCase() !== "T").map((r) => clean(r.name)).filter(Boolean);
      if (names.length) return { names, from: "list" };
    } catch (err) { console.error("NetSuite's Brand list could not be read:", err?.message || err); }
  }
  try {
    const rows = (await pool.query(`SELECT DISTINCT brand FROM netsuite_items WHERE brand <> ''`)).rows;
    return { names: rows.map((r) => clean(r.brand)).filter(Boolean), from: "items" };
  } catch { return { names: [], from: "" }; }   // no items table on a new database
}
let readNames = netsuiteBrandNames;
export function setServiceBrandReader(fn) { readNames = fn || netsuiteBrandNames; }   // tests hand in a made-up list

let ready = null, kept = null, trying = null, triedAt = 0;
async function db() {
  const pool = await getPostgresPool();
  if (!pool) return null;
  if (!ready) ready = pool.query(`CREATE TABLE IF NOT EXISTS service_brands (brand_key TEXT PRIMARY KEY, brand TEXT NOT NULL, serviced BOOLEAN NOT NULL DEFAULT TRUE, in_netsuite BOOLEAN NOT NULL DEFAULT TRUE,
      set_by TEXT NOT NULL DEFAULT '', set_at TIMESTAMPTZ, first_seen TIMESTAMPTZ NOT NULL DEFAULT NOW());
    CREATE TABLE IF NOT EXISTS service_brands_read (id INTEGER PRIMARY KEY, read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), came_from TEXT NOT NULL DEFAULT '', started_from TEXT NOT NULL DEFAULT '', names INTEGER NOT NULL DEFAULT 0)`)
    .catch((err) => { ready = null; throw err; });
  await ready;
  return pool;
}
export function forgetServiceBrands() { kept = null; triedAt = 0; }

// What one read does to the list. Worked out apart from the database so it can be checked by itself.
//   read     { names, from }             what NetSuite answered
//   onFile   [{ key, inNetsuite }]       the rows kept
//   meta     { startedFrom } | null      null before the first read
// -> { skip: why } or { rows: [{ key, brand, serviced }], startedFrom }. "serviced" is used only for a brand that is
//    not on file yet: a brand already there keeps its tick.
export function planBrandRead(read, onFile = [], meta = null) {
  const brands = oneOfEach(read?.names), from = read?.from || "";
  if (!brands.length) return { skip: "NetSuite gave no brands" };
  // The Brand list has been read before: the brands on items do not stand in for it, the last list does.
  if (from !== "list" && meta?.startedFrom === "list") return { skip: "the Brand list was not read; the last one stands" };
  const live = onFile.filter((r) => r.inNetsuite).length;
  if (live && brands.length * 2 < live) return { skip: "fewer than half the brands came back; the last list stands" };
  // The starting rule holds until the Brand list itself has been read once, so a brand that only that list has
  // (one with no items) does not put itself on the form the day the list can first be read.
  const starting = !meta || (from === "list" && meta.startedFrom !== "list");
  return { rows: brands.map((b) => ({ ...b, serviced: starting ? onTheFormBefore(b.brand) : true })), startedFrom: from === "list" ? "list" : meta?.startedFrom || from };
}

async function readAndSave() {
  const pool = await db();
  if (!pool) return null;
  const read = await readNames(pool);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock($1::bigint)", [LOCK]);
    const metaRow = (await client.query(`SELECT started_from FROM service_brands_read WHERE id = 1`)).rows[0];
    const onFile = (await client.query(`SELECT brand_key, in_netsuite FROM service_brands`)).rows.map((r) => ({ key: r.brand_key, inNetsuite: r.in_netsuite }));
    const plan = planBrandRead(read, onFile, metaRow ? { startedFrom: metaRow.started_from } : null);
    if (plan.skip) { await client.query("ROLLBACK"); return { saved: false, why: plan.skip }; }
    await client.query(`INSERT INTO service_brands (brand_key, brand, serviced, in_netsuite)
      SELECT k, n, s, TRUE FROM unnest($1::text[], $2::text[], $3::boolean[]) AS t(k, n, s)
      ON CONFLICT (brand_key) DO UPDATE SET brand = EXCLUDED.brand, in_netsuite = TRUE`, [plan.rows.map((r) => r.key), plan.rows.map((r) => r.brand), plan.rows.map((r) => r.serviced)]);
    await client.query(`UPDATE service_brands SET in_netsuite = FALSE WHERE in_netsuite AND NOT (brand_key = ANY($1::text[]))`, [plan.rows.map((r) => r.key)]);
    await client.query(`INSERT INTO service_brands_read (id, read_at, came_from, started_from, names) VALUES (1, NOW(), $1, $2, $3)
      ON CONFLICT (id) DO UPDATE SET read_at = NOW(), came_from = EXCLUDED.came_from, started_from = EXCLUDED.started_from, names = EXCLUDED.names`, [read.from, plan.startedFrom, plan.rows.length]);
    await client.query("COMMIT");
    kept = null;
    return { saved: true, from: read.from, names: plan.rows.length };
  } catch (err) { await client.query("ROLLBACK").catch(() => {}); throw err; }
  finally { client.release(); }
}
// Reads NetSuite's list again. One read at a time, and not more often than every half hour unless forced.
// Never throws: a read that fails leaves the list as it was.
export function refreshServiceBrands({ force = false } = {}) {
  if (trying) return trying;
  if (!force && Date.now() - triedAt < TRY_EVERY_MS) return Promise.resolve(null);
  triedAt = Date.now();
  trying = readAndSave().catch((err) => { console.error("Service brands could not be read from NetSuite:", err?.message || err); return null; }).finally(() => { trying = null; });
  return trying;
}

// { rows: [{ brand, serviced }] A to Z, readAt, from }. Held 30 seconds. Never throws: [] with no list or no database.
export async function listServiceBrands({ fresh = false } = {}) {
  if (!fresh && kept && Date.now() - kept.at < KEEP_MS) return kept.data;
  try {
    const pool = await db();
    if (!pool) return { rows: [], readAt: "", from: "" };
    const rows = (await pool.query(`SELECT brand, serviced FROM service_brands WHERE in_netsuite`)).rows.map((r) => ({ brand: r.brand, serviced: r.serviced === true })).sort(byName);
    const meta = (await pool.query(`SELECT read_at, came_from FROM service_brands_read WHERE id = 1`)).rows[0];
    kept = { at: Date.now(), data: { rows, readAt: meta ? new Date(meta.read_at).toISOString() : "", from: meta ? meta.came_from : "" } };
    return kept.data;
  } catch (err) {
    console.error("Service brands could not be read:", err?.message || err);
    return kept ? kept.data : { rows: [], readAt: "", from: "" };
  }
}
// The names the form offers. [] means there is no list yet: the form keeps its own.
export async function servicedBrandNames() {
  const { rows } = await listServiceBrands();
  return rows.filter((r) => r.serviced).map((r) => r.brand);
}

export async function setBrandServiced({ brand, serviced, by = "" } = {}) {
  const key = serviceBrandKey(clean(brand)), on = serviced === true;
  if (!key) throw say("Pick a brand.");
  const pool = await db();
  if (!pool) throw new Error("DATABASE_URL is not configured.");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock($1::bigint)", [LOCK]);
    const row = (await client.query(`SELECT brand, serviced FROM service_brands WHERE brand_key = $1 AND in_netsuite`, [key])).rows[0];
    if (!row) throw say("That brand is not in NetSuite's brand list.");
    if (!on && row.serviced && Number((await client.query(`SELECT COUNT(*)::int AS n FROM service_brands WHERE in_netsuite AND serviced`)).rows[0].n) <= 1) throw say("One brand has to stay on the request form.");
    await client.query(`UPDATE service_brands SET serviced = $2, set_by = $3, set_at = NOW() WHERE brand_key = $1`, [key, on, clean(by, 120)]);
    await client.query("COMMIT");
    kept = null;
    return { brand: row.brand, serviced: on, was: row.serviced === true };
  } catch (err) { await client.query("ROLLBACK").catch(() => {}); throw err; }
  finally { client.release(); }
}
