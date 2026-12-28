// ---------------------------------------------------------------------------
// The shop and search engines: what each shop address says about itself
// (Andrew 11/27: "are there any meta data things we can do to the shop pages
// to move them up for customers searching for appliances, deals, etc?").
// See docs/shop/search-engines.md.
//
// The shop is one page (shop.html) that the browser filters: a department, a
// category inside it, a brand, the outlet. To a search engine those were all
// the same page with the same name. Here the server works out which view an
// address asks for and gives it its own title, description, address
// (canonical), heading and breadcrumb trail, in the page as it arrives.
//
// Nothing here decides what the shop shows or charges. It reads the catalog
// the shop already builds and never sends a price.
// ---------------------------------------------------------------------------
import vm from "node:vm";

export const SHOP_SITE_NAME = "Wilson AC & Appliance";
const WHERE = "Dripping Springs TX";
const IN_STOCK_AT = "in stock at Wilson AC & Appliance in Dripping Springs";
const DELIVERED = "Delivered and installed by our own team across Austin and the Hill Country.";

// A department's menu name is the store's word ("Kitchen Cleanup"). `search`
// is what a shopper types ("Dishwashers"); `lead` opens the description.
// `plain` is the same thing in the middle of a sentence, after a brand's name;
// `short` is one word for a list of what a brand has in stock.
const DEPT_WORDS = {
  "Cooking": { search: "Ranges, Ovens & Cooktops", lead: "Ranges, wall ovens, cooktops, microwaves and ventilation", plain: "ranges, ovens and cooktops", short: "cooking" },
  "Coffee": { search: "Built-In Coffee Systems", lead: "Built-in coffee systems", plain: "built-in coffee systems", short: "coffee systems" },
  "Refrigeration": { search: "Refrigerators & Freezers", lead: "Refrigerators, freezers, wine storage and ice makers", plain: "refrigerators and freezers", short: "refrigeration" },
  "Kitchen Cleanup": { search: "Dishwashers & Disposals", lead: "Dishwashers, disposals and trash compactors", plain: "dishwashers and disposals", short: "dishwashers" },
  "Laundry": { search: "Washers & Dryers", lead: "Washers, dryers and laundry pairs", plain: "washers and dryers", short: "laundry" },
  "Outdoor": { search: "Grills & Outdoor Kitchens", lead: "Grills and outdoor kitchen equipment", plain: "grills and outdoor kitchen equipment", short: "outdoor" }
};
const deptWords = (label) => DEPT_WORDS[label] || { search: label, lead: label, plain: String(label).toLowerCase(), short: String(label).toLowerCase() };

// A few category names are not what anyone searches for on their own ("Stacked"); these are.
const SUB_WORDS = {
  "Cooking › Ventilation": "Range Hoods & Ventilation",
  "Refrigeration › Wine Storage": "Wine Refrigerators & Storage",
  "Kitchen Cleanup › Disposals": "Garbage Disposals",
  "Laundry › Stacked": "Stacked Washers & Dryers",
  "Laundry › All-in-One": "All-in-One Washer Dryers"
};
const subWords = (dept, sub) => SUB_WORDS[`${dept} › ${sub}`] || sub;

export const SHOP_BASE_TITLE = `Appliances in Stock, ${WHERE} | ${SHOP_SITE_NAME}`;
export const SHOP_BASE_DESCRIPTION = `Refrigerators, ranges, dishwashers, washers and dryers ${IN_STOCK_AT}. ${DELIVERED}`;

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// JSON for a <script type="application/ld+json">: "<" escaped so it can't close the tag.
export const ldJson = (value) => JSON.stringify(value).replace(/</g, "\\u003c");

