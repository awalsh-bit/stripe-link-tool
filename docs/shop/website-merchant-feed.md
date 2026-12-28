# Google's product file for wilsonappliance.com

*Added 12/27. Andrew, after switching Google Ads and Merchant Center to the main website: "I left it a product source and we need to build the second one for all of the products that wilsonappliance.com has. We have a substantial number that are flagged as problems."*

## What was wrong

Merchant Center found about 7,500 products by reading wilsonappliance.com itself. Most were flagged: **Missing product price**, **Missing attribute: availability**, and on some photos **Promotional overlay on image** and **Image too small**. Google could not read a price or a stock status from the pages, so it had nothing to list them with.

## What there is now

A second product file, at **`https://shop.wilsonappliance.com/merchant-feed-website.xml`**. Agility builds it fresh every time Google fetches it, the way it builds the shop's own file. Each product in it links to its own page on wilsonappliance.com and carries the price and stock the checkout goes by, so the file, the page and the checkout agree.

Google's help says a product that is in a file is not also added from the website's pages, so nothing is listed twice.

### What goes in

A model goes in when all of these are true:

- The website lists it, with a page address and a photo.
- It has sealed units in stock that are sold online.
- Its price may be advertised. That is the price its page shows.

Each product carries: its id (the model number), a title (brand, the website's title, model number), a description (NetSuite's long description, or the title when there is none), its page, its photo, "in stock", the price, the brand, the model number, "new", the website's category and type, and the barcode when the website sends one.

### What stays out, and why

| Left out | Why |
| --- | --- |
| "See price in cart" models | Google lists nothing without a price, and that price may not be advertised. |
| Models shown at the advertised floor, with a lower price in the cart | The page and the checkout would not show Google the same number. |
| Open-box units and floor models | They are the Outlet's. Google's file is new-in-box product. |
| Models not in stock (special orders) | Google lists a special order only with an expected date, in the file and on the page. No date is on file. **Waiting on Andrew** (below). |
| Brands quoted in person, and models with no price | There is no price to send. |

**These stay flagged in Merchant Center whatever is done**, because Google requires a price. They can be hidden there: Data sources, Found by Google, Stop managing products.

No cost, no stock count and nothing about a customer is in the file.

### When there is nothing to go on

The file answers "try again later" (503) instead of an empty list, so Google keeps what it has:

- while the shop is paused,
- when the website's list has never been read, or was last read more than three days ago,
- when the list carries no page addresses yet.

A good list with nothing in stock is an honest empty file.

### The shop's own file gives way

Andrew kept `merchant-feed.xml` as a product source. With the shop on Outlet Deals only, it holds closeouts that have a product page on the shop. The website sells those same sealed units. **A model in the website's file is left out of the shop's file**, so Google is never sent one product under two addresses. When the website's file has nothing to go on, the shop's file is exactly as it was.

## What it needs before it can answer

1. **The website's list, with three more fields.** Agility does not know a model's address or photo on the website. The model list the website publishes for Catalog Check (`website-integration.md`, section 1e) now also takes `url`, `image`, `title` and, when the site has it, `gtin`. This is the website's work. Until the list carries page addresses the file answers "try again".
2. **The list's address set in Agility.** Purchasing, Catalog Check, Website vs NetSuite, **Website's list** (executives). It may be set already.
3. **The new address added in Merchant Center** as a product source: a file fetched from a link, daily, the same way the first one was added. Andrew does this.

## Choices Andrew may want different

- **Special orders are left out.** They are most of the catalog. To list them Google needs an expected date ("ships in about N weeks") in the file and on the product page. Asked 12/27; nothing is built for it.
- **The shop's file gives way to the website's.** The other way round is possible; so is removing the shop's file from Merchant Center once the website's is in.
- **The description is NetSuite's long description.** It is Wilson's own wording, already used for the shop's product details.
- **Barcodes come from the website's list.** NetSuite holds UPCs for some items; reading them is a small next step and would mark fewer products "Limited".

## Checked before delivery

On a local database with made-up models, brands, prices and addresses. Nothing was read from the internet and nothing was sent anywhere.

- **The list and the file** (87 checks): the list read as before, model, brand, category and type for four shapes of file, and refused in the same words when empty; Catalog Check's answer the same from the code before and after on the same list; the new columns added to a table that already existed, with the old code still reading and writing it (two copies of the server run during a deploy); a page address kept only when it is https and on the website, with another site, a look-alike host, http, a password, a port, a script, markup and a space each refused while the model stays listed; a photo; a title; a barcode. What goes in and what stays out, case by case; the model number swap (Miele); titles ("GE" is not found inside "Range"); the description; the file is well-formed and carries the required fields; no list, a list without addresses, a list 2.9 and 3.1 days old, a failed read, a model the website drops; 8,000 listed models built in under a second.
- **The addresses** (20 checks), on two stand-in servers, one with the shop's Merchant Center route as it stands and one after the change: the shop's file byte for byte the same while the website has no list; the new address answering only on the shop's host; "try again" with no list, while paused and on a failure; both models that may show a price in the file, with the website's links; the shop's file leaving out a model the website's file carries and keeping one it does not; the shop's file still going out whole when the website's list cannot be read.
- **The change to `server.js`** was made by a script that refuses unless the file is exactly the one it was written for and each place it changes occurs once. It was run first on a stand-in file, where it also refused a second run, a different file, and a file with one of its places twice.

## Not tested

- **The real `server.js` start**, and the real flag list feeding the file. The stand-in's flag list had the same fields.
- **The website's real list.** It does not carry page addresses yet.
- **Google reading the file.** Merchant Center's own checks (photo size, overlays, whether the page shows the price) happen there.

## Where the code is

- `lib/website-merchant-feed.js` (new): `websiteFeedPrice`, `websiteFeedTitle`, `websiteFeedItems` (no database), `websiteFeedXml`, `buildWebsiteFeed` (`ready`, `why`, `items`, `lists(model)`, `basis`).
- `lib/website-catalog.js`: `website_models` gains `url`, `image`, `title`, `gtin`; `parseSiteList(json, { hosts, base })` keeps them; `storeSiteList` writes them; `websiteListedPages()` reads the models that came with a page and a photo from a list read in the last three days; `WEBSITE_HOSTS`.
- `server.js`: `GET /merchant-feed-website.xml` (shop host only, on `SHOP_PUBLIC_PATHS`, `noindex`, `no-store`), built from `shopFlagList`, the list the stock lookup's flags come from; two lines in `GET /merchant-feed.xml` for giving way.
- No screen changed, so there is no version note.
