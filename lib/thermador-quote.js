// Promotion Maximizer (until 12/31/2026 "Thermador Builder Quote"): Cayden's sales tool (hand-off v1.1, 12/30/2026), installed as he delivered it.
//
// Andrew 12/30/2026, 10:28 PM: "review what he built and see how it works and how it could fit into agility for
// the team to use today". Asked how v1.0 should go in: "As he built it, now". Asked about dealer cost and margin
// on the page: "Leave cost out of v1.0".
//
// His files are in the repo byte for byte (thermador-quote.html and thermador-quote-assets/), so a later hand-off
// replaces them with nothing to merge. What Agility needs on top of them is added here, when the page is served:
//
//   The Agility menu    His page draws its own header. The shell's stylesheet, its header and its script are put
//                       into it, above his heading.
//   The colour scheme   His page has light colours and dark ones, and by itself it picks by the phone's or the
//                       computer's own setting. In Agility it follows the scheme the person chose in Agility
//                       instead: dark with Dark, light with Green, Red and Purple. Left to itself, a phone set to
//                       dark gave a dark page under a menu drawn for a light one, which could not be read.
//   Cost and margin     Left out. His page opens dealer cost with BSH's quote-form password, which every dealer
//                       has, and no cost or margin goes on a screen the sales floor sees. The panel is not shown,
//                       and the encrypted cost file was not copied into the repo: its address answers 404.
//   The data            models.json (BSH's Preferred Builder price list) and promo.json (the gift rules). The
//                       static guard refuses every .json, so these two are served here, to someone who has the
//                       page. Registered before that guard, at the addresses his page asks for.
//
//   A phone             His page stacks its two columns on a phone already. Its two tables ran off the side and
//                       its package total broke over two lines, so at phone width a stylesheet rule here draws
//                       each quote line as a block with its figures named. Wider than a phone nothing changes.
//
//   Groups              Andrew 12/30, 11:24 PM: "let's call all items that are Thermador branded from NetSuite and
//                       by merch class display the groups each item belongs to. Refrigerators (include all
//                       freestanding and built ins). Ventilation (include all vent classes including downdraft).
//                       Dishwasher I guess is just the one built-in dishwasher category. Cooking includes ranges,
//                       cooktops, microwave and wall ovens." Each Thermador model in the price list is sent with
//                       its group, worked out here from its merch class in NetSuite (model_brand_map, which the
//                       NetSuite item read keeps in line). A model NetSuite does not have takes the group of his
//                       own category, so a model new to BSH's form is not left out of its group.
//   Always compliant    Same message: "when the rules for preferred builder are broken, it shows the full value
//                       of the gift savings and full UMRP so the tool is always compliant". That is done in the
//                       browser by thermador-quote-agility.js, Agility's own file, loaded between his engine and
//                       his page. It is put into the page here.
//
//   The rules, by class Andrew 12/31, 10:18 AM, on cooking: "the program must include cooking by Thermador's program
//                       rule to qualify as "cooking" which means a range or wall oven and cooktop or rangetop".
//                       10:59 AM, on refrigeration: "needs any two columns, but stupidly a freestanding refrigerator
//                       counts or a built in on it's own. I'm guessing we should have it pull from the merch
//                       classes or subclasses to remain consistent across brands for how we apply promotions".
//                       So each Thermador model is also sent with the part it plays in those two rules ("prt"),
//                       read from NetSuite's class and subclass. The rules themselves are in the browser file.
//   Promotion Maximizer Andrew's mock-up of 12/31 ("name change, search and select by category, gift drag and
//                       drop, limit on screen explainer text"), and "we enhanced Cayden's page, no reason for a
//                       whole new page as this should facilitate the function of Cayden's design". The screen is
//                       still his page; thermador-quote-agility.js and .css add to it once it is open.
//   Pictures            Andrew 12/31, 11:49 AM, of the search results: "Can we add the main photo from
//                       wilsonappliance.com or Retail Deck thumbnail to the left of each item and make them more
//                       of a tile instead of this list with no delineation?" Each model in the price list is
//                       sent with a picture address ("img") when Agility has one: the RetailDeck thumbnail the
//                       shop already keeps (shop_model_images, refreshed nightly), and for a model RetailDeck
//                       does not have, the main photo from the website's own list (website_models).
//
// engine.js, quote-reader.js and vendor/ (pdf.js) hold no data and are served as ordinary files.
// Nothing is stored and nothing is sent anywhere: a quote PDF dropped on the page is read in the browser.
import fs from "fs";
import path from "path";
import { getPostgresPool } from "./data-postgres.js";

