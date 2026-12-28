# Express shop landing page (shop-home.html)

> **Since 12/27/2026 the shop is Outlet Deals only** ([outlet-only.md](outlet-only.md)): its own pages list open-box units, floor models and closeouts, and new-in-box product is sold through wilsonappliance.com. The Outlet's landing page is `shop-outlet-home.html`. What follows describes `shop-home.html` and the whole shop, which is what `SHOP_OUTLET_ONLY=off` brings back.

*Added 11/5. The front door of shop.wilsonappliance.com is now a fast, static landing page; the catalog itself is unchanged at /shop.html.*

## Why

The catalog page carries the whole assortment, so it is slow to first paint. The landing page is ~25 KB of HTML plus photos, loads instantly, and every tile on it is a single click into the right slice of the catalog — so a shopper who wants a dishwasher never waits for the full list or opens the menu.

## What's on it

| Section | Where it goes |
|---|---|
| Hero ("Shop Speed Queen" / "Shop all models", since 11/22; the summary line under the headline was removed the same day) | /shop.html?brand=Speed+Queen · /shop.html |
| Stat strip (live model count · "days, not weeks") | `/api/shop/home-stats` |
| Five one-click journeys: Outlet · Schedule service · Sub-Zero & Wolf · Visit the showroom · Call or text | /shop.html?outlet=1 · service host · service host /subzero · Google Maps · tel: |
| Shop by department (6 photo tiles with live model counts, website order: Cooking, Coffee, Refrigeration, Kitchen Cleanup, Laundry, Outdoor) | /shop.html?dept=Cooking … Outdoor |
| "What our neighbors take home" (top 4 sellers in stock, MAP-advertisable price only), drawn as the shop's own tiles (11/20) | the product page `/p/MODEL`, Details in place, Add to cart |
| Showroom (copy, address, photo mosaic) | /subzero and department sub-links |
| Delivery / Service / Builders pillars | /shop.html · service · tel: |

Hours are deliberately **not** stated (unconfirmed). Sub-Zero, Wolf, Cove and Gaggenau are never priced on the page; the footer says they are quoted in person.

## Deep links into shop.html

shop.html now reads the query string once, after the first catalog render:

| Parameter | Example | Effect |
|---|---|---|
| `dept` | `?dept=Cooking` | Department (same labels as the shop menu) |
| `dept` + `sub` | `?dept=Cooking&sub=Ranges` | One of that department's categories (website wording: Ranges, Cooktops, Wall Ovens, Built-in Refrigerators, Wine Storage, Dishwashers, Washers…) |
| `outlet` | `?outlet=1` | Open box & display |
| `brand` | `?brand=Speed+Queen` | Brand filter — the link the brand ads use (11/13). Spelling is forgiving: `speed-queen`, `SpeedQueen` and `speed queen` all match. A brand with nothing in stock today shows a short notice above the full assortment. Combines with `dept` (`?brand=Bosch&dept=Kitchen+Cleanup`); `utm_…` tags can be added and are ignored by the shop. |
| `q` | `?q=SHX78CM5N` | Search box prefilled |

These can be texted or put in ads: `shop.wilsonappliance.com/shop.html?dept=Laundry`. The URL is left in place so it stays shareable; the page scrolls to the results. The shop logo now links back to the landing page.

## Data