// ---- the department tree ---------------------------------------------------
// The tree lives in shop.html (`const MENU_TREE = [ ... ];`), where the menu,
// the department ribbon and the filters are built from it. It is read from
// there rather than copied here, so the two cannot drift. If the page is ever
// rearranged so the tree can't be found, this returns null and every shop
// address keeps the shop's general title: nothing breaks, it is only plainer.
export function extractShopMenuTree(shopHtml) {
  const text = String(shopHtml || "");
  const at = text.indexOf("const MENU_TREE = [");
  if (at < 0) return null;
  const start = text.indexOf("[", at);
  let depth = 0, quote = "", end = -1;
  for (let i = start; i < text.length && i < start + 60000; i++) {
    const ch = text[i];
    if (quote) { if (ch === "\\") i++; else if (ch === quote) quote = ""; continue; }
    if (ch === "/" && text[i + 1] === "/") { const nl = text.indexOf("\n", i); i = nl < 0 ? text.length : nl; continue; } // a comment line
    if (ch === '"' || ch === "'" || ch === "`") { quote = ch; continue; }
    if (ch === "[") depth++;
    else if (ch === "]") { depth--; if (depth === 0) { end = i; break; } }
  }
  if (end < 0) return null;
  let raw;
  try { raw = vm.runInNewContext("(" + text.slice(start, end + 1) + ")", Object.create(null), { timeout: 250 }); }
  catch { return null; }
  if (!Array.isArray(raw)) return null;
  const list = (v) => (Array.isArray(v) ? v.map((x) => String(x)) : []);
  const tree = [];
  for (const t of raw) {
    if (!t || typeof t.label !== "string" || !t.label.trim()) continue;
    const label = t.label.trim();
    const subs = (Array.isArray(t.subs) ? t.subs : [])
      .filter((s) => s && typeof s.label === "string" && s.label.trim())
      .map((s) => ({ label: s.label.trim(), cats: list(s.cats), subclasses: list(s.subclasses), products: list(s.products) }))
      // "All Cooking" and a category named like its department ("Coffee" in Coffee) are the department itself
      .map((s) => ({ ...s, whole: s.label.toLowerCase() === `all ${label}`.toLowerCase() || s.label.toLowerCase() === label.toLowerCase() }));
    tree.push({ label, cats: list(t.cats), subs });
  }
  return tree.length ? tree : null;
}

// What the Outlet holds (Andrew 12/3: "I'd like the definition of outlet to include closeouts that are new in
// a box"): open-box units, floor models, and closeouts, which are sealed units sold at their own price. The
// shop page has the same rule (isOutlet in shop.html), and the same heading.
export const isOutletItem = (item) => Boolean(item) && (item.condition === "open" || item.closeout === true);
export const OUTLET_HEADING = "Outlet — Open Box, Display & Closeouts";
// Does a catalog item belong to a selection? The shop page's own rule
// (selectionMatches / kindMatch in shop.html), without the type chips.
function inSelection(sel, item) {
  if (sel.cats?.length && !sel.cats.includes(item.category)) return false;
  if (sel.subclasses?.length && !sel.subclasses.includes(String(item.subclass || ""))) return false;
  if (sel.products?.length && !sel.products.includes(item.product)) return false;
  if (sel.condition && item.condition !== sel.condition) return false;
  if (sel.outlet && !isOutletItem(item)) return false;
  return true;
}
const low = (s) => String(s || "").trim().toLowerCase();
const brandKey = (s) => low(s).replace(/[^a-z0-9]/g, ""); // "speed-queen", "SpeedQueen" and "speed queen" are one brand, as on the shop page
const modelsOf = (items) => new Set(items.map((i) => String(i.model || "").trim()).filter(Boolean));
function topBrands(items, max = 12) {
  const by = new Map();
  for (const i of items) { const b = String(i.brand || "").trim(); if (!b) continue; if (!by.has(b)) by.set(b, new Set()); by.get(b).add(String(i.model || "")); }
  return [...by.entries()].sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0])).slice(0, max).map(([name]) => name);
}

// The address of a view, always spelled one way (spaces as "+", department
// before category before brand), so "?dept=Kitchen%20Cleanup" and
// "?dept=kitchen+cleanup" are told they are the same page.
export function shopViewPath({ dept = "", sub = "", brand = "", outlet = false } = {}) {
  const p = new URLSearchParams();
  if (outlet) p.set("outlet", "1");
  else { if (dept) p.set("dept", dept); if (dept && sub) p.set("sub", sub); if (brand) p.set("brand", brand); }
  const q = p.toString();
  return "/shop.html" + (q ? "?" + q : "");
}