export const THERMADOR_QUOTE_PAGE = "/thermador-quote.html";
export const THERMADOR_QUOTE_LABEL = "Promotion Maximizer";
const ASSETS = "/thermador-quote-assets/";

// ---- the four groups, by NetSuite merch class (Andrew 12/30) -----------------------------------------------------
// A class is its code: "130 Professional Range" is 130. Two subclasses sit in a group's class without being the
// appliance: 1130 Built-in Refrigeration Panels and 1406 Microwave Trim Kits. They are in no group.
// Not in a group, because Andrew's list does not name them: 108 Undercounter Refrigeration, 142 Warming Drawer,
// 154 Ventilation Components (blowers), 160 Built-in Coffee, and the accessory classes.
export const THERMADOR_GROUPS = { refrigeration: "Refrigeration", ventilation: "Ventilation", dishwasher: "Dishwasher", cooking: "Cooking" };
const GROUP_BY_CLASS = { 102: "refrigeration", 104: "refrigeration", 152: "ventilation", 120: "dishwasher", 130: "cooking", 132: "cooking", 134: "cooking", 136: "cooking", 138: "cooking", 140: "cooking" };
const NOT_THE_APPLIANCE = new Set(["1130", "1406"]);
// His own categories (models.json "c"), for a model NetSuite does not have.
const GROUP_BY_HIS_CATEGORY = { fridge_bf: "refrigeration", column_ff: "refrigeration", column_fz: "refrigeration", column_wine: "refrigeration", hood: "ventilation", dishwasher: "dishwasher",
  range: "cooking", cooktop: "cooking", rangetop: "cooking", walloven: "cooking", microwave: "cooking", speedoven: "cooking", microdrawer: "cooking" };
