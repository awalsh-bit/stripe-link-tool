# Website ↔ Express shop integration

> **Since 12/27/2026 the shop's own pages are Outlet Deals only** ([outlet-only.md](outlet-only.md)). **Nothing in this file changed for it:** every call, the cart links, the handoff and the checkout answer as before, and new-in-box product is sold through them. Two things for the website: its header's "Express Shop" link now leads to the Outlet and can be renamed Outlet Deals, and a link to one of the shop's product pages (`/p/<model>`) for a model with no Outlet unit comes back to the website's home page.

*Added 11/9 for the new wilsonappliance.com build. Two pieces on Agility's side; the website owns browsing and its own quote cart for orderable models, and hands in-stock purchases into the Express shop, which owns ZIP check, pricing, add-ons, scheduling, accounts and payment.*

## Start here (12/21)

*Andrew, 12/21: "review the agility helpers for wilsonappliance.com and send me the latest file so his Claude instance can connect with the checkout, pricing, stock, and brand rules". Checked against the code that day: the calls below exist, and their limits, the sites allowed to call them, the ZIP answer and what the handoff accepts are as this file says. The last change to these calls was on 12/9.*

Everything is on `https://shop.wilsonappliance.com`. No key, no cookies. Callable from a browser on `wilsonappliance.com`, `www.wilsonappliance.com` and `wilsonappliancetestsite.netlify.app`.

| The website needs | The call | Section |
| --- | --- | --- |
| Stock, the price that may be shown, and what the checkout will do with a model (up to 50 at a time) | `GET /api/shop/stock?models=A,B&zip=78620` | 1 |
| Every model in stock; chips and filters for the whole catalog | `GET /api/shop/stock/in-stock`, `GET /api/shop/stock/flags` | 1b, 1c |
| Does Wilson deliver to this ZIP, and what delivery costs there | `GET /api/shop/delivery-area?zip=78620` | 1d |
| Every ZIP Wilson delivers to and its fee, in one call | `GET /api/shop/delivery-area` | 1d |
| The days on offer for a ZIP, for delivery and for pickup | `GET /api/shop/availability?zip=78620` | 1d |
| Installation, connector, accessory and delivery prices, and which go with which model | `GET /api/shop/services` | 2b, 2c |
| Send the cart, with its add-ons and ZIP, to the checkout | `POST /api/shop/handoff` with `view: "checkout"` | 2a |
| A quote for anything not sold online | `POST /api/shop/quote-request` | 3 |
| Wilson to be told when the website and NetSuite disagree about a model | A file the website publishes | 1e |
| The website's in-stock products in Google (Merchant Center), with their own pages and photos (12/27) | The same file, with each model's page, photo and title | 1e |
| Wilson's rules for each brand: what it shows, whether it gets a landing page, its brand page, what Wilson carries from it | `GET /api/shop/brand-rules` | 1f |
| What each installation, connector and delivery choice includes and does not, for a "What's included" drawer in the cart (12/22) | `GET /api/shop/scope-of-work` | 2d |
| The cart as the checkout left it, when the client comes back to the website (12/22) | `GET /api/shop/handoff/<token>/cart` | 2e |

- **Pricing.** Never work a price out and never hold one longer than a minute. Show what `offer` says for the model (section 1): a price, "See price in cart", the advertised floor with a lower price in the cart, or no price.
- **Where a price comes from can change by brand (12/28), and the answer's shape does not.** Wilson can switch a brand to its own Online Price (Agility's Brand Pricing Strategy). For that brand `offer.price` is the Online Price, `offer.regularPrice` is the price Wilson chose to strike through, and a model with no Online Price answers `offer.kind: "quote"` with `reason: "price"`, in stock or not. Follow `offer` and nothing has to change on the website. `mapPrice` is still RetailDeck's advertised price.
- **Stock.** `offer.kind`, `stockLevel` and `flags`.
- **Services, connectors, accessories and required pairings.** All live, from `GET /api/shop/services`, looked up at the moment they are shown (sections 2b and 2c). Wilson edits them on Agility's Services, Connectors & Accessories page, required pairings included, and a change is in the answer within about ten minutes. **The appendix at the end of this file is a picture from 11/12 and is out of date. Build nothing from it.**
- **Brand rules.** Wilson keeps them in Agility, on Website Brand Rules, and nowhere else (12/21). **For a model**, the stock lookup already follows them: `inquireOnly`, `offer.kind: "quote"`, and `outlet` for an open-box unit that may be sold. Follow those fields for anything about a model. **For a brand** (its landing page, its brand page, whether it belongs on the site, what Wilson carries from it), read `GET /api/shop/brand-rules` (section 1f). Keep no list of brands or brand rules in the website's own code.

### What the website asked for on 12/21, and where each stands

| Asked for | Where it stands |
| --- | --- |
| A delivery ZIP check at `GET /api/shop/delivery-area?zip=` | **Answered since 12/21** (section 1d): `delivers`, `fee`, `area`, `city`, and `message` to show when Wilson does not deliver there. Before 12/21 that address did not exist, so the site was getting nothing back. The fee is the one set for that ZIP in Agility, and it is the fee the checkout charges. |
| A call that lists open delivery days for a ZIP | **The same call.** `delivery.days`, `pickup.days` and `delivery.sameDay`. They are the lists the checkout schedules from. |
| The handoff to take add-ons per line and the ZIP | **It does** (section 2a): `items[].addons` as ids and quantities, and `zip`. |
| The handoff to take delivery or pickup, the delivery day, and the customer's name, email, phone and address | **Built 12/21**, with sign-in on the website: `fulfillment`, `pass`, `client` and `returnUrl`. See `website-sign-in-handoff.md`. A pickup cannot include installation: Agility takes it off and tells the client. |
| Guest checkout | **Kept, and now possible on the website too** (`POST /api/shop/partner/register`). **There is no account to create.** A new shopper gives a phone number and a short form: name, how to reach them, and the delivery address. No password. A phone number Wilson already knows is asked for the last name, the password or the client code before its saved details are shown. |
| Which payment processor, and a call that creates the payment for the cart total | **Stripe. Nothing is charged at checkout, so there is no such call.** The checkout saves a card with Stripe's own card fields on the shop's page. A consultant confirms the order and the final total with the client, then charges it. |
| The card step on wilsonappliance.com | **Not offered. Andrew has not decided this.** |
| An email copy to the customer for orders and quote requests | **Not built.** Agility sends a customer nothing automated for either. The consultant who claims it makes the contact. |

## 1. Stock lookup — `GET https://shop.wilsonappliance.com/api/shop/stock?models=A,B,C`

