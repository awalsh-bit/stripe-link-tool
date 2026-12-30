# Descriptions for the website

**Asked for by Andrew, 12/29/2026.** 8:55 AM, on the SEO findings of 12/27 (listing pages with no products or words in what a search engine is sent; product pages that are specifications only): "how can we offer the long descriptions to the website and have them fill some of this out for SEO?" 9:34 AM, to building the lookup and writing Gavin's section: "Yes".

## What it does

The website can ask Agility for Wilson's own description of a model, the way it asks for stock:

- `GET /api/shop/descriptions?models=A,B,C` (up to 200 model numbers a call)
- `GET /api/shop/descriptions/all` (every model on the website's own list that has a description)

Each model comes back as a headline (what it is), up to three features, the remaining points, the whole text, and one line of 155 characters or fewer for the page's description tag. The split is the one the Outlet's own product pages already use (`lib/shop-product-details.js`). The one line is made by rule from whole points: brand, model, headline, then the features, then as many of the rest as fit.

**Words only.** No price, cost, stock or supplier is read or sent, and nothing is written. The descriptions are the Long Description on each NetSuite item, which Agility keeps in line with NetSuite (`docs/netsuite/items-live.md`), so a correction in NetSuite reaches the website without anyone uploading anything.

## What it does not do

- It does not change wilsonappliance.com. Gavin has to put the words into the HTML the website's server sends; text loaded by the browser afterwards may never be read by a search engine. His instructions are section 1g of `docs/shop/website-integration.md`.
- It does nothing for local reach (town pages, "authorized dealer", the Google Business Profile).
- A list is thinner than written sentences. The best sellers would still gain from two or three sentences written by hand.

## How many models have one

`/all` says: `listed` is how many models the website's list has, `count` how many of them have a description. It needs the website's list to have been read in the last three days (Catalog Check reads it); otherwise it answers 503 and says so.

## Choices made

- **`/all` is limited to the website's own list**, so the address does not hand out Wilson's whole NetSuite item list. Any model can still be asked for by number.
- **A model the website shows under another number** is looked up by NetSuite's number first, then the website's, and comes back under the website's.
- **A headline too long for the one line gives no line**, not a cut one.
- **Its own rate limit**, the same size as the stock lookup's (120 calls in 10 minutes), counted apart so a build fetching descriptions cannot use up the stock lookup.
- **No version note:** no screen in Agility changed.

## Where the code is

- `lib/shop-descriptions.js` (new): `describeFromLong`, `descriptionSummary`, `describeModels`, `describeWebsiteModels`, `addShopDescriptionRoutes`.
- `lib/website-catalog.js`: one new read, `websiteListedModels` (every listed model, with or without a page address).
- `server.js`, four lines: the import; `descriptions` in `SHOP_PARTNER_PATH` (the website's browsers may call it) and in `SHOP_PUBLIC_API_PREFIXES` (no sign-in on the shop address); `addShopDescriptionRoutes(app, …)` under the stock lookup's limiter.

## How it was checked (12/29, local, made-up items)

`lib/shop-descriptions.js` and its two routes on an empty local Postgres, 64 checks, all passing: the split equals the Outlet's own; every point appears once; the one line never passes its length at any length from 40 to 200, and is always whole points; brand or model already in the headline is not repeated; the order asked; `missing`; the 200 limit; odd input; no price or supplier anywhere in an answer (the test rows carried both); the website's list with and without page addresses; the other-number case; held five minutes; no list and a stale list; a database fault answers a plain 503.

**Not tested:** the four changed lines of `server.js` running in the real server (it parses, and each is one line beside its like), the real descriptions, the website's real list, and anything on wilsonappliance.com.
