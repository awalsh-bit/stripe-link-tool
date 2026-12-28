// Items come from NetSuite itself (Andrew 12/27/2026: "We need to use the NetSuite to Agility connection as the
// source of truth for items live now instead of the export. I know I had the import in the Ordering report but
// that can be retired now that the connection is live").
//
// What the export's upload did, this does by itself: it reads NetSuite's items over the link and brings the same
// two tables in line, netsuite_items (lib/written-models.js) and model_brand_map (lib/shop-postgres.js). Every page
// that read those tables reads them still, so nothing else changed. The rows are handed to the export's own reader
// under the export's own headings (netsuiteItemsFromRows), so a width, a capacity or a supplier is treated one way
// whichever way it came in.
//
//   Every five minutes   one small question: how many items, the newest, and when one last changed. If the answer
//                        is the one kept from the last read, nothing more is asked.
//   When it differs      (or six hours have passed, or someone presses Update now) the items are read, 1,000 at a
//                        time, with the suppliers' names and the Base Price level.
//   Before it is taken   the read must hold up beside what is on file: at least nine in ten of the items, and of
//                        those with a brand, a supplier and a type. A read that falls short is not taken, and
//                        the page says why. The items on file stay as they are whenever NetSuite cannot be read.
//
// Only SELECTs are sent. Nothing here changes NetSuite. Inactive items are left out. Points are not in NetSuite
// yet: they stay as they are on file, and a Points file is still taken on the Ordering Report.
// NETSUITE_ITEMS_LIVE=off goes back to the export's upload. See docs/netsuite/items-live.md.
import crypto from "crypto";
import { suiteql, NetSuiteError, netsuiteConfigured } from "./netsuite.js";
import { netsuiteItemsFromRows, syncNetsuiteItems, netsuiteItemsOnFile } from "./written-models.js";
import { importModelBrandCatalog } from "./shop-postgres.js";
import { getPostgresPool } from "./data-postgres.js";
import { forgetShopProductDetails } from "./shop-product-details.js";

const PAGE = 1000, MAX_PAGES = 200;
const EVERY_MS = 5 * 60 * 1000, FULL_MS = 6 * 60 * 60 * 1000;
const BASE_PRICE_LEVEL = 1;      // "Wilson Price (Base Price)", the export's Base Price column
const SOURCE = "NetSuite";       // what the Ordering Report shows as where the list came from
const SHAPE = 2;                 // what a read brings in. 2 (12/27): the Long Description too. A list kept from an earlier shape is read again at the next look.
const soft = (err) => err instanceof NetSuiteError && !["not_configured", "sign_in", "unreachable", "busy"].includes(err.kind);
const text = (v) => String(v == null ? "" : v).trim();

export const netsuiteItemsLive = () => netsuiteConfigured() && !/^(off|0|false|no)$/i.test(String(process.env.NETSUITE_ITEMS_LIVE || "").trim());

// ---- the questions
const FINGERPRINT = "SELECT COUNT(*) AS n, MAX(i.id) AS newest, TO_CHAR(MAX(i.lastmodifieddate), 'YYYY-MM-DD HH24:MI:SS') AS changed FROM item i";
const ITEMS = "SELECT i.id AS id, i.itemid AS model, i.displayname AS display, BUILTIN.DF(i.itemtype) AS kind, BUILTIN.DF(i.custitem_waca_brand) AS brand, i.description AS descr, i.custitem32 AS longdescr, i.custitem11 AS finish, i.custitem8 AS supplier, "
  + "BUILTIN.DF(i.cseg1) AS cat, BUILTIN.DF(i.cseg2) AS cls, BUILTIN.DF(i.cseg3) AS sub, i.custitem18 AS capacity, i.custitem28 AS width, i.custitem27 AS height, i.custitem29 AS depth, BUILTIN.DF(i.custitem14) AS ada, "
  + "i.custitem_waca_appt_duration AS minutes FROM item i WHERE i.isinactive = 'F'";
const SUPPLIERS = "SELECT v.id AS id, v.entityid AS code, v.companyname AS name FROM vendor v WHERE v.id IN (SELECT DISTINCT i.custitem8 FROM item i WHERE i.custitem8 IS NOT NULL)";
const SUPPLIER_CODES = "SELECT DISTINCT i.custitem8 AS id, BUILTIN.DF(i.custitem8) AS code FROM item i WHERE i.custitem8 IS NOT NULL";
const PRICES = `SELECT p.item AS item, p.price AS price FROM itemprice p WHERE p.pricelevel = ${BASE_PRICE_LEVEL}`;