Up to 50 model numbers per call (comma-separated; spacing, dashes and case don't matter). Plain GET, no key, no cookies. CORS is allowed for `wilsonappliance.com`, `www.wilsonappliance.com` and `wilsonappliancetestsite.netlify.app` (`SHOP_PARTNER_ORIGINS` in Render to change). Rate limit 120 calls per 10 minutes per address; responses are cacheable for 60 seconds. The site can call it from the browser on a product page or from a build step — either is fine.

```json
{
  "asOf": "2026-11-09T14:02:11.000Z",
  "mapAsOf": "2026-11-12T08:14:03.000Z",
  "paused": false,
  "shop": "https://shop.wilsonappliance.com",
  "models": [
    { "model": "WM4000HWA", "brand": "LG", "description": "4.5 cu. ft. Front Load Washer",
      "category": "Lau", "image": "https://shop.wilsonappliance.com/api/promo/photo/…",
      "inStock": true, "available": 5, "newUnits": 5, "outletUnits": 1, "outletOnly": false,
      "price": 899, "priceSource": "shop", "mapPrice": 899, "belowMap": false, "priceInCart": false, "expressEligible": true,
      "inquireOnly": false, "addUrl": "https://shop.wilsonappliance.com/shop.html?add=WM4000HWA" },
    { "model": "KDTM404KPS", "brand": "KitchenAid", "description": "44 dBA Dishwasher",
      "inStock": true, "available": 2, "newUnits": 2, "outletUnits": 0, "outletOnly": false,
      "price": null, "priceSource": null, "mapPrice": 1199, "belowMap": false, "priceInCart": true, "inquireOnly": false,
      "addUrl": "https://shop.wilsonappliance.com/shop.html?add=KDTM404KPS" },
    { "model": "KFDD948SSS", "brand": "KitchenAid", "description": "48\" Dual Fuel Range",
      "inStock": false, "available": 0, "newUnits": 0, "outletUnits": 0,
      "price": 9999, "priceSource": "map", "mapPrice": 9999, "belowMap": false, "priceInCart": false,
      "inquireOnly": false, "addUrl": null },
    { "model": "SRT486G", "brand": "Sub-Zero", "description": "…",
      "inquireOnly": true, "inStock": false, "available": 0, "price": null, "mapPrice": null, "priceSource": null, "priceInCart": false,
      "addUrl": null, "note": "Quoted in person — ask for a specialist." },
    { "model": "ZZZ123", "brand": "", "description": "", "inStock": false, "available": 0,
      "price": null, "mapPrice": null, "priceSource": null, "priceInCart": false, "inquireOnly": false, "addUrl": null }
  ]
}
```

How to read each model:

| Field | Meaning |
|---|---|
| `inStock`, `available` | Wilson's own ATS rule: **sealed** units on hand, not written to a ticket, not held or reserved to an order. Open-box and display units never count — they're `outletUnits`, and `outletOnly: true` means that's all there is (the `addUrl` still works; the shop puts the open-box unit in the cart and says so). |
| `price` with `priceInCart: false` | The manufacturer lets us advertise this price. Show it. |
| `price: null`, `priceInCart: true` | We sell it online but may not advertise the number. Show "See price in cart" and the button; the shop reveals it once it's in the cart. |
| `price` with `belowMap: true` | Our price is below the advertised floor; the number given *is* the floor. Show it with "our price is even lower in the cart." |
| `inStock: false` with a `price` and `priceSource: "map"` (**added 11/12**) | Not in stock — a special-order model. The number is the manufacturer's minimum advertised price (UMRP / MAP) from the RetailDeck floor table, which a dealer may always advertise. Show it as the price; there is no `addUrl`, so it goes through the site's own quote cart. Before 11/12 this came back `price: null`. |
| `inStock: false`, `price: null` | RetailDeck has no floor for that model number (or Agility has never heard of it). Show "Call for price" / request a quote. |
| `priceSource` | Where `price` came from: `"shop"` = Wilson's own selling price; `"map"` = the manufacturer's advertised floor; `null` = no advertised price. |
| `mapPrice` | The RetailDeck floor for the model whenever there is one, in stock or not — for a "list price" line or a strike-through. It never replaces the rules above: an in-stock model that is "see price in cart" still has `price: null`. Always `null` for inquire-only brands. |
| `mapAsOf` (top level) | When the floor table was last refreshed from RetailDeck (nightly). |
| `itemModel`, `displayModel` (**added 11/12**) | The model number swap — see below. `model` is always exactly what the site sent. |
| `inquireOnly: true` | A brand whose new product is quoted in person: Sub-Zero, Wolf, Cove, Gaggenau (a brand on *Show nothing* or *Show only open box* on Agility's **Website Brand Rules** grid, which took the place of "brands not sold online" on 12/9). No cart button for the new item; route to a specialist. Since 12/9 such a model can still carry an open-box unit in `outlet`: see *Open box on a brand quoted in person*, below. |
| `paused: true` (top level) | Online ordering is briefly paused; prices come back null. Show stock, hide buy buttons, point to the phone. |
| `expressEligible` | Qualifies for the same-day install program. |
| `servicesKey`, `brandServicesKey`, `panelReady`, `merchClass`, `merchSubclass` | Which installation services and install accessories go with this model — see 2b and 2c. Treat the two keys as opaque strings. |

### What to follow: `offer`, `outlet`, `flags` (added 12/1)

Every model in the answer now also says, in one place, what the checkout will do with it. These are the fields to build on; the ones above are kept as they were for the pages already using them.

```json
{ "model": "JVM3160RFSS",
  "offer":  { "kind": "in_stock", "price": 399, "priceInCart": false, "belowMap": false, "regularPrice": null, "buyOnline": true },
  "outlet": { "units": 1, "price": 329, "priceInCart": false, "belowMap": false, "buyOnline": true },
  "stockLevel": "low", "onFile": true, "discontinued": false,
  "flags": ["in_stock", "low_stock", "open_box"],
  "checkoutUrl": "https://shop.wilsonappliance.com/checkout?add=JVM3160RFSS" }
```

**`offer`** is the new item: what an ordinary cart line of this model gets at the checkout. It comes from the same rule the checkout runs, so the two cannot disagree.

| `offer.kind` | Means | `offer.price` |
|---|---|---|
| `in_stock` | Sealed units are in the building and sold online. | Wilson's price when it may be advertised. `null` with `priceInCart: true` when it may not ("See price in cart"). With `belowMap: true` the number is the advertised floor and the real price is lower in the cart. `regularPrice` is the price to strike through, when there is one. |
| `special_order` | Not in stock. It can be ordered in, and the checkout takes a card for it in the online scheduling area. | The manufacturer's advertised price. This is the price the checkout charges. |
| `quote` | Priced by a consultant. `reason` says why: `specialist` (a brand quoted in person), `price` (no advertised price on file), `unknown` (Agility has no record of the model), `discontinued`, or `area` (a special order for a ZIP in the wider delivery area). | Always `null`. |
| `paused` | The shop is briefly paused. Show stock, no prices, no buy button. | `null` |

`buyOnline` is true when a card can be taken online for it: `in_stock` and `special_order`, unless the ZIP given is outside both delivery areas. `checkoutUrl` is there exactly when `buyOnline` is.

**`outlet`** is the open-box offer, separate from the new item, or `null`. It has its own price. To sell it, send the line to the checkout with `outlet: true` (section 2a). Showing it is optional: a site that shows new items only can ignore it.

**Open box on a brand quoted in person (12/9).** Sub-Zero, Wolf, Cove and Gaggenau are approved for clearly labelled open-box sales online, and Wilson has set them to *Show only open box*. For one of their models with an open-box unit in the building, the lookup now answers:

```json
{ "model": "CL3650UFDSP", "brand": "Sub-Zero", "inquireOnly": true,
  "inStock": false, "available": 0, "price": null, "mapPrice": null, "addUrl": null,
  "note": "Quoted in person — ask for a specialist.",
  "offer":  { "kind": "quote", "reason": "specialist", "price": null, "buyOnline": false },
  "outlet": { "units": 1, "price": 8999, "priceInCart": false, "belowMap": false, "buyOnline": true },
  "flags": ["not_sold_online", "open_box"], "checkoutUrl": null }
```

- **Everything about the new item is as it was:** `inquireOnly: true`, no price, no `addUrl`, no `checkoutUrl`, `offer.kind: "quote"`. A website that does nothing shows these models exactly as before.
- **`outlet` is the one thing that can be sold.** To sell it, send the line to the checkout with `outlet: true` (section 2a) and label it **Open Box** wherever it shows: the label is the condition of the approval. A plain line of the same model still leaves as a specialist quote.
- **Only units ePASS marks open-box.** Floor models and new-in-box closeouts of these brands are never in `outlet` or anywhere else in these calls.
- **The flags list (1c)** carries such a model with `"flags": ["open_box"]` and `outletPrice`. The in-stock list (1b) does not carry it: it has no sealed stock sold online.
- A brand on *Show nothing* (Wolf Gourmet today) keeps `outlet: null`.

Wilson can move a brand between steps at any time, so follow the fields, not a list of brand names.

**`closeout`** (added 12/1) is `null`, or `{ "units": 2, "price": 1999, "priceInCart": false, "belowMap": false, "buyOnline": true }` when some of the model's sealed units are **closeouts**: new, sealed units Wilson has given their own lower price. Call them "Closeout", which is the word the Express shop and the checkout use. They are not a separate offer the way open-box is:

- They are already inside `available` / `newUnits`, and an ordinary line at the checkout takes them, lowest price first. There is nothing to send to ask for one.
- `closeout.price` follows the same advertising rule as every other price here. With `belowMap: true` it is the advertised floor and the closeout's real price shows in the cart.
- `offer.closeout: true` means the unit behind `offer`'s price is a closeout: label the offer "Closeout". When it is absent and `closeout` is not `null`, the offer shows the ordinary units' price and the closeouts are a lower price waiting in the cart.
- The flag is `closeout`. A model can carry `in_stock`, `closeout` and `open_box` together.
- **The Express shop's Outlet (12/3)** now lists closeouts beside open-box and floor-model units, under "Outlet — Open Box, Display & Closeouts", each closeout labelled "Closeout · New in Box". Nothing in these calls moved for it: `outlet` is still the open-box offer and `closeout` is still its own object. A website that wants the same Outlet page takes the models whose flags include `open_box` or `closeout`.
- **A closeout on a model that is not discontinued is held to the model's MAP / UMRP (12/3).** The floor is the model's own MAP or UMRP level in ePASS when it has one, the same one its ordinary units use. Before 12/3 a closeout could be compared with the published MAP feed alone, so a closeout priced between the two could go out as an advertisable price. It now goes out as `price` = the MAP / UMRP with `belowMap: true` and `priceInCart: true` (flag `lower_in_cart`), and the real price shows in the cart. A closeout on a discontinued model still sends its own price. What the checkout charges did not change.

**The price fix (12/1).** A model with both sealed and open-box units used to return the lower of the two as `price`, which could be the open-box unit's, while the cart sold a sealed unit at its own price. `price` now follows the sealed units whenever there are any, and the open-box unit's price is in `outlet`. Where open-box is all there is (`outletOnly: true`) the first-shape `price` is still that unit's, as before; `offer` describes the new item (a special order or a quote).

**`flags`** are short keys for chips and filters. Any of:

| Flag | Chip it stands for |
|---|---|
| `in_stock` | In Stock |
| `low_stock` | Low Stock (one to three sealed units; `stockLevel` is `in`, `low` or `none`, never a count) |
| `price_in_cart` | See price in cart |
| `lower_in_cart` | The price shown is the advertised floor; ours is lower in the cart |
| `same_day` | Qualifies for the same-day install program |
| `special_order` | Special Order |
| `quote` | Request a Quote |
| `not_sold_online` | A brand quoted in person |
| `open_box` | An open-box unit is available |
| `closeout` | Some of its sealed units are closeouts, at their own price (`closeout`, above) |
| `discontinued` | Marked discontinued in Wilson's catalog |
| `not_on_file` | Agility has no record of this model number (`onFile: false`) |

### With a ZIP: `&zip=78620` (added 12/1)

Add the shopper's ZIP and every answer is judged by where the order is going. The top of the answer gains `area`, and each model gains `availability`.

```json
"area": { "zip": "78620", "area": "express", "canOrderOnline": true, "specialOrders": true, "fee": 49.95, "message": "" }

"availability": {
  "delivery": { "available": true, "schedule": "pick", "earliest": { "date": "2026-12-03", "label": "Thursday, December 3" } },
  "pickup":   { "available": true, "schedule": "pick", "earliest": { "date": "2026-12-01", "label": "Tuesday, December 1" } } }
```

| `area.area` | What changes |
|---|---|
| `express` (the online scheduling area) | Nothing: this is also what the answer assumes when no ZIP is sent. |
| `extended` (the wider delivery area) | `special_order` becomes `quote` with `reason: "area"`. In-stock delivery has `schedule: "call"` and no day: Wilson reaches out to set one. |
| `none` | `buyOnline` is false for everything, `checkoutUrl` is null, delivery and pickup are both unavailable, and `area.message` is the call-or-text sentence to show. `offer` still says what is in stock and at what price. |

`schedule` is `pick` (the shopper picks a day; `earliest` is the first one on offer, with `sameDay: true` when it is today), `call` (Wilson sets the day), or `together` (a special order: one delivery once it has arrived, no day yet). `availability` is `null` for a quote. It describes that model on its own; a cart of several follows its slowest line. A ZIP that isn't five digits is ignored.

### The model number swap (Miele)

A Miele is a material number in ePASS and NetSuite (`12496980`) and a model name everywhere a person sees it (`G 5892 SCVi SL`). Agility uses the same rule as Inventory Lookup: when NetSuite's *Display Name* for an item is different from its item number, that name is the model people know.

- **Ask by either one.** `?models=G 5892 SCVi SL` and `?models=12496980` return the same stock, price and services. Spacing, dashes and case don't matter (`g5892scvisl` works).
- **`model`** comes back exactly as sent, so the site can match the answer to its own row. **`itemModel`** is the number ePASS knows (`12496980`); **`displayModel`** is the name to show (`G 5892 SCVi SL`), blank for a model that has no swap.
- **`addUrl` and the cart handoff use the item number**, so an in-stock Miele goes into the shop cart as in stock whichever way the site named it.
- **MAP price** is looked up under the name the site sent, the item number and the display name — RetailDeck lists some under one, some under the other.
- If two items share one display name (colour variants), the one with stock answers.
- A name is only swapped when it is not a real item number of its own, so an ordinary model is never redirected.

**Separating models:** use commas. A piece with spaces in it is read as one model when it is a name Agility knows; otherwise it is split on the spaces, as before.

Never in this response: unit ids, serials, cost, location, or anything about a customer.

**Why there is no "all prices" download.** The floor table is RetailDeck's data (about 108,000 models) and reaches Agility through a private link; this lookup answers for the models a page actually shows, 50 at a time, and is rate-limited. Republishing the whole table from a public address would hand RetailDeck's file to anyone who found it.

### 1b. Everything in stock, in one call — `GET /api/shop/stock/in-stock`

For an "Availability → In Stock" filter the site needs the whole list, not 50 at a time. This returns every model number with sealed stock sellable online right now — no prices, no counts — as `{ asOf, count, models: ["WM4000HWA", …] }`. Same origins as the stock lookup, no rate limit (it's served from a precomputed snapshot), cacheable for two minutes; the list changes at most every 15 minutes with the ePASS feed. Match on the model number with spacing, dashes and case removed. `warming: true` with an empty list means the server just restarted and hasn't built its first snapshot yet (under a minute); treat it as "unknown," not "nothing in stock."

### 1c. Flags for the whole catalog, in one call — `GET /api/shop/stock/flags` (added 12/1)

For chips and filters across a whole category or a build step, where 50 models at a time is not enough. Every model with a unit to sell right now, with the same flags as the lookup:

```json
{ "asOf": "2026-12-01T14:02:11.000Z", "count": 1184, "paused": false,
  "models": [
    { "model": "JVM3160RFSS", "price": 399, "outletPrice": 329, "flags": ["in_stock", "low_stock", "open_box"] },
    { "model": "SHE53C85N", "flags": ["in_stock", "low_stock", "price_in_cart"] },
    { "model": "12496980", "displayModel": "G 5892 SCVi SL", "price": 2199, "flags": ["in_stock"] } ] }
```

Flags here are `in_stock`, `low_stock`, `price_in_cart`, `lower_in_cart`, `same_day`, `closeout` (12/1) and `open_box`. `price` is the sealed units' price and is present only when it may be advertised; `outletPrice` likewise for the open-box unit. A level, never a count. `displayModel` is the name the website knows a swapped model by (Miele). A model that isn't in the list has nothing in the building: ask the lookup for its `offer`. Same origins as the lookup, cacheable for two minutes; `warming: true` with an empty list means the server just restarted (treat as unknown). While `paused` is true the prices and price flags are left out.

### 1d. What a ZIP can do — `GET /api/shop/availability?zip=78620` (added 12/1)

For the "Delivering to 78620" line and anything that depends on where the shopper is, without naming a model.

```json
{ "zip": "78620", "area": "express", "city": "Dripping Springs",
  "canOrderOnline": true, "specialOrders": true,
  "delivery": { "available": true, "name": "White Glove Delivery + Haul Away", "fee": 49.95, "note": "…",
                "schedule": "pick",
                "days": [ { "date": "2026-12-03", "label": "Thursday, December 3" }, … ],
                "scheduleNote": "You'll receive a 4-hour arrival window two business days before your selected day.",
                "sameDay": { "days": [ { "date": "2026-12-01", "label": "Today — same-day delivery & install", "sameDay": true }, … ],
                             "programDays": "Monday–Saturday", "orderBy": "11 AM", "note": "For models flagged same_day." } },
  "pickup": { "available": true, "name": "Customer Pickup", "fee": 0, "days": [ … ], "note": "…" },
  "message": "", "paused": false }
```

| `area` | `canOrderOnline` | `specialOrders` | Delivery | Pickup |
|---|---|---|---|---|
| `express` | yes | yes | `schedule: "pick"` with the days on offer | the pickup days on offer |
| `extended` | yes | no (they become quotes) | that ZIP's own `fee`, `schedule: "call"`, no days | the pickup days on offer |
| `none` | no | no | `available: false` | `available: false`; show `message` |

**The delivery ZIP call: `GET /api/shop/delivery-area` (added 12/21).** The plain answer to "do you deliver here, and for how much", from the delivery ZIP table Wilson keeps in Agility.

```json
GET /api/shop/delivery-area?zip=78620
{ "zip": "78620", "delivers": true, "area": "express", "city": "Dripping Springs",
  "fee": 49.95, "schedule": "pick", "standardFee": 49.95, "message": "" }

GET /api/shop/delivery-area
{ "count": 212, "standardFee": 49.95,
  "zips": [ { "zip": "78610", "delivers": true, "area": "express", "city": "Buda", "fee": 49.95, "schedule": "pick" }, … ] }
```

- **`fee` is the delivery fee for that ZIP**: the one Wilson set for it, or `standardFee` where none is set. It is what the checkout charges. `null` when `delivers` is false. A fee of `0` is free delivery, not a missing fee.
- `area` and `schedule` mean what they mean above: `express` and `pick` (the shopper picks a day), `extended` and `call` (Wilson sets the day), `none`.
- With no `zip`, the answer is every ZIP Wilson delivers to, in order, for a fee table. A ZIP that is not in it is not delivered to.
- **Do not copy the table into the site.** Wilson changes fees in Agility and the answer follows within five minutes. Hold the one-ZIP answer no longer than a minute and the table no longer than five.
- The days on offer are not in this call. They are in `/api/shop/availability`, which also carries the same fee as `delivery.fee`.
- Same origins and limit as `/api/shop/availability`. A ZIP that isn't five digits answers `400`.

`city` is filled in when the ZIP is on the delivery list with one, and blank otherwise. The days are the same lists the checkout schedules from, including closed days and holidays, so a day shown on the website is a day the checkout offers. They move through the day (same-day and same-day pickup have cutoffs), so do not hold them longer than a minute. `sameDay` applies only to models flagged `same_day` and is `null` when the program is off or the ZIP is outside the scheduling area. 120 calls per 10 minutes per address; a missing or short ZIP answers `400`.

### 1e. The website's model list, for Wilson's catalog check (added 12/21)

Wilson compares the website's catalog with NetSuite every day: a model the website lists that NetSuite has no item for (it shows no price and no stock on the site), a model in stock that the website does not list, and a brand or category that differs. For that Agility needs to know what the website lists.

**Publish one JSON file from the site build**, at any address on the website, and give Wilson the address:

```json
{ "models": [
    { "model": "WM4000HWA", "brand": "LG", "category": "Washers", "type": "Front Load" },
    { "model": "G 5892 SCVi SL", "brand": "Miele", "category": "Dishwashers", "type": "" } ] }
```

- **Every model the site lists**, once each, up to 60,000. `model` as the site shows it. `category` and `type` in the site's own words, the same names as `catalog-conventions.md`.
- Four more fields are read when they are there (below). Anything else in the file is ignored.
- It must be served over `https` from `wilsonappliance.com`, `www.wilsonappliance.com` or the test site, as `application/json`, without a redirect and without a sign-in. It holds nothing private: it is the site's own catalog.
- Agility reads it once a day. Rebuild it with the site.

**For Google (added 12/27): each model's page, photo and title.** Andrew, 12/27: "we need to build the second one for all of the products that wilsonappliance.com has". Merchant Center found the website's products by reading its pages, and flags most of them for a missing price or availability. Agility now builds Google a product file for the website, `https://shop.wilsonappliance.com/merchant-feed-website.xml`, with the price and stock the checkout goes by. Agility does not know a model's address or photo on the website, so the list carries them:

```json
{ "models": [
    { "model": "WM4000HWA", "brand": "LG", "category": "Washers", "type": "Front Load",
      "url": "https://www.wilsonappliance.com/lg/27-inch-front-load-washer-wm4000hwa/",
      "image": "https://www.wilsonappliance.com/images/lg/wm4000hwa-1200.jpg",
      "title": "27\" Front Load Washer",
      "gtin": "012345678905" } ] }
```

| Field | What to send |
| --- | --- |
| `url` | The model's own product page: `https`, on `www.wilsonappliance.com` or `wilsonappliance.com`. The canonical address, the one in the sitemap. A path (`/lg/…/`) is read as a page on the site the list is served from. |
| `image` | The model's main photo: an `https` address, on the website or on an image service. The largest plain one the site has: the product alone, with no text, badge, border or watermark over it. Merchant Center is flagging photos today as too small and as carrying an overlay. |
| `title` | The product's name as the page has it, 150 characters at most. Agility puts the brand in front and the model number behind when the title lacks them. |
| `gtin` | Optional. The barcode (UPC or EAN), digits only, when the site has it. One with a wrong check digit is not sent to Google. |

- **A model without `url` or `image` is still on the list** for the catalog check. It only stays out of Google's file.
- **Which models reach Google is Agility's side**: a listed model with sealed stock, at a price that may be advertised. The website sends every model and decides nothing. See `docs/shop/website-merchant-feed.md`.
- **The page must agree with the file.** The price and "In Stock" the page shows come from the stock lookup (section 1), which is where the file's come from, so they do. Google checks the page: a price that only appears after a click, or not at all, gets the product disapproved.
- **Keep the list fresh.** Agility believes a list for three days after it last read it. After that Google's file answers "try again" until the list is back, and Google keeps what it had.

**Until the file exists** Agility works from the model numbers the site's pages already ask the stock lookup about (section 1), so nothing has to be built for the first two checks. The brand and category checks need the file. From those lookups Agility keeps the model number only.

### 1f. Brand rules — `GET /api/shop/brand-rules` (added 12/21)

Wilson's rules for every brand, as they stand on Agility's Website Brand Rules page. Wilson changes them there and only there. No key. Callable from the website's addresses, like the stock lookup.

```json
{ "asOf": "2026-12-21T23:10:00.000Z", "pricingLive": false,
  "brands": [
    { "brand": "Example Brand", "shows": "map", "promoCodes": true,
      "lifestyleImagesApproved": "Yes", "needsLandingPage": true, "addToSite": false,
      "brandPage": "https://www.wilsonappliance.com/example-brand/",
      "carries": { "appliancesIndoor": true, "appliancesOutdoor": false, "cabinetryIndoor": false, "cabinetryOutdoor": false, "sinksFaucets": false, "countertops": false, "hardware": false },
      "pricing": { "onSite": true, "strikethrough": "MSRP", "selling": "MAP" } } ] }
```

| Field | What it means |
| --- | --- |
| `brand` | Wilson's name for the brand, the one the stock lookup uses. A to Z. Each brand once. |
| `shows` | `none`: nothing of the brand is sold online. `open_box`: only clearly labelled open-box units. `map`: the usual rule, any price in the cart and the advertised floor on the page. `any`: any price on the page. **The stock lookup already applies this to every model**; it is here so a brand page can say the right thing without a model in hand. |
| `promoCodes` | `false` when promo codes leave the brand out. |
| `lifestyleImagesApproved` | `"Yes"`, `"Pending"`, `"No"`, or `""` when Wilson has not said. Use a brand's lifestyle images only on `"Yes"`. |
| `needsLandingPage`, `addToSite` | Wilson's ticks: the brand should have a landing page; the brand should be added to the site. |
| `brandPage` | The brand's page on the website when Wilson has entered it, always `https`, or `""`. |
| `carries` | What Wilson carries from the brand. |
| `pricing` | What Wilson has chosen for the brand's prices (changed on 12/21, evening: it was four yes/no switches for a few minutes). `onSite`: prices on the site at all. `selling`: the price to show as the selling price, `"MSRP"`, `"UMRP"` or `"MAP"`. `strikethrough`: the higher price to show struck through beside it, `"MSRP"`, `"UMRP"`, or `""` for none; it is always above `selling` (MSRP over UMRP over MAP). **Not in force yet** while `pricingLive` is `false`: until it is `true`, show what `offer` says (section 1) and nothing else. |

- **Read it when a page is built or shown, and hold it five minutes at most.** A change in Agility is in the answer within about a minute.
- **Archived brands are left out.** Wilson archives a brand it is not working with. `GET /api/shop/brand-rules?archived=1` lists them too, and every entry then has `archived: true` or `false`.
- **A brand that is not in the list** is one Wilson has archived or does not know. Build no brand page for it. Its models still follow the stock lookup (section 1), which is what decides whether anything of the brand may be shown or sold.
- **A price still comes only from the stock lookup.** Nothing here is a price, and nothing here makes a model buyable: `inquireOnly`, `paused` and `offer` decide that.
- The answer never holds Wilson's distributor, asset links, notes or sales rep contacts. Do not ask for them here.

### 1g. Product descriptions — `GET /api/shop/descriptions` (added 12/29)

Wilson's own description of a model, split into pieces a page can use. They come from NetSuite, where Wilson keeps them, so a correction made there shows up here within minutes. **Words only: no price, no stock.** Use the stock lookup for those.

```
GET https://shop.wilsonappliance.com/api/shop/descriptions?models=WM4000HWA,KDTM404KPS     (up to 200 model numbers)
GET https://shop.wilsonappliance.com/api/shop/descriptions/all                              (every model on your list that has one)
```

```json
{ "asOf": "2026-12-29T15:40:00.000Z", "count": 1, "missing": ["KDTM404KPS"],
  "models": [
    { "model": "WM4000HWA", "brand": "LG",
      "headline": "27\" Front Load Washer",
      "features": ["4.5 Cu. Ft.", "TurboWash 360", "Steam"],
      "more": ["12 Wash Cycles", "5 Temperatures", "ENERGY STAR"],
      "text": "27\" Front Load Washer, 4.5 Cu. Ft., 12 Wash Cycles, 5 Temperatures, TurboWash 360, Steam, ENERGY STAR",
      "summary": "LG WM4000HWA 27\" Front Load Washer: 4.5 Cu. Ft., TurboWash 360, Steam, 12 Wash Cycles, 5 Temperatures, ENERGY STAR." } ] }
```

| Field | What it is | Where it belongs |
| --- | --- | --- |
| `model` | The model number exactly as you asked for it (or as your list has it) | Your key |
| `headline` | What the product is | Under the model number on the product page, and on each card of a listing page |
| `features` | Up to three points that say the most about this model | Bullets above the specification table |
| `more` | The remaining points, in order | A "More about this model" list |
| `text` | The whole description | `description` in the page's Product markup (schema.org), with `sku`/`mpn` = the model, `brand`, and the UPC you already have |
| `summary` | One line, 155 characters or fewer, always ending on a whole point | `<meta name="description">` and the Open Graph description. It can be empty when the headline alone is too long: fall back to your own |

**The one rule that makes this worth doing: put the words in the HTML the server sends.** A search engine that fetches `/laundry/washers/` today gets the heading and the sort controls and no products; a product page gets its specification table and nothing else. Text that the browser fetches after the page loads may never be read. So fetch descriptions when the site is built (or on the server, cached), not from the visitor's browser.

- **For a build:** call `/all` once. It answers with every model on the list you already give Agility (section 1e) that has a description: `listed` is how many models your list has, `count` how many of them are answered. It is `503` with `Retry-After` when your list has not been read in three days; ask by model number then.
- **By number:** `missing` lists the models asked for that have no description. A model with none is simply absent from `models`: show the page as it is today.
- **A model shown under another number** (the Miele swap) is found either way, and comes back under the number you asked for.
- Answers may be cached for five minutes (`Cache-Control: public, max-age=300`). 120 calls per 10 minutes per address, counted apart from the stock lookup.
- Browser calls from wilsonappliance.com are allowed (CORS), for a preview or an admin tool. Not for the pages themselves, for the reason above.
- The descriptions are Wilson's wording. Show them as they are: no rewriting into claims the list does not make, and no manufacturer copy pasted beside them as if it were Wilson's.

**On listing pages**, the first page of products should be in the HTML as real links (`<a href>` to each product page), each with its `headline`. That alone gives Washers words about washers and gives a search engine a path to every product that is not the sitemap.

## 2. Hand a cart to the shop — `POST https://shop.wilsonappliance.com/api/shop/handoff`

This is the way to do it from the website's own cart. POST the shopping list, get a token and a URL, send the shopper there:

```
POST /api/shop/handoff          Content-Type: application/json
{ "items": [ { "model": "WM4000HWA", "qty": 1 }, { "model": "DLEX4000W", "qty": 1 } ],
  "zip": "78737", "source": "website", "ref": "cart-8f2a" }

200 → { "token": "k3Jx…", "url": "https://shop.wilsonappliance.com/shop.html?cart=k3Jx…",
        "expiresAt": "2026-11-16T14:02:11.000Z",
        "items": [ { "model": "WM4000HWA", "qty": 1, "inStock": true, "available": 5, "inquireOnly": false }, … ] }
```

Up to 20 lines, 10 of each; `zip`, `source` and `ref` are optional (`ref` is whatever the site wants to find the cart by later). Tokens last 7 days, can be opened more than once (a shopper may reload), and nothing in them is personal. CORS, rate limit and origins are the same as the stock lookup; 60 handoffs per 10 minutes per address. Send `msrp` if you like; the shop ignores it — special-order lines never show a price.

**Send every cart line, in stock or not (11/9).** Each line in the response carries `inStock`, `available`, `inquireOnly` and `special: true` when it isn't on the floor. In the shop:

- In-stock lines are picked as real units and sold exactly as before.
- Lines that aren't in stock — and inquire-only brands (Sub-Zero, Wolf, Cove, Gaggenau) — go in the cart as **Special order** with "Request pricing" where the price would be. They get the same installation and connector prompts (when the product has them) and the same delivery-or-pickup choice as in-stock lines. Nothing about them is charged.
- If the cart holds both kinds, checkout runs as today for the in-stock lines (card on file, team confirms) and the special-order lines leave as **one quote request that names the order number**. If the cart is special-order only, the button reads **Request pricing**: the shopper still signs in or registers (that profile is the customer on the quote), no card step, and the request is filed on its own.
- Either way the quote goes to DIBS: a claimable flag on every consultant's dashboard and an unclaimed row on the Quote Follow-Up board, with the add-ons, delivery choice and the shopper's profile attached. The customer gets nothing automated; the consultant who claims it calls.

The shop no longer has a ZIP gate at the door (11/19): the ZIP is asked in the cart, and there are three areas (section 1d). A shopper whose ZIP is outside both delivery areas cannot check out or request pricing from the shop or the checkout, so **quotes for a ZIP with `area: "none"` should still go through the quote request below**, not the handoff. Everywhere else, send everything to the handoff.

If a model sold between the website and the click, it simply arrives as a special-order line and the cart says so. When the order (or the quote) is filed, the handoff row records what it became, so "did the website cart convert?" is a query, not a guess.

Why a token rather than a long URL: the list and its options never live in an address, the link can't be edited to add items, the website doesn't have to know how the shop names anything, and every cart that came from the website is on record with its source.

**Also fine for texts and ads:** `shop.html?add=MODEL,MODEL*2` builds a cart straight from a plain link (the `addUrl` in the stock lookup). Same behaviour, no record.

Also available from earlier: `?dept=`, `?sub=`, `?brand=`, `?q=` deep links (see landing.md).

## 2a. Send the cart straight to checkout — `view: "checkout"` (11/30)

The website's cart can go to a checkout page of its own instead of the Express shop: nothing but the order, when it can arrive, who the shopper is and the card on file. It is the same handoff call with three additions.

```
POST /api/shop/handoff          Content-Type: application/json
{ "view": "checkout",
  "items": [
    { "model": "WM4000HWA", "qty": 1,
      "addons": [ { "id": "washer-standard-install", "qty": 1 },
                  { "id": "washer-fill-hoses-5ft-stainless", "qty": 1 } ] },
    { "model": "SHP78CM5N", "qty": 2 },
    { "model": "JVM3160RFSS", "qty": 1, "outlet": true } ],
  "zip": "78620", "source": "website", "ref": "cart-8f2a" }

200 → { "token": "k3Jx…",
        "url":         "https://shop.wilsonappliance.com/checkout?cart=k3Jx…",
        "checkoutUrl": "https://shop.wilsonappliance.com/checkout?cart=k3Jx…",
        "expiresAt": "…", "items": [ … as before, each with its addons … ] }
```

| Field | What it does |
|---|---|
| `view: "checkout"` | `url` points at the checkout. Leave it out and `url` is the Express shop, exactly as before. `checkoutUrl` is returned either way. |
| `items[].addons` | The installation and parts the shopper picked on the website: `id` from `/api/shop/services` and a `qty`. **Ids and quantities only.** A price or a name sent with them is dropped, and so is an id Agility doesn't know. |
| `items[].outlet` | `true` asks for an open-box unit of that model instead of a sealed one. Use it only where the site is offering the open-box unit. |

Send the shopper to `url` as an ordinary page navigation. It cannot be shown inside a frame on the website: Agility's pages refuse to load in one. Limits, origins, the 7-day life of a token and `zip` / `source` / `ref` are the same as section 2.

**What the checkout does with each line.** Agility decides this when the page opens and again at the card step and at the order, so the website never has to.

| The line is… | The shopper sees | What happens |
|---|---|---|
| **In stock** (sealed units in the building) | "In stock" and Wilson's own price, the same in-cart price the Express shop shows | Sold. The unit is held the moment the order is placed. |
| **Not in stock**, with an advertised price on file, and the delivery ZIP is in the online scheduling area | "Special order" and the manufacturer's advertised price (the stock lookup's `mapPrice`) | Sold at that price with the card on file. |
| **Not priced online**: `inquireOnly` brands, no advertised price, a model Agility has no record of, a discontinued model, or a special order headed to the wider delivery area | "Priced by a consultant", no price | Leaves as a quote request with the order (or alone, with no card step, when nothing else is in the cart). |

Asking for more than is in stock splits the line: two asked and one in the building is one "In stock" and one "Special order".

**Three areas, by the ZIP the order is going to** (the shopper's saved delivery address once they have one; the ZIP typed on the page before that, and for pickup):

| Area | What can be ordered | How it is scheduled |
|---|---|---|
| Online scheduling area | In stock and special order | In stock only: the shopper picks a delivery day (or a pickup day). Anything on special order: no day is picked. The whole order is **delivered together**, on a day a consultant sets with the client once everything has arrived. |
| Wider delivery area (a ZIP with a fee on Online Shop Orders) | In stock only; special orders become consultant quotes | No day is picked. Wilson reaches out to schedule. That ZIP's own delivery fee applies. |
| Outside both | Nothing | The page says to call or text. No card step. |

**Services.** What arrives in `addons` is shown under its appliance and priced from Agility's list. An installation that can't happen without a part (`requires`, section 2c step 2) brings the first offered alternative when none was sent, and the shopper can switch to another. One installation per appliance at most. The shopper can add or remove services on the checkout page too, so the website does not have to ask if it would rather not. Delivered appliances with no installation get the "Uncrate, set in place" line at no charge. Accessory products sold by model number (section 2c, "Made for your LG") are sent as lines of their own.

**The shopper, the card and the order** are the Express shop's own: the same profile (a shopper already signed in to the shop is signed in here), the same card-on-file step (nothing is charged; a consultant confirms the order and the final total first), the same order on Online Shop Orders, with the special-order lines listed and the order marked *Deliver together*. The handoff row records the order number it became. Opening the same link again after that says the cart was already sent.

**What to show on the website so it matches the checkout.** Follow `offer` from the stock lookup (section 1): it is worked out by the checkout's own rule. `in_stock` with a `price`: that price. `in_stock` with `priceInCart`: "See price in cart". `special_order`: `offer.price`, which is what the checkout charges. `quote`: no price. For the open-box unit, `outlet.price`, and send that line with `outlet: true`. Send the shopper's ZIP with the lookup (`&zip=`) once the site knows it, so a special order headed to the wider area already reads as a quote.

**Without a handoff.** `https://shop.wilsonappliance.com/checkout?add=MODEL,MODEL*2` opens the same checkout from a plain link (texts, ads, a "Buy now" button). No services, no record.

**To test** on the staging site: post a handoff with `view: "checkout"` and open `url`. The models, the quantities and the services should be on the page; change the ZIP to one in the wider area and one outside both to see the other two answers.

## 2b. Services & delivery prices for the website's own cart — `GET /api/shop/services`

The website's cart (the quote path, and any address the Express shop won't sell to) should show the same installation, connector and delivery prices the shop does, regardless of ZIP. This returns them — Wilson's own prices, so they're public — from the same file the shop checkout uses:

```json
{ "addons": {
    "connectors": [ { "id": "dryer-vent-kit", "name": "Dryer Vent Kit", "price": 27.95, "taxable": true, "description": "", "durationMin": null }, … ],
    "installs":   [ { "id": "washer-standard-install", "name": "Washer - Standard Install", "price": 79.95, "taxable": true, "description": "", "durationMin": 30 }, … ],
    "accessories": [ { "id": "dryer-steam-kit", "name": "Dryer Steam Kit", "price": 24.95, "taxable": true, "description": "", "durationMin": null }, … ],
    "byKey":      { "2112": { "installs": ["washer-standard-install", "washer-condo-install", "stacking-kit-add-on-install"],
                              "connectors": ["washer-fill-hoses-5ft-rubber", "washer-fill-hoses-5ft-stainless", "washer-fill-hoses-10ft-stainless"],
                              "accessories": [] },
                    "1330-panel": { "installs": ["dishwasher-with-panel-install"], "connectors": ["dishwasher-install-kit", "universal-nema-5-15-cord"], "accessories": [] }, … },
    "byCategory": { "Washers|Front Load": "2112", "Washers": "2112", "Dishwashers": "1330", … },
    "requires":   { "washer-standard-install": [ ["washer-fill-hoses-5ft-stainless", "washer-fill-hoses-10ft-stainless"] ], … },
    "byBrand":    { "LG|2112": { "installs": [], "connectors": [], "accessories": [], "products": ["WDP6W"], "exclude": [] } },
    "products":   { "WDP6W": { "model": "WDP6W", "brand": "LG", "description": "…", "merchSubclass": "Front Load Pedestals and Risers",
                               "inStock": true, "available": 3, "inquireOnly": false } } },
  "delivery": { "id": "white-glove-delivery", "name": "White Glove Delivery + Haul Away", "price": 49.95, "regularPrice": 89.95, "note": "…", "scheduleNote": "…" },
  "pickup":   { "id": "customer-pickup", "name": "Customer Pickup", "price": 0 },
  "uncrate":  { "id": "uncrate-set-in-place", "name": "Uncrate, set in place", "price": 0, "description": "…" },
  "taxRate": 0.0825, "taxNote": "…", "areaNote": "…" }
```

(`byBrand` and `products` are empty until a brand row is made in Agility; the LG pedestal above is an illustration of the shape.)

**Three kinds (12/1).** Every item is a **service** (`installs`: the installation or labor), a **connector** (`connectors`: a generic part the connection needs) or an **accessory** (`accessories`: anything else that goes with the product). The kind belongs to the item and Wilson can change it, so an id can move from one list to another; look ids up at the moment they are shown. `addons.accessories` and the `accessories` array on every `byKey` and `byBrand` entry are new and start empty. A `byKey` entry may also carry `products`: accessory products (model numbers) given to that class or subclass for every brand.

**What a brand does not get (12/1).** `byBrand[…].exclude` lists ids that brand is not offered even though the `byKey` set has them (a brand that takes its own installation instead of the standard one). Take those ids out of the `byKey` lists before adding the brand's own. It starts empty.

How to use it: take a model's `servicesKey` from the stock lookup (also on every handoff line) and show `byKey[servicesKey].installs` and `.connectors` as the choices for that line. **Treat `servicesKey` as an opaque string.** (Since 11/10 it is the NetSuite merchandise subclass code, e.g. `2112`, sometimes with a refinement suffix — `1330-std`, `1330-panel`, `1330-pro`, `1330-drawer` — chosen on our side from the model's finish and brand so a stainless dishwasher is offered only the standard install, a panel-ready built-in only the "with panel" install, a Cove or Miele the pro install, a Fisher & Paykel DishDrawer the drawer install. Every key, plain or suffixed, is in `byKey`; the stock lookup also returns the readable `merchClass` / `merchSubclass` names and `panelReady` (`true` / `false` / `null` when NetSuite has no finish on file). Older product-code keys are still answered by `byKey` through the changeover.)

**Brand additions (11/10).** A second map, `addons.byBrand`, holds what a particular brand adds for a subclass — its pedestal, stacking kit, detergent. Each stock-lookup and handoff line carries `brandServicesKey` (e.g. `"LG|2112"`, blank when there is nothing); show `byBrand[brandServicesKey].installs` and `.connectors` alongside the `byKey` set (same ids, same catalog), and `.products` — model numbers — as accessory products. `addons.products[model]` gives `{ brand, description, inStock, available, inquireOnly }` for each; an in-stock one is sold like any model (price and `addUrl` from the stock lookup), an out-of-stock one belongs on the quote path. Treat `brandServicesKey` as opaque too.

A model has a key whenever NetSuite has classified it, which is nearly the whole site catalog. For the rest, fall back to `addons.byCategory`: a map from the website's own category and Type names — `"Ranges|Dual Fuel"`, `"Dryers|Front Load Gas"`, `"Dishwashers"` — to a `servicesKey`. Try `"Category|Type"` first, then `"Category"`. Names are exactly as the site's catalog-conventions.md spells them. Categories with no installation on file (Trash Compactors, Disposals, Steam Closets, Irons…) aren't in the map; show no install choices for those. `requires[installId]` lists groups where one connector must accompany that install (the shop pre-ticks the first and locks it — the whole rule is in 2c). A line with no install gets the free "Uncrate, set in place." Add delivery or pickup once per cart. Cache it for ten minutes. Send the chosen add-ons on the quote request as `items[].addons: [{ id, name, qty, price }]` so the consultant sees exactly what was picked at what price, and `fulfillment: { "method": "delivery" | "pickup" }` for the cart's choice.

Outside the delivery area the prices still show; the quote is simply flagged "outside delivery area" on your side and a consultant sorts the delivery out with the customer. (A sell-but-schedule-manually zone is a later round.)

## 2d. What each service includes — `GET /api/shop/scope-of-work` (added 12/22)

Andrew, 12/22: "We need to build a popup drawer for each installation, delivery, and connector to explain the exact inclusions and exclusions (scope of work) so clients know what they are getting. I'd love if it was a few bullets so it is easy to scan. We need these to be in place for in cart and in the checkout screen." The checkout has the drawer. **The cart on wilsonappliance.com needs the same one, from this call.**

No key. Callable from the website's addresses, like the stock lookup.

```json
{ "scopes": {
    "dishwasher-standard-install": { "included": ["…", "…", "…"], "excluded": ["…", "…"] },
    "delivery": { "included": ["…"], "excluded": ["…"] } } }
```

| Key | What it is |
| --- | --- |
| an add-on's `id` | The same id `GET /api/shop/services` gives for an installation, a connector or an accessory. |
| `delivery` | The delivery choice (White Glove Delivery + Haul Away). |
| `pickup` | Customer pickup. |
| `uncrate` | The free "Uncrate, set in place" line under a delivered appliance with no installation. |

- **Show a "What's included" link only for an id that is in `scopes`.** Wilson writes and approves each one in Agility, and an id is missing until that is done. On the day this was built none were approved, so the answer was `{ "scopes": {} }`.
- **The drawer:** the item's name as the title, then **Included** and **Not included**, each a short list. `included` always has at least one bullet; `excluded` may be empty, and then that heading is left out. Up to 8 bullets a list, 160 characters each, plain text.
- **Show the words as they are.** Do not reword, shorten, merge or add to them, and keep no copy in the website's code: this is what Wilson is committing to, and Wilson changes it in Agility.
- Read it when the cart is shown and hold it five minutes at most. A change in Agility is in the answer within a minute.
- Opening the drawer must not add, remove or select anything.

## 2e. Take the cart back from the checkout — `GET /api/shop/handoff/<token>/cart` (added 12/22)

Andrew, 12/22: "It would be ideal if the client modified the order on shop.wilsonappliance.com and then pressed the newly named "back to shopping" link, the updated services and connectors would be visible (handed back to the main site as the latest cart)."

**What Agility does.** Every change a client makes in the checkout (an installation or connector added or removed, a quantity, an appliance removed, delivery or pickup, the day) is written back to the handoff the website created. The checkout's links to the website are now named **Back to shopping**, and when the handoff carried a `returnUrl` they go to it with the cart's token added: `https://www.wilsonappliance.com/cart/?cart=<token>`.

**What the website does.** When its cart page opens with `?cart=<token>`, and whenever it shows a cart for which it still holds a handoff token, it reads the cart back and replaces its own with it:

```json
{ "ok": true, "placed": false, "changed": true, "updatedAt": "2026-12-23T04:10:00.000Z",
  "lines": [ { "model": "ABC123", "qty": 1, "addons": [ { "id": "dishwasher-standard-install", "qty": 1 }, { "id": "dishwasher-install-kit", "qty": 1 } ] } ],
  "fulfillment": { "method": "delivery", "date": "2027-01-05" }, "zip": "78620" }
```

| Field | What it means |
| --- | --- |
| `lines` | The whole cart as the checkout last had it: `model` (the number the handoff answered with as `itemModel`), `qty`, `addons` by id, and `outlet: true` on an open-box line. **Replace the website's cart with this list.** A model that is not in it was removed in the checkout. An empty list means the client emptied the cart. |
| `changed` | `false`: the checkout never changed anything, so `lines` is exactly what the website sent. `true`: it has been written back at least once. |
| `fulfillment` | Delivery or pickup and the day as last chosen: `date` is `YYYY-MM-DD`, `"later"` or `""`. Left out when neither side has chosen. |
| `placed` | `true` once the cart has become an order: `lines` is then empty. Clear the cart, as for `?placed=1`. |
| `updatedAt` | When the checkout last wrote it, or when the handoff was made. |

- **No prices and nothing about the client** are in it. Price the lines the usual way, from the stock lookup and `/api/shop/services`.
- **Pickup carries no installation.** When the client chose pickup in the checkout, the installations were taken off there, so they are not in `lines`.
- The token is the one `POST /api/shop/handoff` answered with. It lasts 7 days. An unknown or expired one answers 404: keep the website's own cart.
- After taking the cart back, drop `?cart=` from the address, so a reload does not read it again over something the client has since changed on the website.
- The next **Checkout** makes a new handoff as before. Nothing needs to be sent back to Agility about the old one.
- The browser's own Back button returns to the website with no `?cart=`. Reading the cart back whenever the cart page is shown and a token is held covers that.

## 2c. Add-on services & connectors — the full logic

*Added 11/12. Everything the Express shop does between "this appliance is in the cart" and "here is the total", written out so the website's own cart can behave the same way from the same data. Nothing in this section needs to be hard-coded on the site: every list, price, pairing and key comes from `GET /api/shop/services` and changes there the moment Wilson changes it on Online Shop Orders. The tables in the appendix are a picture of the defaults, for reading — not something to copy into code.*

### The pieces

| Kind | Where it is in the response | What it is | Price and tax |
|---|---|---|---|
| **Installation service** | `addons.installs[]` | Labor by Wilson's install team ("Dishwasher - Standard Install"). Carries `durationMin`. | Wilson's price. `taxable` is per item: labor on freestanding product is taxed, built-in labor is not. |
| **Connector** (install accessory) | `addons.connectors[]` | The generic part an install uses: cord, fill hoses, gas kit, vent kit, water line. | Wilson's price, taxable. |
| **Accessory** (12/1) | `addons.accessories[]` | Anything else that goes with the product and is never needed to connect it. Empty until Wilson files something as one. | Wilson's price; `taxable` per item. |
| **Accessory product** | `products` on a `byBrand` entry (that brand) or a `byKey` entry (every brand), described in `addons.products` | A real model with its own stock: a pedestal, a stacking kit, the maker's detergent. | Priced and stocked like any model — through the stock lookup, never from this list. |
| **Uncrate, set in place** | `uncrate` | A $0 line that says what happens at the door when no installation was chosen. | $0, not taxed. |
| **Delivery / pickup** | `delivery`, `pickup` | Once per cart. | Delivery is taxed; pickup is free. |

Every install and accessory has an `id`. Most are readable slugs (`washer-standard-install`); an ePASS misc charge that Wilson has assigned on Shop Orders arrives as `misc:<ePASS code>`. Treat ids as opaque strings and never build one.

### Where a model's set comes from (Agility's side — the site never has to repeat this)

Agility works out one `servicesKey` per model and the site only looks the key up. For the record, the key is chosen like this, first match wins:

1. **Merch subclass.** NetSuite's merchandise subclass for the model (`2112 Front Load Washing Machine`). A model NetSuite has not classified falls back to the subclass its ePASS product code translates to. No subclass → no key.
2. **Brand or model exception** inside the subclass. Today there are three, all dishwashers: Bosch `SHV…` / `SGV…` models are panel-ready (`1330-panel`), Fisher & Paykel `DD…` models take the DishDrawer install (`1330-drawer`), and Cove, Miele, Gaggenau and Thermador take the pro install (`1330-pro`).
3. **Finish.** Where a subclass has both a no-panel and a with-panel install (dishwashers, built-in refrigeration, columns, undercounter, ice machines, warming drawers), NetSuite's Primary Finish decides: "Panel Ready", "Panel Required" or "Integrated" → the with-panel install only (`…-panel`); any real finish → the no-panel install only (`…-std`); no finish on file, or a placeholder → the plain key, which offers both and lets the shopper say.
4. Otherwise the plain subclass code.

What each subclass offers is edited in Agility on **Services, Connectors & Accessories** (a whole class, one subclass, or a drop for one subclass; and the same for one brand, including taking an item away for that brand), along with each item's kind and each service's required parts (see `services-map.md`). Until someone edits there, the shop runs on `data/shop-addons.json`. Either way the result is what `byKey`, `byBrand` and `requires` return.

### Step 1 — what to offer on one cart line

For each appliance line:

1. **Find the key.** Use the line's `servicesKey` (stock lookup, handoff response). If it is blank, look up `addons.byCategory["Category|Type"]`, then `addons.byCategory["Category"]`, using the site's own category and Type names. Still nothing → this line has no add-ons; go straight to the uncrate rule below.
2. **Base set.** `base = addons.byKey[key]` → `{ installs: [ids], connectors: [ids], accessories: [ids], products?: [models] }`.
3. **The brand's rows.** `brand = addons.byBrand[line.brandServicesKey]` → `{ installs, connectors, accessories, products, exclude }`. Usually there is none. First take every id in `brand.exclude` out of the three base lists (12/1); then the brand's own lists add to what is left.
4. **Show four groups, in this order** (these are the shop's headings; a group with nothing in it is not shown):
   - **Installation services** — `base.installs`, then any `brand.installs` not already listed.
   - **Required Install Accessories** — `base.connectors`.
   - **Accessories** (12/1) — `base.accessories`, then `base.products` (accessory products for every brand).
   - **Made for your {brand}** — `brand.connectors` and `brand.accessories` that are not already in the base lists, then `brand.products` (accessory products, below).
5. **Resolve each id** against `addons.installs`, `addons.connectors` and `addons.accessories` for its name and price. An id that is in neither list is skipped silently — that is how a misc charge ePASS has retired drops out. If every group comes up empty, there is nothing to ask.

Keep the order the arrays come in; it is the order Wilson assigned them, the usual choice first. Each row is a checkbox with the name and the price. Nothing is ticked to begin with. The shop's lead-in reads "Installation and required accessories for your {brand} {model}", with "(panel-ready)" after the model when the line's `panelReady` is `true`, and the two buttons are **No thanks** and **Add selected**.

A shopper may tick more than one install on the same appliance. Many sets are a main install plus optional extras — a gas range offers the range install *and* a gas conversion; a front-load washer the standard install, the condo install, and the stacking-kit install — so the installs are checkboxes, not a single choice.

### Step 2 — the accessories an install cannot happen without

`addons.requires[installId]` is a list of **groups**. Each group is a list of accessory ids meaning "one of these":

```json
"dryer-standard-install": [ ["dryer-cord", "universal-gas-install-kit"], ["dryer-vent-kit"] ]
```

reads: a dryer install needs a cord **or** a gas kit, **and** a vent kit. The rule, applied every time a box changes:

1. Take every install that is currently ticked on this line and collect its groups.
2. **Narrow each group to the accessories actually on screen for this line.** A group with nothing on screen does not apply. This step is what makes one rule work for every product: the same dryer install on an electric dryer (offers the cord, not the gas kit) requires the cord; on a gas dryer it requires the gas kit; on a ventless dryer (no vent kit offered) the vent-kit group simply falls away. An induction range is offered the pro install without a gas kit for the same reason.
3. For each group that is left, **one accessory must be ticked.** If none is, tick the first one in the group's order.
4. **Lock the one that satisfies the group** — it cannot be unticked while the install is ticked — and label it "Required with your install".
5. Where a group has alternatives (5 ft or 10 ft stainless hoses), the shopper may choose the other one; the site should **move** the tick and the lock to it, so the line ends up with exactly one from the group. *(The Express shop's own prompt today leaves the first one ticked as well when the alternative is chosen, and the shopper takes the extra off in the cart. The site should swap.)*
6. Untick the install and its locks come off; whatever is ticked stays ticked and can now be removed.

Accessories that no ticked install requires are ordinary optional checkboxes (the rubber hoses, the dryer steam kit, the range cord on a dual-fuel range). An accessory can also be bought with no install at all — a shopper who hooks up their own dryer still needs the cord.

`requires` is enforced by the page, not by the server: Agility prices whatever add-ons arrive. The site should not let a cart leave with an install and none of its required accessories.

### Step 3 — in the cart

- **Every add-on belongs to the appliance it was chosen for.** In the shop each add-on line carries the appliance's line id, and is listed under that appliance. Two washers in one cart can have different choices.
- **Quantity.** Each add-on goes in at 1, with − and + on its line. Agility accepts 1 to 20 of an add-on per appliance.
- **Removing the appliance removes its add-ons with it**, and the shop says which ones went ("Removed Washer - Standard Install, Washer Fill Hoses - 5ft Stainless along with it").
- **Removing a required accessory.** If taking away the last unit of an accessory would leave an install on the same appliance with nothing from that group, the shop asks first: "{accessory} is required for {install}. Removing it will also remove that installation from your order. Remove both?" Yes removes both; no leaves the cart alone. If another accessory from the same group is still on the line (the 10 ft hoses), the removal goes through without a question.
- **Removing an install** leaves its accessories in the cart; each can then be taken off on its own. If that was the appliance's last install, the shop says "Installation removed — the appliance will be uncrated and set in place instead."
- **How each line is described under its name:** "Professional installation" for an install; "Required install accessory" for an accessory that appears in any `requires` group; "Accessory" for the rest.

### Uncrate, set in place

On a **delivery** order, every appliance that has **no install** chosen for it gets the free `uncrate` line under it, so the order tells the customer and the warehouse what will happen at the door. Per appliance, not per cart: a washer with an install and a dryer without one shows the uncrate line under the dryer only. Not shown on a pickup order, and not shown under an accessory product (a pedestal or a box of detergent is not uncrated and set in place). The shopper never picks it or removes it — it appears and disappears as installs are added and taken away, and Agility adds it to the order itself.

### Accessory products ("Made for your LG")

`byBrand[key].products` is a list of model numbers; `addons.products[model]` describes each: `{ brand, description, merchSubclass, inStock, available, inquireOnly }`.

- **In stock** → it is sold like any model. Get its price and `addUrl` from the stock lookup (prices are never in the services list), and add it to the cart as **a line of its own**, not as an add-on under the appliance. The shop offers it only while a sealed unit is on hand, shows "in stock" beside it, and reveals the price once the appliance is in the cart.
- **Not in stock** → the shop does not offer it at all. On the website's quote cart it can be shown and added as a quote line.
- Do not offer a product that is already in the cart, or the appliance to itself.
- Products are never required, never locked, and never get an uncrate line.

### Delivery, pickup, tax and the total

One delivery choice per cart: `delivery` (White Glove Delivery + Haul Away, `price`, with `regularPrice` to strike through) or `pickup` (free, no delivery fee, no uncrate lines). The total the shop shows, and Agility recomputes at checkout:

```
items      = sum of appliance prices (accessory products included — they are appliances here)
addons     = sum of add-on price × qty
taxable    = items
           + add-ons whose `taxable` is true (price × qty)
           + delivery fee
           − promo discount (the shop only; a quote has none)
tax        = round(taxable × taxRate, 2)          taxRate is 0.0825
total      = items + addons + delivery − discount + tax
```

Two worked examples at today's prices:

| | Front-load washer, delivered | Built-in dishwasher, delivered |
|---|---|---|
| Appliance | $899.00 | $1,199.00 |
| Install | Washer - Standard Install $79.95 (taxable) | Dishwasher - Standard Install $179.95 (**not** taxable) |
| Required accessory | Fill hoses, 5 ft stainless $29.95 | Dishwasher Install Kit $29.95 |
| Delivery | $49.95 | $49.95 |
| Taxable amount | $1,058.85 | $1,278.90 |
| Tax at 8.25% | $87.36 | $105.51 |
| **Total** | **$1,146.21** | **$1,564.36** |

Outside the delivery area the same prices are shown; a consultant settles delivery with the customer.

### What travels where

| Path | What happens to the add-ons |
|---|---|
| **Quote request** (`POST /api/shop/quote-request`) | Send them on each line: `items[].addons: [{ "id", "name", "qty", "price" }]`, plus `fulfillment: { "method": "delivery" \| "pickup" }` for the cart. Up to 12 add-ons per line, quantity 1–20. Agility stores them **as sent** — name and price included — so the consultant sees what the shopper picked at the price the site showed, and adds them into the estimate on the lead. Nothing is charged. |
| **Handoff to the checkout** (`POST /api/shop/handoff` with `view: "checkout"`, section 2a) | Send them on each line: `items[].addons: [{ "id", "qty" }]`. Ids and quantities only: Agility prices them from its own list, adds a required part that is missing, and shows them under their appliance. Nothing else about them needs to be repeated on the checkout page. |
| **Handoff to the Express shop** (`POST /api/shop/handoff`, no `view`) | The handoff carries **models and quantities only**. Add-ons chosen on the website do not travel; the shop asks its own "Complete the setup" question when the cart arrives, and prices everything itself. So for in-stock lines headed to the shop, the site does not need to ask at all — and if it does, the shopper is asked twice. *As built today the shop opens that question for one appliance when several arrive together (the last one added); special-order lines keep an "Add installation" button in the cart, in-stock lines do not.* |
| **Special-order lines inside the shop** | Same prompt, same pairing rules. Their add-ons are shown with prices but are **quoted, not charged**: they are left out of the card total and leave with the quote request for that line. |
| **In-stock order in the shop** | Add-ons are sent as `{ id, qty, itemId }`. Agility ignores any id it does not know, takes every price from its own list (never from the page), adds the uncrate lines, and computes tax and total as above. |

A quote-request line with add-ons:

```json
{ "model": "DLEX4000W", "qty": 1,
  "addons": [ { "id": "dryer-standard-install", "name": "Dryer - Standard Install", "qty": 1, "price": 79.95 },
              { "id": "dryer-cord",             "name": "Dryer Cord",               "qty": 1, "price": 29.95 },
              { "id": "dryer-vent-kit",         "name": "Dryer Vent Kit",           "qty": 1, "price": 27.95 } ] }
```

### What can change without notice

Prices, names, which installs a subclass offers, brand additions, the required pairings, the delivery offer and the tax rate are all Wilson's to change, and a change on Online Shop Orders is live in the response within about ten minutes. So: fetch the list (cache it ten minutes, not longer), look everything up by id and key at the moment it is shown, and do not store a price, a name or a map on the site.

## 3. Quote request → DIBS — `POST https://shop.wilsonappliance.com/api/shop/quote-request`

For the website's own quote cart: models that aren't in stock (ordered), special orders, or a shopper whose ZIP is outside the delivery area. Same CORS/origins as above; 20 requests per hour per address.

```
POST /api/shop/quote-request        Content-Type: application/json
{ "customer": { "firstName": "Pat", "lastName": "Lee", "email": "pat@example.com", "phone": "512-555-1212",
                "zip": "78666", "city": "San Marcos", "address": "", "contactMethod": "Text" },
  "items": [ { "model": "PRD364WDHU", "qty": 1, "color": "Stainless", "notes": "" } ],
  "notes": "Kitchen remodel, need it by January",
  "reason": "out_of_area",            // out_of_stock · out_of_area · special_order · other
  "source": "website", "ref": "quote-91c" }

200 → { "ok": true, "reference": "5bzDrClUXXYQvgIU", "inArea": false,
        "items": [ { "model": "PRD364WDHU", "qty": 1, "brand": "Thermador", "description": "…",
                     "inStock": false, "available": 0, "inquireOnly": false } ] }
```

Required: first and last name, a 10-digit phone, a valid email, a 5-digit ZIP, at least one model (up to 25 lines, 20 each). `contactMethod` is `Text`, `Email` or `Phone Call`. Field errors come back as `400 { error }` in plain words the site can show.

What happens in Agility: the request is recorded; every sales consultant gets a claimable **Website Quote Request** flag on their dashboard (first DIBS wins, the rest disappear — the same lead mechanics as a service client lead); an unclaimed **WEBSITE QUOTE** row appears on the Quote Follow-Up board with the items, reason and ZIP, and it becomes the claimer's when they take DIBS; the floor gets one email with reply-to set to the customer. It shows on the DIBS Lead Report like any other lead. **Nothing automated goes to the customer** — the consultant who claims it makes the contact — so the website should show its own thank-you ("a Wilson consultant will reach out within one business day") and may show the `reference`.

The response tells the site what Agility knows about each line (brand, description, whether it's in stock after all, `inquireOnly` for Sub-Zero/Wolf/Cove/Gaggenau) in case it wants to say "good news — this one's in stock" before the consultant calls.

## What the website should not do

Hold or display a price for longer than a minute, compute a price itself, or show a buy button for anything with `inquireOnly` or `paused`. The one exception (12/9): an open-box unit in `outlet` with `buyOnline: true` may have its own button on an `inquireOnly` model, labelled Open Box and sent as an `outlet: true` line. The shop re-prices at checkout regardless, so the worst case is a stale number on a card, not a wrong charge.

## Appendix — the add-on defaults, written out

**Out of date: do not build from this.** Every list and pairing below is a picture taken on 11/12. Since 12/1 Wilson edits them in Agility, and `GET /api/shop/services` is the only place to read them.

*A picture of `data/shop-addons.json` as of 11/12, generated from the file with the same code the shop uses to build `byKey`. This is what the shop offers until someone edits the map on Online Shop Orders; after that the live `GET /api/shop/services` response is the truth and this page may be behind. For reading and review — the site should not copy any of it.*

### A. Installation services (62)

| id | Name | Price | Taxable | Minutes |
|---|---|---|---|---|
| `kalamazoo-cabinet-installation` | Kalamazoo Cabinet Installation | $199.95 | no | 120 |
| `coffee-system-non-plumbed-install` | Coffee System - Non-Plumbed Install | $99.95 | no | 60 |
| `coffee-system-plumbed-install` | Coffee System - Plumbed Install | $149.95 | no | 105 |
| `cooktop-standard-install` | Cooktop - Standard Install | $139.95 | no | 60 |
| `pro-rangetop-install` | Pro Rangetop Install | $189.95 | no | 90 |
| `cooktop-modular-standard-install` | Cooktop - Modular Standard Install | $124.95 | no | 75 |
| `door-reversal-freestanding-refrigerator` | Door Reversal - Freestanding Refrigerator | $29.95 | yes | 45 |
| `dishwasher-standard-install` | Dishwasher - Standard Install | $179.95 | no | 60 |
| `dishwasher-with-panel-install` | Dishwasher - With Panel Install | $219.95 | no | 75 |
| `pro-dishwasher-install` | Pro Dishwasher Install | $299.95 | no | 75 |
| `dish-drawer-install` | Dish Drawer Install | $249.95 | no | 90 |
| `outdoor-grill-standard-install` | Outdoor Grill - Standard Install | $249.95 | no | 90 |
| `outdoor-grill-kalamazoo-install` | Outdoor Grill - Kalamazoo Install | $389.95 | no | 120 |
| `outdoor-sideburner-install` | Outdoor Sideburner Install | $69.95 | no | 60 |
| `grill-access-door-drawer-install` | Grill Access Door/Drawer Install | $79.95 | no | 45 |
| `built-in-ice-machine-install` | Built-In Ice Machine Install | $449.95 | no | 90 |
| `built-in-ice-machine-install-with-panel` | Built-In Ice Machine Install - With Panel | $599.95 | no | 105 |
| `washer-standard-install` | Washer - Standard Install | $79.95 | yes | 30 |
| `washer-condo-install` | Washer - Condo Install | $179.95 | yes | 45 |
| `dryer-standard-install` | Dryer - Standard Install | $79.95 | yes | 30 |
| `dryer-condo-install` | Dryer - Condo Install | $179.95 | yes | 45 |
| `side-vent-dryer-add-on-install` | Side Vent Dryer - Add-On Install | $99.95 | yes | 30 |
| `dryer-door-reversal` | Dryer - Door Reversal | $29.95 | yes | 30 |
| `stacking-kit-add-on-install` | Stacking Kit - Add-On Install | $49.95 | yes | 30 |
| `pedestal-basic-add-on-install` | Pedestal - Basic - Add-On Install | $24.95 | yes | 30 |
| `pedestal-washer-add-on-install` | Pedestal - Washer - Add-On Install | $79.95 | yes | 30 |
| `gas-conversion-cooktop` | Gas Conversion - Cooktop | $129.95 | no | 45 |
| `gas-conversion-rangetop` | Gas Conversion - Rangetop | $179.95 | no | 45 |
| `gas-conversion-all-gas-range` | Gas Conversion - All-Gas Range | $249.95 | yes | 45 |
| `gas-conversion-dual-fuel-range` | Gas Conversion - Dual-Fuel Range | $199.95 | yes | 45 |
| `gas-conversion-dryer` | Gas Conversion - Dryer | $149.95 | yes | 30 |
| `microwave-with-trim-kit-install` | Microwave - With Trim Kit Install | $159.95 | no | 60 |
| `microwave-countertop-no-trim-kit` | Microwave - Countertop, No Trim Kit | $19.95 | yes | 15 |
| `microwave-drawer-install` | Microwave Drawer Install | $159.95 | no | 60 |
| `over-the-range-microwave-install` | Over-the-Range Microwave Install | $169.95 | no | 60 |
| `microwave-built-in-install` | Microwave - Built-In Install | $149.95 | no | 60 |
| `oven-single-install` | Oven - Single Install | $159.95 | no | 60 |
| `oven-double-install` | Oven - Double Install | $199.95 | no | 90 |
| `oven-steam-non-plumbed-install` | Oven - Steam, Non-Plumbed Install | $129.95 | no | 75 |
| `oven-steam-plumbed-install` | Oven - Steam, Plumbed Install | $179.95 | no | 105 |
| `oven-speed-install` | Oven - Speed Install | $139.95 | no | 60 |
| `oven-pizza-countertop-install` | Oven - Pizza, Countertop Install | $129.95 | yes | 30 |
| `oven-pizza-built-in-install` | Oven - Pizza, Built-In Install | $329.95 | no | 90 |
| `range-standard-electric-install` | Range - Standard Electric Install | $89.95 | yes | 45 |
| `range-standard-gas-install` | Range - Standard Gas Install | $89.95 | yes | 60 |
| `range-pro-install` | Range - Pro Install | $299.95 | yes | 90 |
| `refrigerator-freestanding-install` | Refrigerator - Freestanding Install | $89.95 | yes | 45 |
| `refrigerator-built-in-no-panels-install` | Refrigerator - Built-In, No Panels Install | $299.95 | no | 120 |
| `refrigerator-built-in-with-panel-install` | Refrigerator - Built-In, With Panel Install | $379.95 | no | 150 |
| `refrigerator-built-in-column-stainless-install` | Refrigerator - Built-In Column, Stainless Install | $379.95 | no | 120 |
| `refrigerator-built-in-column-with-panel-install` | Refrigerator - Built-In Column, With Panel Install | $399.95 | no | 150 |
| `refrigerator-undercounter-built-in-no-panel-install` | Refrigerator - Undercounter Built-In, No Panel Install | $79.95 | no | 75 |
| `refrigerator-undercounter-built-in-with-panel-install` | Refrigerator - Undercounter Built-In, With Panel Install | $129.95 | no | 90 |
| `refrigerator-undercounter-drawers-install` | Refrigerator - Undercounter Drawers Install | $139.95 | no | 90 |
| `built-in-vacuum-seal-drawer-install` | Built-In Vacuum Seal Drawer Install | $79.95 | no | 60 |
| `hood-under-cabinet-install` | Hood - Under Cabinet Install | $99.95 | no | 60 |
| `hood-wall-install` | Hood - Wall Install | $289.95 | no | 90 |
| `hood-island-install` | Hood - Island Install | $399.95 | no | 120 |
| `hood-liner-insert-install` | Hood Liner/Insert Install | $329.95 | no | 75 |
| `cattura-downdraft-install` | Cattura Downdraft Install | $399.95 | no | 120 |
| `warming-drawer-no-panel-install` | Warming Drawer - No Panel Install | $74.95 | no | 60 |
| `warming-drawer-with-panel-install` | Warming Drawer - With Panel Install | $99.95 | no | 75 |

### B. Install accessories (11)

| id | Name | Price | Taxable |
|---|---|---|---|
| `universal-nema-5-15-cord` | Universal NEMA 5-15 Cord | $12.95 | yes |
| `dryer-vent-kit` | Dryer Vent Kit | $27.95 | yes |
| `dryer-cord` | Dryer Cord | $29.95 | yes |
| `washer-fill-hoses-5ft-rubber` | Washer Fill Hoses - 5ft Rubber | $21.95 | yes |
| `washer-fill-hoses-5ft-stainless` | Washer Fill Hoses - 5ft Stainless | $29.95 | yes |
| `washer-fill-hoses-10ft-stainless` | Washer Fill Hoses - 10ft Stainless | $39.95 | yes |
| `dryer-steam-kit` | Dryer Steam Kit | $24.95 | yes |
| `range-cord` | Range Cord | $34.95 | yes |
| `dishwasher-install-kit` | Dishwasher Install Kit | $29.95 | yes |
| `universal-gas-install-kit` | Universal Gas Install Kit | $34.95 | yes |
| `refrigerator-water-supply-stainless` | Refrigerator Water Supply - Stainless | $21.95 | yes |

### C. What each `servicesKey` offers

An indented row (↳) is a refinement of the subclass above it: `-std` and `-panel` are chosen by the model's finish, the others by brand or model. A plain key that has `-std` / `-panel` rows under it is what a model gets when NetSuite has no finish on file — both installs, and the shopper says which.

| `servicesKey` | Subclass | Installs | Connectors |
|---|---|---|---|
| `1022` | Freestanding French Door | `refrigerator-freestanding-install` | `refrigerator-water-supply-stainless` |
| `1024` | Freestanding Quad Door | `refrigerator-freestanding-install` | `refrigerator-water-supply-stainless` |
| `1026` | Freestanding Side-by-side | `refrigerator-freestanding-install` | `refrigerator-water-supply-stainless` |
| `1028` | Single Door Bottom Mount | `refrigerator-freestanding-install`, `door-reversal-freestanding-refrigerator` | `refrigerator-water-supply-stainless` |
| `1030` | Compact | `refrigerator-freestanding-install`, `door-reversal-freestanding-refrigerator` | — |
| `1032` | Top Freezer | `refrigerator-freestanding-install`, `door-reversal-freestanding-refrigerator` | `refrigerator-water-supply-stainless` |
| `1036` | Upright Freezer | `refrigerator-freestanding-install`, `door-reversal-freestanding-refrigerator` | — |
| `1038` | Chest Freezer | `refrigerator-freestanding-install` | — |
| `1104` | Built-in Ice Machine | `built-in-ice-machine-install`, `built-in-ice-machine-install-with-panel` | `refrigerator-water-supply-stainless` |
| `1104-panel` | ↳ panel-ready finish | `built-in-ice-machine-install-with-panel` | `refrigerator-water-supply-stainless` |
| `1104-std` | ↳ real finish on file (not panel-ready) | `built-in-ice-machine-install` | `refrigerator-water-supply-stainless` |
| `1110` | All Refrigerator Column | `refrigerator-built-in-column-stainless-install`, `refrigerator-built-in-column-with-panel-install` | `refrigerator-water-supply-stainless` |
| `1110-panel` | ↳ panel-ready finish | `refrigerator-built-in-column-with-panel-install` | `refrigerator-water-supply-stainless` |
| `1110-std` | ↳ real finish on file (not panel-ready) | `refrigerator-built-in-column-stainless-install` | `refrigerator-water-supply-stainless` |
| `1114` | All Wine Column | `refrigerator-built-in-column-stainless-install`, `refrigerator-built-in-column-with-panel-install` | — |
| `1114-panel` | ↳ panel-ready finish | `refrigerator-built-in-column-with-panel-install` | — |
| `1114-std` | ↳ real finish on file (not panel-ready) | `refrigerator-built-in-column-stainless-install` | — |
| `1116` | Freezer Column | `refrigerator-built-in-column-stainless-install`, `refrigerator-built-in-column-with-panel-install` | `refrigerator-water-supply-stainless` |
| `1116-panel` | ↳ panel-ready finish | `refrigerator-built-in-column-with-panel-install` | `refrigerator-water-supply-stainless` |
| `1116-std` | ↳ real finish on file (not panel-ready) | `refrigerator-built-in-column-stainless-install` | `refrigerator-water-supply-stainless` |
| `1118` | Refrigerator with Combination Drawers | `refrigerator-built-in-no-panels-install`, `refrigerator-built-in-with-panel-install` | `refrigerator-water-supply-stainless` |
| `1118-panel` | ↳ panel-ready finish | `refrigerator-built-in-with-panel-install` | `refrigerator-water-supply-stainless` |
| `1118-std` | ↳ real finish on file (not panel-ready) | `refrigerator-built-in-no-panels-install` | `refrigerator-water-supply-stainless` |
| `1119` | Refrigerator with Refrigerator Drawers | `refrigerator-built-in-no-panels-install`, `refrigerator-built-in-with-panel-install` | `refrigerator-water-supply-stainless` |
| `1119-panel` | ↳ panel-ready finish | `refrigerator-built-in-with-panel-install` | `refrigerator-water-supply-stainless` |
| `1119-std` | ↳ real finish on file (not panel-ready) | `refrigerator-built-in-no-panels-install` | `refrigerator-water-supply-stainless` |
| `1120` | Refrigerator with Freezer Drawers | `refrigerator-built-in-no-panels-install`, `refrigerator-built-in-with-panel-install` | `refrigerator-water-supply-stainless` |
| `1120-panel` | ↳ panel-ready finish | `refrigerator-built-in-with-panel-install` | `refrigerator-water-supply-stainless` |
| `1120-std` | ↳ real finish on file (not panel-ready) | `refrigerator-built-in-no-panels-install` | `refrigerator-water-supply-stainless` |
| `1122` | Wine with Refrigerator Drawers | `refrigerator-built-in-column-stainless-install`, `refrigerator-built-in-column-with-panel-install` | — |
| `1122-panel` | ↳ panel-ready finish | `refrigerator-built-in-column-with-panel-install` | — |
| `1122-std` | ↳ real finish on file (not panel-ready) | `refrigerator-built-in-column-stainless-install` | — |
| `1124` | Built-in French Door | `refrigerator-built-in-no-panels-install`, `refrigerator-built-in-with-panel-install` | `refrigerator-water-supply-stainless` |
| `1124-panel` | ↳ panel-ready finish | `refrigerator-built-in-with-panel-install` | `refrigerator-water-supply-stainless` |
| `1124-std` | ↳ real finish on file (not panel-ready) | `refrigerator-built-in-no-panels-install` | `refrigerator-water-supply-stainless` |
| `1126` | Built-in Side-by-Side | `refrigerator-built-in-no-panels-install`, `refrigerator-built-in-with-panel-install` | `refrigerator-water-supply-stainless` |
| `1126-panel` | ↳ panel-ready finish | `refrigerator-built-in-with-panel-install` | `refrigerator-water-supply-stainless` |
| `1126-std` | ↳ real finish on file (not panel-ready) | `refrigerator-built-in-no-panels-install` | `refrigerator-water-supply-stainless` |
| `1128` | Built-in Single Door Bottom Mount | `refrigerator-built-in-no-panels-install`, `refrigerator-built-in-with-panel-install` | `refrigerator-water-supply-stainless` |
| `1128-panel` | ↳ panel-ready finish | `refrigerator-built-in-with-panel-install` | `refrigerator-water-supply-stainless` |
| `1128-std` | ↳ real finish on file (not panel-ready) | `refrigerator-built-in-no-panels-install` | `refrigerator-water-supply-stainless` |
| `1312` | Undercounter Refrigerator | `refrigerator-undercounter-built-in-no-panel-install`, `refrigerator-undercounter-built-in-with-panel-install` | `refrigerator-water-supply-stainless` |
| `1312-panel` | ↳ panel-ready finish | `refrigerator-undercounter-built-in-with-panel-install` | `refrigerator-water-supply-stainless` |
| `1312-std` | ↳ real finish on file (not panel-ready) | `refrigerator-undercounter-built-in-no-panel-install` | `refrigerator-water-supply-stainless` |
| `1316` | Undercounter Beverage Center | `refrigerator-undercounter-built-in-no-panel-install`, `refrigerator-undercounter-built-in-with-panel-install` | — |
| `1316-panel` | ↳ panel-ready finish | `refrigerator-undercounter-built-in-with-panel-install` | — |
| `1316-std` | ↳ real finish on file (not panel-ready) | `refrigerator-undercounter-built-in-no-panel-install` | — |
| `1318` | Undercounter Drawer Refrigerator | `refrigerator-undercounter-drawers-install` | — |
| `1320` | Undercounter Combination Drawers | `refrigerator-undercounter-drawers-install` | — |
| `1322` | Undercounter Freezer Drawers | `refrigerator-undercounter-drawers-install` | — |
| `1324` | Undercounter Wine Reserve | `refrigerator-undercounter-built-in-no-panel-install`, `refrigerator-undercounter-built-in-with-panel-install` | — |
| `1324-panel` | ↳ panel-ready finish | `refrigerator-undercounter-built-in-with-panel-install` | — |
| `1324-std` | ↳ real finish on file (not panel-ready) | `refrigerator-undercounter-built-in-no-panel-install` | — |
| `1330` | Built-in Dishwasher | `dishwasher-standard-install`, `dishwasher-with-panel-install` | `dishwasher-install-kit`, `universal-nema-5-15-cord` |
| `1330-drawer` | ↳ DishDrawer | `dish-drawer-install` | `dishwasher-install-kit`, `universal-nema-5-15-cord` |
| `1330-panel` | ↳ panel-ready finish | `dishwasher-with-panel-install` | `dishwasher-install-kit`, `universal-nema-5-15-cord` |
| `1330-pro` | ↳ Pro dishwasher | `pro-dishwasher-install` | `dishwasher-install-kit`, `universal-nema-5-15-cord` |
| `1330-std` | ↳ real finish on file (not panel-ready) | `dishwasher-standard-install` | `dishwasher-install-kit`, `universal-nema-5-15-cord` |
| `1340` | Dual Fuel Pro Range | `range-pro-install`, `gas-conversion-dual-fuel-range` | `universal-gas-install-kit`, `range-cord` |
| `1342` | Induction Pro Range | `range-pro-install` | `range-cord` |
| `1344` | All Gas Pro Range | `range-pro-install`, `gas-conversion-all-gas-range` | `universal-gas-install-kit` |
| `1346` | Specialty Pro Range | `range-pro-install` | — |
| `1348` | Dual Fuel Range | `range-standard-gas-install`, `gas-conversion-dual-fuel-range` | `universal-gas-install-kit`, `range-cord` |
| `1350` | Induction Range | `range-standard-electric-install` | `range-cord` |
| `1352` | All Gas Range | `range-standard-gas-install`, `gas-conversion-all-gas-range` | `universal-gas-install-kit` |
| `1354` | Electric Range | `range-standard-electric-install` | `range-cord` |
| `1356` | Gas Cooktop | `cooktop-standard-install`, `gas-conversion-cooktop` | `universal-gas-install-kit` |
| `1358` | Gas Downdraft Cooktop | `cooktop-standard-install`, `gas-conversion-cooktop` | `universal-gas-install-kit` |
| `1360` | Induction Cooktop | `cooktop-standard-install` | — |
| `1362` | Induction Downdraft Cooktop | `cooktop-standard-install` | — |
| `1364` | Specialty Cooktop | `cooktop-modular-standard-install` | — |
| `1366` | Electric Cooktop | `cooktop-standard-install` | — |
| `1368` | Electric Downdraft Cooktop | `cooktop-standard-install` | — |
| `1370` | Induction Rangetop | `pro-rangetop-install` | — |
| `1371` | Gas Rangetop | `pro-rangetop-install`, `gas-conversion-rangetop` | `universal-gas-install-kit` |
| `1372` | Specialty Rangetop | `pro-rangetop-install` | — |
| `1376` | Single Electric Wall Oven | `oven-single-install` | — |
| `1380` | Double Electric Wall Oven | `oven-double-install` | — |
| `1382` | Microwave Combo Oven | `oven-double-install` | — |
| `1384` | Steam Combo Oven | `oven-steam-non-plumbed-install`, `oven-steam-plumbed-install` | — |
| `1386` | Steam Oven | `oven-steam-non-plumbed-install`, `oven-steam-plumbed-install` | — |
| `1388` | Speed Oven | `oven-speed-install` | — |
| `1394` | Drop Down Door Microwave | `microwave-built-in-install` | — |
| `1396` | Drawer Microwave | `microwave-drawer-install` | — |
| `1398` | Over-the-Range Microwave | `over-the-range-microwave-install` | — |
| `1404` | Trim Kit Countertop Microwave | `microwave-countertop-no-trim-kit`, `microwave-with-trim-kit-install` | — |
| `1406` | Microwave Trim Kits | `microwave-with-trim-kit-install` | — |
| `1408` | Warming Drawer | `warming-drawer-no-panel-install`, `warming-drawer-with-panel-install` | — |
| `1408-panel` | ↳ panel-ready finish | `warming-drawer-with-panel-install` | — |
| `1408-std` | ↳ real finish on file (not panel-ready) | `warming-drawer-no-panel-install` | — |
| `1412` | Vacuum Drawer | `built-in-vacuum-seal-drawer-install` | — |
| `1426` | Undercabinet Hood | `hood-under-cabinet-install` | `universal-nema-5-15-cord` |
| `1428` | Wall Mount Hood | `hood-wall-install` | `universal-nema-5-15-cord` |
| `1430` | Island Mount Hood | `hood-island-install` | `universal-nema-5-15-cord` |
| `1432` | In-Ceiling Hood | `hood-island-install` | `universal-nema-5-15-cord` |
| `1434` | Telescopic Downdraft System | `cattura-downdraft-install` | `universal-nema-5-15-cord` |
| `1436` | Downdraft Modules | `cattura-downdraft-install` | `universal-nema-5-15-cord` |
| `1440` | Vacuum Seal Drawer | `built-in-vacuum-seal-drawer-install` | — |
| `1450` | Liner / Insert Hood | `hood-liner-insert-install` | `universal-nema-5-15-cord` |
| `1510` | Built-in Coffee Non-plumbed | `coffee-system-non-plumbed-install` | — |
| `1512` | Built-in Coffee Plumbed | `coffee-system-plumbed-install` | — |
| `1600` | Built-in Coffee System | `coffee-system-non-plumbed-install`, `coffee-system-plumbed-install` | — |
| `1850` | Chateau Cabinets | `grill-access-door-drawer-install`, `kalamazoo-cabinet-installation` | — |
| `2040` | Electric Dryer | `dryer-standard-install`, `dryer-condo-install`, `side-vent-dryer-add-on-install`, `dryer-door-reversal`, `stacking-kit-add-on-install` | `dryer-cord`, `dryer-vent-kit`, `dryer-steam-kit` |
| `2042` | Gas Dryer | `dryer-standard-install`, `dryer-condo-install`, `gas-conversion-dryer`, `side-vent-dryer-add-on-install`, `stacking-kit-add-on-install` | `universal-gas-install-kit`, `dryer-vent-kit`, `dryer-steam-kit` |
| `2044` | Ventless Dryer | `dryer-standard-install`, `dryer-condo-install`, `stacking-kit-add-on-install` | `dryer-cord` |
| `2046` | Drying Cabinet | `dryer-standard-install` | `dryer-cord` |
| `2110` | Top Load Washing Machine | `washer-standard-install`, `washer-condo-install` | `washer-fill-hoses-5ft-rubber`, `washer-fill-hoses-5ft-stainless`, `washer-fill-hoses-10ft-stainless` |
| `2112` | Front Load Washing Machine | `washer-standard-install`, `washer-condo-install`, `stacking-kit-add-on-install` | `washer-fill-hoses-5ft-rubber`, `washer-fill-hoses-5ft-stainless`, `washer-fill-hoses-10ft-stainless` |
| `2114` | Commercial Top Load Washer | `washer-standard-install`, `washer-condo-install` | `washer-fill-hoses-5ft-rubber`, `washer-fill-hoses-5ft-stainless`, `washer-fill-hoses-10ft-stainless` |
| `2116` | Commercial Front Load Washer | `washer-standard-install`, `washer-condo-install`, `stacking-kit-add-on-install` | `washer-fill-hoses-5ft-rubber`, `washer-fill-hoses-5ft-stainless`, `washer-fill-hoses-10ft-stainless` |
| `2140` | Unitized Washer and Dryer | `washer-standard-install` | `washer-fill-hoses-5ft-stainless`, `washer-fill-hoses-10ft-stainless`, `dryer-cord`, `dryer-vent-kit` |
| `2142` | Ventless All-in-one Washer and Dryer | `washer-standard-install` | `washer-fill-hoses-5ft-stainless`, `washer-fill-hoses-10ft-stainless` |
| `2214` | Front Load Pedestals and Risers | `pedestal-basic-add-on-install`, `pedestal-washer-add-on-install` | — |
| `2216` | Laundry Stacking Kits | `stacking-kit-add-on-install` | — |
| `8010` | Built-in Gas Grill | `outdoor-grill-standard-install`, `outdoor-grill-kalamazoo-install`, `outdoor-sideburner-install` | — |
| `8011` | Built-in Hybrid Grill | `outdoor-grill-standard-install`, `outdoor-grill-kalamazoo-install`, `outdoor-sideburner-install` | — |
| `8013` | Built-in Electric Grill | `outdoor-grill-standard-install`, `outdoor-grill-kalamazoo-install`, `outdoor-sideburner-install` | — |
| `8014` | Built-in Pellet Grill | `outdoor-grill-standard-install`, `outdoor-grill-kalamazoo-install`, `outdoor-sideburner-install` | — |
| `8019` | Built-in Specialty Grill | `outdoor-grill-standard-install`, `outdoor-grill-kalamazoo-install` | — |
| `8040` | Pizza Ovens | `oven-pizza-countertop-install`, `oven-pizza-built-in-install` | — |
| `8042` | Built-in Smoker Cabinet | `outdoor-grill-standard-install`, `outdoor-grill-kalamazoo-install` | — |
| `8056` | Flattop Griddles | `outdoor-grill-standard-install` | — |
| `8110` | Access Doors | `grill-access-door-drawer-install` | — |
| `8112` | Outdoor Storage Drawers | `grill-access-door-drawer-install` | — |
| `8114` | Outdoor Trash Bins | `grill-access-door-drawer-install` | — |
| `8116` | Outdoor Specialty Drawers | `grill-access-door-drawer-install` | — |
| `8210` | Outdoor Refrigerators | `refrigerator-undercounter-built-in-no-panel-install` | — |
| `8214` | Outdoor Warming Drawers | `warming-drawer-no-panel-install` | — |
| `8218` | Outdoor Ventilation | `hood-wall-install` | `universal-nema-5-15-cord` |
| `8224` | Outdoor Dishwashers | `dishwasher-standard-install` | `dishwasher-install-kit`, `universal-nema-5-15-cord` |

**Subclasses with nothing to offer** (no prompt; a delivered unit gets "Uncrate, set in place"): 1130 Built-in Refrigeration Panels; 1132 Built-in Refrigeration Accessories; 1212 Refrigerator Install Accessories; 1214 Refrigerator Water Filters; 1216 Refrigerator Air Filters; 1218 Refrigerator Door Bins and Shelves; 1328 Undercounter Door Panels; 1329 Trash Compactors; 1332 Portable Dishwasher; 1334 Dishwasher Installation Accessories; 1335 Dishwasher Door Panels and Handles; 1336 Dishwasher Cleaning Solutions; 1409 Warming Drawer Panel Front; 1413 Vacuum Drawer Panel Front; 1418 Cooking Cleaning Solution; 1420 Cooking Racks and Baskets; 1424 Cooking Install Accessory; 1452 Integrated Blower Motors; 1454 Inline Blower Motors; 1456 Remote Blower Motors; 1458 Ventilation Filters; 1460 Ventilation Lighting; 1462 Duct Extension Covers; 1464 Ventilation Install Accessories; 1624 Countertop Appliance Accessories; 2080 Rotary Iron; 2082 Clothing Steam Closet; 2212 Dryer Installation Accessories; 2213 Dryer LP Conversion Kits; 2220 Laundry Detergent; 3136 Kitchen Disposal; 8090 Carts for Built-in Grills; 8092 Jackets for Built-in Grills; 8094 Outdoor Cooking Accessories; 8096 Outdoor Install Accessories; 8098 Outdoor Fuel Conversion Kits; 8128 Outdoor Bar and Prep Sinks; 8430 Outdoor Faucets.

### D. Required pairings (`requires`)

| Installs | Must be accompanied by |
|---|---|
| `washer-standard-install`, `washer-condo-install` | one of `washer-fill-hoses-5ft-stainless` / `washer-fill-hoses-10ft-stainless` |
| `dryer-standard-install`, `dryer-condo-install` | one of `dryer-cord` / `universal-gas-install-kit` **and** `dryer-vent-kit` |
| `dishwasher-standard-install`, `dishwasher-with-panel-install`, `pro-dishwasher-install`, `dish-drawer-install` | `dishwasher-install-kit` |
| `refrigerator-freestanding-install`, `refrigerator-built-in-no-panels-install`, `refrigerator-built-in-with-panel-install`, `refrigerator-built-in-column-stainless-install`, `refrigerator-built-in-column-with-panel-install`, `refrigerator-undercounter-built-in-no-panel-install`, `refrigerator-undercounter-built-in-with-panel-install`, `built-in-ice-machine-install`, `built-in-ice-machine-install-with-panel` | `refrigerator-water-supply-stainless` |
| `hood-under-cabinet-install`, `hood-wall-install`, `hood-island-install`, `hood-liner-insert-install`, `cattura-downdraft-install` | `universal-nema-5-15-cord` |
| `range-standard-gas-install`, `range-pro-install`, `cooktop-standard-install`, `pro-rangetop-install` | `universal-gas-install-kit` |
| `range-standard-electric-install` | `range-cord` |

Read with the narrowing rule in 2c: a group applies to a model only when at least one of its accessories is offered for that model.
