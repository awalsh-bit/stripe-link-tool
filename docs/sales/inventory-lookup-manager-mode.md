# Inventory Lookup: Manager mode, unique price, order and salesperson

*Added 12/14. Andrew marked up a screenshot of the SHV78CM3N drawer:*

- *"Add a Toggle Here. Mode: Client / Manager. Client mode is the current mode. Manager mode allows to see the margin rate at standard cost or drag a particular serial onto the price levels to see the margin for that serial at the current sell prices."*
- *"Add Unique Price"* (beside the serial numbers).
- *"Combine the Customer into the Order field. Make a new Salesperson (full user name, not code) and keep customer in an [i] that allows for a tap or hover to see."*

## Who sees Manager mode

The **Client / Manager** switch appears beside the price tiles only for someone who can open the **Ordering Report**, plus executives. Those people already see cost on the Ordering Report. Everyone else sees the drawer exactly as before, with no switch. The page never receives a cost for them: the server refuses the cost request.

Every drawer opens in **Client** mode, even for a manager, so the screen is safe to turn toward a customer. Switching back to Client, or closing the drawer, removes the costs from the page.

## What Manager mode shows

- **Each price tile** (L1, L2, Retail, and the maker's UMRP/MAP code when there is one) gets a line under the price: the margin rate and the dollars. Margin = (price − cost) ÷ price. A loss shows in red.
- **At standard cost** to start with: ePASS's *Serial.StandardCost* on the units on hand. If the units disagree, the most common value is used and the line says so.
- **At one unit's own cost** (*Serial.Cost*): on a computer, drag the **⠿** handle beside a serial number onto the price tiles, or click the handle. On a phone, tap **Margins at this unit's cost** on the unit. The line above the tiles names the serial and its cost; **Back to standard cost** undoes it.
- If that unit has its own **unique price**, a pink **Unique price** tile appears with the margin at that price.
- A unit with no cost in ePASS shows "no cost in ePASS" instead of a margin.

Standard cost was already in the ePASS pull but the inventory snapshot did not keep it. It is kept from the first feed pull after this deploys, about 15 minutes. Until then the switch says standard cost isn't in the feed yet, and a unit's own cost still works.

## Order, customer and salesperson

- The **Customer** column is gone. The customer's name is in an **[i]** beside the order number: hover on a computer, tap on a phone.
- A **Salesperson** column shows the person's name. The name comes from the employee directory by code. If the code isn't in the directory, ePASS's own salesperson name is used, in normal capitals. If neither has it, the code shows.
- The "Likely available" note now names the salesperson too ("check with Jordan Tester before promising it").
- Phone unit cards: the order number with its [i], then the salesperson's name.

## Unique price

A **Unique price** column at the right of the unit table shows a unit's ePASS Unique Sell Price, or a dash. On a phone it is on the unit card. It is a sell price, so it shows in Client mode too.

## Checked before delivery

All with made-up units, orders, people and costs, on this machine:

- **Library, 15 checks:**
  - salesperson names (directory, ePASS name, code fallback);
  - no cost anywhere in the drawer's normal response;
  - standard cost picked as the most common value;
  - a snapshot from before this change gives no standard cost but keeps unit cost.
- **Old against new:** the drawer and search answers are the same apart from the salesperson name.
- **Requests, against the real route code:**
  - an executive and an Ordering Report holder get costs;
  - a salesperson with Inventory Lookup only gets 403 and `canSeeMargins: false`;
  - someone without the page is refused;
  - the costs view is audited (`inventory_lookup_costs_viewed`).
- **Browser, 77 checks:**
  - a salesperson in all four schemes: no switch, no margin, no cost request, new columns, customer behind the [i];
  - a manager in green and dark: opens in Client, margins at standard cost, a drag onto the tiles, the unique price tile in red, back to standard, a unit with no cost, back to Client, reopened in Client;
  - phones as a salesperson and as a manager, with no sideways scroll.

**Not tested:** the real server start, real ePASS data, and a real phone. HTML drag and drop was tested in Chrome; on a phone or tablet, use the tap button.

## For developers

- `server.js`:
  - `serialSnapshotFromFeed` keeps `stdCost` (Serial.StandardCost) on each unit;
  - `canSeeInventoryMargins(user)` = executive or holds `/written-models.html`;
  - `/api/inventory-lookup/options` returns `canSeeMargins`;
  - `GET /api/inventory-lookup/model/:model/costs` returns `{ model, stdCost, stdCostDiffers, units: [{ serial, cost, stdCost }] }`, or 403.
- `lib/inventory-lookup.js`:
  - unit costs live in `m.costs` (a Map), never on `m.units`, so the normal drawer response can't carry them;
  - `inventoryModelCosts(index, model)` reads them;
  - units carry `salespersonName`.
- `inventory-lookup.html`:
  - `renderDrawer()` draws from `cur = { p, mode, costs, pick }`;
  - `setMode` fetches costs only on the switch to Manager;
  - drop target `#priceTiles`, drag handles `.grip[draggable]`, phone buttons `.use-cost`.
