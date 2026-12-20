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

The rows are the same whichever template is chosen (below). The file is named for the order and the supplier with the template's ending, for example `S00065135-1 Composition Brands.xlsx`.

**Adding a supplier's template** is one entry in `EXPORT_TEMPLATES` in `written-models.html`: its name, the supplier names it is the default for, and how it lays out the rows.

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

- It marks nothing as ordered. The cart button on each line still does that, once the order is placed.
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
- Checked 12/15 with made-up orders in all four schemes: the Composition default, the Excel file read back by openpyxl and opened in LibreOffice, choosing the CSV instead, Cancel and Escape, the Sub-Zero file byte for byte the same as before, and another supplier defaulting to the Sub-Zero layout.
- Quantity is `line.needed` when the report came from the ePASS feed. A report from an uploaded OE-04 file has no `needed`, so it falls back to `line.qty`. Since 12/18 the page's lines are unit rows: each has `needed` 1 (or `qty` 1), a unit already in the building is skipped (`onHandForOrder`), and "the same model twice" is counted by line (`lineId`), not by row. Checked 12/18: the file for each of three made-up orders is byte for byte the same from the old page and the new.
- The heading line, the line ends and the missing byte-order mark match the supplier's template byte for byte. A model number is written exactly as it is, quoted only if it contains a comma or a quote.
