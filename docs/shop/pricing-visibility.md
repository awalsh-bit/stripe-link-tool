# When the shop shows a price on the card

*Added 11/10. Where the "Price in cart" reveal comes from and what lifts it.*

*12/28: for a brand switched on under Website on Brand Pricing Strategy, "our price" below is that brand's Online Price in place of ePASS's. The rules on this page are applied to it unchanged. See [website-prices.md](website-prices.md).*

The storefront shows a number on a product card only when the manufacturer's advertising rules allow it; otherwise the card says **Price in cart** and the price appears once the unit is in the cart (`/api/shop/cart-prices`). Nothing about what we charge changes — only whether the number is advertised.

## A price shows on the card when any of these is true

1. **At or above the floor** — the model has a MAP / UMRP floor (ePASS RETAIL or brand UMRP price level; else **L1, for a brand set to "Use L1 as MAP"** (below); else the published MAP feed plus the brand/category rules in `data/shop-map-policy.json`) and our price is at or above it. Below the floor the card shows the floor with the ⓘ "our price is even lower in the cart" note.
2. **End of line** — the model is no longer subject to MAP because it is discontinued. Three sources, any one is enough:
   - ePASS **Model Obsolete / Being Discontinued** — carried by the feed's on-hand view (`Model_Obsolete`, `Model_BeingDiscontinued`, joined by the pull script).
   - NetSuite **Is Inactive / Discontinued** — from the item catalog export uploaded on the Upload Center. The export has to include that column; the 11/8 export did not, so this source is dark until the saved search carries it.
   - **MAP exempt** ticked by hand on the Store Catalog page.
3. **Open box** — the unit's ePASS serial type is **OPEN** (Andrew 11/10): open-box units are sold outside MAP and show their price. **DISPLAY** units do not — floor models keep the in-cart reveal so the showroom isn't sold off a chip at a time. On the card a DISPLAY unit is labelled **Floor Model**, an OPEN unit **Open Box**, so a shopper can see why one is priced and the other isn't.

4. **Any price on landing** (12/9) — the brand is set to that step on **Website Brand Rules**. Every unit of the brand shows our price on the card, whatever the MAP, and its sealed closeouts are not on the watch list below. It is meant for a brand with no advertising rule to follow. The same grid can keep a brand off the website, or show only its open-box units: see [brand-grid.md](brand-grid.md).

## Use L1 as MAP, by brand (11/18)

Some brands carry only an **L1** price level in ePASS (Sharp, 11/18): no RETAIL, no brand MAP code, so the shop knew no floor and every card read **Price in cart**. The **Use L1 as MAP** box on the Express Assortment Catalog lists brands whose L1 counts as MAP:

- A model of a listed brand with **no RETAIL / brand MAP level** in ePASS takes its **L1** as the floor. Sold at L1 (the usual case: the shop sells at L1 when there is no RETAIL), the price shows on the card. An override or an outlet (Unique Sell Price) price below L1 shows L1 on the card with the ⓘ note, and the real price in the cart.
- A model with its own RETAIL / MAP level keeps that one. A model with no L1 either stays **Price in cart**.
- Clearance-list units of a listed brand follow the same rule (ePASS MAP level, else L1) instead of the MAP feed + `shop-map-policy.json` rule. Open-box units stay outside MAP as before.
- Matching is by the brand's shop name, its older name or its ePASS brand code, whole names only.
- Anyone who can edit the catalog can add or remove a brand; each change is audited (`shop_l1_map_brand_added` / `_removed`) and the shop follows on its next page load. Stored in `shop_l1_map_brands`.

To find candidates: the catalog's **price in cart** count (and the *Price in cart on the shop* filter) lists on-store models whose card hides the price, and the brand picker shows how many of each brand's models are in the cart for want of a MAP. Each row now says **price in cart** or **card shows MAP** under the price, and a model using L1 carries a **MAP = L1** tag.

## Closeouts, and the Outlet (12/3)

Andrew, 12/3: "I'd like the definition of outlet to include closeouts that are new in a box. We'll have to watch for the MAP / UMRP violations on the new in box stuff that's not discontinued."

