# Brands on the website: the grid

> **Since 12/27/2026 the shop is Outlet Deals only** ([outlet-only.md](outlet-only.md)): its own pages list open-box units, floor models and closeouts, and new-in-box product is sold through wilsonappliance.com. The grid still decides what the website may show and sell for each brand. On the shop's own pages, a brand on the third or fourth step now shows its Outlet units only.

*Added 12/9. Andrew: "We need a multi-step don't show these on the website grid by brand." The steps and the checkbox are his: "Show nothing", "Show only open box", "Show any price in cart; MAP on landing", "Show any price on landing", and "a checkbox for brand is excluded from promo codes". The reason: "Gaggenau and SZWC are approved for clearly labeled open box sales online."*

**Sales → Website Brand Rules** (`website-brand-rules.html`). The grid was a section of Online Shop Orders, *Brands on the website*, until 12/21: see *Moved to its own page* at the end. It took the place of *Brands not sold online*, which could only say yes or no. Anyone who can open Online Shop Orders can open it and change it.

## The four steps

Each brand is on one step.

| Step | New, sealed units | Open-box units | The price |
| --- | --- | --- | --- |
| **Show nothing** | Not on the website. Quoted in person. | Not on the website | None anywhere |
| **Show only open box** | Not on the website. Quoted in person. | On the shop and in the Outlet, labelled **Open Box** | The open-box unit's own price, on the card |
| **Any price in cart, MAP on landing** | On the website | On the website | The usual rules: the card shows our price when the manufacturer lets us advertise it, else the MAP or **Price in cart**; the real price is in the cart. See [pricing-visibility.md](pricing-visibility.md). |
| **Any price on landing** | On the website | On the website | Our price is on the card, whatever the MAP |

- **Every brand starts on the third step.** That is how the shop already worked, so a brand nobody has touched behaves as it did.
- **"Open box" is a unit ePASS marks OPEN**, the one the shop labels Open Box. For a brand on *Show only open box*, floor models (DISPLAY) and sealed closeouts stay off the website.
- **Any price on landing does not change what we charge.** It only puts the number on the card. It is for a brand with no advertising rule to follow. A sealed closeout of such a brand is not on the Store Catalog's *closeouts to watch* list.
- **A step that shows more asks first.** Moving a brand to the right ("Show more of Sub-Zero on the website?") shows what it is on now and what it would be. Moving left saves at once.
- A change is live on the shop's next page load.

## Where the four brands start

Sub-Zero, Wolf, Cove and Gaggenau were carried over to **Show only open box** the first time the server started with the grid (Andrew, 12/9). **Wolf Gourmet was not named and stays on Show nothing.** None of them is excluded from promo codes until its box is ticked.

The carry-over runs once. After that the grid is the only thing that decides.

## Excluded from promo codes

The box is separate from the step. For a brand that has it ticked:

- **A code takes nothing off that brand's appliances, or off their installation.** The rest of the cart gets the code as usual.
- **They don't count toward a code's minimum.** A $1,400 dishwasher and a $400 excluded microwave is a $1,400 cart to "$100 off $1,500 or more".
- **A delivery code needs another appliance in the cart.** A cart of excluded brands alone gets no free delivery from a code.
- **A code that does nothing because of the brand says so:** "That code doesn't apply to GE." With two brands: "GE or Sharp."
- **When a code works on part of the cart, the brand is named beside it:** "excludes GE", in the shop's cart and on the checkout.
- **The promo band on the landing page ends "Excludes GE."** while a ticked brand has something on the shop. See [promo-codes-on-the-shop.md](promo-codes-on-the-shop.md).
- **For the office,** the discount on the order card is split only over the lines the code applied to.

A cart with no excluded brand is priced exactly as before.

## Using the grid

**Since 12/21 the grid is the first two columns of the one table on Website Brand Rules**, *What it shows* and *Excluded from promo codes*, with the brand sheet's columns beside them: see [brand-sheet.md](brand-sheet.md). The steps, the rules and the requests are the same. What follows describes the grid as it was until then, where it differs: the steps are a list on each row now, not four columns; a brand is added with **Add a brand**; and a typed brand is taken off in its Edit box.

