# The standalone checkout

*Added 11/30. Andrew: "The checkout screen we have in Agility's Express Assortment shop is great, but it needs to be a standalone view that digests the selection from WilsonAppliance.com and gets sent to agility checkout to schedule and process SETI with stripe."*

## What it is

`https://shop.wilsonappliance.com/checkout` is a page with nothing on it but an order. wilsonappliance.com owns the catalog and the cart. When a shopper there chooses Checkout, the website hands Agility the model numbers, the quantities and any installation or parts picked (never a price) and sends the shopper to this page. Agility works out everything from there: which units, what they cost, when they can arrive, who the shopper is, the card on file and the order.

The Express shop is unchanged. It still has its own cart and its own checkout, and a handoff without `view: "checkout"` still lands there.

## What the shopper does

1. **Delivery or pickup.** The ZIP the order is going to, delivery or customer pickup, and a day when there is one to pick.
2. **Your details.** A phone number. A number Wilson already knows asks for the last name (or the password, or the client code) and brings the profile back. A new number gets a short form: name, how to reach them, and the delivery address when it is a delivery.
3. **Card on file.** The same step as the Express shop. Nothing is charged. The shopper ticks the authorisation, enters the card, and the order is placed. A consultant confirms the order and the final total with the client before charging it on Charge Saved Card.

The order is on the right the whole time (above the steps on a phone): each appliance, what kind of line it is, the services under it, a promo code box and the total. Quantities, services and lines can be changed until the card form opens.

## The rules

**Three kinds of line.**

| Kind | When | Price shown | What happens |
|---|---|---|---|
| In stock | Sealed units of the model are in the building and sold online | Wilson's own price for the unit (the Express shop's in-cart price), with the regular price struck through when there is one | Sold. The unit is held when the order is placed. |
| Special order | Not in stock, the model is on file and not discontinued, the nightly price file has an advertised price for it, and the order is going to the online scheduling area | The manufacturer's advertised price | Sold at that price with the card on file. Nothing is held: it has to be ordered in. |
| Priced by a consultant | A new unit of a brand held back on *Website Brand Rules* (Sub-Zero, Wolf, Cove, Gaggenau: since 12/9 their open-box units are sold, as an `outlet` line); no advertised price; a model Agility has no record of; a discontinued model; a special order going to the wider delivery area | None | Sent to the sales floor as a quote request, with the order when there is one. No card is taken for it. |

A line can be part of each: three asked and two in the building is two in stock and one special order.

A **closeout** (12/1) is an in-stock line: a sealed unit Wilson has given its own price. The checkout takes the lowest-priced sealed units first, so closeouts go before ordinary stock, and the page tags that part **Closeout** where it would say In stock. A line of three can read "Closeout × 2" and "In stock × 1", each at its own price.

"In stock" follows the shop's own switches on the Express Assortment Catalog page: a hidden model, and the last unit of a model that isn't set to show when single, are not in stock here either.

**Three areas**, judged by the saved delivery address once the shopper has one, and by the ZIP typed on the page before that and for pickup.

| Area | Sells | Schedules |
|---|---|---|
| Online scheduling area (the express ZIP list) | In stock and special order | In stock only: the shopper picks a day. With a special order on it: deliver together (below). |
| Wider delivery area (a ZIP with a fee) | In stock only | No day is picked. That ZIP's fee applies and Wilson reaches out to schedule. |
| Outside both | Nothing | The page says to call or text. No total, no card step. |

**Deliver together.** An order with a special-order line on it has no day to pick, for delivery or for pickup. The page says a consultant will reach the client to schedule one delivery once everything has arrived, and the order is filed that way.

**Services, connectors and accessories.** They come from the same map the Express shop uses (the Services, Connectors & Accessories page). An installation that needs a part brings it; the shopper can switch between the alternatives. One installation per appliance. Accessories are offered beside them and are never required. A delivered appliance with no installation gets "Uncrate, set in place" at no charge.

**Promo codes** work as they do in the Express shop, special-order lines included.

**Nothing is taken from the page but model numbers, quantities and service ids.** Prices, units, fees, tax and the total are worked out by the server when the page opens, again at the card step and again at the order. If what the server works out at either of those is not what the shopper was shown (a model sold out, a price changed, the address moved to another area), nothing is filed: the page shows the order as it now stands and says why. One sealed unit standing in for another of the same model at the same price is not a change.