// Which view does this address ask for?
//   query  the address's ?name=value pairs
//   tree   extractShopMenuTree's result (or null)
//   items  the catalog's items, or null when the catalog isn't to hand yet
// Returns { kind: "all" | "dept" | "sub" | "brand" | "outlet", dept, sub, brand,
//           models, brands, depts, path, heading, noindex }.
// A view with nothing in stock, or one the tree doesn't know, is "all": the
// shop page itself shows everything (or a note) in that case, so that is what
// the address is told it is.
export function resolveShopView(query, { tree = null, items = null } = {}) {
  const pick = (k) => { const v = query?.[k]; return String((Array.isArray(v) ? v[0] : v) ?? "").trim().slice(0, 80); };
  const all = (extra = {}) => ({ kind: "all", dept: "", sub: "", brand: "", only: "", models: 0, brands: [], depts: [], path: "/shop.html", heading: "", noindex: false, ...extra });
  // cart links never reach a search engine (robots.txt), and a search is not a page of its own
  if (pick("add") || pick("cart") || pick("show")) return all({ noindex: true });
  const searching = !!pick("q");
  const known = Array.isArray(items);
  const grid = known ? items.filter((i) => i && !i.gridHidden) : [];

  let sel = null, dept = "", sub = "", outlet = false, tier = null;
  if (pick("outlet")) { outlet = true; sel = { outlet: true }; }
  else if (pick("dept")) {
    tier = (tree || []).find((t) => low(t.label) === low(pick("dept"))) || null;
    if (tier) {
      dept = tier.label;
      const s = pick("sub") ? tier.subs.find((x) => low(x.label) === low(pick("sub"))) : null;
      if (s && !s.whole) { sub = s.label; sel = s; } else sel = { cats: tier.cats };
    }
  }
  let brand = "";
  if (pick("brand") && known && !outlet) {
    const want = brandKey(pick("brand"));
    brand = [...new Set(grid.map((i) => String(i.brand || "").trim()).filter(Boolean))].find((b) => brandKey(b) === want) || "";
  }
  if (!sel && !brand) return all({ noindex: searching });

  // With no catalog to hand a department is taken at its word; nothing else is.
  if (!known) {
    if (!sel) return all({ noindex: searching });
    return { kind: outlet ? "outlet" : sub ? "sub" : "dept", dept, sub, brand: "", models: null, brands: [], depts: [], path: shopViewPath({ dept, sub, outlet }), heading: outlet ? OUTLET_HEADING : sub ? `${dept} › ${sub}` : dept, noindex: searching };
  }
  let hits = grid.filter((i) => (!sel || inSelection(sel, i)) && (!brand || String(i.brand || "").trim() === brand));
  // a department with stock, asked for with a brand it doesn't carry: the department is the page
  if (!hits.length && sel && brand) { brand = ""; hits = grid.filter((i) => inSelection(sel, i)); }
  if (!hits.length) return all({ noindex: searching });

  const kind = outlet ? "outlet" : sub ? "sub" : dept ? "dept" : "brand";
  // for a brand's own page: the departments it has stock in, in menu order
  const depts = kind === "brand" ? (tree || []).filter((t) => hits.some((i) => inSelection({ cats: t.cats }, i))).map((t) => t.label) : [];
  // A brand inside a department, when everything it has there is one category (Bosch in Kitchen Cleanup is all
  // dishwashers): the page is named for that category, and the category-and-brand address is told it is this page.
  let only = "", path = shopViewPath({ dept, sub, brand, outlet });
  if (brand && tier && !outlet) {
    const brandInDept = grid.filter((i) => inSelection({ cats: tier.cats }, i) && String(i.brand || "").trim() === brand);
    const holding = tier.subs.filter((s) => !s.whole && brandInDept.some((i) => inSelection(s, i)));
    const whole = (s) => brandInDept.every((i) => inSelection(s, i));
    if (kind === "dept" && holding.length === 1 && whole(holding[0])) only = holding[0].label;
    if (kind === "sub" && whole(sel)) path = shopViewPath({ dept, brand });
  }
  return {
    // A brand the website shows open box only (the grid on Shop Orders, 12/9) is not named among the brands a
    // department or category has "in stock": only the Outlet, which is open box by its own heading, names it.
    kind, dept, sub, brand, only, models: modelsOf(hits).size, brands: topBrands(outlet ? hits : hits.filter((i) => i.openBoxOnly !== true)), depts,
    // ...and the page about such a brand says Open Box
    openBox: Boolean(brand) && !outlet && hits.every((i) => i.openBoxOnly === true),
    path,
    // the crumb the shop page shows for the same pick (applyDeepLink in shop.html)
    heading: outlet ? OUTLET_HEADING : sub ? `${dept} › ${sub}` : dept,
    noindex: searching
  };
}

