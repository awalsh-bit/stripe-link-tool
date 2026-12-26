# Scope of work: what each service includes

*Andrew, 12/22: "We need to build a popup drawer for each installation, delivery, and connector to explain the exact inclusions and exclusions (scope of work) so clients know what they are getting. I'd love if it was a few bullets so it is easy to scan. We need these to be in place for in cart and in the checkout screen."*

Asked where the bullets should start from, he chose: **"Draft them for me"**, on the terms offered with it: "I write a first version of each one; clients see nothing until someone approves it on the Services page in Agility."

## What it does

- **Every installation, every connector, the delivery choice, customer pickup and the "Uncrate, set in place" line** can have two short lists: **Included** and **Not included**.
- **They are kept on Sales → Services, Connectors & Accessories → Scope of work**, and nowhere else. Anyone with the Online Shop Orders grant can change them.
- **A client sees a list only once a person has shown it.** Each row has **Show to clients**. Until then the row is a **Draft**.
- **Clients read them in a drawer** on the checkout ("What's included"), and the same lists are sent to wilsonappliance.com for its cart (`GET /api/shop/scope-of-work`).

## The drafts

**Every draft is a guess at Wilson's terms, written from the service's name.** None of them came from a Wilson document. Each one has to be read by someone who knows the work, and corrected, before it is shown. Showing one makes it Wilson's word to a client.

- A draft is worked out when the tab is opened. It is not stored, and it is never sent to a client or to the website.
- Services are drafted by what the name says: dishwasher, range, cooktop, oven, microwave (over-the-range, built-in, countertop), refrigerator, washer, dryer, hood, ice machine, grill, coffee system, warming and vacuum drawers, gas conversion, door reversal, stacking kit, pedestal, side vent. A "With Panel" service says the panel is fitted. A service whose name fits none of these gets a general draft.
- A connector gets a short general draft. **An accessory gets none**: he asked for installations, delivery and connectors.
- A service added on the Services page later gets a draft the same way.

## Using the tab

- **Show to clients** on a row shows it exactly as written. Read it first: both lists are on the row.
- **Edit** opens the two lists, one bullet a line, with a **Show to clients** tick. Unticking it takes the lists away from clients at once.
- Up to 8 bullets a list and 160 characters a bullet. Nothing can be shown without at least one Included bullet.
- **Kind** starts on delivery, services and connectors. Accessories are their own view. **Show** narrows to what is not shown yet.
- A change reaches the checkout and the website within a minute.
- Each change is in the audit log: `shop_scope_shown`, `shop_scope_hidden`, `shop_scope_saved`.

## Choices made

- The three lines that are not add-ons have fixed ids: `delivery`, `pickup`, `uncrate`.
- One scope a service, the same for every brand and model.
- The checkout's drawer ends with "Questions about your home's setup? Call or text 512-894-0907."
- **Not done: the Express shop's own cart** (`shop.html`). The checkout and the website's cart are covered. The shop's own page was not on hand when this was built.

## Tested

Locally, on a made-up database with made-up services, carts and clients. Nothing was sent anywhere.

- **The library** (30 checks): bullets cleaned and limited; a draft for each of 38 service names, short, with no price talk, and acceptable as written; add-ons to an appliance drafted as themselves; With Panel; names that share a word; connectors and accessories; nothing a client can see until it is shown; saving, showing, hiding, who showed it; and the cart written back to a handoff, cut to size, and never after an order.
- **In a browser** (73 checks), on a stand-in with the routes as written in `server.js`: with nothing shown, the checkout word for word as before but for the link's name; Back to shopping naming the cart; the cart read back before and after a connector is added, a quantity changed, pickup chosen and an appliance removed; the order placed; the Services page unchanged but for the new tab; the tab's rows, counts, Show to clients, Edit, a refusal in plain words, the filters, the audit log, and someone without the page refused; all four colour schemes at desktop and phone width; and the checkout's drawer on desktop and phone: where the links are, what it lists, that it changes nothing on the order, and that every word is readable.

## Not tested

- **The real server, the real services list and a real cart.** The checkout's pricing and scheduling in the test were a stand-in.
- **wilsonappliance.com** reading the scope or taking a cart back: that side is not built.
- Whether every service id on the Services page is the id the checkout uses for it. They are expected to be the same.

## Where the code is

- `lib/shop-scope.js` (new): table `shop_scope`; `cleanBullets`, `draftScope`, `listScopes`, `saveScope`, `clientScopes`.
- `server.js`: `GET /api/shop/scope-of-work` (public, in `SHOP_PARTNER_PATH` and `SHOP_PUBLIC_API_PREFIXES`), `POST /api/shop/work-scope/list` and `POST /api/shop/work-scope` (the Online Shop Orders grant).
- `shop-services.html`: the Scope of work tab (`loadScope`, `renderScope`, `openScopeEdit`, `saveScopeItem`).
- `checkout.html`: the drawer. See [checkout.md](checkout.md).
- For the website: `website-integration.md`, sections 2d and 2e.
