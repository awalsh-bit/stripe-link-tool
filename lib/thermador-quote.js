// Thermador Builder Quote: Cayden's sales tool (hand-off v1.1, 12/30/2026), installed as he delivered it.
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
// engine.js, quote-reader.js and vendor/ (pdf.js) hold no data and are served as ordinary files.
// Nothing is stored and nothing is sent anywhere: a quote PDF dropped on the page is read in the browser.
import fs from "fs";
import path from "path";

export const THERMADOR_QUOTE_PAGE = "/thermador-quote.html";
export const THERMADOR_QUOTE_LABEL = "Thermador Builder Quote";
const ASSETS = "/thermador-quote-assets/";
const DATA_FILES = ["models.json", "promo.json"];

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
</body>`]
  ];
  if (!src.includes('id="cost-locked"')) return null;
  let out = src;
  for (const [find, put] of swaps) {
    if (out.split(find).length !== 2) return null;
    out = out.replace(find, () => put);
  }
  return out;
}

export function addThermadorQuoteRoutes(app, { requirePagePermission, root } = {}) {
  const gate = requirePagePermission(THERMADOR_QUOTE_PAGE);
  const fileOf = (...parts) => path.join(root, ...parts);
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