`GET /api/shop/home-stats` (public on the shop host, cached 2 minutes) **never builds anything while a visitor waits**: the numbers are computed after every catalog build (the warmer runs one every minute while the shop is in use, every 5 minutes idle), kept in memory and written to `shop_home_stats` in Postgres so a fresh deploy answers instantly with the last known numbers. The shop catalog itself is also served stale-while-revalidate up to 2 hours old rather than going cold at 10 minutes. It returns `{ models, units, byCategory, featured[4], paused, asOf }` (`asOf` = when ePASS last pushed the on-hand feed, not the clearance workbook's upload date) from the same `computeShopCatalog()` the shop uses. Featured = the four most-sold in-stock models that have a photo and a MAP-advertisable price; since 11/20 each also carries what a shop tile shows (see *Best sellers as shop tiles* below). If the call fails the page still renders; the stat tiles show "—" and the featured row hides.

## Photos and fonts

- `showroom/*.jpg` — 15 web-sized showroom photos (1400–2200 px wide, 77–308 KB). Served on the shop host via the `/showroom` public prefix.
- `showroom-photos/` — the 60 originals (5–9 MB each). **Denied** by the static server (`STATIC_DENY_DIRS`) so nothing ever links to a 9 MB file. Safe to keep in the repo or move out; the site doesn't read them.
- `logo-white.png` — the Wilson mark in ivory for the dark header/footer (made from logo-black.png, alpha kept).
- `fonts/cormorant-garamond-latin-500-{normal,italic}.woff2` — the serif display face (SIL Open Font License, self-hosted, 21 KB each). Roboto stays for UI text.

## Server changes (server.js)

- `/` on the shop host → `shop-home.html` (was shop.html).
- `SHOP_PUBLIC_PATHS` += `/shop-home.html`, `/logo-white.png`, the two Cormorant fonts.
- `SHOP_PUBLIC_API_PREFIXES` += `/showroom`, `/api/shop/home-stats`.
- `STATIC_DENY_DIRS` += `showroom-photos`.

## Site header (11/10)

Both shop pages carry the wilsonappliance.com header, built by the shared `site-header.js` + `site-header.css` so they can't drift apart: a dark translucent utility bar (Schedule Service · Financing · Rebates · Showroom · **Express Shop** · More ▾ · phone · Directions, plus account and cart on the shop), the white logo linking to **wilsonappliance.com**, the site's nav on its frosted panel (Appliances · HVAC · Cabinetry · Sinks & Faucets · **About Wilson**, the shop's own About page, since 11/20; **Appliances** opens the shop's own catalog, `/shop.html`, since 11/23 instead of wilsonappliance.com/appliances, so a shopper stays on the shop), the review rating at the start of the utility bar's right side (`docs/shop/about-wilson.md`) and a search box that feeds the catalog search (on the landing page it opens `/shop.html?q=`). The header is fixed; once the page scrolls the utility bar folds away and the band tightens, the account/cart icons riding into the band. On the landing page it sits transparent over the hero photo (`overlay` mode, going dark on scroll); on the catalog page the band carries the showroom photo (`photo` mode). Under 1024 px the site nav and the hidden utility links move into the **More** menu.

The one thing that is the shop's own: a small **Express Assortment** mark beside the logo (the `tag` option), linking to the shop home, so a visitor can tell they are on the shopping side of the same site.

`shop.html` adds its own third row inside the header — Cooking · Coffee · Refrigeration · Kitchen Cleanup · Laundry · Outdoor · Outlet — hovering opens the mega panel with that department lit, clicking goes straight to it; on a phone the row scrolls sideways and the Shop by Category button sits beside the logo.

**Links.** Every main-site destination lives in one table at the top of `site-header.js` (`WILSON_SITE`: base URL + a path per link). Confirmed 11/10: Appliances, HVAC and Cabinetry go to their site pages; **Luxury Appliances** pointed at the Appliances page until the luxury page left the test site, and came out of the nav 11/20 (Andrew: "Kill the Luxury Appliances banner for now"); **About Wilson**, last in the nav, opens the shop's `/about`; **Sinks & Faucets** goes to Wilson's Galley dealer page (`dealers.thegalley.com/wilson-ac-appliance/`) for now. Still placeholders for Gavin to confirm: `/financing`, `/rebates`, `/showroom` and the More items. Changing one in the table changes both pages.

## Not changed

shop.html's functionality (ZIP gate, profile unlock, cart, checkout, fulfillment, pricing rules) is untouched by any of this.

## Inventory freshness

The storefront's stock comes from the ePASS ODBC pull on WILSON-EPASS01 (Task Scheduler "Agility ePASS pull": 6:00 AM, repeat every 15 minutes for 14 hours, pushed by the agent as soon as each pull finishes). The shop catalog cache rebuilds within a minute of a push while the shop is being used. The Dispatch Board header shows the age of the last push ("ePASS feed … min ago"), which is the quickest way to confirm the schedule is running.

## shop.html: no headline, and what "Best Sellers" means (11/11)

The "Better choices, already made" headline above the Top Deals cards on `shop.html` is gone — shoppers arriving from an ad land straight on the cards. (The same line still greets people on the ZIP gate.)

**Sort: Best Sellers** now depends on what is on screen:

- **The whole store** (nothing picked): brands by units delivered over the last 12 months, the house brand first, then each brand's models by their own units. Unchanged from 9/28.
- **Inside a Top Deals card, a department or a type**: models by their own units delivered over the last 12 months. A model with no sales yet follows, ordered by how its brand sells *in that same category* (`brandCatSold`), then by the brand overall.

The reason: brand-first ranking inside a card put a brand's only qualifying item on top — a panel-ready KitchenAid undercounter led Refrigerators because KitchenAid sells a lot of dishwashers. `shopSalesRank()` in `server.js` now also rolls sales up per brand and shop category (`byBrandCat`), and `/api/shop/catalog` sends it per item as `brandCatSold`.


## Lead kinds in a deal or department (11/13)

On the Best Sellers sort, inside a Top Deals tile or a department, the merch subclasses in `LEAD_SUBCLASSES` (`shop.html`) come first — best sellers first among themselves — and everything else follows in the usual best-seller order. Today: `1022` Freestanding French Door, `1024` Freestanding Quad Door, `1026` Freestanding Side-by-side, so the Refrigerators deal opens on those instead of the upright freezer and top-freezer that move the most units. The whole-store view and the price sorts are not affected. To promote another kind, add its subclass code to the set.

## Opening the far-right tile (11/13)

A tile opens to double width. In the far-right column there is no room to its right, so the grid used to drop it to the next row and the shopper lost the tile they had just tapped. Now it stays in its own row across the last two columns, and the tile that was beside it steps down to the start of the next row (`placeExpanded()` in `shop.html`; re-run when the grid is redrawn or the window is resized). Tiles in other columns open to the right as before; on a phone tiles open in place.

The search box on the filter row takes every column that the brand and sort menus don't, so on a four-column screen it is two tiles wide and the row lines up edge to edge with the tiles.

## One slice at a time: top deals and departments (11/13)

A Top Deals tile and a department pick (the ribbon, the mega panel, the phone drawer, Outlet, Shop all, a `?dept=` link) each choose a slice of the assortment, and they used to stack — "Dishwashers under $999" inside Refrigeration showed an empty page. Now each clears the other: tapping a deal drops the department pill and its Type chips; picking a department drops the deal. Search, brand and sort are untouched and still combine with either.

## Product details on the tile (11/12)

Tapping a product tile on `shop.html` opens it to double width (taller, in place, on a phone) with the model's three top features as bullets and its full description. The open panel does not repeat the brand, model or headline — the tile above it already shows them — and the full description starts after the headline it would otherwise repeat (11/12). One tile is open at a time; buttons and the model link inside a tile keep their own jobs. There are no separate product pages.

- **Data:** since 12/27 NetSuite's own Long Description, read with the item list and made into the same four things by rule for every model that has one (`docs/netsuite/items-live.md`, *Everything else that was a copy of the export*). Before that, and still on a server with no NetSuite link: `data/shop-product-details.json`, a one-time mapping (11/12) of the *Long Description* column in the NetSuite item export `items/Items413.csv`. Per model: `headline` (the first part of the long description — also shown on the closed tile in place of ePASS's 50-character description), `features` (three picked from the rest), `more` (the remaining parts) and `description` (the whole text, tidied). 161 of the 201 Express models had a long description; the rest simply have no Details control.
- **How the three were picked:** the long description is a comma-separated list. Named technologies, capacity, quietness, cleaning and cooking modes, warranty and the like rank above attributes every model has (control type, handle, counts of temperatures or options, ADA, Energy Star); ties go to whatever the item record lists first. Burner BTU lists and "2-Speed, 300 CFM" pairs are kept together as one feature. To change a model, edit its entry in the JSON.
- **Wire:** `loadShopData()` reads the file (optional — no file, no details); `/api/shop/catalog` sends `details` keyed by normalized model for the models in the response.
- **Not done yet:** benefit wording, an editor on the catalog page, and re-running the mapping when NetSuite changes.

