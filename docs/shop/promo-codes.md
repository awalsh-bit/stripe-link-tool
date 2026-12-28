# Promo codes and their ePASS misc codes

*Added 11/19. Andrew: "for promo codes, I need to apply a specific ePASS misc code, can you grab anything that looks like a discount or promo from the list - they are all netsuite service items for sale too"*

Promo codes are managed on **Online Shop Orders → Promo codes**. A shopper types the code in the cart, and the discount shows on the order summary, the checkout and the filed order.

## What a code takes off

*Changed 11/19. Andrew: "$ off appliance, % off appliance, $ off delivery, % off delivery, $ off installation, % off installation should cover it for the start"*

| Type | Comes off |
|---|---|
| **$ off appliances**, **% off appliances** | The appliance subtotal. |
| **$ off delivery**, **% off delivery** | The delivery fee. 100% off delivery is free delivery. |
| **$ off installation**, **% off installation** | The installation labor in the cart, not parts such as cords or hoses. |

- **Never more than its part of the order.** $500 off a $230 installation takes off $230.
- **Delivery codes** don't apply to customer pickup. The cart says "applies to delivery orders".
- **Installation codes** need installation in the cart. Until then the cart says "applies to installation — add installation to an appliance", and checkout refuses the code.
- **Minimum appliance subtotal** still counts the appliances, whatever the type.
- **Sales tax** is figured on the discounted amount. Delivery is taxed, so a delivery discount lowers the tax. Built-in installation is tax-exempt, so only the share of an installation discount that came off freestanding (taxable) install lines lowers the tax.
- **Older "Free delivery" codes** keep working as before. New codes use 100% off delivery instead.

## Brands excluded from promo codes (12/9)

Andrew, 12/9: "add a checkbox for brand is excluded from promo codes". The box is on **Website Brand Rules**, one per brand.

- A code takes nothing off a ticked brand's appliances, or off their installation.
- Those appliances don't count toward the code's minimum.
- A delivery code needs another appliance in the cart.
- A code that does nothing because of the brand is refused by name: "That code doesn't apply to GE."
- When a code works on the rest of the cart, the cart and the checkout say "excludes GE".
- On the order card the discount is split only over the lines the code applied to.

A cart with no ticked brand is priced as before. The whole rule is in [brand-grid.md](brand-grid.md).

## The ePASS misc code

Every promo code names the **ePASS misc code** the office keys on the ticket for its discount, for example `DISCOUNT 4`, `JENINFLUENCER20` or `SZ-WOLF-REMODEL`.

- **Required for new codes.** **Add code** waits until one is picked.
- **Codes made before 11/19** show **No ePASS misc code** and a **Set ePASS code** button. They keep working (they can still be paused or re-limited) until one is set.
- **Checked against ePASS.** The code has to be in ePASS's misc list as it came through the feed. Typos and codes marked obsolete are refused. The description comes from ePASS, not from what was typed. If a code was just added in ePASS, it can be picked after the next feed (every 15 minutes). If the misc list hasn't come through the feed at all, the code is taken as typed.
- **NetSuite item (optional).** The NetSuite item the discount will be once NetSuite takes over, such as *Builder Discount* or *Scratch and Save $50*. Since 12/27 the box suggests the discount items on the item list Agility keeps from NetSuite itself (`docs/netsuite/items-live.md`); a discount's rate is no longer shown beside its name. Before that, and still on a server with no NetSuite link, it suggested NetSuite's 26 discount items from `data/netsuite-promo-items.json`, built from the 11/17 NetSuite items export (`items/Items10.csv`), with those of any newer export uploaded on Written Models. Any name can be typed.
- **Never shown to shoppers.** Neither the misc code nor the NetSuite item is in anything the shop page receives.

## What the picker suggests

The ePASS misc list holds deliveries, installs, parts and payment lines as well as discounts. The picker suggests only the ones that look like a discount or a promo:

- **Discounts & credits:** ePASS's own *Line Discount* or *Rebate* flag is set, the list price is negative, or the code, description or misc type reads like a discount ("discount", "% off", "$1500 off", "save", "credit", "rebate", "coupon", "influencer", "remodel", "mailer", "courtesy", "override", "model home", "price match", "employee").
- **Promo packages:** "promo", "program", "bundle", "Black Friday/November", "holiday", for example `DW-BSH-PROMO` (deliver, install, recycle).

Typing searches **every** current misc code. Codes that weren't suggested appear under **Other ePASS misc codes**. Obsolete codes are left out.

NetSuite suggestions are every item of type *Discount*, plus service, other-charge and non-inventory items whose name reads like a discount. Vendor and volume rebates and test items are left out. In NetSuite these are *Discount* items, not *Service* items for sale.

