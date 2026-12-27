// ---------------------------------------------------------------------------
// A brand's price file, and the prices its rules make from it (Andrew 12/27:
// "add the import for each brand with all of the pricing columns and then I can
// choose which columns to use for price and or cost, markup or discount for
// each price level"). The rules themselves are in lib/brand-pricing.js.
//
// One file per brand, the latest one only. Its first tab, Prices, has a heading
// row and one row per NetSuite item. EVERY column with dollar amounts is kept,
// under the file's own heading: brands do not share a set list of columns.
// A blank, a zero and a word are all "no price", never $0 (GE's sheet prints
// 0.00 where it has no program price).
//
// THE FILES CARRY DEALER COST. Only the executive routes in server.js use this
// module, nothing here is logged, and an audit entry names the file and counts
// rows. Nothing here changes a price in NetSuite, in ePASS or on the shop:
// sending the prices to NetSuite is lib/brand-pricing-send.js.
//
// Table (made on first use): brand_pricing_files.
// See docs/netsuite/brand-pricing-strategy.md.
// ---------------------------------------------------------------------------

import { read as readWorkbook, utils as xlsxUtils, SSF } from "xlsx";
import { getPostgresPool } from "./data-postgres.js";
import { brandPricingKey, headKey, brandPricingFeed, srcHead, srcLevel, say, clean } from "./brand-pricing.js";

const MOST_ROWS = 20000, MOST_COLUMNS = 80;
// Columns that are never a price, whatever is in them.
const NOT_A_PRICE = new Set(["netsuiteid", "internalid", "model", "brand", "class", "description", "upc", "status", "starts", "ends", "costfrom", "check"]);
const count = (n, one, many = `${one}s`) => `${Number(n).toLocaleString("en-US")} ${n === 1 ? one : many}`;
const some = (list, most = 3) => list.slice(0, most).join(", ") + (list.length > most ? ` and ${list.length - most} more` : "");
// "Café" and "Cafe" are one brand here: NetSuite writes it without the accent and a sheet may not.
const brandFold = (v) => brandPricingKey(String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, ""));

// A dollar amount, or null. A sheet can hold its prices as text ("$1,299.00").
const amount = (v) => {
  const n = typeof v === "number" ? v : typeof v === "string" && /^\s*\$?\s*\d[\d,]*(\.\d+)?\s*$/.test(v) ? Number(v.replace(/[$,\s]/g, "")) : NaN;
  return Number.isFinite(n) && n > 0 ? Math.round(n * 10000) / 10000 : null;
};
const isDate = (c) => !!c && (c.t === "d" || (c.t === "n" && !!c.z && SSF.is_date(c.z)));
// A date as 2027-01-04, from a date cell or from text ("1/4/27", "2027-01-04"); "" when it is neither.
const day = (c) => {
  if (!c || c.v == null) return "";
  if (isDate(c) && c.t === "n") { const d = SSF.parse_date_code(c.v); return d ? `${d.y}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}` : ""; }
  const s = String(c.v).trim(), us = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(s), iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (us) return `${us[3].length === 2 ? "20" + us[3] : us[3]}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}`;
  return iso ? `${iso[1]}-${iso[2]}-${iso[3]}` : "";
};
// The file's date, only when every item has the same one. GE's sheet dates each model, some of them back to 2014, and
// that says nothing about the edition.
const shared = (list) => (list.length && list.every((x) => x === list[0]) ? list[0] : "");

