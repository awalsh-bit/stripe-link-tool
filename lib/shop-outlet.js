// The shop is Outlet Deals only (Andrew 12/27/2026: "We can move the Shop to Outlet Deals only. The main website
// is live and should be the place where customers check out with new in box product going forward").
//
// What that means, in one place:
//   - The shop's own pages (the landing page, shop.html, its department and brand addresses, the sitemap) list
//     Outlet units only: open-box units, floor models, and closeouts, which are sealed units sold at their own
//     price (his definition of the Outlet, 12/3; isOutletItem in lib/shop-seo.js).
//   - A product page is shown while its model has an Outlet unit ("Keep them for the PDP pages to be exposed when
//     we have open versions of these products"). Without one it sends the shopper to the main website.
//   - New-in-box product is still SOLD through Agility: the website's stock lookup, its cart links and handoffs
//     and the checkout are as they were. A new unit stays in the catalog the shop page is sent, marked notListed,
//     so a cart built by the website still fills.
// SHOP_OUTLET_ONLY=off in Render's settings puts the whole shop back. See docs/shop/outlet-only.md.
import { isOutletItem } from "./shop-seo.js";

export const MAIN_WEBSITE_URL = "https://www.wilsonappliance.com/";
export const shopOutletOnly = () => !/^(off|0|false|no)$/i.test(String(process.env.SHOP_OUTLET_ONLY || "").trim());

// Is this unit shown on the shop's own pages? An accessory sold only from a cart prompt (gridHidden) never is.
export const shopListed = (item, outletOnly = shopOutletOnly()) => Boolean(item) && !item.gridHidden && (!outletOnly || isOutletItem(item));
// A catalog's items as the shop's pages list them. null (the catalog is not ready) stays null.
export const shopListedItems = (items, outletOnly = shopOutletOnly()) => (Array.isArray(items) ? items.filter((i) => shopListed(i, outletOnly)) : items);

// The landing page's numbers when the shop is the Outlet: how many units and models, how many units in each
// category, and up to four models to draw as tiles, each from its lowest-priced unit whose price may be shown.
// `rank.byModel` is units sold by model key; `key` is the server's way of keying a model.
const modelKey = (m) => String(m || "").toUpperCase().replace(/[^0-9A-Z]/g, "");
export function outletHomeNumbers(items, rank = {}, { paused = false, key = modelKey } = {}) {
  const models = new Map(), byCategory = {}; let units = 0;
  for (const i of items || []) {
    if (!shopListed(i, true)) continue;
    const k = key(i.model); if (!k) continue;
    units += 1; byCategory[i.category] = (byCategory[i.category] || 0) + 1;
    const m = models.get(k) || { model: i.model, brand: i.brand, description: i.description, category: i.category, image: i.image || "", units: 0, price: null, prices: new Set(), unit: null, onDisplay: false, sold: rank?.byModel?.[k] || 0 };
    m.units += 1;
    if (i.onDisplay) m.onDisplay = true;
    if (!m.image && i.image) m.image = i.image;
    if (i.mapPublic && !paused && Number.isFinite(i.price)) {
      m.prices.add(i.price);
      if (m.price == null || i.price < m.price) { m.price = i.price; m.unit = i; } // the tile is drawn from the unit at the price it shows
    }
    models.set(k, m);
  }
  const top = [...models.values()].filter((m) => (m.unit?.image || m.image) && m.price != null)
    .sort((a, b) => b.sold - a.sold || b.price - a.price || String(a.model).localeCompare(String(b.model))).slice(0, 4);
  return { models: models.size, units, byCategory, top };
}
