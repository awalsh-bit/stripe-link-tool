# Sub-Zero delivery check (Ordering Report)

*Added 12/10. Andrew: "I need an order report utility where I can drop this document in and it tells me which ePASS dates are more than seven days away from the Thursday delivery day - for example if I have 12/15 in SZWC's commerce cloud, that means delivery to me on 12/17 - if the ePASS schedule date is 12/25 ... then it needs to flag me to move the RDD with SZWC to the Thursday before it is actually needed. I just need to upload this CSV and get a one time header inside the SZWC report. I'd also like it to highlight lines to be cancelled if I have unassigned inventory on hand or likely available inventory from the Inventory Lookup definition."*

*Then: "I'm fine with Ordering Report being the one place cost and pricing is shown. I'd like the order lines in this header to match the format of the overall ordering report."* It was first built on the PO ETA Import Builder the same afternoon; it now lives only on the Ordering Report, and the builder is back as it was.

## Where it is

Purchasing → **Ordering Report**, upload box **3 · Sub-Zero delivery dates**. Drop Commerce Cloud's **Delivery Date Details** CSV and press **Check dates**. The result appears once at the top of the Sub-Zero supplier block (or as its own Sub-Zero block at the top of the board when that block is filtered out or empty). The × closes it; a reload clears it. Nothing is kept. Each check is in the Activity Audit as `szwc_delivery_check` (file name and counts only).

The rows are drawn in the report's own format: a sales-order row (sales order, customer, SP · status · deposit · reference, delivery date, sell, STD cost, margin) with its item rows underneath (model, brand, description, details, delivery, sell, STD cost, margin and $/unit). Sell, STD and margin are the Ordering Report's own figures for that sales order and model (the written-models snapshot). A line bought for stock sits under **Stock** with the model's STD cost and no sell.

## Move these dates with Sub-Zero

One item row per ePASS order on a Sub-Zero line where the truck and the ePASS date are **more than 7 days apart**, either way. Details show the PO, the Sub-Zero order number and the truck, then **Ask Sub-Zero for the Thu … truck · request date Tue …**, or for a holiday truck **Ask Sub-Zero for the Tue 12/22 truck · order in by Fri 12/18**. The badge is **Move**, or **Sooner** when the order needs it more than 7 days before the truck.

- **Truck** is the day the line lands at Wilson, worked out exactly as the PO ETA Import Builder writes it to ePASS (`szwcTruckFor` in `lib/po-eta-import.js`). See "Sub-Zero's truck schedule" below.
- **ePASS date** is the delivery date of the order the PO line was bought for (`epass_po_open_lines.for_invoice` → `epass_open_orders` ScheduleDate), or its pickup date when it has no delivery date, or the service ticket's schedule date for a service part. A PO line bought for stock has no date and is never flagged to move.
- **Ask Sub-Zero for** is the last truck that lands before the ePASS date (`szwcTruckBefore`): a Thursday truck with its request date (the Tuesday pick), or, in a holiday week, the holiday truck with Sub-Zero's order cutoff. A Thursday ePASS date gets the truck before it, never the same day. "already past" shows when that request date or cutoff has gone.

## Sub-Zero's truck schedule

*Andrew, 12/10, with Sub-Zero's notice: "Austin San Antonio Route – Orders in by Friday the 18th, will load and ship on Monday the 21st. Deliveries will start on Tuesday the 22nd. Orders in by Wednesday the 23rd, will load and ship Monday the 28th. Deliveries will start Tuesday the 29th."*

- **Normal weeks:** one truck, picked Tuesday, at Wilson Thursday. A Sub-Zero date (Estimated Available or Request) gets the first truck picked on or after it: Tue 12/15 → Thu 12/17, Fri 12/11 → Thu 12/17, Thu 12/17 → the next truck.
- **Holiday trucks:** Sub-Zero's own schedule, kept on the Ordering Report under box 3 → **Holiday trucks** (order cutoff, ship day, delivery day). A holiday truck replaces the Thursday truck of the week it delivers in, and a date makes it when the date is on or before its ship day. This year's two were put in from the notice: order in by Fri 12/18, ships Mon 12/21, delivers Tue 12/22; order in by Wed 12/23, ships Mon 12/28, delivers Tue 12/29. Wilson is taken to get the first delivery day Sub-Zero names.
- Anyone with the Ordering Report or the PO ETA Import Builder sees the list; executives add and remove trucks (each change in the Activity Audit as `szwc_holiday_truck_saved` / `_removed`). Stored in `szwc_holiday_trucks`.
- The same rule writes the ETA and requested date for the PO ETA Import Builder's ePASS file, so the two always agree. It replaced the earlier "+2 business days" (10/20), which put Monday holiday-week dates on Wednesday and a Friday date on the next Tuesday.