## What the team sees

- **Online Shop Orders.** The order arrives like any web order, with a *From wilsonappliance.com* tag. Special-order lines are listed under the in-stock units as **SPECIAL ORDER — not in stock, order it in**, with the advertised price. The order carries a *Special order* tag and *Deliver together* (or *Pickup when all arrives*), and the delivery line says no day was picked and why.
- **The green flag** on the consultants' dashboards names the special-order models and says deliver together. The claim email is the same short one as always.
- **Quote Follow-Up / DIBS.** The consultant-priced lines arrive as one quote request that names the order number, the same as the Express shop's special-order lines.
- **Charge Saved Card** works from the order as before. The estimated total includes the special-order lines.

Nothing in Agility orders a special-order item from the supplier. The line tells the consultant who claims the order what has to be ordered.

## What drives it, and where to change it

| To change… | Go to |
|---|---|
| Which ZIPs can schedule online, which are in the wider area, and the fee for each | Online Shop Orders → Delivery ZIP codes |
| Days Wilson is closed | Online Shop Orders → Closed days |
| The same-day program's days and cutoff | Online Shop Orders → Same-day install program |
| Which services, connectors and accessories a class, a subclass or a brand is offered; what kind each item is; which parts a service needs | Services, Connectors & Accessories |
| Which brands show on the website, how much of each, and which are excluded from promo codes | Website Brand Rules ([brand-grid.md](brand-grid.md)) |
| A model's price, hiding it, selling its last unit | Express Assortment Catalog |
| Advertised prices | The nightly price file. A model with no price in it stays a consultant's quote. |
| Promo codes | Promo codes |

## Found and fixed along the way

- **A web order was never written back onto the website cart it came from.** The column for the order's id was a number and a shop order's id is not one, so the write failed every time and "did the website cart convert?" could not be answered for orders. It is text now.
- **The Express shop's "Request pricing" answered "Authentication required."** The call behind a cart of nothing but special-order lines was missing from the list of calls the shop may make without a staff login. It is on the list now.

- **A dropped connection after the card was saved left the shopper stuck, and could take a second order (12/4).**
  The page now asks again by itself, never asks Stripe to save the same card twice, and the server files one
  order per card entry. A cart link reopened in the same tab after its order was filed now says so. See
  `card-step.md`.

## Not in this piece

- A brand's accessory products (pedestals, kits) are not offered on the checkout page; the website sends them as lines of their own.
- A consultant-priced line shows no estimate.

## For developers

- **Page:** `checkout.html`, served at `GET /checkout` on the shop host only (`SHOP_PUBLIC_PATHS`), `noindex`. It holds no prices: every render is the answer of one call. It shares the Express shop's sign-in (`localStorage.wilsonShopToken`) and ZIP (`sessionStorage.wilsonShopZip`), and keeps its own lines in `sessionStorage.wilsonCheckout` so a reload keeps the order. Google Tag Manager and the Meta pixel load as on the shop (that host only) and report `begin_checkout`, `purchase` and `generate_lead` with model numbers and totals, never a name or a number.
- **Call:** `POST /api/shop/checkout { handoff?, lines?, token?, zip?, fulfillment?: { method, date }, promo?, itemIds? }` → `{ zip, tier, blocked?, lines, view, addons, requires, cart: { itemIds }, sig, canPay, quoteOnly, quote, method, schedule, delivery, pickup, totals, promo, promoError?, shopper }`. `lines` is `[{ model, qty, addons: [{ id, qty }], outlet? }]`; sent back as the page holds them on every change. Without `lines`, the handoff's are read. 300 calls per 10 minutes per address. It answers from the catalog the shop pages use (kept up to 20 seconds).
- **Working a cart out:** `shopCheckoutLines` (cleans the lines), `shopResolveCheckout` (units, kinds, services, the view, and `sig`: a short value made from what the shopper sees). `priceShopCart(catalog, cart, fulfillment, promo, extra)` takes `extra.special` (priced special-order lines, which make the order deliver-together) and `extra.preview` (a day not picked yet is not an error). The Express shop passes no `extra` and prices exactly as before.
- **Card step and order:** `/api/shop/setup-intent` and `/api/shop/submit-order` accept `checkout: { lines, itemIds, sig, total }` in place of `cart`. The cart is resolved again from a fresh catalog (`shopCheckoutCartFor`); a different `sig` or total answers `409 { changed: true }` and makes that fresh catalog the cached one, so the page's next look agrees with it. The order stores the special-order lines in `shop_orders.special` and marks `totals.origin = "checkout"`, `totals.deliverySchedule = "together"`, `delivery.together`.
- **Dropped connections at the card step (12/4):** `ask()`/`post(path, body, tries)` ask again on no answer; `cardAttempt` (`sessionStorage.wilsonCheckoutCardAttempt`) goes to `/api/shop/setup-intent` as `attemptId`; `S.savedFor` is the card entry Stripe has confirmed; `pending` (`sessionStorage.wilsonCheckoutPendingOrder`) and `checkPending()` ask `/api/shop/order-placed` when the page opens. See `card-step.md`.
- **Handoff:** `items[].addons`, `items[].outlet`, `view: "checkout"`, and `checkoutUrl` in the answer. See `website-integration.md` section 2a for the website's side.
- **One rule with the website's helpers (12/1):** what happens to an appliance that isn't in the building is `shopOrderInRule`, which the stock lookup's `offer` uses too, and an in-stock price that may be shown is `shopAdvertisedPriceOf`. The lookup (`/api/shop/stock`, with `&zip=`), the whole-catalog flags list (`/api/shop/stock/flags`) and the ZIP call (`/api/shop/availability`) are described in `website-integration.md` sections 1, 1c and 1d.