// Every row of a question whose rows carry a rising number, 1,000 at a time, each page its own request so that
// another page's question to NetSuite can go between two of them.
async function everyRow(question, idColumn, idName) {
  const rows = []; let last = 0;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const got = await suiteql(`${question} AND ${idColumn} > ${last} ORDER BY ${idColumn}`, { pageSize: PAGE, maxRows: PAGE });
    rows.push(...got);
    const top = Number(got.at(-1)?.[idName]);
    if (got.length < PAGE || !Number.isInteger(top) || top <= last) break;
    last = top;
  }
  return rows;
}
export async function netsuiteItemsFingerprint() {
  const r = (await suiteql(FINGERPRINT))[0] || {};
  return `${Number(r.n) || 0}/${Number(r.newest) || 0}/${text(r.changed)}`;
}
// A supplier as the export wrote it: its number and its name, "0021 ORourke Sales Company".
export async function netsuiteSupplierNames(namesOnFile = []) {
  const out = new Map(); let fromFile = false;
  try { for (const v of await suiteql(SUPPLIERS)) out.set(text(v.id), [text(v.code), text(v.name)].filter(Boolean).join(" ")); }
  catch (err) {
    if (!soft(err)) throw err;
    // The role cannot read supplier records: the item still gives the supplier's number. The name on file for
    // that number is used, so a supplier already known keeps its spelling; a new one shows as its number alone.
    const onFile = new Map(namesOnFile.map((n) => [text(n).split(" ")[0], text(n)]));
    for (const v of await suiteql(SUPPLIER_CODES)) { const code = text(v.code); out.set(text(v.id), code.includes(" ") ? code : onFile.get(code) || code); }
    fromFile = true;
  }
  return { names: out, fromFile };
}

// NetSuite's rows under the export's headings. Pure: the same rows always give the same list.
export function exportRowsFromNetSuite(itemRows, supplierNames = new Map(), prices = new Map()) {
  return itemRows.map((r) => ({
    "Model Number": text(r.model), "Display Name": text(r.display), "Brand": text(r.brand), "Type": text(r.kind),
    "Base Price": prices.has(text(r.id)) ? prices.get(text(r.id)) : "", "Short Description": text(r.descr), "Long Description": text(r.longdescr), "Primary Finish (Color)": text(r.finish),
    "Supplier": r.supplier == null || r.supplier === "" ? "" : supplierNames.get(text(r.supplier)) || "",
    "Merch Category": text(r.cat), "Merch Class": text(r.cls), "Merch Subclass": text(r.sub),
    "Nominal Capacity (cu ft)": text(r.capacity), "Nominal Width": text(r.width), "Nominal Height": text(r.height), "Nominal Depth": text(r.depth),
    "ADA Compliant": text(r.ada), "Time (in minutes)": r.minutes == null ? "" : text(r.minutes)
  }));
}
// The rows the upload gave model_brand_map, made the same way (server.js, POST /api/written-models/items).
export const catalogRowsOf = (items) => items.filter((i) => i.brand && (i.modelNumber || i.displayName)).map((i) => ({
  model: i.modelNumber || i.displayName, brand: i.brand, description: i.shortDescription || i.displayName || "",
  merchCategory: i.merchCategory || "", merchClass: i.merchClass || "", merchSubclass: i.merchSubclass || "",
  vendor: i.primarySupplier || "", discontinued: i.discontinued || ""
}));

export async function readNetsuiteItems(namesOnFile = []) {
  const itemRows = await everyRow(ITEMS, "i.id", "id");
  const suppliers = await netsuiteSupplierNames(namesOnFile);
  const prices = new Map();
  for (const p of await everyRow(PRICES, "p.item", "item")) if (!prices.has(text(p.item)) && p.price != null && p.price !== "") prices.set(text(p.item), Number(p.price));
  if (!itemRows.length) throw new NetSuiteError("turned_down", "NetSuite answered with no items.");
  const items = netsuiteItemsFromRows(exportRowsFromNetSuite(itemRows, suppliers.names, prices));
  return { items, read: itemRows.length, suppliersFromFile: suppliers.fromFile };
}