**The Outlet** on the shop is now open-box units, floor models and **closeouts**: new, sealed units with their own Unique Sell Price in ePASS. Its heading is "Outlet — Open Box, Display & Closeouts", and in the Outlet a closeout's badge reads **Closeout · New in Box** (plain **Closeout** everywhere else). One rule, in two places that must agree: `isOutletItem` in `lib/shop-seo.js` and `isOutlet` in `shop.html`.

**A closeout is the same boxed product as the model's regular stock, so MAP applies to it the same way.** For a closeout whose model is not discontinued:

| The closeout's price is | The card shows |
| --- | --- |
| At or above the model's MAP / UMRP | The price |
| Under it | The MAP / UMRP, with the ⓘ note, and the real price in the cart |
| No MAP on file for the model | **Price in cart**, no number |

A closeout on a model that is discontinued (ePASS, NetSuite) or ticked **MAP exempt** shows its price, by rule 2 above.

**Which floor (changed 12/3).** A sealed closeout is held to the floor the model's own card is held to: ePASS's MAP level (RETAIL or the brand's UMRP level) when the model has one, whether that is above or below the published feed's; else L1 for a brand set to "Use L1 as MAP"; else the published MAP feed plus the brand/category rules. Before 12/3 a closeout looked at the feed only (L1 brands apart), so one priced between the feed's floor and ePASS's showed its price below ePASS's MAP. Open-box and floor-model units are unchanged.

**Closeouts to watch.** Store Catalog, Outlet units: the header counts them and the filter lists them. A unit is on the list when it is a sealed closeout, its model is not discontinued or exempt, and it is either priced under the floor (it says by how much, and where the floor came from) or has no MAP on file. It leaves the list when the model is discontinued or ticked MAP exempt, or its price is raised to the floor in ePASS. The CSV export carries the same columns.

**UMRP.** A floor is called UMRP when the ePASS price level's code ends in "UMRP", and MAP otherwise. A UMRP limits the selling price, not only the advertised one, so showing the real price only in the cart does not cure a closeout sold under it. The shop does not stop that sale; the watch list marks those units UMRP so they can be re-priced in ePASS.

*Tested 12/3 on made-up units, new code beside the code before it: each case in the table, the gap above, the website stock lookup and flag list, the checkout (what is charged did not change), and that no closeout price that may not be advertised, nor where a floor came from, is in anything sent to the shop page.*

## Checking the sources

The Store Catalog page header now counts, next to the feed snapshot time: **ePASS discontinued** (how many in-feed models carry the flag, or "feed lacks flags" when the last pull didn't deliver the Model columns), **NetSuite discontinued** (or "no column" when the last export had none) and **exempt by hand**. Per model, the MAP column shows a *discontinued* / *exempt* pill with the source in its tooltip.

## Code

`computeShopCatalogFresh()` in server.js: `mapExemptFor(model)` returns `"manual" | "netsuite" | "epass" | ""`; clearance units add `"open"` for an OPEN serial. `mapPublic` is what the catalog route uses to decide whether `price` goes out; a brand on *Any price on landing* sets it for every unit (`anyPrice`, 12/9). `mapExemptStats` rides on the catalog for the Store Catalog header (`/api/shop/stock-models` → `mapExempt`). L1 as MAP: `shopL1MapBrandMatcher()` over `listShopL1MapBrands()`, read on every catalog build; the in-stock floor is in `shopStockItems()` (`l1Floor`, `mapFrom`, `card` on each model row), the clearance floor in the clearance loop (`epassLevelsByKey`). Closeouts (12/3): in the clearance loop a sealed unit (`sealedCloseout`) takes `modelLevels.map` as its floor when the model has one; `mapFrom` (`epass` / `l1` / `feed`) and `mapCode` ride on the unit for the Store Catalog only. `/api/shop/stock-models` adds `mapFloor`, `mapFrom`, `mapCode` and `watch` (`below` with `under`, or `nofloor`) to each outlet row; the public catalog route builds its own fields and sends none of them. Routes: `GET/POST /api/shop/l1-map-brands`, `DELETE /api/shop/l1-map-brands/:brand`.