// The workbook, read. Anything wrong with it is refused in plain words, and nothing is kept.
//   { heads: ["MSRP", ...], rows: [{ i: item number, m: model, d: description, c: [amount or null, one per heading] }],
//     starts, ends, noId }
export function readBrandFile(buffer, { brand }) {
  let book;
  try { book = readWorkbook(buffer, { type: "buffer", cellNF: true, cellHTML: false, sheetRows: MOST_ROWS + 20 }); }
  catch { throw say("That file could not be read. Use an Excel file (.xlsx)."); }
  // The tab called Prices, or the first tab with the two headings every file has.
  const tabs = [...book.SheetNames].sort((a, b) => /^prices$/i.test(b.trim()) - /^prices$/i.test(a.trim()));
  let sheet = null, range = null, headRow = -1, at = null;
  for (const name of tabs) {
    const s = book.Sheets[name];
    if (!s || !s["!ref"]) continue;
    const r = xlsxUtils.decode_range(s["!ref"]);
    r.e.c = Math.min(r.e.c, r.s.c + MOST_COLUMNS - 1);
    for (let y = r.s.r; y <= Math.min(r.e.r, r.s.r + 9) && headRow < 0; y += 1) {
      const heads = [];
      for (let x = r.s.c; x <= r.e.c; x += 1) heads.push(clean(s[xlsxUtils.encode_cell({ r: y, c: x })]?.v, 60));
      const keys = heads.map(headKey);
      if (keys.includes("model") && (keys.includes("netsuiteid") || keys.includes("internalid"))) { sheet = s; range = r; headRow = y; at = heads.map((h, k) => ({ x: r.s.c + k, head: h, key: keys[k] })).filter((h) => h.key); }
    }
    if (sheet) break;
  }
  if (!sheet) throw say("That file needs a NetSuite ID column and a Model column.");
  const twice = at.filter((h, k) => at.findIndex((o) => o.key === h.key) !== k).map((h) => h.head);
  if (twice.length) throw say(`Two columns are called ${twice[0]}.`);
  const col = (...keys) => at.find((h) => keys.includes(h.key)) || null;
  const cell = (y, h) => (h ? sheet[xlsxUtils.encode_cell({ r: y, c: h.x })] : undefined);
  const idCol = col("netsuiteid", "internalid"), modelCol = col("model"), brandCol = col("brand"), descCol = col("description"), startCol = col("starts"), endCol = col("ends");

  const money = at.filter((h) => !NOT_A_PRICE.has(h.key));
  const raw = [], ids = new Map(), twin = [], brands = new Map(), starts = [], ends = [];
  let noId = 0, unsaved = false;
  for (let y = headRow + 1; y <= range.e.r; y += 1) {
    const model = clean(cell(y, modelCol)?.v, 80), id = clean(cell(y, idCol)?.v, 20);
    if (!model && !id) continue;
    if (!/^\d+$/.test(id)) { noId += 1; continue; }
    if (ids.has(id)) twin.push(model || ids.get(id)); else ids.set(id, model);
    if (brandCol) { const b = clean(cell(y, brandCol)?.v, 80); if (b) brands.set(b, (brands.get(b) || 0) + 1); }
    starts.push(day(cell(y, startCol))); ends.push(day(cell(y, endCol)));
    raw.push({ i: id, m: model, d: clean(cell(y, descCol)?.v, 160), c: money.map((h) => {
      const c = cell(y, h);
      if (c && c.f && c.v == null) unsaved = true; // a formula nobody has opened in Excel yet has no answer in it
      return !c || c.t === "e" || c.t === "b" || isDate(c) ? null : amount(c.v);
    }) });
  }
  if (raw.length > MOST_ROWS) throw say(`That file has more than ${count(MOST_ROWS, "row")}.`);
  if (!raw.length) throw say(noId ? "No row has a NetSuite ID." : "That file has no items in it.");
  if (unsaved) throw say("Some prices are formulas with no answer yet. Open the file in Excel, save it, and add it again.");
  if (twin.length) throw say(`Listed twice: ${some([...new Set(twin)])}. Each item needs one row.`);
  const others = [...brands.keys()].filter((b) => brandFold(b) !== brandFold(brand));
  if (others.length) throw say(others.length === brands.size ? `That file is for ${some(others)}, not ${brand}.` : `That file also has ${some(others)} in it. One brand per file.`);
  // A price column is one with an amount in it. Percents written as fractions (0.25) are not prices.
  const keep = money.map((h, k) => ({ h, k, amounts: raw.map((r) => r.c[k]).filter((v) => v != null) })).filter((x) => x.amounts.length && x.amounts.some((v) => v > 1));
  if (!keep.length) throw say("That file has no prices in it.");
  return {
    heads: keep.map((x) => x.h.head),
    rows: raw.map((r) => ({ ...r, c: keep.map((x) => r.c[x.k]) })),
    starts: shared(starts), ends: shared(ends), noId
  };
}

let ready = null;
async function db() {
  const pool = await getPostgresPool();
  if (!pool) throw new Error("DATABASE_URL is not configured.");
  if (!ready) {
    ready = pool.query(`CREATE TABLE IF NOT EXISTS brand_pricing_files (
      brand_key TEXT PRIMARY KEY,
      brand TEXT NOT NULL,
      file_name TEXT NOT NULL DEFAULT '',
      starts TEXT NOT NULL DEFAULT '',
      ends TEXT NOT NULL DEFAULT '',
      heads JSONB NOT NULL DEFAULT '[]'::jsonb,
      items INTEGER NOT NULL DEFAULT 0,
      item_rows JSONB NOT NULL DEFAULT '[]'::jsonb,
      added_by TEXT NOT NULL DEFAULT '',
      added_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`)
      .catch((err) => { ready = null; throw err; });
  }
  await ready;
  return pool;
}
const info = (r) => ({ brand: r.brand, name: r.file_name, starts: r.starts, ends: r.ends, heads: Array.isArray(r.heads) ? r.heads : [], items: Number(r.items) || 0, by: r.added_by || "", at: r.added_at ? new Date(r.added_at).toISOString() : "" });