// ---- the check a read must pass before it is taken
const KEEP = 0.9, ENOUGH = 200;
export function readHoldsUp(items, onFile) {
  const now = { items: new Set(items.map((i) => i.modelNumber || i.key)).size, brand: items.filter((i) => i.brand).length, supplier: items.filter((i) => i.primarySupplier).length, type: items.filter((i) => i.type).length };
  for (const [what, words] of [["items", "items"], ["brand", "items with a brand"], ["supplier", "items with a supplier"], ["type", "items with a type"]]) {
    const was = Number(onFile?.[what]) || 0;
    if (was >= ENOUGH && now[what] < was * KEEP) return `NetSuite gave ${now[what].toLocaleString("en-US")} ${words} where ${was.toLocaleString("en-US")} are on file. Nothing was changed.`;
  }
  return "";
}

// ---- what is kept between reads
const STATE_SQL = `CREATE TABLE IF NOT EXISTS netsuite_items_live (id INTEGER PRIMARY KEY, state JSONB NOT NULL DEFAULT '{}'::jsonb, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`;
let ready = null;
async function statePool() {
  const pool = await getPostgresPool();
  if (!pool) throw new Error("DATABASE_URL is not configured.");
  if (!ready) ready = pool.query(STATE_SQL).catch((err) => { ready = null; throw err; });
  await ready; return pool;
}
async function loadState() { return (await (await statePool()).query(`SELECT state FROM netsuite_items_live WHERE id = 1`)).rows[0]?.state || {}; }
async function saveState(state) {
  await (await statePool()).query(`INSERT INTO netsuite_items_live (id, state, updated_at) VALUES (1, $1::jsonb, NOW()) ON CONFLICT (id) DO UPDATE SET state = EXCLUDED.state, updated_at = NOW()`, [JSON.stringify(state)]);
}

// ---- one read, start to finish
const mem = { checkedAt: null, running: null };
const sayError = (err) => (err instanceof NetSuiteError ? { message: err.message, detail: err.detail || "" } : { message: err?.plain ? err.message : "The items could not be read from NetSuite.", detail: err?.plain ? "" : text(err?.message).slice(0, 300) });
const plain = (message) => Object.assign(new Error(message), { plain: true });

// -> { live, moved, took: { items, added, changed, removed }, ... }. Never two at once in one server.
export function refreshNetsuiteItems({ force = false, by = SOURCE, onChanged = null } = {}) {
  if (mem.running) return mem.running;
  mem.running = (async () => {
    if (!netsuiteItemsLive()) return { live: false, moved: false };
    const state = await loadState();
    try {
      const print = await netsuiteItemsFingerprint();
      mem.checkedAt = new Date().toISOString();
      const fresh = state.readAt && Date.now() - Date.parse(state.readAt) < FULL_MS;
      if (!force && fresh && !state.error && state.print === print && state.shape === SHAPE) return { live: true, moved: false, asked: false };
      const onFile = await netsuiteItemsOnFile();
      const got = await readNetsuiteItems(onFile.supplierNames);
      const short = readHoldsUp(got.items, onFile);
      if (short) throw plain(short);
      const took = await syncNetsuiteItems(got.items, { by, sourceFile: SOURCE });
      // model_brand_map carries the merch classes, which netsuite_items does not: it is brought in line whenever
      // its own rows differ from the last ones sent.
      const catalogRows = catalogRowsOf(got.items), catalogPrint = crypto.createHash("sha256").update(JSON.stringify(catalogRows)).digest("hex");
      let catalog = null;
      if (catalogRows.length && catalogPrint !== state.catalogPrint) catalog = await importModelBrandCatalog({ rows: catalogRows, filename: SOURCE, byEmail: "" });
      const moved = Boolean(took.added || took.changed || took.removed || catalog);
      const at = new Date().toISOString();
      if (moved) forgetShopProductDetails(); // the shop's product details are made from the long descriptions
      await saveState({ print, catalogPrint, shape: SHAPE, readAt: at, items: got.read, filed: took.items, suppliersFromFile: got.suppliersFromFile,
        took: moved ? { at, added: took.added, changed: took.changed, removed: took.removed, some: took.some, catalog: catalog ? { added: catalog.added, updated: catalog.updated } : null } : state.took || null, error: null });
      if (moved && typeof onChanged === "function") { try { onChanged({ ...took, catalog }); } catch (err) { console.error("NetSuite items: the pages could not be told:", err.message); } }
      return { live: true, moved, asked: true, read: got.read, took, catalog };
    } catch (err) {
      const said = sayError(err);
      console.error("NetSuite items read failed:", said.message, said.detail || "");
      await saveState({ ...state, error: { at: new Date().toISOString(), ...said } }).catch(() => {});
      throw err;
    }
  })().finally(() => { mem.running = null; });
  return mem.running;
}

