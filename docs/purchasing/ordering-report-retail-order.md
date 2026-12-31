# Ordering Report: Retail Order Export

*Added 12/30/2026. Read beside `ordering-report-order-export.md` (the Export button on each order, which this leaves alone).*

## What Andrew asked

Andrew, 12/30/2026, 10:10 PM, with the supplier header marked beside Stock SKU Check: "where I put the blue mark next to Stock SKU Check, I'd like a Retail Order Export and instead of the green cart button simply resolving, everything I click the green cart icon is added to a basket that lives behind the Retail Order Export. When I click on it, it shows me a pop up screen that confirms everything I'm ordering as retail and exports to a single file. Leave the export by order alone, it works great for big projects, but I can't order individual pieces that way".

## What it does

- **The green cart on a line** no longer marks the line ordered. It puts the line in its supplier's retail order. The cart turns solid green and the row is tinted. A second click takes the line back out.
- **Retail Order Export** is on every supplier's header, to the left of Stock SKU Check. With lines in it, it shows how many. Empty, it is an outline, and clicking it says how to fill it.
- **Clicking it** opens a box that lists what is being ordered: the sales order and customer, the model and its date, and how many. Each row has **Take out**. Under the list are the same templates as the Export on an order, starting on the supplier's own, with the Sales agreement drop-down when the GE layout is picked.
- **Export and mark ordered** downloads one file for the lot and then marks each line ordered, which is what the cart did by itself before. The lines leave the report. *Show handled* brings them back with the same arrow to put one back.
- The file is named `Retail order <supplier> <date>`, for example `Retail order Sub-Zero Group South Central 2026-12-30.csv`.

## What is in the file

The same rows the Export on an order would write, for every order in the retail order, one after another:

- One row for a model on an order (and, where the layout has a date, for each date). A line of several units that was picked whole is one row with its quantity. Picking one unit of a line of two orders one.
- Each row carries its own order. In the Sub-Zero / Wolf / Cove layout that is the Comments column (order number and customer). In the GE and BSH layouts it is the reference column (order number).
- An order put in whole comes out byte for byte as that order's own Export file.

## Choices made

- **Exporting marks the lines ordered.** The cart no longer does, so something has to. If the file is not sent to the supplier after all, the lines are put back from *Show handled*.
- **The retail order is kept in the browser**, per supplier, so a reload or a change of filter does not empty it. It is not shared: someone else on another computer sees those lines as still to order until the export. A line left in it for two weeks is forgotten.
- **The search box and the filters do not hide a picked line.** The box lists everything picked for that supplier on the report as loaded.
- **A return, and a unit already in the building for its order, are not something to buy.** Their cart ticks them off at once, as before.
- **A line marked order later or sent back can still be picked.** It is in the file, and exporting marks it ordered.
- **If a line cannot be marked** after the file is made, it stays in the retail order and the line at the top of the page says how many, in red.

## What did not change

- The Export button on each order: its box, its files (byte for byte) and its line at the top of the page. It still marks nothing.
- Order later and Send back on each line.
- Stock SKU Check, which keeps its place at the right.

## For developers

All of it is in `written-models.html`; the server is not involved, and the marks go through the same `POST /api/written-models/lines/handled` the cart always used.

- `basket` (a Map of line id to time, in `localStorage` under `wmRetailOrder`), `basketable(line, model)`, `inBasket`, `basketOrders(supplier)`, `basketCount`, `retailPlan(supplier)`.
- `openExportBox(job)` is the Export box for both: `downloadOrder(btn)` gives it one order, `openRetailOrder(supplier)` gives it the retail order with a list (`#expLines`) and a `done` that marks the lines through `markLineNow` (render's `markLine`, which now answers true or false).
- `orderExportPlan(order, { picked })`: a row now carries `ref` (the order number), `cust` and `ids` (its report rows). With `picked`, a line marked later or sent back is not left out.
- On a phone the two header buttons take the line under the supplier's name.

## How it was checked (12/30, local, made-up orders and agreements, in a real browser: 126 checks)

- **Unchanged, old page beside new:** six single-order exports (Sub-Zero, a line of several units, Composition, GE with its agreement, an order with no supplier) byte for byte the same with the same line at the top and nothing marked; the cart on a return and on a unit already here, Order later and Send back making the same request as before.
- **New:** the cart in and out; the count; a reload; the search box; the box's list; Take out; the Sub-Zero file's exact bytes; each mark being the request the cart used to make; a whole order equal to its own Export file; a line marked later; a mark that fails; the GE retail order with a sales agreement; BSH; a line with no supplier; Cancel.
- All four colour schemes on desktop and phone: the buttons inside every supplier's header, the name still readable, the box fitting the screen, contrast 4.7 or better.

**Not tested:** the real server and the real report, and a supplier's site reading a retail file.