## Cancel these lines?

Sub-Zero lines that stock on hand could cover, by Inventory Lookup's own statuses (`lib/inventory-lookup.js`): **available** (not written to any order) and **likely available** (written to an order more than 60 days out). Only sealed units (serial type ALL) count; open-box and display units never replace a new unit. For each model the spare units go to lines bought for stock first, then the line needed furthest out; a line for two with one spare unit shows "1 of 2". A likely-available unit shows the order it is written to and its date.

## Choices made that Andrew may want different

- The 7-day rule is applied both ways. A line that lands after its ePASS date by 7 days or less is not flagged.
- Holidays are not counted when comparing dates, as asked; Sub-Zero's holiday trucks are.
- Holiday trucks are entered by hand from Sub-Zero's notice each year.

## Where the code is

- `lib/po-eta-import.js`: `szwcTruckFor`, `szwcTruckBefore`, and the Sub-Zero parser's `derive()` (holiday trucks arrive through `extractRows(…, { szwcHolidays })`).
- `lib/szwc-delivery-check.js`: `readSzwcFile` (the builder's Sub-Zero parser and PO matching), `buildSzwcDeliveryCheck`, `orderNeedDates`, `spareStock`, `listHolidayTrucks` / `saveHolidayTruck` / `removeHolidayTruck`, `addOrderingReportFacts` (sell / STD / margin / SP / status / deposit from `written_models_snapshot`, brand and description from `netsuite_items`).
- `server.js`: `POST /api/written-models/szwc-check` (multipart `file`), behind the Ordering Report grant; `GET /api/szwc/holiday-trucks` (Ordering Report or PO ETA Import Builder), `POST /api/szwc/holiday-trucks` and `POST /api/szwc/holiday-trucks/remove` (Ordering Report + executive); the PO ETA match route passes the holiday trucks to the Sub-Zero parser.
- `written-models.html`: upload box 3; `szwcHtml()` / `szwcRowsHtml()`, drawn inside the Sub-Zero block by `supplierHtml()`.

## Tested (12/10, local only, made-up data)

A made-up file in the exact layout of Andrew's 12/10 Delivery Date Details export, against made-up open PO lines, orders, a service ticket, stock and an Ordering Report with sell prices and STD costs:

- Andrew's example: Sub-Zero 12/15 → truck Thursday 12/17, ePASS 12/25 → ask for the Tuesday 12/22 holiday truck, order in by Friday 12/18.
- The truck rule, 20 cases: Tuesday, Friday, Monday and Thursday dates in normal weeks; every day around both holiday weeks; the truck before Christmas, New Year's Eve and Day, a Thursday need date and later dates. With no holiday trucks entered, a Monday 12/21 date goes to Thursday 12/24.
- The PO ETA Import Builder now writes Tue 12/22 and Tue 12/29 for the holiday-week lines and the next Thursday otherwise, with the reason in each line's notes.
- Holiday trucks: the two from the notice are there on first start; a buyer sees them but cannot add or remove (refused, and no Add row on screen); an executive adds and removes; a cutoff after the ship day is refused.
- Not flagged: one day apart; exactly seven days apart; a stock PO line. Flagged: needed 20 days sooner (Sooner); a pickup date; a service part matched by Sub-Zero's item number; a Monday holiday-week truck.
- Cancel: a stock line with one free unit (under Stock, STD only); one of two on a line with one likely-available unit. Not offered for open-box, display, or a unit written to a near order.
- Each move and cancel carried the report's sell, STD, margin and SP for its sales order and model.
- Someone without the Ordering Report is refused; a file that is not a Sub-Zero export is refused with a plain message.
- The board, and the PO ETA Import Builder's match, answer exactly as before this change.
- Andrew's real file: read by the parser only, counts printed (302 lines, all with an arrival day and a Sub-Zero order number). No rows or prices printed.
- Read on screen as a buyer who is not an executive, on a desktop and a phone, in all four colour schemes, including closing it. In the dark scheme the item rows are dim, exactly like the board's own rows below them (the open "Ordering Report rows in the dark scheme" question); left to be fixed with those.

## Not tested

- Real ePASS orders, stock and Ordering Report figures, and the live start on Render.
