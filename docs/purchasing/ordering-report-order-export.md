# Ordering Report: Export a sales order

*Added 12/9. Asked for by Andrew, mainly for Sub-Zero / Wolf / Cove orders.*

## What it is

Each sales order on the Ordering Report has an **Export** button at the right end of its header row, beside the order's margin. It downloads that order as a small file a supplier's order upload can read.

The layout is the Sub-Zero / Wolf / Cove upload template, which is plain enough for most suppliers:

```
SKU,Quantity,RequestedDate(MM/dd/yyyy),Comments
CL3650UFD/S,1,12/18/2026,S00065135-1 FOSTER & HOWARD
```

The file is named for the order and the supplier, for example `S00065135-1 Sub-Zero Group South Central.csv`.

## Which template (added 12/15)

Andrew, 12/15, with Composition Brands' Order_Entry_Template.xlsx: "when I click the Export button in Ordering Report, it asks me which template I want to use and have it default to the supplier tied to the item record."

Clicking **Export** now opens a small box: the order, the supplier it is listed under, how many rows and units, and the templates to choose from. The template tied to that supplier is picked to start with and tagged **this supplier's**. **Download** saves the file; **Cancel**, Escape or a click outside saves nothing.

| Template | Picked to start with for | File |
|---|---|---|
| **Sub-Zero / Wolf / Cove** | Sub-Zero, Wolf, Cove suppliers, and any supplier without a template of its own | `.csv`: `SKU,Quantity,RequestedDate(MM/dd/yyyy),Comments`, byte for byte as before |
| **Composition Brands** | 0028 Composition Brands | `.xlsx` laid out like their Order_Entry_Template: Sheet1, headings **Model Number, Quantity, Requested Ship Date, Promo**. The date is a real Excel date shown MM/DD/YYYY; **Promo** is left blank. Their template has no comments column, so the order number and customer aren't in this file. |

| **GE CustomerNet** (12/30) | 0024 GE Appliances | `.xlsx` laid out for CustomerNet's order import: Sheet1, **no heading row**, four columns: Item, Quantity, Sales Agreement Number, Customer Reference / PO. See below. |

| **BSH** (12/30) | 0011 BSH Home Appliances (Bosch, Thermador, Gaggenau) | `.csv` for BSH's "Upload Excel": **no heading row**, three columns separated by commas: Material (the model number), Quantity, Item Text (our sales order number). No date column, so a model wanted on two dates is one row. Lines end as Excel ends them. Andrew, 12/30, 10:10 PM, with BSH's instructions: "another upload this time for BSH". BSH's own instructions show semicolons in one picture and say commas in the words; commas are what Excel in the US writes. **Not tested on BSH's site.** |

The rows are the same whichever template is chosen (below). The file is named for the order and the supplier with the template's ending, for example `S00065135-1 Composition Brands.xlsx`.

**Adding a supplier's template** is one entry in `EXPORT_TEMPLATES` in `written-models.html`: its name, the supplier names it is the default for, and how it lays out the rows.

## GE CustomerNet, and the sales agreement (added 12/30)

Andrew, 12/30/2026, 3:10 PM, with CustomerNet's import layout: "ge import format for customernet - add to the composition brands and SZWC one". 3:13 PM, with CustomerNet's own Sales Agreement drop-down: "Can you build a drop down for me to choose the sales agreement number?"

The file, one row an item, no heading row:

| Column | What goes in it |
|---|---|
| 1 Item | the model number |
| 2 Quantity | what is still to be bought |
| 3 Sales Agreement Number | the agreement picked in the box, or empty |
| 4 Customer Reference / PO | our sales order number |

- CustomerNet's layout has no date column, so the requested date is not in the file, and a model wanted on two dates is **one row** with the quantities added. The line at the top of the page gives the file's own row count.
- The customer's name is not in the file.

**The Sales agreement drop-down** shows in the Export box whenever the GE CustomerNet template is picked, for any supplier's order.

- It lists the agreements as name then number, A to Z, under **Leave blank**.
- It starts on the agreement ticked **Start on this one**, or on Leave blank when none is. Every box starts there again: the last pick is not remembered, so a builder's agreement picked for one order is not carried to the next.
- **Edit list** opens the list in the same box: Name, Number, *Start on this one*, **Add**; **Remove** beside each. Adding a number that is already listed changes that one. Only one can be the starting one.
- A number that is all digits is written to the file as a number, like the quantity. One with a letter or dash is written as typed.
- The line at the top of the page says which agreement the file was made under, by name.

**Where the numbers live.** The list is typed in on the page by the people who place orders and is kept in Agility's database (`order_sales_agreements`). Anyone with the Ordering Report can see and change it; nobody else can. No agreement number is in this repo, in these docs or in the tests, and the audit records a name, never a number.

