// Brand Sales: the Brand and Supplier boxes are NetSuite's lists.
//
// Andrew 12/31/2026, 1:26 PM, with a picture of the Brand Sales filters: "can you change the brand and supplier drop
// downs to pull from Netsuite lists?"
//
// Until now both boxes were built from what had been sold: every brand name the ePASS brand codes resolve to, and
// the supplier each of those brands is grouped under. Now:
//
//   Brand     NetSuite's Brand list (the list behind an item's Brand), in NetSuite's spelling, A to Z. Agility
//             already keeps that list for the service form (lib/service-brands.js) and reads it again at most every
//             half hour; this asks for the same copy. When NetSuite cannot be asked, that library uses the brands
//             NetSuite's items carry, and so does this.
//   Supplier  The suppliers NetSuite's items name as their primary supplier, as NetSuite writes them
//             ("0024 GE Appliances"). These are the same two tables the report already takes a brand's supplier
//             from (lib/brand-names.js, loadNetsuiteBrandSuppliers), so every supplier NetSuite gives a brand is
//             in the box.
//
// Nothing that has been sold drops out of reach. A brand on the report that NetSuite's list does not have, and a
// supplier a brand is grouped under that NetSuite's items do not name (Agility's own default table, or "Other / not
// mapped"), are listed after NetSuite's, under their own heading in the box.
//
// The report's rows are not changed by this. Choosing a brand filters the rows whose name is that brand however it
// is spelled (sameBrand): "JennAir" finds a row named "Jenn-Air".
import { getPostgresPool } from "./data-postgres.js";
import { listServiceBrands, refreshServiceBrands } from "./service-brands.js";

const text = (v) => String(v == null ? "" : v).trim();
const byName = (a, b) => a.localeCompare(b, "en", { sensitivity: "base", numeric: true });
// A brand name with its case, accents, spaces and punctuation taken out: "Café" and "CAFE", "Sub-Zero" and "SubZero".
export const brandNameKey = (v) => text(v).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
export const sameBrand = (a, b) => { const k = brandNameKey(a); return Boolean(k) && k === brandNameKey(b); };
const oneOfEach = (names, keyOf) => { const seen = new Set(), out = []; for (const n of names.map(text)) { const k = keyOf(n); if (!k || seen.has(k)) continue; seen.add(k); out.push(n); } return out; };
const supplierKey = (v) => text(v).toLowerCase().replace(/\s+/g, " ");

// The two boxes, worked out from the lists. No database, nothing read here.
//   netsuiteBrands, netsuiteSuppliers  NetSuite's names
//   soldBrands                         every brand name the report can show
//   supplierOf(brand)                  the supplier the report groups a brand under ("" for none)
//   other                              the report's name for "no supplier"
export function planBrandSalesLists({ netsuiteBrands = [], netsuiteSuppliers = [], soldBrands = [], supplierOf = () => "", other = "" } = {}) {
  const brands = oneOfEach(netsuiteBrands, brandNameKey).sort(byName), brandKeys = new Set(brands.map(brandNameKey));
  const sold = oneOfEach(soldBrands, brandNameKey);
  const brandsOther = sold.filter((b) => !brandKeys.has(brandNameKey(b))).sort(byName);
  const suppliers = oneOfEach(netsuiteSuppliers, supplierKey).sort(byName), supplierKeys = new Set(suppliers.map(supplierKey));
  const used = oneOfEach(sold.map((b) => text(supplierOf(b)) || other), supplierKey);
  const suppliersOther = used.filter((s) => s !== other && !supplierKeys.has(supplierKey(s))).sort(byName);
  if (other && used.includes(other)) suppliersOther.push(other);
  return { brands, brandsOther, suppliers, suppliersOther };
}

async function rowsOf(pool, sql) { try { return (await pool.query(sql)).rows; } catch { return []; } }   // a table that is not there yet is no rows
// NetSuite's Brand list as Agility keeps it for the service form: { names, from }. from is "list" when it is the
// Brand list itself, and "items" when NetSuite could not be asked and the brands on its items stood in (that
// library's own fallback). Read again at most every half hour; waited for only when nothing is kept yet.
export async function netsuiteBrandList() {
  refreshServiceBrands().catch(() => {});
  let kept = await listServiceBrands();
  if (!kept.rows.length) {
    await refreshServiceBrands({ force: true }).catch(() => null);
    kept = await listServiceBrands({ fresh: true });
  }
  return { names: kept.rows.map((r) => r.brand).filter(Boolean), from: kept.rows.length ? kept.from : "" };
}
// The suppliers NetSuite's items name. The same two places a brand's supplier is taken from.
export async function netsuiteSupplierList(pool) {
  if (!pool) return [];
  return [...(await rowsOf(pool, `SELECT DISTINCT primary_supplier AS s FROM netsuite_items WHERE primary_supplier <> ''`)),
    ...(await rowsOf(pool, `SELECT DISTINCT vendor AS s FROM model_brand_map WHERE vendor <> ''`))].map((r) => text(r.s)).filter(Boolean);
}
// What /api/brand-sales/options sends for the two boxes. Never throws: with nothing from NetSuite, every sold brand
// and supplier is listed under the second heading, so the report can still be filtered.
export async function brandSalesLists({ soldBrands = [], supplierOf = () => "", other = "" } = {}) {
  let netsuiteBrands = [], netsuiteSuppliers = [], from = "";
  try {
    const pool = await getPostgresPool();
    const b = await netsuiteBrandList();
    netsuiteBrands = b.names; from = b.from;
    netsuiteSuppliers = await netsuiteSupplierList(pool);
  } catch (err) { console.error("Brand Sales: NetSuite's lists could not be read:", err?.message || err); }
  return { ...planBrandSalesLists({ netsuiteBrands, netsuiteSuppliers, soldBrands, supplierOf, other }), brandsFrom: from };
}