### Features | Specs (11/12)

The open tile now has two sides. **Features** is the panel above, unchanged. **Specs** is a short table from NetSuite: Type (the merch subclass), Nominal width / height / depth, Capacity, Finish, Panel ready, ADA compliant — only the rows a model has.

- **Data:** the item export's *Nominal Width*, *Nominal Height*, *Nominal Depth*, *Nominal Capacity (cu ft)* and *ADA Compliant* columns (first seen in `items/Items761.csv`). They are read by the same upload as the rest of the item export — Written Models → NetSuite items, or the model catalog import — into `netsuite_items` (`nominal_width`, `nominal_height`, `nominal_depth`, `nominal_capacity`, `ada`). **Nothing shows until that export has been uploaded once.** Values are cleaned on the way in (`30"` → `30`; anything that is not a sensible number is dropped). An export that does not carry these columns leaves the stored dimensions alone; one that does replaces them.
- **What Items761 actually holds:** width for 10,213 items, capacity for 2,793, ADA for 385, and height and depth for only four (the Cove DW2451 dishwashers). All 161 models with a Features panel have at least a width or a capacity. Height and depth rows appear on their own as NetSuite is filled in.
- **Which tiles open:** a tile opens when it has features *or* specs. With both, the Features | Specs switch shows and the tile opens on whichever side the shopper last chose (Features to start). With only one, there is no switch.
- **Reading:** inches are written as a tape measure reads (`32.125` → `32 1/8 in.`); a laundry center's `3.5/7` is labelled washer / dryer; a placeholder finish (Bosch's "Appl") is left out. Under any nominal dimension the tile says that nominal sizes name the size class, not exact measurements, and points to the installation guide or the phone — these numbers are not cut-out dimensions.
- **Wire:** `computeShopCatalog` attaches `specs` to each unit (`getNetsuiteSpecsMap()`); `/api/shop/catalog` sends `specs` keyed by normalized model, once per model, beside `details` (`shopSpecsFor()` in `server.js`). A model with no dimension, capacity or ADA value has no entry.