If the list cannot be read, the box says so and the column is left empty. The file still downloads.

## What goes in the file

An order is listed once under each supplier it has lines for, and each of those headers has its own button. A button exports that supplier's lines only.

- **Which lines:** the lines showing under that header that are still to be ordered. A return line is left out. So is a line marked ordered, order later, or sent back to the salesperson. A line that was sent back and has since changed in ePASS is a normal row again and is exported. Since 12/18 a line of several units is one row per unit (`ordering-report-unit-rows.md`), and this goes row by row: of a line of 3 with one row marked ordered, 2 are exported.
- **SKU:** the model number as the row shows it.
- **Quantity:** what is still to be bought on the line. That is the line quantity, less any unit already on hand for that order. A line of 2 with one unit in the building for it asks for 1. Since 12/18 that unit has its own row, tagged *On hand for this order*, and the file is the count of the rows still to be bought.
- **RequestedDate:** the delivery date on the line, or the pickup date for a customer pickup. It is the customer's date as it stands, with no lead time taken off. An order with no date yet leaves it empty.
- **Comments:** the sales order number and the customer's name, 60 characters at most, cut at a whole word. Commas, quotes, semicolons and accents are taken out so a simple upload reader can't trip on them.

The same model on two lines of one order, for the same date, becomes one row with the quantities added. The rows of one line (12/18) add up the same way, so the file has one row a model, as before.

What shows is what downloads. If the search box or *Hide 0%-paid COD* has narrowed an order to some of its lines, the export has those lines.

## What it does not do

- It marks nothing as ordered. Since 12/30 the green cart on a line puts the line in its supplier's **Retail Order Export**, and exporting that is what marks lines ordered (`ordering-report-retail-order.md`).
- It sends nothing anywhere. The file is made in the browser from what is already on the page.
- It holds no price, cost or margin.

## When there is nothing to export

If every line under a header is a return or already marked, the button is grey. Clicking it downloads nothing and says why, on the button and at the top of the page.

Pointing at any Export button says how many rows and units the file will hold and what it leaves out.

## For developers

All of it is in `written-models.html`; the server is not involved.

- `orderExportPlan(o)` decides the rows from the order object the page has already drawn (`ordersFor(g)`), so the filters above the board apply without being repeated.
- `exportButtonHtml(o)` draws the button in the last cell of the order header and keeps the order in `ORDER_EXPORTS`, which is cleared on every `render()`.
- `downloadOrder(btn)` opens the template box (`#expOverlay`); **Download** builds the file with the chosen template's `build(plan)` and clicks a temporary link.
- `templateFor(supplier)` picks the default. `xlsxBlob()` writes a one-sheet .xlsx in the browser (inline text, numbers, dates with format `mm/dd/yyyy`, an uncompressed zip), with no library.
- 12/30: a template's `build(plan, { agreement })` may return `rows` when its file has a different row count from the page's. `xlsxBlob(name, null, rows)` writes no heading row. A template with `agreement: true` shows the Sales agreement drop-down. The list is `lib/order-sales-agreements.js`, wired in `server.js` beside the Ordering Report's other routes (`/api/written-models/sales-agreements`, behind the same page permission).
- Checked 12/30, local, made-up orders and made-up agreements, in a real browser: 90 checks. Old page beside new: the Sub-Zero and Composition files byte for byte the same and the line at the top the same. The GE file read back by openpyxl and opened in LibreOffice; each agreement, Leave blank, an agreement with a letter in it; keeping the list (add, change, start on, remove, refusals); someone signed out and someone without the page refused; the new page on a server without the list; all four schemes on desktop and phone. **Not tested:** CustomerNet reading the file, and the real server.
- Checked 12/15 with made-up orders in all four schemes: the Composition default, the Excel file read back by openpyxl and opened in LibreOffice, choosing the CSV instead, Cancel and Escape, the Sub-Zero file byte for byte the same as before, and another supplier defaulting to the Sub-Zero layout.
- Quantity is `line.needed` when the report came from the ePASS feed. A report from an uploaded OE-04 file has no `needed`, so it falls back to `line.qty`. Since 12/18 the page's lines are unit rows: each has `needed` 1 (or `qty` 1), a unit already in the building is skipped (`onHandForOrder`), and "the same model twice" is counted by line (`lineId`), not by row. Checked 12/18: the file for each of three made-up orders is byte for byte the same from the old page and the new.
- The heading line, the line ends and the missing byte-order mark match the supplier's template byte for byte. A model number is written exactly as it is, quoted only if it contains a comma or a quote.