const codeOf = (v) => String(v == null ? "" : v).trim().split(/\s+/)[0];
const nameOf = (v) => String(v == null ? "" : v).trim().replace(/^\d+\s+/, "");
const modelKey = (v) => String(v == null ? "" : v).toUpperCase().replace(/[^A-Z0-9]/g, "");
export function thermadorGroup(merchClass, merchSubclass) {
  return NOT_THE_APPLIANCE.has(codeOf(merchSubclass)) ? "" : GROUP_BY_CLASS[codeOf(merchClass)] || "";
}
// ---- the part a model plays in the two rules that are more than "one from the group" (Andrew 12/31) -------------
//   Cooking:        a range, or a cooktop or rangetop ("top") with a wall oven ("oven").
//   Refrigeration:  one refrigerator, freestanding or built-in ("fridge"), or any two columns ("column").
// Read from the class, and for built-in refrigeration from the subclass: a column is a subclass named a column
// (1110 All Refrigerator Column, 1114 All Wine Column, 1116 Freezer Column); every other built-in subclass but the
// panels is a refrigerator on its own. A microwave, a hood and a dishwasher play no part beyond their group.
const PART_BY_CLASS = { 130: "range", 132: "range", 134: "top", 136: "top", 138: "oven", 102: "fridge" };
const COLUMN_SUBCLASSES = new Set(["1110", "1114", "1116"]);
const PART_BY_HIS_CATEGORY = { range: "range", cooktop: "top", rangetop: "top", walloven: "oven", speedoven: "oven", fridge_bf: "fridge", column_ff: "column", column_fz: "column", column_wine: "column" };
export function thermadorPart(merchClass, merchSubclass) {
  const cls = codeOf(merchClass), sub = codeOf(merchSubclass);
  if (NOT_THE_APPLIANCE.has(sub)) return "";
  if (cls === "104") return COLUMN_SUBCLASSES.has(sub) || /\bcolumn\b/i.test(nameOf(merchSubclass)) ? "column" : "fridge";
  return PART_BY_CLASS[cls] || "";
}
// His price list with, on each Thermador model: "grp" (a key of THERMADOR_GROUPS, or ""), "prt" (its part in the
// rules above, or ""), and "ncl", the name of NetSuite's subclass, when NetSuite has the model.
// classes: Map of model key -> { cls, sub }. A model NetSuite does not have takes both from his own category.
// pictures: Map of model key -> address; a row of any brand that has one is sent with it as "img".
// Nothing else in a row is touched, and a Bosch or Gaggenau row with no picture is passed through as it is.
export function withThermadorGroups(models, classes, pictures) {
  return (Array.isArray(models) ? models : []).map((m) => {
    if (!m) return m;
    const img = pictures && pictures.get(modelKey(m.s));
    const row = img ? { ...m, img } : m;
    if (m.b !== "T") return row;
    const ns = classes && classes.get(modelKey(m.s));
    if (ns && codeOf(ns.cls)) return { ...row, grp: thermadorGroup(ns.cls, ns.sub), prt: thermadorPart(ns.cls, ns.sub), ncl: nameOf(ns.sub) || nameOf(ns.cls) };
    return { ...row, grp: GROUP_BY_HIS_CATEGORY[m.c] || "", prt: PART_BY_HIS_CATEGORY[m.c] || "" };
  });
}
// NetSuite's class for every Thermador model, from the table the item read keeps. Kept five minutes.
// Never throws: with no database, or no such table, every model takes his category's group.
let classesKept = null;
export async function thermadorClasses() {
  if (classesKept && Date.now() - classesKept.at < 5 * 60 * 1000) return classesKept.map;
  const map = new Map();
  try {
    const pool = await getPostgresPool();
    if (pool) for (const r of (await pool.query(`SELECT model, merch_class, merch_subclass FROM model_brand_map WHERE LOWER(brand) = 'thermador' AND merch_class <> ''`)).rows) map.set(modelKey(r.model), { cls: r.merch_class, sub: r.merch_subclass });
  } catch (err) { console.error("Thermador Builder Quote: NetSuite's classes could not be read:", err?.message || err); if (classesKept) return classesKept.map; }
  classesKept = { at: Date.now(), map };
  return map;
}
export function forgetThermadorClasses() { classesKept = null; picturesKept = null; }