### Sell sheets and spec sheets (11/12)

Under either side of an open tile, a model can carry a link to the manufacturer's PDF — first used for Speed Queen's four sell sheets (top load washers, dryers, front load washers & matching dryers, stacked washer-dryers), which give the exact dimensions the nominal Specs do not.

- **Files:** the PDFs live in the repo's `spec sheets` folder. That folder is tracked in git since 11/12 (it was ignored before, so nothing in it reached Render) and is still denied as a static folder.
- **Mapping:** `data/shop-spec-sheets.json` — one entry per PDF: `id`, `file`, `label`, and `models`, the model numbers printed on the sheet. An optional `note` (11/18) replaces the small line under the button when the standard one does not describe the document, such as a manual. A model gets the link only when it is listed; the earlier Speed Queen generation (SF7007, FF7009 / FF7010, TR3003 / TR5003 / TR7003) is not on these sheets and has none. To add a sheet: drop the PDF in `spec sheets`, add an entry, push.
- **Serving:** `GET /api/shop/spec-sheet/<id>.pdf`, public on the shop host. Only an id from the mapping answers, the file name never comes from the request, and a listed file that is missing from the folder is left off the tiles rather than linked.
- **Wire:** `/api/shop/catalog` sends `sheets` keyed by normalized model: `[{ label, url, note? }]`. A tile opens when it has features, specs or a sheet.


## Guest checkout is the default (11/12)

The sign-up pop-up on `shop.html` no longer talks about creating a profile. It asks only what the sales team needs to finish an order, in this order:

1. **"Let's start with how to contact you"** — phone number plus **Call me / Text me** (one is required).
2. **Number already on file** — unchanged: last name logs in (password profiles still go to the password step). The Call/Text answer replaces the contact preference on file (`applyShopContactChoice` in `server.js`, called by `/api/shop/signin`, `/login`, `/lookup`).
3. **Number not on file — "Where should we deliver?"** — name, delivery address, optional email. **"Skip — I'll pick it up"** (also a link at the top of the step, so a phone shows it without scrolling) saves the shopper with no address and sets the cart to Customer Pickup. If the cart was already set to pickup, the step opens as **"Who's picking up?"** with no address fields.
4. Straight back to the cart / secure checkout. The old "here's your client code, create a password" stop is gone; the code still shows on the order-received screen and in the profile panel (name chip), where a password can also be added.