// Every brand's file: its name, headings and count. Never its rows.
export async function listBrandFiles() {
  const pool = await db();
  return (await pool.query(`SELECT brand, file_name, starts, ends, heads, items, added_by, added_at FROM brand_pricing_files ORDER BY LOWER(brand)`)).rows.map(info);
}
export async function brandFile(brand, { rows = false } = {}) {
  const pool = await db();
  const r = (await pool.query(`SELECT brand, file_name, starts, ends, heads, items, added_by, added_at${rows ? ", item_rows" : ""} FROM brand_pricing_files WHERE brand_key = $1`, [brandPricingKey(clean(brand, 80))])).rows[0];
  return r ? { ...info(r), ...(rows ? { rows: Array.isArray(r.item_rows) ? r.item_rows : [] } : {}) } : null;
}
// The brand's file, in place of the one it had. brand: as NetSuite spells it.
export async function saveBrandFile({ brand, fileName, buffer, by = "" }) {
  const file = readBrandFile(buffer, { brand });
  const pool = await db();
  const had = await brandFile(brand);
  await pool.query(`INSERT INTO brand_pricing_files (brand_key, brand, file_name, starts, ends, heads, items, item_rows, added_by, added_at) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8::jsonb, $9, NOW())
    ON CONFLICT (brand_key) DO UPDATE SET brand = EXCLUDED.brand, file_name = EXCLUDED.file_name, starts = EXCLUDED.starts, ends = EXCLUDED.ends, heads = EXCLUDED.heads, items = EXCLUDED.items, item_rows = EXCLUDED.item_rows, added_by = EXCLUDED.added_by, added_at = NOW()`,
  [brandPricingKey(brand), brand, clean(fileName, 160) || "Price file", file.starts, file.ends, JSON.stringify(file.heads), file.rows.length, JSON.stringify(file.rows), clean(by, 160)]);
  return { brand, name: clean(fileName, 160) || "Price file", items: file.rows.length, heads: file.heads, noId: file.noId, replaced: had?.name || "" };
}
export async function removeBrandFile(brand) {
  const pool = await db();
  const r = (await pool.query(`DELETE FROM brand_pricing_files WHERE brand_key = $1 RETURNING brand, file_name, items`, [brandPricingKey(clean(brand, 80))])).rows[0];
  return r ? { brand: r.brand, name: r.file_name, items: Number(r.items) || 0 } : null;
}

// ---- the prices ----
const cents = (v) => Math.round(Number((v * 100).toFixed(4))) / 100;
// What a pick does to an amount, to the cent. Worked in whole numbers, the amount in ten-thousandths of a dollar and
// the percent in hundredths, so the cent it lands on never depends on how a computer holds a fraction, and half a
// cent always goes up. (Until 12/27 it was worked in fractions and tidied afterwards, which could land a cent high
// about once in twenty thousand.) null when the percent leaves nothing to divide by.
const worked = (v, p) => {
  const n = BigInt(Math.round(v * 10000)), q = BigInt(Math.round((Number(p.pct) || 0) * 100)), whole = 10000n;
  const [top, under] = p.how === "off" ? [n * (whole - q), whole] : p.how === "over" ? [n * (whole + q), whole] : p.how === "margin" ? [n * whole, whole - q] : [n, 1n];
  return under > 0n && top >= 0n ? Number((2n * top + 100n * under) / (200n * under)) / 100 : null;
};
// Rounding is worked in whole cents, so that an amount exactly half way (664.50 to the dollar, 664.00 to a 9) always
// goes up and never depends on how a computer holds a fraction.
const rounded = (v, to) => {
  const c = Math.round(cents(v) * 100);
  const near = to === "1" ? Math.floor((c + 50) / 100) * 100 : to === "9" ? Math.floor((c - 400) / 1000) * 1000 + 900 : to === "99" ? Math.floor((c - 49) / 100) * 100 + 99 : c;
  return (near > 0 ? near : c) / 100; // a $3 part has no whole dollar ending in 9 near it: left as it is
};
const middle = (list) => { const s = [...list].sort((a, b) => a - b), k = s.length >> 1; return s.length ? (s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2) : null; };

// Does any rule lean on a level RetailDeck fills? Its prices are NetSuite's, so they have to be read first.
export const needsMarketPrices = (rule) => rule.levels.some((l) => [l.pick?.src, l.or?.src, l.floor].some((s) => { const b = srcLevel(s) && rule.levels.find((x) => x.id === srcLevel(s)); return !!b && !!brandPricingFeed(b.name); }));

