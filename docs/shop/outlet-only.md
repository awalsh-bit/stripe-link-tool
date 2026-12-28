# The shop is Outlet Deals only

*Andrew, 12/27/2026: "We can move the Shop to Outlet Deals only. The main website is live and should be the place where customers check out with new in box product going forward"*

Asked three things before the public shop was changed, he answered:

- The front page: **"A rewritten landing page"**.
- The shop's product pages for new models, which Google Shopping lists: **"Keep them for the PDP pages to be exposed when we have open versions of these products"**.
- When: **"When I push"**, with a setting in Render to go back.

## What it means

**The Outlet** is what he defined on 12/3: open-box units, floor models, and closeouts, which are new sealed units sold at their own price (`isOutletItem` in `lib/shop-seo.js`).

| Place on shop.wilsonappliance.com | Now |
| --- | --- |
| The shop page (`shop.html`), every department, category, brand and search | Outlet units only. A line above the grid says what the Outlet is and that new appliances are at wilsonappliance.com. The Outlet button in the department row is gone: the whole shop is the Outlet. |
| The landing page (`/`) | A page of its own, `shop-outlet-home.html`: "From our showroom floor, ready for yours." It counts the Outlet's units, opens the Outlet by department, draws up to four Outlet units as the shop's tiles, and sends a shopper who wants a new appliance to wilsonappliance.com (a button, the first of the five journeys, and the foot of the page). |
| The header | The tag beside the logo and the link in the top row read **Outlet Deals**, his name for it. |
| A product page (`/p/<model>`) | Shown while the model has an Outlet unit, with that unit's price and label (Open box, Floor model, Closeout). Its Add to cart asks the cart for that unit. With no Outlet unit, the address sends the shopper to `https://www.wilsonappliance.com/`. Agility does not know a model's own address on the website, so it is the home page. |
| Titles and descriptions for search engines | Every address says Open Box & Closeout and "Wilson AC & Appliance Outlet". A department or brand with nothing in the Outlet is told it is the shop's own page, as an empty one always was. |
| The sitemap | Addresses with something in the Outlet, and the product pages whose model has an Outlet unit. |
| Google's Merchant Center feed | Follows the product pages: only a model with an Outlet unit, and as before never an open-box unit, so in practice the closeouts. |
| The promo band's "Excludes ..." | Names a brand only while it has something in the Outlet. |

## What did not change

**New-in-box product is still sold through Agility.** The website's stock lookup, its lists, the brand rules, its cart links (`addUrl`, `shop.html?add=MODEL`), its handoffs and the checkout are exactly as they were (`website-integration.md`). So that a cart the website builds still fills, a new unit is still in the catalog the shop page is sent, marked `notListed`: the page keeps it for carts and never draws it. The website's list of models in stock (`inStockModels`) is still every sealed model.

The office side is unchanged: Online Shop Orders, the Store Catalog, Website Brand Rules. A brand's step on the grid still decides what the website may show and sell.

## Going back

`SHOP_OUTLET_ONLY=off` in Render's settings puts the whole shop back on the next start: the old landing page (`shop-home.html`, which was not touched), every unit on the grid, the old titles, every product page. Checked: with it off, the shop page, the grid, the landing page and a product page are what they were, tile for tile and to the letter.

## Choices made, any of which Andrew may want different

- **The words on the landing page are new** and are his to change: the headline "From our showroom floor, ready for yours.", "In the Outlet today", "A few of today's pieces.", "Each is a single unit, sold as marked." No word about price.
- **A product page with no Outlet unit goes to the main website's home page**, because that is where the new model is sold. The other choice was the Outlet list.
- **The four tiles on the landing page** are the Outlet models that have sold the most as models, each drawn from its lowest-priced unit whose price may be shown. A unit whose price may not be advertised is counted and not drawn.
- **Department tiles count units**, since an Outlet unit is one of a kind ("2 in the Outlet").
- **A plain cart link still takes a new unit before an open-box one**, because that is what the website's buttons expect. Only the Outlet product page's own link (`&outlet=1`) asks for the Outlet unit.
- The header's top-row link is named by each page (`shopLabel` in `site-header.js`). **wilsonappliance.com has its own copy of that header**, where the link still reads Express Shop: that is Gavin's to rename.

## Tested 12/27

Locally, with a made-up catalog of sixteen units. Nothing reached the real shop.

- **49 checks on the libraries:** what is listed and what is not; the setting; the landing numbers and tiles (lowest-priced unit, most sold first, nothing drawn without a picture or a price that may be shown, nothing drawn while paused); every kind of address in both modes, the old mode word for word as before; the sitemap; the product page (the Outlet link, the header, nothing else different; identical to the old page with the setting off); the feed.
- **60 checks in a browser** at 1280, 768, 390 and 320 wide: the grid holds the Outlet units and no new one, each labelled; departments, a brand, a search; a cart link for a new model still fills the cart; the Outlet link takes the Outlet unit; a product page with and without an Outlet unit; the landing page's words, count, department tiles and four tiles; nothing runs off the side; and with the setting off, the shop, the grid, the landing page and a product page as they were.
- **Not tested:** the real `server.js` start. The shop page's catalog and the landing page's numbers come from routes in `server.js`; in the browser test those two were stand-ins with the same fields, fed by the real `lib/shop-outlet.js`. The real shop with real stock. The checkout, which was not changed.

## Where the code is

- `lib/shop-outlet.js`: `shopOutletOnly`, `shopListed`, `shopListedItems`, `outletHomeNumbers`, `MAIN_WEBSITE_URL`.
- `server.js`: `shopPageUnit` and `/p/:model`; the sitemap; `/shop.html`; `sendShopLanding`; `buildShopHomeStats` and `/api/shop/home-stats` (numbers kept from the other mode are not served); `/api/shop/catalog` (`notListed`, `outletOnly`, `mainSite`); the promo band's excluded brands.
- `lib/shop-seo.js`: `shopViewMeta` and `renderShopHtml` take `outletOnly`. `lib/shop-product-page.js`: `live.outletOnly`. `site-header.js`: `shopLabel`, `tagTitle`.
- `shop.html`: `gridItems`, `addFromLink`, the line above the grid. `shop-outlet-home.html`: the landing page.