const listOf = (names, max = 3) => {
  const n = names.slice(0, max);
  if (!n.length) return "";
  if (n.length === 1) return n[0];
  return names.length > max ? `${n.join(", ")} and more` : `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`;
};
// A menu name inside a sentence: "Wall Ovens" -> "wall ovens" after a brand, "Wall ovens" at the start.
const mid = (label) => String(label).toLowerCase();
const lead = (label) => { const t = mid(label); return t.charAt(0).toUpperCase() + t.slice(1); };

// What a view says about itself: { title, description, canonical, heading,
// crumbs: [{ name, url }], noindex }. `origin` is the shop's https address.
export function shopViewMeta(view, { origin = "", outletOnly = false } = {}) {
  const v = view || { kind: "all" };
  const url = (path) => `${origin}${path}`;
  const shop = { name: "Shop", url: url("/shop.html") };
  const from = v.brands?.length && !v.brand ? ` from ${listOf(v.brands)}` : "";
  let title = SHOP_BASE_TITLE, description = SHOP_BASE_DESCRIPTION, crumbs = [];
  // "Gaggenau and SZWC are approved for clearly labeled open box sales online" (Andrew 12/9): the title and the
  // description a search engine prints say Open Box for such a brand, as its cards do.
  const brandT = v.brand ? (v.openBox ? `Open Box ${v.brand}` : v.brand) : "", brandD = v.brand ? (v.openBox ? `Open-box ${v.brand}` : v.brand) : "";
  if (v.kind === "dept") {
    const one = v.brand && v.only ? subWords(v.dept, v.only) : "";
    const w = one ? { search: one, plain: mid(one).replace(/ & /g, " and "), lead: one } : deptWords(v.dept);
    title = `${v.brand ? brandT + " " : ""}${w.search} in Stock, ${WHERE} | ${SHOP_SITE_NAME}`;
    description = v.brand ? `${brandD} ${w.plain} ${IN_STOCK_AT}. ${DELIVERED}` : `${w.lead}${from}, ${IN_STOCK_AT}. ${DELIVERED}`;
    crumbs = [shop, { name: v.dept, url: url(shopViewPath({ dept: v.dept })) }];
  } else if (v.kind === "sub") {
    const words = subWords(v.dept, v.sub);
    title = `${v.brand ? brandT + " " : ""}${words} in Stock, ${WHERE} | ${SHOP_SITE_NAME}`;
    description = v.brand ? `${brandD} ${mid(words).replace(/ & /g, " and ")} ${IN_STOCK_AT}. ${DELIVERED}` : `${lead(words).replace(/ & /g, " and ")}${from}, ${IN_STOCK_AT}. ${DELIVERED}`;
    crumbs = [shop, { name: v.dept, url: url(shopViewPath({ dept: v.dept })) }, { name: v.sub, url: url(shopViewPath({ dept: v.dept, sub: v.sub })) }];
  } else if (v.kind === "brand") {
    const kinds = (v.depts || []).map((d) => deptWords(d).short);
    title = `${brandT} Appliances in Stock, ${WHERE} | ${SHOP_SITE_NAME}`;
    description = `${brandD} appliances ${IN_STOCK_AT}${kinds.length ? `: ${listOf(kinds, 6)}` : ""}. ${DELIVERED}`;
    crumbs = [shop];
  } else if (v.kind === "outlet") {
    title = `Open Box, Floor Model & Closeout Appliances, ${WHERE} | ${SHOP_SITE_NAME} Outlet`;
    description = `Open-box and floor-model appliances and new-in-box closeouts${from}, in stock at the Wilson showroom in Dripping Springs. Delivered by our own team across Austin and the Hill Country.`;
    crumbs = [shop, { name: "Outlet", url: url(shopViewPath({ outlet: true })) }];
  }
  if (v.brand && v.kind !== "outlet") crumbs = [...crumbs, { name: v.brand, url: url(v.path) }];
  // Outlet Deals only (12/27, lib/shop-outlet.js): everything the shop lists is an Outlet unit, so every address
  // says so. Open Box is in each title, as the approval for Sub-Zero, Wolf, Cove and Gaggenau asks.
  if (outletOnly && v.kind !== "outlet") {
    const at = `in stock at the Wilson showroom in Dripping Springs. Delivered by our own team across Austin and the Hill Country.`;
    const brandLead = v.brand ? `${v.brand} ` : "";
    if (v.kind === "dept" || v.kind === "sub") {
      const one = v.kind === "sub" ? subWords(v.dept, v.sub) : v.brand && v.only ? subWords(v.dept, v.only) : "";
      const search = one || deptWords(v.dept).search, plain = one ? mid(one).replace(/ & /g, " and ") : deptWords(v.dept).plain;
      title = `${brandLead}Open Box & Closeout ${search}, ${WHERE} | ${SHOP_SITE_NAME} Outlet`;
      description = `Open-box, floor-model and closeout ${brandLead}${plain}${from}, ${at}`;
    } else if (v.kind === "brand") {
      title = `${v.brand} Open Box & Closeout Appliances, ${WHERE} | ${SHOP_SITE_NAME} Outlet`;
      description = `Open-box, floor-model and closeout ${v.brand} appliances, ${at}`;
    } else {
      title = `Open Box, Floor Model & Closeout Appliances, ${WHERE} | ${SHOP_SITE_NAME} Outlet`;
      description = `Open-box and floor-model appliances and new-in-box closeouts, ${at}`;
    }
    crumbs = crumbs.map((c, n) => (n === 0 ? { ...c, name: "Outlet" } : c));
  }
  return { title, description, canonical: url(v.path || "/shop.html"), heading: v.heading || "", crumbs: crumbs.length > 1 ? crumbs : [], noindex: !!v.noindex };
}