// ---- a picture for each model (Andrew 12/31) ---------------------------------------------------------------------
// deck: rows { model, url } of the RetailDeck thumbnails; site: rows { model_key, image } of the website's list.
// RetailDeck's is used first: it is a small picture made for a list, and it covers nearly every model. The website's
// main photo fills in for a model RetailDeck does not have. Only an https address is sent to the page.
const pictureAddress = (v) => { const u = String(v == null ? "" : v).trim(); return /^https:\/\/[^\s"'<>]+$/i.test(u) && u.length <= 500 ? u : ""; };
export function pickThermadorPictures(deck, site) {
  const map = new Map();
  for (const r of deck || []) { const k = modelKey(r.model), u = pictureAddress(r.url); if (k && u) map.set(k, u); }
  for (const r of site || []) { const k = modelKey(r.model_key), u = pictureAddress(r.image); if (k && u && !map.has(k)) map.set(k, u); }
  return map;
}
// The pictures Agility has for a list of models. Kept five minutes. Never throws: a table that is not there yet,
// or no database, is no pictures, and the page shows an empty frame.
let picturesKept = null;
export async function thermadorPictures(models) {
  if (picturesKept && picturesKept.models === models && Date.now() - picturesKept.at < 5 * 60 * 1000) return picturesKept.map;
  const keys = [...new Set((Array.isArray(models) ? models : []).map((m) => modelKey(m && m.s)).filter(Boolean))];
  let deck = [], site = [];
  try {
    const pool = await getPostgresPool();
    if (pool && keys.length) {
      const rows = async (sql) => { try { return (await pool.query(sql, [keys])).rows; } catch { return []; } };
      deck = await rows(`SELECT model, url FROM shop_model_images WHERE model = ANY($1::text[])`);
      site = await rows(`SELECT model_key, image FROM website_models WHERE image <> '' AND model_key = ANY($1::text[])`);
    }
  } catch (err) { console.error("Promotion Maximizer: the pictures could not be read:", err?.message || err); if (picturesKept) return picturesKept.map; }
  const map = pickThermadorPictures(deck, site);
  picturesKept = { at: Date.now(), models, map };
  return map;
}

const DATA_FILES = ["promo.json"];

// His page with Agility's additions. Each anchor has to be in the page exactly once; if a later hand-off moves
// one, the page is refused (and the route says so) so it is never served half dressed, with cost showing.
export function thermadorQuotePage(html) {
  const src = String(html || "");
  // His light colours, read from his own first :root block so they are never a stale copy. A device set to dark
  // would otherwise switch his page to its dark colours whatever scheme Agility is showing.
  const own = /:root\s*\{([^}]*)\}/.exec(src);
  const light = own ? own[1].split(";").map((d) => d.trim()).filter((d) => /^--[a-z-]+\s*:\s*#[0-9a-fA-F]{3,8}$/.test(d)).join("; ") : "";
  const followAgility = light ? `@media (prefers-color-scheme: dark) { :root:not([data-theme="dark"]) { ${light}; color-scheme: light; } }\n` : "";
  const swaps = [
    ["</head>", `<link rel="stylesheet" href="internal-shell.css">
<link rel="stylesheet" href="thermador-quote-agility.css">
<style>
/* Added by Agility when the page is served (lib/thermador-quote.js). */
.panel:has(#cost-locked), .panel:has(#cost-open) { display: none !important; }
/* The page follows Agility's colour scheme, not the device's: his dark colours only with Agility's Dark. */
${followAgility}/* On a phone (Andrew 12/30: "make sure the thermador pricing tool is well formatted on mobile"). His page already
   stacks its two columns. What did not fit were the two tables, whose prices ran off the side, and the package
   total, which broke over two lines. Wider than a phone nothing here applies and the page is as he drew it. */
@media (max-width: 640px) {
  .wrap { padding-left: 4px; padding-right: 4px; }
  /* 16px in a box stops an iPhone zooming in when it is tapped; 44px is a thumb */
  .wrap textarea, .wrap select, .wrap input:not([type=file]) { font-size: 16px; }
  .wrap button, .wrap select, .wrap input:not([type=file]):not([type=checkbox]):not([type=radio]) { min-height: 44px; }
  /* the four figures: one to a line, its name on the left and the amount on the right, never broken */
  .figures { grid-template-columns: minmax(0, 1fr); }
  .figure { flex-direction: row; align-items: baseline; justify-content: space-between; gap: 12px; }
  .figure .v { overflow-wrap: normal; white-space: nowrap; }
  /* the two tables: each line of the quote is one block with every figure named, and nothing scrolls sideways */
  .tablebox { overflow-x: visible; }
  .tablebox table, .tablebox tbody { display: block; width: 100%; }
  .tablebox thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .tablebox tr { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); column-gap: 14px; row-gap: 4px; padding: 10px; border-bottom: 1px solid var(--line); }
  .tablebox tr.gifted { background: var(--gift-wash); }
  .tablebox td, .tablebox td.num { display: block; min-width: 0; padding: 0; border: 0; text-align: left; white-space: normal; background: none; }
  .tablebox td.model { font-weight: 600; white-space: normal; overflow-wrap: anywhere; }
  .tablebox td:empty { display: none; }
  .tablebox td::before { display: block; font-family: var(--font-body); font-size: 11.5px; font-weight: 600; letter-spacing: 0.05em; text-transform: uppercase; color: var(--ink-soft); }
  .tablebox td .sub { white-space: normal; }
  .tablebox tr.total { border-top: 2px solid var(--ink); border-bottom: 0; }
  .tablebox tr.total td { border-top: 0; }
  .tablebox tr:has(td[colspan]):not(.total) td { grid-column: 1 / -1; }
  /* Quote lines: model and quantity; the description; list and builder price; the gift and the price each; the line's total */
  #lines tr:not(:has(td[colspan])) td:nth-child(1) { grid-area: 1 / 1; }
  #lines tr:not(:has(td[colspan])) td:nth-child(3) { grid-area: 1 / 2; text-align: right; }
  #lines tr:not(:has(td[colspan])) td:nth-child(3)::before { content: "Qty"; display: inline; margin-right: 6px; }
  #lines tr:not(:has(td[colspan])) td:nth-child(2) { grid-area: 2 / 1 / auto / -1; }
  #lines tr:not(:has(td[colspan])) td:nth-child(4) { grid-area: 3 / 1; }
  #lines tr:not(:has(td[colspan])) td:nth-child(4)::before { content: "UMRP"; }
  #lines tr:not(:has(td[colspan])) td:nth-child(5) { grid-area: 3 / 2; text-align: right; }
  #lines tr:not(:has(td[colspan])) td:nth-child(5)::before { content: "Builder"; }
  #lines tr:not(:has(td[colspan])) td:nth-child(6) { grid-area: 4 / 1; align-self: end; }
  #lines tr:not(:has(td[colspan])) td:nth-child(6) select { width: 100%; }
  #lines tr:not(:has(td[colspan])) td:nth-child(7) { grid-area: 4 / 2; text-align: right; }
  #lines tr:not(:has(td[colspan])) td:nth-child(7)::before { content: "Price each"; }
  #lines tr:not(:has(td[colspan])) td:nth-child(8) { grid-area: 5 / 1 / auto / -1; text-align: right; font-weight: 600; }
  #lines tr:not(:has(td[colspan])) td:nth-child(8)::before { content: "Extended"; display: inline; margin-right: 8px; }
  #lines tr.total td:nth-child(1) { grid-area: 1 / 1; }
  #lines tr.total td:nth-child(2) { grid-area: 1 / 2; text-align: right; }
  /* Quote check: model and quantity; what the quote says beside the form's price; how it reads beside the difference */
  #check tr:not(.total) td:nth-child(1) { grid-area: 1 / 1; }
  #check tr:not(.total) td:nth-child(2) { grid-area: 1 / 2; text-align: right; }
  #check tr:not(.total) td:nth-child(2)::before { content: "Qty"; display: inline; margin-right: 6px; }
  #check tr:not(.total) td:nth-child(3) { grid-area: 2 / 1; }
  #check tr:not(.total) td:nth-child(3)::before { content: "On the quote"; }
  #check tr:not(.total) td:nth-child(5) { grid-area: 2 / 2; text-align: right; }
  #check tr:not(.total) td:nth-child(5)::before { content: "Form price"; }
  #check tr:not(.total) td:nth-child(4) { grid-area: 3 / 1; }
  #check tr:not(.total) td:nth-child(4)::before { content: "Reads as"; }
  #check tr:not(.total) td:nth-child(6) { grid-area: 3 / 2; text-align: right; }
  #check tr:not(.total) td:nth-child(6)::before { content: "Difference"; }
  #check tr:not(.total) td:nth-child(7) { grid-area: 4 / 1 / auto / -1; text-align: right; }
  #check tr:not(.total) td:nth-child(7)::before { content: "Best gifts"; display: inline; margin-right: 8px; }
  #check tr.total td:nth-child(1) { grid-area: 1 / 1 / auto / -1; }
  #check tr.total td:nth-child(2) { grid-area: 2 / 1; }
  #check tr.total td:nth-child(2)::before { content: "On the quote"; }
  #check tr.total td:nth-child(4) { grid-area: 2 / 2; text-align: right; }
  #check tr.total td:nth-child(4)::before { content: "Form price"; }
  #check tr.total td:nth-child(5) { grid-area: 3 / 1 / auto / -1; text-align: right; }
  #check tr.total td:nth-child(5)::before { content: "Difference"; display: inline; margin-right: 8px; }
  #check tr.total td:nth-child(6) { grid-area: 4 / 1 / auto / -1; text-align: right; }
  #check tr.total td:nth-child(6)::before { content: "Best gifts"; display: inline; margin-right: 8px; }
}
</style>
</head>`],
    ["<body>", `<body data-shell-label="${THERMADOR_QUOTE_LABEL}" data-shell-icon="sales">`],
    // The shell's header goes inside the page's own column, where the shell's stylesheet expects it. That
    // stylesheet also gives every internal page one width (1480px), so his column is as wide as the others.
    ['<div class="wrap">', `<div class="wrap">
<div id="internal-shell-header"></div>`],
    ["</body>", `<script src="internal-shell.js"></script>
</body>`],
    // Agility's rules (groups, and UMRP when the builder rules are not met) go between his two libraries and his page.
    ['<script src="thermador-quote-assets/quote-reader.js"></script>', `<script src="thermador-quote-assets/quote-reader.js"></script>
<script src="thermador-quote-agility.js"></script>`]
  ];
  if (!src.includes('id="cost-locked"')) return null;
  let out = src;
  for (const [find, put] of swaps) {
    if (out.split(find).length !== 2) return null;
    out = out.replace(find, () => put);
  }
  return out;
}

export function addThermadorQuoteRoutes(app, { requirePagePermission, root, classes = thermadorClasses, pictures = thermadorPictures } = {}) {
  const gate = requirePagePermission(THERMADOR_QUOTE_PAGE);
  const fileOf = (...parts) => path.join(root, ...parts);
  // The price list, each Thermador model with its group. His file is read again only when it changes.
  let list = null; // { mtimeMs, models }
  app.get(ASSETS + "models.json", gate, async (req, res) => {
    try {
      const file = fileOf("thermador-quote-assets", "models.json"), mtimeMs = fs.statSync(file).mtimeMs;
      if (!list || list.mtimeMs !== mtimeMs) list = { mtimeMs, models: JSON.parse(fs.readFileSync(file, "utf8")) };
      res.setHeader("Cache-Control", "private, no-cache");
      return res.json(withThermadorGroups(list.models, await classes(), await pictures(list.models)));
    } catch (err) { console.error("Thermador Builder Quote: the price list failed:", err?.message || err); return res.status(500).json({ error: "The price list could not be read." }); }
  });
  let kept = null; // { mtimeMs, html }: the dressed page, made again when his file changes
  app.get(THERMADOR_QUOTE_PAGE, gate, (req, res) => {
    try {
      const file = fileOf("thermador-quote.html"), mtimeMs = fs.statSync(file).mtimeMs;
      if (!kept || kept.mtimeMs !== mtimeMs) kept = { mtimeMs, html: thermadorQuotePage(fs.readFileSync(file, "utf8")) };
      if (!kept.html) { console.error("Thermador Builder Quote: the page is not the shape lib/thermador-quote.js dresses."); return res.status(500).send("This page could not be opened. Tell Andrew."); }
      res.setHeader("Cache-Control", "no-cache");
      return res.type("html").send(kept.html);
    } catch (err) { console.error("Thermador Builder Quote failed:", err?.message || err); return res.status(500).send("This page could not be opened."); }
  });
  for (const name of DATA_FILES) {
    app.get(ASSETS + name, gate, (req, res) => {
      res.setHeader("Cache-Control", "private, no-cache");
      return res.type("json").sendFile(fileOf("thermador-quote-assets", name), (err) => { if (err && !res.headersSent) res.status(404).json({ error: "Not found." }); });
    });
  }
  // Dealer cost is not on this page. The file is not in the repo; this answers the same whether or not it is.
  app.get(ASSETS + "cost.enc.json", gate, (req, res) => res.status(404).json({ error: "Cost is not shown on this page." }));
}