Rules that changed on the server:

- `validateShopperFields`: a **blank address is valid** (pickup-only shopper). A started address must be complete and in a delivery ZIP. This also lets staff save a Stripe-imported shopper that has no address from Shopper Profiles.
- `shopDeliveryBlock` (used by `/api/shop/setup-intent` and `/api/shop/submit-order`): a **delivery** order with no address on file is refused with `needAddress: true`; the page then opens the address-only version of step 3 ("Where should we deliver?" / "Use Customer Pickup"). Pickup orders need no address. The out-of-area ZIP refusal is unchanged.
- `/api/shop/catalog` sends `shopperHasAddress` so the page asks for the address before opening the card form.
- Card form: when there is no address on file, the Stripe payment element collects the billing ZIP itself (`address: "auto"`) instead of being handed one. **This path could only be tested against a stand-in for Stripe — place one real pickup order with no address before advertising.**

Email as a contact preference is no longer offered at sign-up (Call or Text only); it is still selectable in the profile panel and in Shopper Profiles.

## Best sellers as shop tiles (11/20)

*Andrew, with a screenshot of the old cards, whose photos ran over the text: "this isn't great - can you copy the shop tiles here with the detail expansion logic and link to the PDP?"*

The four best sellers under "What our neighbors take home" are now the shop's own product tiles, and they behave the way they do on `shop.html`:

- **Pictures.** A model with several pictures flips through them with ‹ ›, a sideways swipe on a phone, or a click-and-drag with a mouse. Up and down still scrolls the page.
- **Product page.** The description and the model number (with its arrow) open `/p/<MODEL>`. A model without a product page shows them as plain text, as in the shop.
- **Details.** A tap on the tile, or **Details**, opens it to double width on a computer (in place on a phone) with Features | Specs and the sell sheet. One tile is open at a time, and the far-right tile opens over the last two columns of its own row.
- **Badges and lines.** The shop's badges (In Stock / Low Stock / New in Box, and any eye-catcher), the category line with "N available", and "On display in Dripping Springs".
- **Price.** The advertised price only, written as the shop writes it ($1,499.00), with the struck-through regular price when there is one. "From" shows only if some units of the model are priced higher.
- **Add to cart** works as on a product page. The shopper stays on the landing page, the button becomes **Go to Cart**, and the shop puts the model in the cart the next time it opens. Without storage (some private windows) the button goes to the shop with the model (`?add=`). Google Tag gets one `add_to_cart`.
- **Cart icon.** The landing page's header now has the cart icon, with its count, as the product pages do.
- **Layout.** Four across on a computer, two on a tablet, one on a phone.

**Data.** `buildShopHomeStats` in `server.js` now gives each featured model the fields a shop tile reads: the pictures (`images`, `photoActual`), the badge and stock fields (`source`, `stockLevel`, `hideStockBadge`, `badge`, `badgeStyle`), `categoryLabel`, `units`, `onDisplay` (with `onDisplayLabel` beside the list), `was` and `priceFrom`, `page` (`/p/<KEY>` when the model has a product page), and the Details content (`details`, `specs`, `sheets`), taken the same way as `/api/shop/catalog`. The tile is drawn from the unit at the price it shows. Numbers saved before this change still draw a plain tile until the next catalog build replaces them, within minutes.

**Keep the two in step.** The tile rules and script in `shop-home.html` are copies of `shop.html`'s (`renderGrid`'s tile, `flipPic`, the swipe handlers, `toggleDetails`, `placeExpanded`, `showDetailTab`), scoped to `#featured`. A change to the shop's tile belongs in both.

**Checked before delivery.** The real `server.js` was run on a local test database, with two made-up variants beside the two real best sellers so every kind of tile showed. 40 checks passed on a computer and an iPhone, covering links, Details, Specs, the far-right tile, photo arrows, drag and swipe, Add to cart through to the shop's cart, Google Tag, blocked storage, older saved numbers, and an empty list. The earlier shop-tile, Google Tag and add-to-cart suites still pass.