// schema.org BreadcrumbList for a trail of { name, url }.
export function breadcrumbLd(crumbs) {
  if (!Array.isArray(crumbs) || crumbs.length < 2) return null;
  return {
    "@context": "https://schema.org", "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, ...(c.url ? { item: c.url } : {}) }))
  };
}

// The tags a link preview is built from (a text message, Facebook, Slack).
// They do nothing for ranking; they decide whether a shared link shows a
// picture and a sentence or a bare address.
export function previewTags({ title, description, url, image, imageAlt = "", type = "website" }) {
  const t = [
    `<meta property="og:type" content="${esc(type)}">`,
    `<meta property="og:site_name" content="${esc(SHOP_SITE_NAME)}">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(description)}">`,
    `<meta property="og:url" content="${esc(url)}">`
  ];
  if (image) {
    t.push(`<meta property="og:image" content="${esc(image)}">`);
    if (imageAlt) t.push(`<meta property="og:image:alt" content="${esc(imageAlt)}">`);
  }
  t.push(`<meta name="twitter:card" content="${image ? "summary_large_image" : "summary"}">`);
  return t;
}

// shop.html as it should arrive for one view: its title and description
// replaced, and the address, link-preview tags and breadcrumb trail added at
// the <!--SEO--> mark. The heading goes into the crumb pill's <h1>, which the
// page shows once it has applied the same pick. A page without the marks
// (an older shop.html) comes back with whatever could be placed.
export function renderShopHtml(html, meta, { image = "", outletOnly = false } = {}) {
  const shortTitle = meta.title.replace(/\s*\|.*$/, "");
  const extra = [
    `<link rel="canonical" href="${esc(meta.canonical)}">`,
    ...(meta.noindex ? [`<meta name="robots" content="noindex, follow">`] : []),
    ...previewTags({ title: shortTitle, description: meta.description, url: meta.canonical, image, imageAlt: "The Wilson AC & Appliance showroom in Dripping Springs" }),
    ...(breadcrumbLd(meta.crumbs) ? [`<script type="application/ld+json">${ldJson(breadcrumbLd(meta.crumbs))}</script>`] : [])
  ].join("\n  ");
  let out = String(html);
  out = out.replace(/<title>[^<]*<\/title>/, () => `<title>${esc(meta.title)}</title>`);
  out = out.replace(/<meta name="description" content="[^"]*">/, () => `<meta name="description" content="${esc(meta.description)}">`);
  out = out.replace("<!--SEO-->", () => extra);
  if (meta.heading) out = out.replace(/(<h1 class="cb-label" id="crumbLabel">)(<\/h1>)/, (m, a, b) => `${a}${esc(meta.heading)}${b}`);
  // Outlet Deals only (12/27): the header names the shop as the Outlet.
  if (outletOnly) out = out.replace('tag: "Express<br>Assortment",', () => 'tag: "Outlet<br>Deals", shopLabel: "Outlet Deals", tagTitle: "Outlet Deals: open box, floor models and closeouts",');
  return out;
}