## Pickup and installation (12/21)

Andrew, 12/21: "we need it remove install services when the client chooses pickup during checkout with a warning advising the client that the pickup means they can't have us come out to do complete the instlal".

- **Choosing Customer Pickup takes installation off the order**, and a note under the choice says so: "Our team doesn't come out for a pickup order, so it can't include installation. We've taken Washer - Standard Install off your order. Choose delivery to have us install." It names each installation taken off.
- **Parts and accessories stay.** A client who hooks up their own dryer still needs the cord.
- **Choosing delivery again puts back what was taken off**, where the appliance is still on the order, and the note goes.
- **Installation is not offered while pickup is chosen.** The add button reads "Add parts or accessories", and the list says "Installation is available with delivery."
- **The server does it too**, so it holds whoever sent the order: a cart that arrives from the website as a pickup with an installation has the installation taken off, and the page shows the same note. The answer of `POST /api/shop/checkout` names what came off in `pickupRemoved`.

The Express shop's own cart is not changed by this.

## Opened from the website with choices already made (12/21)

Andrew: "the handoff needs to carry the client details instead of our checkout so we can keep the customer on wilsonappliance.com as long as possible. I'd prefer the sign-in for the client happened over there". The whole of it, with the website's side, is in `website-sign-in-handoff.md`; the decisions and their dates are in `website-sign-in-plan.md`.

A handoff may now carry four more things, and the first time it is opened in a tab the page takes them from the answer's `opening`:

| In the handoff | What the page does |
| --- | --- |
| `fulfillment: { method, date }` | Opens on delivery or pickup as the website's cart had it, with the day chosen. A day no longer on offer is not chosen, and the page says "The day you chose is no longer open. Please choose another." |
| `returnUrl` | "Keep shopping", the logo and "Back to wilsonappliance.com" go there. After an order, or for a cart already sent, with `placed=1` added. Only an `https` address on one of the website's three hosts is ever kept; the page checks it again. |
| `pass` | The client who signed in on the website arrives signed in. The pass is used up the moment the cart is opened, so the same link opened again, or in another browser, signs nobody in and the page asks for a phone number as before. |
| `client` | What that client changed on the website (how to reach them, email, delivery address) is saved to their profile, checked the way the profile form checks it. A change that does not pass is left out and they are still signed in. Never a name or a phone number. |

A handoff with none of these opens word for word as it did.

**Sign-in on the website** is three calls, `POST /api/shop/partner/identify`, `/sign-in` and `/register`. They use the shop's own look-ups, rules and limits: a phone number alone opens nothing, a profile with a password is not opened by a last name, and each address gets about twenty tries an hour. `/register` is guest checkout: no account and no password. Each good answer is a pass, good once and for 30 minutes, and the client's saved details. Only the pass's SHA-256 is stored.

