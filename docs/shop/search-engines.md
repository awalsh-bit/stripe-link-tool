# The shop and search engines

> **Since 12/27/2026 the shop is Outlet Deals only** ([outlet-only.md](outlet-only.md)): its own pages list open-box units, floor models and closeouts, and new-in-box product is sold through wilsonappliance.com. What follows describes the whole shop, which is what `SHOP_OUTLET_ONLY=off` brings back.

*Changed 11/20. Andrew passed on an LLM's check of the shop: "The page's extracted text includes an announcement that online ordering is temporarily paused and an empty-inventory message ... Google ... recommends making product information, pricing, and availability accessible in the initial HTML." Asked what the shop should tell Google, he chose **Open the shop**.*

## What was wrong

- **Google was told to stay out.** The whole server, the shop included, sent `robots.txt` with `Disallow: /`, an `X-Robots-Tag: noindex` header on every answer, and a `noindex` tag in each shop page. Text ads still worked, because Google's ad checker (AdsBot) ignores a rule aimed at every crawler. Google Shopping, Merchant Center and regular search could not use the shop.
- **Hidden notes were in the page.** The "online ordering is briefly paused" note and the "Nothing in stock matches those filters" note were in the page as it arrives, hidden until needed. A crawler reading the raw text sees them.

## What changed

**On shop.wilsonappliance.com only:**