// The view addresses worth listing in the sitemap: the outlet, each
// department, category and brand with something in stock, and a brand inside
// a department or category when it has at least two models there (one model
// is its own product page).
export function shopSitemapPaths({ tree = null, items = null } = {}, { max = 400 } = {}) {
  if (!Array.isArray(items)) return [];
  const grid = items.filter((i) => i && !i.gridHidden);
  const out = [];
  const add = (p) => { if (!out.includes(p) && out.length < max) out.push(p); };
  if (grid.some(isOutletItem)) add(shopViewPath({ outlet: true }));
  const brandsIn = (list) => { const by = new Map(); for (const i of list) { const b = String(i.brand || "").trim(); if (!b) continue; if (!by.has(b)) by.set(b, []); by.get(b).push(i); } return by; };
  for (const t of tree || []) {
    const inDept = grid.filter((i) => inSelection({ cats: t.cats }, i));
    if (!inDept.length) continue;
    add(shopViewPath({ dept: t.label }));
    for (const s of t.subs) { if (!s.whole && grid.some((i) => inSelection(s, i))) add(shopViewPath({ dept: t.label, sub: s.label })); }
  }
  for (const b of topBrands(grid, 200)) add(shopViewPath({ brand: b }));
  for (const t of tree || []) {
    const inDept = grid.filter((i) => inSelection({ cats: t.cats }, i));
    const deptBrands = brandsIn(inDept);
    for (const [b, list] of deptBrands) if (modelsOf(list).size >= 2) add(shopViewPath({ dept: t.label, brand: b }));
    for (const s of t.subs) {
      if (s.whole) continue;
      for (const [b, list] of brandsIn(grid.filter((i) => inSelection(s, i)))) {
        const n = modelsOf(list).size;
        // the brand's whole stock in the department is this one category: the department-and-brand page already is it
        if (n >= 2 && n < modelsOf(deptBrands.get(b) || []).size) add(shopViewPath({ dept: t.label, sub: s.label, brand: b }));
      }
    }
  }
  return out;
}

