# Ordering Report: Stock SKU Check

*Andrew, 12/26, with a phone screenshot of the supplier blocks and their top right corners marked: "I'd like to see a button called Stock SKU Check where I can see the top models by brand specifically unit sales relative to the new WOS math we just did on inventory lookup. I'd like the button to open a popup screen just like inventory lookup that shows the brands tied to that supplier. I want to click on the brands and merch classes I want to see and then click run to see the results."*

## What it does

- **Stock SKU Check** is at the top right of every supplier block, at every screen width. Not on Unassigned, which has no brands of its own.
- The popup shows **the supplier's brands** and **their merch classes**. Pick brands, pick classes, press **Run**. A supplier with one brand has it picked already. No class picked means all of them. The classes shown narrow to the brands picked.
- **Each brand's models, most sold first:** Written (the last 12 months), Delivered (not on a phone), Available and Weeks of supply. **Lowest supply** turns it round: the shortest supply first, and among those with none left, the best sellers first.
- The first 25 of a brand show, then **Show all**.
- The popup fits the screen. Its heading and **Close** stay in place and the list scrolls inside it. **Run** waits at the bottom while the brands and classes are on screen. On a phone, and on a phone turned on its side, the popup is the whole screen.
- On a phone a model's description is cut at two lines. The whole of it is on the inventory position.
- Pressing a model opens its inventory position, the popup the report already has.

## The numbers

- **The same as Inventory Lookup's**: written = units on tickets started in the last 12 months, delivered or still open; available = Available to sell; weeks of supply = available ÷ (written ÷ 52). Returns, display units, open-box units and units spoken for are left out the same way. See `docs/sales/inventory-lookup-manager-mode.md`.
- Only models sold in the 12 months are listed. A discontinued one is marked.
- **A unit already on order from the supplier is not in it.** The inventory position shows what is on order.
- A model on sale for less than a year reads longer than it is, as on Inventory Lookup.
- No cost or price is in the popup or in what the server sends for it.

## Which brands belong to a supplier

NetSuite's Primary Supplier on the item. An item with none, or a model only ePASS knows, goes with its brand's usual supplier. A supplier picked by hand for one model on the Ordering Report does not move it here. A brand or class is offered when it has a model that is active in NetSuite or in stock.

## Also changed

On a phone, a long name in the supplier list made the whole page, and every popup on it, wider than the screen. The list now stops at the screen's edge.

## Reviewed for phone and desktop

*Andrew, 12/26: "Can you check the work on the stock SKU check using the fable model? I want to make sure it is optimized for both phone and desktop and nothing drifts off screen"*

Measured at 13 screen sizes, from a 320 wide phone to a 1920 wide desktop, with a made-up supplier of 14 brands, 45 merch classes and 114 models with long names. What was wrong, and what it is now:

- **The button left the top right corner between phone and wide desktop** (a half-screen window, a tablet, a phone on its side): it dropped to a second or third row, and the arrow could sit alone at the left. The header is now a grid. Up to 1200 wide it is two lines: the name and the button, then the figures and the arrow. Wider, it is one line, with the name, figures and arrow exactly where they were before the button existed (measured from 1280 to 1920).
- **Close scrolled away** on a desktop and on a phone on its side once the results were long, and **Run was below the screen** when a supplier had many classes. The popup is now a panel that fits the screen, as above.
- **A brand or class under the pointer, or just tapped off on a phone, turned dark green with dark text.** It stays white.
- **On a 320 wide phone the page was 5 wider than the screen**, so every popup was too. The three upload cards could not be narrower than 300. This was there before Stock SKU Check.
- **The results:** the number columns are as wide as their headings, so they line up from one brand to the next. "Weeks of supply" is two lines everywhere (it was three on a phone). A long brand name wraps with its count under it. Classes are listed when they are short and counted ("5 classes") when the list is longer than 60 characters.
- **Fingers:** the button is 36 tall, a brand or class 38, Close 40, Run 42, Show all 40, and a model number has a taller place to tap with no change to how it looks. These sizes also apply on a tablet.
- **A model's inventory position is asked for by the model as written**, so a model that is neither on the report nor a NetSuite item keeps its dashes and slashes in the title (`ABC-100/OB`, where it read `ABC100OB`).
- **The supplier's name is matched whatever its capitals or spacing**, and whether or not a name longer than 80 characters was cut. It had to be letter for letter the same, or the popup said "No brands found for this supplier."

The audit found 113 things on the version saved earlier on 12/26 and none after. The files that make the change again and measure it are not in the repo; section 5 of `CLAUDE.md` says how they are made.

## Tested

Locally, made-up catalog, stock and sales. Nothing was sent anywhere.

- **The counts** (88 checks) on a local database: every made-up model's written, delivered, available and weeks against Inventory Lookup's own answer for it; another supplier's models kept out; classes; discontinued; returns; open orders; the older sales source.
- **In a browser** (52 checks), with the routes as written in `server.js`: the report otherwise unchanged; picking, running, sorting, Show all; the position popup on top and Escape closing one at a time; one brand; no brands; someone without the page refused; four colour schemes at desktop and phone width.

- **The review** (above): the layout audit at 13 screen sizes; the four colour schemes read for contrast at phone and desktop width; the supplier's name in other capitals and spacing (15 checks).

Not tested: the real catalog and sales, so how long a run takes for a large supplier is not known. A real iPhone or Android phone: the phone sizes were a desktop browser set to a phone's width with touch.

## Where the code is

- `lib/inventory-lookup.js`: `stockCheckOptions`, `stockCheck`, `weeksOfSupply`. They repeat `inventoryModelDetail`'s definitions for many models at once; change both together.
- `server.js`: `GET /api/written-models/stock-check/options?supplier=`, `POST /api/written-models/stock-check`. The Ordering Report's grant.
- `written-models.html`: `openStockCheck`, `drawPicks`, `drawStockCheck`. The styles are the block headed "Stock SKU Check (12/26)"; the supplier header's grid is at its top.