- `robots.txt` lets crawlers in.
  - **Kept out:** the API, apart from what the pages read to draw themselves (the catalog, the landing's numbers, photos and spec sheets).
  - **Kept out:** cart links (`?add=`, `?cart=`, `?show=`).
  - **Listed:** the sitemap.
- No `noindex` on the landing page, the shop or the product pages. API answers keep it.
- `/sitemap.xml` lists the landing page, the shop and every product page, 45 today. New product pages join it on their own.

**Everywhere else is unchanged.** Agility, the staff pages, the service site, and the shop pages on any other address (Render's own address, a test server) keep `noindex`. Their `robots.txt` still says `Disallow: /`.

**Product pages carry the product in the page as it arrives:**

- **The page's address.** A canonical link to `https://shop.wilsonappliance.com/p/<MODEL>`.
- **A description.** The page's own lead line, for search results.
- **schema.org `Product` data:**
  - name, model number, brand, the description and up to three photos
  - an **Offer**: price, In stock, New condition for a new unit, and Wilson as the seller.
  - The Offer is there only when the page shows a dollar price an order can be placed at. A "Price in cart" model has no price in its data or anywhere in the page, so the advertised-price rules hold.

**The shop and landing pages:**

- **The shop** gets a description.
- **The landing page** gets its canonical address (`https://shop.wilsonappliance.com/`).
- **The two notes** are now written by the script only when they apply. A paused shop still shows the paused note, with Call and Text Us, and a filter with no matches still shows "Nothing in stock matches those filters". Neither is in the page as it arrives.

The shop's grid of tiles is still drawn by the script from the catalog. Google renders scripts, and the catalog it reads is now open to it. The product pages are the ones that need their facts in the page as it arrives, and they now have them.

## Google's ownership check

*Added 11/20.* The Merchant Center and Search Console verification tag (`google-site-verification`, from Merchant Center's "verify your online store") is in the `<head>` of `shop-home.html`, which the shop address's home page serves, and of `shop.html`. Leave it in place, because Google checks it again from time to time. It gives Google no access to anything.

## The Merchant Center product feed

*Added 11/20.* In Merchant Center, Andrew added a product source as a link to a file, `https://shop.wilsonappliance.com/merchant-feed.xml`, which Google fetches every 24 hours (12:00 AM). Agility builds the file fresh on each fetch, from the product pages and the live catalog. Nothing is uploaded and no password is involved.

**What goes in.** One item per product page whose model can be ordered online today:

- **Condition:** new, not open box.
- **Price:** the price the page shows and the cart charges.
- **Each item carries:**
  - its id (the model key, as in `/p/<MODEL>`)
  - the title, as the page title has it
  - a description: the page's subtitle, lead and features, all Wilson's own copy
  - the page link
  - the first photo, plus up to 10 more
  - in stock, the price, brand, model number (`mpn`) and condition new
  - the department and category as the product type

**What stays out:**

- **"Price in cart" models.** The page shows no price.
- **Below-floor models.** The page shows the advertised floor, and the cart charges less. Their pages no longer carry a schema.org Offer either, for the same reason.
- **Open box, call for price, out of stock** and pages without a photo.

So the feed, the page and checkout always agree, and the advertised-price rules hold. Today that's the models whose shop price may be advertised. More product pages mean more products in Google.

**While the shop is paused** (a stale ePASS feed), the file answers 503 with Retry-After. Google keeps what it has and tries again, instead of reading an empty list as every product gone.

**Barcodes (11/20).** Items carry `g:gtin` from the page record's `"upc"` (44 of 45 pages; see *Barcodes (UPC)* in [shop product pages](../sales/shop-product-pages.md)), along with brand and `g:mpn`. The feed's first products were marked "Limited" for missing barcodes. The Bosch codes come from BSH's Canadian spec sheets. SHP65DP5N still has none, so it may stay Limited until its code is added.

**Set in Merchant Center, not in the feed:**

- **Shipping.** Local delivery by ZIP, with its fees.
- **Sales tax.** Texas.
- **Return policy.**

### The website's products: a second file (12/27)

Andrew switched Merchant Center and Google Ads to wilsonappliance.com on 12/27 and kept this file as a product source. The website's own products go to Google in a second file, `https://shop.wilsonappliance.com/merchant-feed-website.xml`: see [website-merchant-feed.md](website-merchant-feed.md).

**A model in the website's file is left out of this one**, so Google is never sent the same product twice with two addresses. With the shop on Outlet Deals only, this file holds closeouts that have a product page here, and each of those the website also lists moves to the website's file. If the website's file has nothing to go on (no list, or a list more than three days old), this file is exactly as it was.

## Each view of the shop is its own page

*Added 11/27. Andrew: "are there any meta data things we can do to the shop pages to move them up for customers searching for appliances, deals, etc?" Then, with the sales terms: "yes build everything here that you can."*

### What was wrong

- **The shop's title was "Wilson Express Assortment".** That is our name for it. Nobody searches for it, and the title is the headline a search result shows.
- **Every department and brand was the same page.** `shop.html?dept=Refrigeration`, `?brand=Speed+Queen` and the outlet all arrived with one title and one description, so nothing could appear for "refrigerators Dripping Springs" or "Speed Queen washers".
- **The landing page did not describe the store** in the form Google reads. The About page did.
- **Product pages** had no trail, did not tell Google about a struck-through regular price, and shared as a bare link.
- **The shop had no terms page.** The sales terms were only on the page a client signs.

### What an address now says

The shop is still one page that the browser filters. The server now reads the address and writes that view's title, description, own address (canonical), heading and trail into the page as it arrives.

| Address | Title | Heading on the page |
| --- | --- | --- |
| `/shop.html` | Appliances in Stock, Dripping Springs TX \| Wilson AC & Appliance | none |
| `?dept=Refrigeration` | Refrigerators & Freezers in Stock, Dripping Springs TX \| … | Refrigeration |
| `?dept=Laundry&sub=Washers` | Washers in Stock, Dripping Springs TX \| … | Laundry › Washers |
| `?brand=Speed+Queen` | Speed Queen Appliances in Stock, Dripping Springs TX \| … | none |
| `?dept=Laundry&brand=Speed+Queen` | Speed Queen Washers & Dryers in Stock, Dripping Springs TX \| … | Laundry |
| `?outlet=1` | Open Box, Floor Model & Closeout Appliances, Dripping Springs TX \| Wilson AC & Appliance Outlet | Outlet — Open Box, Display & Closeouts |

**The Outlet (12/3).** It holds open-box units, floor models and **closeouts**: new, sealed units with their own Unique Sell Price in ePASS. Before 12/3 it held the first two only. A shop with closeouts and no open-box unit has an Outlet page and it is in the sitemap. The rule is `isOutletItem` in `lib/shop-seo.js`; the shop page has the same one (`isOutlet` in `shop.html`). Its description reads "Open-box and floor-model appliances and new-in-box closeouts from …". No price is in the title or the description, as everywhere else.

- **Titles use the words shoppers type.** The menu says "Kitchen Cleanup" and "Refrigeration"; the titles say "Dishwashers & Disposals" and "Refrigerators & Freezers". Five categories with awkward menu names get searchable ones ("Stacked" becomes "Stacked Washers & Dryers"). Both lists are at the top of `lib/shop-seo.js`.
- **A brand inside a department is named for what it has there.** If all of Bosch's stock in Kitchen Cleanup is dishwashers, that page is "Bosch Dishwashers in Stock", and the dishwashers-and-Bosch address is told it is the same page.
- **Descriptions name the brands in stock** in that view, most models first: "Refrigerators, freezers, wine storage and ice makers from Bosch, Fisher & Paykel and Miele, in stock at Wilson AC & Appliance in Dripping Springs." They follow the stock, so they never name a brand that isn't there.
- **The heading is the crumb.** The pill that names the department on show is now the page's `<h1>`. It looks as it did. The shop with nothing picked still has no headline, as decided 11/11.
- **One spelling per address.** Product pages write a space as `%20` and the landing page as `+`, and capitals vary in ads. Each view tells Google its one spelling, so they count as one page.
- **No price is written anywhere by this.** It reads the menu and the catalog's brands and models only.

**A brand that shows only open box (12/9).** Sub-Zero, Wolf, Cove and Gaggenau are set to *Show only open box* on Website Brand Rules ([brand-grid.md](brand-grid.md)). Everything of theirs on the shop is an open-box unit, so their pages say so: "Open Box Sub-Zero Appliances in Stock, Dripping Springs TX" instead of "Sub-Zero Appliances in Stock, …", and the description starts "Open-box Sub-Zero appliances in stock …". A department or category page does not list them among the brands "in stock"; the Outlet's description does name them. A brand on *Show nothing* has no page.

### What is and isn't a page

| A page of its own | Told it is the shop | Not listed |
| --- | --- | --- |
| A department, category, brand, a brand inside a department or category, the outlet: **when it has something in stock** | The same with nothing in stock; a department or brand that doesn't exist | A search (`?q=`); cart links (`?add=`, `?cart=`, `?show=`) |

An empty department looks the same to a shopper as before (its crumb and "Nothing in stock matches those filters"). It becomes a page again when stock arrives.

The **sitemap** now lists every view with stock, plus `/terms`. A brand inside a department is listed when it has two models or more there; one model is its product page.

### The landing page and the store

The landing page now carries the site's name and the store's name, address, phone, opening hours, service area and logo, in schema.org form. It is written from `data/about-wilson.json`, the About page's file, so **changing the hours or the phone there changes both**. The About page uses the same wording.

- **Title:** "Wilson AC & Appliance | Appliances in Stock Today, Dripping Springs TX".
- **No review stars are marked up.** Google lets a store mark up ratings of other businesses, not its own. The 4.9 still shows on the pages for shoppers.

### Terms & Conditions, and returns

`shop.wilsonappliance.com/terms` shows the terms a client signs: Installation, Sales, Service. The words are read from `terms-sign.html`, so there is one copy. Change them there and this page follows. The landing page, the shop, the product pages and About link to it as **Terms & returns**.

**How the return policy is stated to Google:** by the address of that page, and nothing else. Google's other way of stating a policy needs a fixed number of days, and ours has none: a 25% restocking fee after delivery or pickup, special orders final, open box as-is. Nothing was made up to fit the form.

Merchant Center has its own return-policy setting, and Google uses that one first. It should say what the terms say.

### Product pages

- **The trail.** Shop › Kitchen Cleanup › Dishwashers › the model. A search result can show it in place of the bare address.
- **The regular price.** Where the page strikes through a regular price, the product data now carries it as the struck-through price beside the current one. Same rules as the page (see [the regular price](../sales/shop-regular-price.md)), and only where the page shows a price an order can be placed at.
- **Link previews.** A product link sent by text or posted on Facebook shows the model, its lead line and its first photo. The landing page and the shop have preview tags too. These do nothing for ranking.

### Left alone, and why

- **Delivery in the page data.** Fees are set by ZIP in Agility, and Merchant Center already holds the delivery settings, which Google uses first. Repeating a ZIP-by-ZIP table in every page would add nothing.
- **The Merchant feed** still sends one price per product. It could send the regular price and the sale price so Shopping listings show the strike-through as well. That changes what Google's shopping system reads for every product, so it was not done in a holiday week without asking.
- **Promo codes as Google "special offers."** That is set up in Merchant Center, not in a page. See below.
- **A keywords tag.** Google does not use it.
- **The shop's tiles** are still drawn by the script. Google runs scripts; the product pages are where the facts need to be in the page as it arrives, and they are.

One side effect: Google Analytics reports pages by title, so the shop's rows change name from "Wilson Express Assortment" to the titles above.

## What to do next (outside Agility)

- **Google Search Console.** Add `shop.wilsonappliance.com` and submit `https://shop.wilsonappliance.com/sitemap.xml`. Indexing takes days to weeks.
- **Merchant Center (Shopping ads, free listings).**
  - Product links should be the `/p/<MODEL>` pages.
  - The feed's price must match the page. Models whose page says "Price in cart" have no price on the page, so leave them out of a Shopping feed rather than list a price the page doesn't show.
- **Earlier visits.** Pages Google saw while they said `noindex` are re-read on its next visit. Search Console's URL inspection can ask for that sooner.
- **After the 11/27 change.**
  - In Search Console, submit the sitemap again, and use URL inspection on one department address (`/shop.html?dept=Refrigeration`) to see the title Google reads.
  - Google's Rich Results Test, given the landing page and one product page, shows whether it accepts the store and product data.
- **Promo codes as "special offers" on Google.** Merchant Center has a Promotions add-on, available for free listings in the US. A code like "$100 off $1,000 or more" is an allowed kind. It has to be at least $5 or 5% off, work at checkout, and be open to every shopper, so only codes that are **shown on the shop** belong there. Google reviews each one, which takes one to three days.

## Checked before delivery

*11/27, on the real `server.js` with the local test shop (made-up stock), asked as shop.wilsonappliance.com and as other addresses:*

- **Each kind of address:** the shop, a department, a category, a brand, a brand inside a department, an empty department, the outlet (12/3: the test shop's closeouts are in it, so it is no longer empty), a brand not carried, a search, a cart link. Title, description, address, heading and trail each as described above; one of each tag; no price in the head.
- **The two spellings of a space** resolve to one address.
- **Other hosts:** `noindex`, or sent to the shop's address, as before. No sitemap.
- **The landing page:** valid store data with the phone, address, three rows of hours and the terms page; no review rating.
- **The terms page:** the signed terms word for word, no form or script; public and listable on the shop host only.
- **Product pages:** the struck-through price in the data equals the one on the page ($1,549.00 beside $1,399.00 on the test model); no Offer for a model that can't be ordered; no price for a "Price in cart" model.
- **The sitemap:** well-formed, and every shop address in it answers as its own page.
- **In a browser:** the crumb looks as it did (16px, one line) and is the heading; picking and clearing a department, a category's address, a brand's address and an add-to-cart link all behave as before; no page errors.
- **Earlier suites:** promo codes on the landing, shop and cart, and the delivery-day label, still pass.

Not checked: what Google itself makes of it. That takes the Rich Results Test and Search Console, after the push.

*11/20:*

On the real `server.js` with a local test database, asked both as shop.wilsonappliance.com and as a local address:

- **robots.txt:** the shop host gets the shop's version, and other addresses get `Disallow: /`.
- **Sitemap:** 47 addresses on the shop host. Other addresses get "not found".
- **Headers:** no `noindex` on the shop host's pages, `noindex` on its API answers, and `noindex` on the same pages at any other address.
- **Product pages:**
  - Canonical address and description present.
  - Valid Product data, with the Offer at $1,499.00 In stock New where the page shows that price.
  - No Offer and no price on a "Price in cart" model.
  - Miele's name read as the page title has it.
- **The shop as it arrives:** no paused or "nothing in stock" text.
- **In a browser:** the paused note still appears for a paused shop (with Call and Text Us), the no-match note for an empty filter, and neither on an open shop.
- **Earlier suites:** Google Tag, add to cart, product pages, ZIP, Miele links and Why Wilson all still pass.

## For developers

*11/27:*

- **`lib/shop-seo.js`:** `extractShopMenuTree(html)` reads `MENU_TREE` out of `shop.html` (the one copy of the department menu); `resolveShopView(query, { tree, items })` decides the view; `shopViewMeta` words it; `renderShopHtml` writes it into the page at `<title>`, the description and the `<!--SEO-->` mark; `shopSitemapPaths`; `storeLd`, `landingLd`, `openingHoursLd`; `breadcrumbLd`, `previewTags`.
- **`lib/shop-terms-page.js`:** `extractTerms` (the headings and paragraphs inside `#termsBody` of `terms-sign.html`, every other tag and all attributes dropped), `renderTermsPage`.
- **`server.js`:** `GET /shop.html` and `GET /shop-home.html` ahead of the static file server (`shopPageFile` caches each file until it changes; `shopItemsSoon` never makes a page wait more than about a second on a cold catalog: a department is then named without brands). `GET /` on the shop host goes through `sendShopLanding`. `GET /terms` is on `SHOP_PUBLIC_PATHS`. If any of these fail, the file on disk is sent as before.
- **`shop.html`:** the default title and description, the `<!--SEO-->` mark, and `#crumbLabel` as an `<h1>`. If the menu can't be read out of the file, the server logs it and every address gets the shop's general title.
- **`lib/shop-product-page.js`:** `{{HEAD_MORE}}` (preview tags and the trail), and `priceSpecification` with `StrikethroughPrice` on the Offer.

*11/20:*

- **`server.js`:**
  - **Global header middleware:** `X-Robots-Tag` is skipped only when `getRequestHost(req) === SHOP_PUBLIC_HOST` and the path isn't under `/api/`.
  - **`GET /robots.txt`:** sends `SHOP_ROBOTS_TXT` on the shop host. Other hosts fall through to the file on disk.
  - **`GET /sitemap.xml`:** shop host only, built from `listProductPageKeys`. It's on `SHOP_PUBLIC_PATHS`.
  - **`/p/:model`:** passes `live.origin` and sends `noindex` only off the shop host.
- **`lib/shop-product-page.js`:**
  - `renderProductPage` fills `{{CANONICAL}}`, `{{META_DESC}}` and `{{JSON_LD}}` (with `<` escaped).
  - The Offer appears only when `productOfferView(...).exact`, meaning the shown price is the price paid (`mapPublic`).
  - `productFeedItem(rec, live, { origin })` and `merchantFeedXml(items, { origin })` build the feed (RSS 2.0 with the `g:` namespace).
- **`server.js`:** `shopPageUnit(catalog, key)` picks the unit for both `/p/:model` and `GET /merchant-feed.xml`. The feed is shop host only, on `SHOP_PUBLIC_PATHS`, and sent with `X-Robots-Tag: noindex` and `no-store`.
- **`shop.html`:** `PAUSED_NOTE_HTML` is written into `#pausedNote` while `state.paused`, and `#emptyNote` gets its text only when no tiles match.