### Tested (12/21)

On a local database with invented clients. Nothing was charged, texted or emailed.

- **The calls, the pass and the opening** (43 checks, against the real `lib/shop-postgres.js`; what was added to `server.js` run as written, on a stand-in server): a new client as a guest, with no password made; a form with no last name, an address outside the delivery area, Email with no email; the same phone and last name again turned back; a pickup client with no address; the wrong last name; a phone number alone; the client code; a profile with a password refused by last name and opened by its password; the twenty-first try in an hour refused; the pass kept scrambled; the first opening signed in, on the website's day, with the client's changes saved and the name and phone untouched; the pass and the changes off the handoff afterwards; the same link again signing nobody in; a spent pass in a new handoff dropped; two openings at once, one signed in; a pass after its 30 minutes; a change that does not pass; a made-up pass; a handoff as the website sends it today; seven return addresses, six refused; pickup taking installation off; a cart that is already an order.
- **The page in a browser** (21 checks): a cart as the website sends it today, word for word the page as it was; pickup showing the note, taking the installation off and keeping the part; nothing to add but parts on a pickup; the note after a reload; delivery putting the installation back; a cart sent as a pickup, as a delivery with its day, and with a day no longer offered; the return links, after a reload, and with an address that is not the website's; a cart already sent linking back with `placed=1`; arriving signed in; the same link in another browser; the note on a phone.

### Not tested

- **The full server**, and so the real pricing, scheduling and card step with these changes around them. The made-up part of the stand-in is the pricing and the days.
- **A real order placed after arriving signed in**, and the link back after it.
- **The website's cart sending any of this.**

### Code

- `lib/shop-postgres.js`: `shop_handoffs.extra`; table `shop_partner_passes`; `createPartnerPass`, `hashPartnerPass`, `partnerPassUsable`, `redeemPartnerPass`, `clearShopHandoffSignIn`.
- `server.js`: `shopReturnUrl`, `shopPartnerClientChanges`, `shopOpenHandoff`, the three `/api/shop/partner/` routes; the handoff's `extra`; in `/api/shop/checkout`, `opening`, `asked` and `pickupRemoved`. `/api/shop/partner/` is public on the shop host and callable from the website's addresses.
- `checkout.html`: `safeBack`, `backUrl`, `doneUrl`, `setLogo`; `offerInstalls`, `installsOff`, `installsBack`; `S.back`, `S.pickupOff`, `S.pickupNote`.

## What's included, and Back to shopping (12/22)

Andrew, 12/22, with a phone screenshot of the checkout: "We need to build a popup drawer for each installation, delivery, and connector to explain the exact inclusions and exclusions (scope of work) so clients know what they are getting ... in place for in cart and in the checkout screen." And: "the back to wilsonappliance.com is both odd for the client because they don't think they really left because it is just jumping to a subdomain and it isn't saving installs or connectors added during checkout."

- **What's included** is a link under each chosen service, under "Uncrate, set in place", beside each item in the list of what can be added, and under the delivery and pickup choices. It opens a drawer with the item's name and two short lists, Included and Not included. Down the right-hand side on a desktop, up from the bottom on a phone. Close, Escape or a tap outside closes it. Opening it asks nothing of the order.
- A link is there only for an item whose scope Wilson has written and shown: see [scope-of-work.md](scope-of-work.md). With none shown, the page reads as it did.
- **Back to shopping** replaces "Keep shopping on wilsonappliance.com" and "Back to wilsonappliance.com", everywhere on the page.
- **The cart goes back with the client.** Each change in the checkout is written to the handoff (`saveShopHandoffCart`), and Back to shopping names the cart in its address (`?cart=<token>`) so the website can read it (`GET /api/shop/handoff/<token>/cart`, `website-integration.md` section 2e). The website's side of this is Gavin's to build.
- The same checkout link opened again shows the cart as it was left.

Code: `checkout.html` (`scopeOf`, `scopeLink`, `openScope`, `backUrl`); `server.js` (`handBack` in `POST /api/shop/checkout`, `GET /api/shop/handoff/:token/cart`); `lib/shop-postgres.js` (`saveShopHandoffCart`).
