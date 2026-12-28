# Brand Pricing Strategy on the website

*Added 12/28, just after midnight. Andrew, 12/27, 11:22 PM: "I think we should control pricing on the brand pricing strategy page and show it on the website brand rules with a link to pricing strategy. I need to thus add a field here in the brand drawer for 'strikethrough' price so we can show shoppers the 'deal.'" 11:29 PM: "however we were getting pricing over to the website, I'd like to see brand pricing strategy files send instead of the current catalog pricing". 11:57 PM, on a model the brand gives no Online Price: "if not set, go with request for quote to start."*

## How the website got its prices before, and still does for a brand that is off

- Every product page on wilsonappliance.com asks Agility about its models (the stock lookup, `website-integration.md`, section 1).
- **In stock:** ePASS's selling price, shown only where the manufacturer lets us advertise it. Otherwise "See price in cart", or the advertised floor with the real price in the cart.
- **Not in stock:** the manufacturer's advertised price from RetailDeck, as a special order.
- The checkout runs the same rule, so the page and the checkout agree.

## What there is now

**Admin → Brand Pricing Strategy → a brand's drawer → Website.** Executives only, like the rest of that page.

- **Strikethrough price**: None, a column of the brand's price file, or another level that has a price (a level RetailDeck fills can be picked). It is used as it is.
- **Use on the website**, then **Yes, sell Acme at its Online Price**. Two clicks. **Stop using on the website** is one.
- Under the pick: how many of the file's items would sell at the Online Price, how many would be a quote, how many of the prices are under cost, and how many have a strikethrough. Counts only.
- The card works on the **saved** picks. With unsaved changes in the drawer it says "Save first".
- The list tags a brand **On the website**.

**Every brand starts off. A brand that is off is priced exactly as before.**

## What a brand that is on does

| The model | On the website and at the checkout |
| --- | --- |
| In stock, with an Online Price | Sells at the Online Price. ePASS's price and the Store Catalog's own price for the model are not looked at. |
| ...and a Strikethrough price above it | The higher price is struck through beside it, under the shop's existing rule: at least a dollar above, and the price at least half of it. RetailDeck's "regular price" is not used for this brand. |
| Not in stock, with an Online Price at or above the manufacturer's advertised price on file | Special order at the Online Price. |
| Not in stock, Online Price under the advertised price, or no advertised price on file | Request a quote. |
| No Online Price from the saved picks | Request a quote, in stock or not. |
| An Online Price under the model's cost | Sold at all the same. The card counts them. *Andrew, 12/28, 12:21 AM: "Online prices can be under standard cost. That just means there is a retail SPA or other off invoice deal Agility isn't aware of, but I'll use NMG retail for a lot of brands and that often shows below standard cost."* The first version, saved a few minutes earlier, turned these into quotes. |
| An item NetSuite lists under the brand that is not in its file | Request a quote. |
| Open-box, floor-model and closeout units | Their own ePASS prices, as before. |

**The advertising rule is untouched and still has the last word.** The shop puts the Online Price through the same test it put ePASS's price through: at or above the floor it shows; under it, the floor shows with the real price in the cart; with no floor on file for an in-stock model, "See price in cart". A price the manufacturer does not let us advertise is never sent to a page.

## Keeping it current

A brand that is on is worked again:

- whenever its picks are saved or its file is added, replaced or removed, by itself;
- once an hour, and a few minutes after the server starts, because a pick can follow a level RetailDeck fills and those prices move overnight;
- when **the switch or the strikethrough is changed**.

The shop picks a change up on its next catalog build, within about 20 seconds.

**When NetSuite is not answering** and a pick needs its prices, the brand's last prices stand and the card says why. A brand cannot be switched on while that is so.

## Choices made that Andrew may want different

