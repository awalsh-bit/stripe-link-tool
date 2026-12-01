# Services, connectors and accessories

*12/1. Andrew: "We want to own accessory and service relationships in Agility too with the ability to change which items are associated in the categories … by brand, by merch class or subclass 'services' which are the installation or labor component related, 'connectors' which are the generic and unbranded accessories that are required for connection, and then the 'accessories' that are either generic or branded and they can be related to any intersection of brand and class or subclass."*

*This replaces the two sections added to Online Shop Orders on 11/10 (Installs & accessories by merch class, and by brand). Nothing they held was lost: the new page reads and writes the same two tables.*

## Where

**Services, Connectors & Accessories** (`shop-services.html`), in the menu under Sales and linked from Online Shop Orders. Anyone with the Online Shop Orders grant can open it; no new grant is needed. An address saved to the old sections (`shop-orders.html#services`, `#brands`) opens it.

What is set here is what the Express shop's *Complete the setup* prompt offers, what the checkout page offers, and what `/api/shop/services` gives wilsonappliance.com. Every change is live at once, with no file edit and no deploy, and is on the audit record (`shop_addon_map_changed`).

## Three kinds

| Kind | What it is | On the shop |
|---|---|---|
| **Service** | The installation or labor. | *Installation services*. Counts as the installation: it replaces the "Uncrate, set in place" line and is what installation promo codes take from. |
| **Connector** | A generic, unbranded part the connection needs: a cord, hoses, a kit. A service can require one. | *Required Install Accessories*. |
| **Accessory** | Anything else that goes with the product, generic or branded. A product sold by model number is always one. | *Accessories* (for every brand) or *Made for your {brand}* (one brand's own). Never required. |

The kind belongs to the item, not to where it is given. To begin with the 62 NetSuite service items are services and the 11 install parts are connectors; nothing is an accessory until something is filed as one.

## The four tabs

**By class and brand.** One block per Merch Class: the class row on top, its subclasses under it, and a column for each kind.

- **Brand: Every brand.** An item on the class row reaches every subclass under it. On a subclass row, **+ Add** gives an item to that subclass only; **×** on an item that comes from the class row takes it away for that one subclass (it stays, struck through, with **↺** to put it back); **×** on the subclass's own item removes it. Removing an item from a class row asks once, on the button, because it reaches every subclass.
- **Brand: one brand.** The same rows, showing what that brand's models are offered. Grey items are what every brand gets; **×** on one takes it away for this brand only. **+ Add** gives the brand an item of its own, at its class (all of the brand's subclasses there) or at one subclass. *Only what this brand makes* trims the page to the subclasses the brand has models in.
- **+ Add** opens a picker for that column's kind: the items already of that kind, ePASS misc charges not used yet (added as that kind), and, for accessories, any product by model number.

**All items.** Every item with its kind, price, where it comes from and how many places it is given. Change the kind in the list and the item moves everywhere it is given. For a service, **Edit** sets the parts it can't happen without: each line is one part; a line with several means "one of these", and the shopper gets the first and can switch. *Use the file's rule* throws the change away.

**Check a model.** Type a model number to see exactly what a shopper is offered with it, worked out by the same code the checkout runs. Use it after a change.

**Rules set in the file.** Three brand and model rules and the panel / no-panel pairs still live in `data/shop-addons.json` and apply on top. They are shown in words and are not edited here:

- Bosch models starting `SHV` / `SGV` are panel-ready and take the with-panel dishwasher install.
- Fisher & Paykel `DD…` models take the DishDrawer install.
- Cove, Miele, Gaggenau and Thermador dishwashers take the pro dishwasher install.
- Where a subclass offers both a no-panel and a with-panel install, NetSuite's finish picks one.

## How it resolves

```
every brand:  set(subclass) = class row  −  taken away on the subclass  +  the subclass's own
one brand:    offered(model) = set(subclass)  −  taken away for the brand (its class row or its subclass row)
                             + the brand's class row (unless taken away on its subclass row)  +  the brand's subclass row
then:         the file's brand / model rule swaps the main installation, and the finish picks panel or no panel
```

Each item then lands in the list its kind says. A service's required parts are the file's unless the service was edited on All items.

An ePASS misc charge is offered at its ePASS list price with its ePASS tax flag, for as long as ePASS has it active with a price; if it goes obsolete or loses its price the shop stops offering it and its chip is outlined in red. A product by model number is offered on the shop only while a sealed unit is in stock; the website's list carries it either way.

## Storage

| Table | Holds |
|---|---|
| `shop_service_map (scope, code, item_id, mode, kind, label, …)` | The every-brand map: `scope` class / subclass, `mode` add / exclude. `item_id` is an add-on id, `misc:<ePASS code>` or, since 12/1, `model:<MODELKEY>` (`label` keeps the model number as written). Empty until the first change, which copies the file's map in. |
| `shop_brand_service_map (brand_key, scope, code, item_id, mode, …)` | A brand's rows. `mode` is new (12/1): `exclude` means that brand does not get the item there. |
| `shop_addon_kinds (item_id, kind)` | An item's kind once it has been changed: service / connector / accessory. |
| `shop_service_requires (install_id, groups)` | A service's required parts once edited: `[[id, …], …]`, one of each group. Replaces the file's entry for that service. |

`loadShopData()` lays them over the file in that order (`overlayAddons`, `overlayBrandLayer`, `finishAddons` in `lib/shop-service-map.js`). With no rows in the two new tables and no `exclude` rows, the shop's data is what it was before 12/1 plus an empty `accessories` list; that was checked answer for answer against the previous version. If the database can't be read the shop falls back to the file.

Routes, behind the Online Shop Orders grant: `GET /api/shop/addon-map`; `POST /api/shop/addon-map` with `{ op: "assign" | "remove" | "restore", brand?, scope, code, itemId, kind?, label? }`, `{ op: "kind", itemId, kind }`, `{ op: "requires", installId, groups | null }` or `{ op: "reset" }` (the every-brand map back to the file); `GET /api/shop/addon-map/products?brand=&q=`; `GET /api/shop/addon-map/preview?model=`. They are deliberately not under `/api/shop/services`, which is public. The first editors' routes (`/api/shop/service-map`, `/api/shop/brand-map`) still answer for a page left open from before.

## For the website

`/api/shop/services` gained `addons.accessories`, an `accessories` array (and sometimes `products`) on every `byKey` entry, and `accessories` and `exclude` on every `byBrand` entry. See `website-integration.md` sections 2b and 2c.