export async function netsuiteItemsStatus() {
  if (!netsuiteItemsLive()) return { live: false };
  const s = await loadState().catch(() => ({}));
  return { live: true, readAt: s.readAt || null, checkedAt: mem.checkedAt, items: s.items ?? null, took: s.took ? { at: s.took.at, added: s.took.added, changed: s.took.changed, removed: s.took.removed } : null,
    suppliersFromFile: Boolean(s.suppliersFromFile), error: s.error || null, reading: Boolean(mem.running) };
}

// What the export's upload is told while the list comes from NetSuite: a whole list is not taken, minutes come
// from NetSuite, a Points file still goes in. "" when the upload may go ahead; the file's minutes are set aside.
export function netsuiteItemsUploadRefusal(items) {
  if (!netsuiteItemsLive()) return "";
  if (!items?.factsOnly) return "The item list comes from NetSuite by itself now. Update now on the Ordering Report brings in a change made there.";
  if (!items.hasPointsColumn) return "Minutes come from NetSuite now: change Time (in minutes) on the item there. A Points file is still taken here.";
  items.hasTimeColumn = false; // minutes in a Points file are left out: NetSuite's are the ones kept
  return "";
}
const said = (r) => {
  if (!r.asked) return "Nothing has changed in NetSuite since the last read.";
  const t = r.took, n = (x, w) => (x ? `${x.toLocaleString("en-US")} ${w}` : "");
  const parts = [n(t.added, "added"), n(t.changed, "changed"), n(t.removed, "removed")].filter(Boolean);
  return `${r.read.toLocaleString("en-US")} items read from NetSuite. ${parts.length ? parts.join(", ") + "." : r.catalog ? "Brands and classes brought up to date." : "Nothing had changed."}`;
};

// ---- the routes and the clock. server.js adds them with one line.
//   GET  /api/written-models/items/live    where the item list stands
//   POST /api/written-models/items/live    read NetSuite now
export function addNetsuiteItemsRoutes(app, { gate, audit = () => {}, by = () => "", onChanged = null, clock = true } = {}) {
  const told = (req) => (moved) => {
    try { audit(req || { ip: "", authUser: null }, "netsuite_items_read", { by: req ? "a person" : "the clock", items: moved.items, added: moved.added, changed: moved.changed, removed: moved.removed, some: moved.some, catalog: moved.catalog ? { added: moved.catalog.added, updated: moved.catalog.updated } : null }); } catch {}
    if (typeof onChanged === "function") onChanged(moved);
  };
  app.get("/api/written-models/items/live", gate, async (req, res) => {
    try { res.setHeader("Cache-Control", "no-store"); return res.json(await netsuiteItemsStatus()); }
    catch (err) { console.error("NetSuite items status failed:", err.message); return res.status(500).json({ error: "The item list's state could not be loaded." }); }
  });
  app.post("/api/written-models/items/live", gate, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (!netsuiteItemsLive()) return res.status(400).json({ error: "NetSuite is not connected." });
    try {
      const r = await refreshNetsuiteItems({ force: true, by: by(req) || SOURCE, onChanged: told(req) });
      return res.json({ ok: true, said: said(r), ...(await netsuiteItemsStatus()) });
    } catch (err) { const e = sayError(err); return res.status(err?.plain ? 400 : 502).json({ ...(await netsuiteItemsStatus().catch(() => ({}))), error: e.message, detail: e.detail }); }
  });
  clockTells = told(null);
  if (clock) startNetsuiteItemsClock();
}
let timer = null, clockTells = null;
export function startNetsuiteItemsClock({ onChanged = clockTells, everyMs = EVERY_MS, firstMs = 20000 + Math.floor(Math.random() * 20000) } = {}) {
  if (timer) return;
  const tick = () => { if (netsuiteItemsLive()) refreshNetsuiteItems({ onChanged }).catch(() => {}); };
  const first = setTimeout(tick, firstMs); first.unref?.();
  timer = setInterval(tick, everyMs); timer.unref?.();
}
export function stopNetsuiteItemsClock() { if (timer) { clearInterval(timer); timer = null; } mem.checkedAt = null; }