1. **Off to start, one brand at a time.** Nothing changes for any brand until it is switched on.
2. **No Online Price means a quote**, as he said. That includes a model in stock.
3. **Under cost is sold and only counted** (his correction, above). The count is plain text on the card, not a warning. Send to NetSuite follows the same rule since 12:29 AM the same night ("Don't worry about being under cost holding things back, just continue to flag it. I'll know when it is wrong"): sent, and still in red there.
4. **A special order with no advertised price on file is a quote**, even with an Online Price. Monogram and Speed Queen depend on what RetailDeck has for them.
5. **The strikethrough is a value as it is**: no discount or markup on it.
6. **The Store Catalog's own price for a model is ignored** while its brand is on.
7. **ePASS is not changed.** The website's price can differ from ePASS's, so whoever builds the ticket keys the web order's price.
8. **Website Brand Rules is not changed yet.** Its "$" drawer still shows the older strikethrough and selling price choices, which do nothing. Showing this page's choices there, read-only with a link, is the next piece.

## Tested

Locally, 12/28: an empty local Postgres, a stand-in for NetSuite, made-up brands, models, prices, costs and files. **Nothing reached NetSuite, the website or the live shop.**

- **The working and the switch** (62 checks): each row of the table above; counts; the strikethrough as a column, a level and a RetailDeck level; a pick the brand does not have refused in words; switching on refused with no file, no Online Price, nothing priced, or NetSuite not answering; switched off, gone at once; a saved change not on the website until the brand is worked again; a new file without the strikethrough's column; NetSuite's price moving; NetSuite down keeps the last prices; an item NetSuite lists that is not in the file; two brands with the same model number; three workings at once; the table unreadable falls back to the last good read; no cost is kept in either table.
- **The shop's pricing lines, before and after** (24 checks), on a cut-down copy of the code around each changed line: with no brand on, the catalog, the stock lookup and the checkout's rule answer the same as before, in every case tried; then one brand on, each row of the table; then off again, the same as before.
- **The routes** (16 checks): someone who is not an executive refused on all four; a look keeps nothing; the audit entries carry counts and no amount; a save on the page works the brand again by itself; a refused save does not.
- **In a browser** (70 checks): the card before and after an Online Price; nothing taken with unsaved picks; the two clicks; the tag; a saved change following; off; a brand whose every price is under cost switched on and sold at those prices; the rest of the drawer and the list word for word as they were; four colour schemes on a desktop and a phone.
- **What should not change:** the page's earlier 115 browser checks and the send's 95 pass on the new page.
- **The change to `server.js`** was made by a script that refuses unless the file is exactly the one it was written for and each place it changes occurs once.

### Not tested

- **The real `server.js` running.** The changed lines were run inside a cut-down copy of the code around them, not in the server itself. It parses.
- **Real stock, real prices and the live checkout.** The first brand switched on is the first real test: start with a small one and look at three of its models on the website.
- **Agility's own NetSuite role reading a RetailDeck level's prices.**

## Where the code is

- `lib/website-prices.js` (new): tables `website_price_settings` and `website_prices`, made on first use, no cost in either. `websitePriceRows()` (no database), `cleanStrike()`, `workWebsitePrices()`, `setWebsitePricing()`, `refreshWebsitePrices()`, `listWebsitePrices()` (what the shop reads; never throws), `websitePricing()`, `listWebsitePricing()`.
- `lib/website-prices-routes.js` (new): `addWebsitePriceRoutes(app, ...)`: `GET` and `POST /api/brand-pricing/website`, `POST .../website/look` and `.../website/refresh`, executives only; the watch on the page's three saving routes; the hourly working. Audit: `website_prices_on`, `website_prices_off`, `website_strikethrough_set`.
- `server.js`: `listWebsitePrices()` read on each catalog build; `shopStockItems` takes `webPrices` for the in-stock price and `mapRegular`; `catalog.webPrices`; `shopWebPriceOf()` and `shopOrderInPrice()` beside `shopOrderInRule`, used by the stock lookup (`orderPrice`) and the checkout; one line adding the routes ahead of the Brand Pricing Strategy routes.
- `brand-pricing.html`: the Website card (`webHtml`, `lookWeb`, `setWeb`) and the list's tag.
- Version note `brand-pricing-website`.