- **Find a brand** filters as you type. **Only brands with a setting** lists the brands that are off the third step or have the box ticked.
- The line beside the title counts them: "1 show nothing · 4 open box only".
- The grid lists every brand the shop has a name for (`data/shop-brand-names.json`). **Brand not listed** adds a name by hand on the third step; pick its step after. A name added by hand has a ✕ to take it off. A brand on the list has none: put it back on the third step.
- On a phone the column headings shorten to Nothing, Open box, MAP on landing, Any price, No promo.

## What follows the grid

| Place | A brand on Show nothing | A brand on Show only open box |
| --- | --- | --- |
| Express shop, Outlet, landing page | Nothing | Its Open Box units, with the Open Box badge |
| Search-engine pages and sitemap | No page | Its own page is titled "Open Box Sub-Zero …". It is named in the Outlet's description, and not among the brands "in stock" on a department or category page. |
| Standalone checkout | A line of it is priced by a consultant | The same for a new unit. An open-box line (`outlet: true`) is sold. |
| Website stock lookup | `inquireOnly: true`, `outlet: null` | `inquireOnly: true` for the new unit, and `outlet` carries the open-box unit and its price. See [website-integration.md](website-integration.md). |
| Inventory feed for outside sites | Left out | Left out, open-box units too |
| Store Catalog, units that need a price | Tagged **not sold online** | Closeouts are tagged **not sold online**; open-box units are not |

**The main website (wilsonappliance.com) is a separate site.** Its instructions said: no buy button for anything `inquireOnly`. To sell these open-box units there too, its developer has to offer the `outlet` unit on a model that is `inquireOnly`. Until then they sell on the Express shop only.

## Names

A brand goes by its shop name, an older name and its ePASS code (Sub-Zero, SUBZERO, SZ). A row saved on the grid is saved under all of them, so a rename can't let a brand through.

- A row under one of the brand's own names decides. If two rows disagree, the stricter step wins, and the brand is excluded from promo codes if either says so.
- With no row of its own, a held-back row of four letters or more that the name starts with still covers it (WOLF covers a longer name nobody has set). A pricing step never spreads this way.
- Otherwise: the third step, promo codes allowed.

## Checked before delivery

The real `server.js` was run on a local test database with made-up Sub-Zero, Wolf, Cove, Gaggenau and Wolf Gourmet units, made-up promo codes and a stand-in for Stripe. Nothing was sent anywhere.

- **Each step, on the shop, the Outlet, the stock lookup, the flags list, the checkout and a filed order:** what shows, what is priced, what is sold. An open-box Sub-Zero unit could be bought; a sealed one, a floor model and a Gaggenau closeout could not be seen.
- **The carry-over:** the four brands moved once; a second start changed nothing; a step changed by hand was not put back; Wolf Gourmet stayed on Show nothing.
- **Promo codes:** all six kinds against carts with and without an excluded brand: the amount, the minimum, the tax, the refusal wording, the note, and the split kept on the order. The shop's cart arithmetic matched the server's to the cent.
- **Untouched brands:** the same test shop on the code before this change and after it gave the same promo answers, checkout views, catalog entries, looked-up models and page titles.
- **The grid in a browser,** desktop and phone, as an executive and as an office user: find, the setting filter, each step, the question before showing more, the promo box, adding and removing a name. Every change was in the audit log with what it was before.
- **The suites from earlier changes** (card step, checkout, promo offers, search-engine pages) were run again on the final files.

Not tested from here: the real ePASS data, and the main website.

## For developers