There is nothing to rebuild while the item list comes from NetSuite. On a server with no NetSuite link, to rebuild `data/netsuite-promo-items.json` from a newer export, filter the export the same way: type *Discount*, plus the other three types when the name reads like a discount, skipping rebates and test items. Keep `name` (Display Name), `item` (the item name), `type`, `rate` (Base Price) and `description`. Or upload the export on Written Models, and the picker adds its discount items without a new file.

## On the order

Each order that uses a code keeps the code's ePASS misc code and NetSuite item as they were when it was filed. If the code changes later, the order doesn't. The order card on Online Shop Orders shows the discount the way ePASS's Invoice Discount keys it:

> ePASS misc **DISCOUNT 4** (Discount): 10% off the appliances = −$179.80 · by line: SHP78CM5N −$139.90, JVM3160RFSS −$39.90 · NetSuite: Builder Discount

- **Percent codes** show the percent and the total.
- **Appliance codes** are split over the appliances by price. The last line takes the rounding cent, so the lines always add up to the discount.
- **Installation codes** are split the same way over the install lines, each named with its appliance, for example *Dishwasher - With Panel Install (SHP78CM5N) −$20.00*.
- **Delivery codes** (and older free-delivery codes) are one line against delivery.
- **Orders filed with a code that had no misc code yet** show the code's misc code as it is now, marked *set on the code after this order*. Until the code has one, the card says to set it under Promo codes.

## Checked before delivery

The real `server.js` was run on a local test database with made-up ePASS misc codes and NetSuite items, and a stand-in for Stripe (nothing was sent anywhere).

- **Suggestions:** discount codes and the promo package were suggested. Deliveries, installs, payment lines and obsolete codes weren't (*Drop Off Delivery* doesn't count as "$ off").
- **Refused:** a new code with no misc code, an unknown code, an obsolete code, and blanking a code once it was set.
- **Older codes:** a code from before this change could still be paused.
- **Checkout:** two orders went through checkout. The misc code, NetSuite item and per-appliance split were stored on the order and never sent to the shopper. A later change to the code didn't touch the filed order.
- **Audit:** creates, misc code changes and orders all name the misc code.
- **The six types:**
  - Each type took off the right part and was capped at it.
  - A delivery code was refused for pickup, and an installation code was refused with no installation in the cart.
  - 150% was refused.
  - The database's kind check was widened on an existing table.
  - In the cart, the discount and the tax matched the server's own pricing for all of them.
  - An installation order filed with one ePASS line per install line, and the tax kept the built-in share exempt.
- **Browser, desktop and phone:** the picker (suggestions, search, arrow keys and Enter), **Set ePASS code** on an older code, and the order card.

## For developers

- `lib/shop-promos-postgres.js`:
  - Kinds `amount`, `percent` (appliances), `amount_delivery`, `percent_delivery`, `amount_install`, `percent_install`, and the older `free_delivery`. The `shop_promo_codes_kind_check` constraint is widened once by a `DO` block. `promoTarget`, `promoIsPercent` and `installTotalOf` go with them.
  - Columns `epass_misc_code`, `epass_misc_desc` and `netsuite_item` on `shop_promo_codes`. `normalizeMiscCode` upper-cases and keeps single spaces. `promoDiscountLines` splits the discount by line, and `promoOrderRecord` is what an order keeps.
- `server.js`:
  - `promoMiscGroup` (discount / promo / other) and `listPromoNetsuiteItems` (the data file merged with the `netsuite_items` table by name) feed `GET /api/shop/promo-codes/choices`.
  - `checkPromoMiscFields` checks a create or edit against `listEpassMiscCharges()` and sets the description.
  - `priceShopCart` takes the discount off its part and lowers the taxed amount by the taxable install share (`promoDiscountLines` over the install add-ons). `shop.html` `cartTotals()` mirrors it, dividing by the same rounded install total.
  - `/api/shop/submit-order` stores `totals.promo` with `epassMiscCode`, `epassMiscDesc`, `netsuiteItem` and `lines`. The response to the shopper is still `priced.totals`, without them.
  - `GET /api/shop-orders` fills older orders from the code, with `fromCode: true`.
- `shop-orders.html`: `miscPicker()` is used by the add form and by the row editor (**ePASS code** button). `promoEpassLine()` writes the order card line.

## Showing a code on the shop (11/23)

A code is private until **Show on shop** is switched on for it. A shown code appears on the landing page and the shop while it is live, and the cart offers it with one tap. See [promo-codes-on-the-shop.md](promo-codes-on-the-shop.md).