// ---- the store, for Google ---------------------------------------------------
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const dayIndex = (word) => { const w = low(word).replace(/\.$/, ""); return w.length >= 3 ? DAYS.findIndex((d) => d.toLowerCase().startsWith(w)) : -1; }; // "Mon", "Tues", "Thursday"
function clock(text) {
  const m = /^(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\.?$/i.exec(String(text).trim());
  if (!m) return "";
  let h = Number(m[1]); const min = Number(m[2] || 0);
  if (h < 1 || h > 12 || min > 59) return "";
  if (/p/i.test(m[3]) && h !== 12) h += 12;
  if (/a/i.test(m[3]) && h === 12) h = 0;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}
// Opening hours as the About page words them ({ days: "Monday – Friday",
// time: "8:30 AM – 6:00 PM" }, { days: "Sunday", time: "Closed" }) -> schema.org
// OpeningHoursSpecification. A row that can't be read is left out, not guessed.
export function openingHoursLd(rows) {
  const out = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const dayText = String(row?.days || ""), timeText = String(row?.time || "");
    const days = new Set();
    let ok = true;
    for (const part of dayText.split(/,|&|\band\b/i)) {
      const ends = part.split(/\s*(?:–|—|-|\bto\b|\bthrough\b)\s*/i).map((s) => s.trim()).filter(Boolean);
      const a = dayIndex(ends[0] || ""), b = ends.length > 1 ? dayIndex(ends[1]) : a;
      if (a < 0 || b < 0 || ends.length > 2) { ok = false; break; }
      for (let i = a; ; i = (i + 1) % 7) { days.add(DAYS[i]); if (i === b) break; }
    }
    if (!ok || !days.size) continue;
    let opens = "", closes = "";
    if (/^closed$/i.test(timeText.trim())) { opens = "00:00"; closes = "00:00"; } // Google's way of saying closed all day
    else {
      const t = timeText.split(/\s*(?:–|—|-|\bto\b)\s*/i).map((s) => s.trim()).filter(Boolean);
      if (t.length !== 2) continue;
      opens = clock(t[0]); closes = clock(t[1]);
      if (!opens || !closes || opens >= closes) continue;
    }
    out.push({ "@type": "OpeningHoursSpecification", dayOfWeek: DAYS.filter((d) => days.has(d)), opens, closes });
  }
  return out;
}

// "(512) 894-0907" -> "+1-512-894-0907", the form with the country code that Google asks for.
const phoneLd = (phone) => { const d = String(phone || "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, ""); return d.length === 10 ? `+1-${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : ""; };

// The store as schema.org knows it, from the About page's facts
// (data/about-wilson.json, via loadAboutWilson). No review rating: Google
// allows a store to mark up only ratings of OTHER businesses, not its own.
export function storeLd(about, { origin = "" } = {}) {
  const v = about?.visit || {};
  const m = /^(.+?),\s*([^,]+),\s*([A-Z]{2})\s+(\d{5})$/.exec(String(v.address || "").trim());
  const address = m
    ? { "@type": "PostalAddress", streetAddress: m[1], addressLocality: m[2], addressRegion: m[3], postalCode: m[4], addressCountry: "US" }
    : { "@type": "PostalAddress", streetAddress: "4205 E. Highway 290", addressLocality: "Dripping Springs", addressRegion: "TX", postalCode: "78620", addressCountry: "US" };
  const hours = openingHoursLd(v.hours);
  return {
    "@type": "HomeGoodsStore",
    ...(origin ? { "@id": `${origin}/#store` } : {}),
    name: SHOP_SITE_NAME,
    url: "https://www.wilsonappliance.com",
    foundingDate: "1949",
    ...(phoneLd(v.phone) ? { telephone: phoneLd(v.phone) } : {}),
    ...(v.email ? { email: v.email } : {}),
    ...(origin ? { logo: `${origin}/logo-black.png`, image: `${origin}/showroom/live-kitchen.jpg` } : {}),
    address,
    ...(Array.isArray(v.serviceArea) && v.serviceArea.length ? { areaServed: v.serviceArea.map((c) => ({ "@type": "City", name: `${c}, TX` })) } : {}),
    ...(hours.length ? { openingHoursSpecification: hours } : {}),
    // The return policy is the public terms page, by address. It has no fixed number of days, and Google's
    // other way of stating a policy needs one, so the page is pointed to and nothing about it is paraphrased.
    ...(origin ? { hasMerchantReturnPolicy: { "@type": "MerchantReturnPolicy", merchantReturnLink: `${origin}/terms` } } : {})
  };
}

// The landing page's structured data: the site's name, and the store.
export function landingLd(about, { origin = "" } = {}) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "WebSite", "@id": `${origin}/#site`, name: SHOP_SITE_NAME, alternateName: "Wilson Appliance", url: `${origin}/`, publisher: { "@id": `${origin}/#store` } },
      storeLd(about, { origin })
    ]
  };
}