// Every price the rules make from the file.
//   rule  a brand's rules (lib/brand-pricing.js)
//   file  brandFile(brand, { rows: true })
//   now   { "<item>": { "<level>": price } }, what NetSuite has today, or null when it was not read
//   rows  true: every item comes back too, with its own column values (f, in the order of heads) beside its prices
// columns: each of the file's columns, how many items have an amount in it, and its lowest and highest.
// Per level: how many are priced and how many have no price, how many come out under cost, how many the minimum held
// up, the margins, and how they stand against NetSuite. An amount is worked to the cent at each step a person can
// see: the cost, then the level, then a level that follows it.
export function workPrices({ rule, file, now = null, rows = false }) {
  const where = new Map(file.heads.map((h, k) => [headKey(h), k]));
  const levels = rule.levels.filter((l) => l.use === "set" || l.cost), byLevel = new Map(rule.levels.map((l) => [l.id, l]));
  const sums = new Map(levels.map((l) => [l.id, { id: l.id, name: l.name, priced: 0, blank: 0, under: 0, held: 0, fell: 0, margins: [], up: 0, down: 0, same: 0, fresh: 0, eg: null }]));
  const cost = { known: 0, blank: 0, eg: null }, out = [];

  for (const row of file.rows) {
    const cell = (src) => { const k = where.get(headKey(srcHead(src))); return k == null ? null : row.c[k] ?? null; };
    const column = (p) => { const v = p ? cell(p.src) : null; return v == null ? null : worked(v, p); };
    // Our cost: the column, or the second one when it is blank; a lower quote takes its place; an allowance comes off last.
    let ours = column(rule.cost.pick) ?? column(rule.cost.or);
    const quote = rule.cost.low ? cell(rule.cost.low) : null;
    if (quote != null && (ours == null || quote < ours)) ours = cents(quote);
    const less = rule.cost.less ? cell(rule.cost.less) : null;
    if (ours != null && less != null) ours = less < ours ? cents(ours - less) : null;
    if (rule.cost.pick) { if (ours == null) cost.blank += 1; else { cost.known += 1; cost.eg ||= { model: row.m, price: ours }; } }

    const costAt = (l) => column(l?.cost) ?? ours; // a level's own cost, or the brand's where its column is blank
    const made = new Map(), busy = new Set();
    const start = (src, l) => (src === "cost" ? costAt(l) : srcLevel(src) ? priceAt(srcLevel(src)) : cell(src));
    const work = (p, l) => { const v = p ? start(p.src, l) : null; return v == null ? null : worked(v, p); };
    function priceAt(id) {
      const l = byLevel.get(id);
      if (!l || busy.has(id)) return null;
      if (made.has(id)) return made.get(id).price;
      if (brandPricingFeed(l.name)) return now?.[row.i]?.[id] ?? null;
      if (l.use !== "set") return null;
      busy.add(id);
      const first = work(l.pick, l), v = first ?? work(l.or, l);
      let price = v == null ? null : rounded(v, l.round), held = false;
      const least = l.floor && price != null ? start(l.floor, l) : null;
      if (least != null && price < cents(least)) { price = cents(least); held = true; } // never under the minimum, even after rounding
      busy.delete(id);
      made.set(id, { price: price > 0 ? price : null, held, fell: first == null && v != null, from: first });
      return made.get(id).price;
    }

    const cells = {};
    for (const l of levels) {
      const s = sums.get(l.id), c = costAt(l), was = now?.[row.i]?.[l.id] ?? null;
      if (l.use !== "set") { cells[l.id] = { p: null, c }; continue; }
      const p = priceAt(l.id), m = made.get(l.id) || {};
      if (p == null) s.blank += 1;
      else {
        s.priced += 1;
        if (m.held) s.held += 1;
        if (m.fell) s.fell += 1;
        if (c != null) { s.margins.push((p - c) / p); if (p < c) s.under += 1; }
        if (now) { if (was == null) s.fresh += 1; else if (cents(was) === p) s.same += 1; else if (p > was) s.up += 1; else s.down += 1; }
        if (!s.eg && !m.fell) s.eg = { model: row.m, from: cents(start(l.pick.src, l)), price: p, held: !!m.held };
      }
      cells[l.id] = { p, ...(l.cost ? { c } : {}), ...(m.held ? { h: 1 } : {}), ...(was != null ? { w: cents(was) } : {}) };
    }
    if (rows) out.push({ i: row.i, m: row.m, d: row.d, f: row.c, c: ours, l: cells });
  }
  const columns = file.heads.map((head, k) => { const v = file.rows.map((r) => r.c[k]).filter((x) => x != null); return { head, n: v.length, low: v.length ? Math.min(...v) : null, high: v.length ? Math.max(...v) : null }; });
  return {
    items: file.rows.length,
    heads: file.heads,
    columns,
    cost,
    levels: levels.map((l) => { const { margins, ...s } = sums.get(l.id); return { ...s, set: l.use === "set", ownCost: !!l.cost, margin: margins.length ? { low: Math.min(...margins), mid: middle(margins), high: Math.max(...margins) } : null }; }),
    ...(rows ? { rows: out } : {})
  };
}