- **Table:** `shop_blocked_brands` keeps its name; new columns `step` (`none`, `open_box`, `map`, `any`), `no_promo`, `updated_by`, `updated_at`. `shop_blocked_brands_meta.steps_at` marks that the carry-over has run.
- **`lib/shop-postgres.js`:** `SHOP_BRAND_STEPS`, `SHOP_BRAND_STEP_DEFAULT` (`map`), `listShopBlockedBrands()` (now with `step`, `noPromo`), `startShopBrandSteps(keys, step)` (once), `setShopBrandRule({ entry, alsoKeys, step, noPromo, by })`.
- **`server.js`:**
  - `shopBrandRules()` returns the rule for a brand from every name it goes by. `shopBrandBlocker()` is true for `none` and `open_box` (new product held back), which is what "blocked" and `inquireOnly` have always meant. `shopUnitMayShow(step, serialType)` lets an OPEN unit through for `open_box`.
  - `shopStockItems()` and the clearance loop in `computeShopCatalogFresh()` apply the step. Items carry `anyPrice` (step `any`, which sets `mapPublic`), `noPromo`, and `openBoxOnly` for the search-engine pages.
  - `shopPromoScope()`, `shopPromoBase()`, `shopPromoRecordParts()` hold the promo exclusion; `priceShopCart()` and `resolveShopPromo()` use them. `promo.excludes` is sent only when leaving a brand out changed the discount. `GET /api/shop/offers` adds `excludes`.
  - Routes: `GET` and `POST /api/shop/brand-grid` (`{ brand, step, noPromo }`, or `{ brand, add: true }`), `DELETE /api/shop/brand-grid/:entry` (hand-typed names only). `/api/shop/blocked-brands` is gone. Audit: `shop_brand_rule_set` (with `was`), `shop_brand_rule_removed`.
  - Rows are read into memory at start, on every change and every 5 minutes; a change drops the cached catalog and offers.
- **`lib/shop-seo.js`:** `resolveShopView()` returns `openBox` for a brand page made only of open-box-only units and leaves such brands out of `brands` outside the Outlet; `shopViewMeta()` words the title and description.
- **`shop.html`** `cartTotals()` mirrors the server's promo amounts (`promoItemsTotal`, `promoDelivery`, `promoInstallTotal`). **`checkout.html`** and **`shop-offers.js`** show `excludes`. **`website-brand-rules.html`** holds the grid's two columns (`saveShows`); until 12/21 it was `shop-orders.html` (`drawBrands`, `saveBrand`).

## Moved to its own page (12/21)

Andrew, 12/21, with two workbooks of Trey's: "move the brand page from the online shop orders integrated to a dedicated page for website brand rules only". Earlier that day: "We are going to enhance the brand rules functionality, that's about to hit you as an Excel book that Trey made".

- **The grid is now Website Brand Rules**, in the Sales menu under Services, Connectors & Accessories. Its table, its styles and its script were moved as they were. On its own page the grid opens with the page and uses the height of the window.
- **Online Shop Orders** has a short card where the grid was, *Brands on the website*, with a button that opens the new page.
- **Who can use it did not change.** The page rides the Online Shop Orders grant, the way Services, Connectors & Accessories does (`PAGE_IMPLIED_BY`). It can also be granted by itself in User Admin, to someone who should set brand rules and not see web orders.
- **The rules did not change**, and neither did anything that follows them: the shop, the checkout, the website's lookup, the inventory feed.

**Trey's brand workbook became the brand sheet the same evening**, and the grid and the sheet became one table: see [brand-sheet.md](brand-sheet.md). Its pricing switches are not wired to the website yet, so the grid is still what decides what a brand shows. The second workbook, the image permissions checklist, is not in Agility: its permission column was blank for every photo and logo.

### Tested

Against a made-up grid, in a browser (53 checks): the new page beside the grid as it was on Online Shop Orders, the same 35 rows on the same steps with the same boxes ticked and the same count line; a change that shows less saving at once and one that shows more asking first, each with the same request as before; the promo box; Find a brand; Only brands with a setting; Brand not listed; taking a typed brand off; a typed name with markup shown as text; Online Shop Orders with only the grid's words gone and the button in their place, and no new script error; the menu entry; someone without the page refused; all four colour schemes at desktop and phone width, with all five columns fitting on a phone and the headings staying put.

### Not tested

The full server, so the page's place in User Admin and the grant riding Online Shop Orders are read from the code (they copy Services, Connectors & Accessories line for line), not run. The real grid's data.

### Where the code is

- `website-brand-rules.html` (new).
- `shop-orders.html`: the grid's styles, card and script removed; the pointer card added.
- `internal-shell.js`: the menu entry.
- `server.js`: `/website-brand-rules.html` in `INTERNAL_PAGE_PATHS`, `PAGE_LABELS`, the Sales preset, the Sales category and `PAGE_IMPLIED_BY`; the three `/api/shop/brand-grid` routes accept either page.
