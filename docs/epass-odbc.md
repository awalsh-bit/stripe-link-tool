# ePASS ODBC via 32-bit PowerShell

> Agility note (2026-09-19): this guide is the basis for `scripts/epass-odbc-pull.ps1`, which runs these
> queries on a schedule, writes CSVs to `W:\Agility\epass\`, and drops a JSON bundle for
> `scripts/epass-agent.ps1` to push to Agility (`kind = epass-open-orders`). Agility never reaches into the
> building; the DSN's stored credentials never leave Windows. Everything below is Andrew's original write-up.

## Purpose

This guide documents the working method we found for querying Wilson's ePASS / InterSystems Caché database directly through the existing Windows ODBC DSN using PowerShell.

The goal is to make it easy to pull ePASS data for analysis or exports without relying on Crystal Reports or the ePASS reporting UI.

> **Important:** Treat this as a read-only connection. Use `SELECT` queries only unless you have explicit database-admin approval. The existing DSN may connect with a highly privileged database account.

---

## 1. Use 32-bit PowerShell

The existing working ePASS ODBC DSN is 32-bit, so use the 32-bit Windows PowerShell executable.

Press **Win + R**, paste this, and press Enter:

```text
C:\Windows\SysWOW64\WindowsPowerShell\v1.0\powershell.exe
```

Do **not** assume normal 64-bit PowerShell or 64-bit Excel Power Query will work with this DSN.

The corresponding 32-bit ODBC Administrator is:

```text
C:\Windows\SysWOW64\odbcad32.exe
```

The working DSN is:

```text
COMPANY1
```

The DSN already has its database credentials saved, so the PowerShell connection can be opened without manually entering the database password.

---

## 2. Test the ePASS connection

Paste this into the 32-bit PowerShell window:

```powershell
$conn = New-Object System.Data.Odbc.OdbcConnection("DSN=COMPANY1;")
$conn.Open()
Write-Host "CONNECTED TO EPASS"
$conn.Close()
```

Expected output:

```text
CONNECTED TO EPASS
```

If the connection opens successfully, PowerShell can query ePASS.

---

## 3. Basic query pattern

This is the standard pattern for running a query and displaying the results:

```powershell
$conn = New-Object System.Data.Odbc.OdbcConnection("DSN=COMPANY1;")
$conn.Open()

$sql = @"
SELECT TOP 25
    Code,
    InvTypeCode,
    Status,
    JobStatusCode,
    DateCreated
FROM Invoice
ORDER BY DateCreated DESC
"@

$cmd = $conn.CreateCommand()
$cmd.CommandText = $sql

$adapter = New-Object System.Data.Odbc.OdbcDataAdapter($cmd)
$table = New-Object System.Data.DataTable
[void]$adapter.Fill($table)

$table | Format-Table -AutoSize

$conn.Close()
```

---

## 4. Export query results to CSV

For smaller pulls, the easiest method is to load the query into a DataTable and export it:

```powershell
$conn = New-Object System.Data.Odbc.OdbcConnection("DSN=COMPANY1;")
$conn.Open()

$sql = @"
SELECT TOP 1000
    Code,
    InvTypeCode,
    Status,
    JobStatusCode,
    DateCreated
FROM Invoice
ORDER BY DateCreated DESC
"@

$cmd = $conn.CreateCommand()
$cmd.CommandText = $sql

$adapter = New-Object System.Data.Odbc.OdbcDataAdapter($cmd)
$table = New-Object System.Data.DataTable
[void]$adapter.Fill($table)

$table | Export-Csv "$env:USERPROFILE\Desktop\epass_test.csv" -NoTypeInformation

$conn.Close()
```

The file will appear on the user's Desktop.

---

## 5. Reusable query helper

For repeated queries, define this function once after opening the connection:

```powershell
function Run-Query {
    param([string]$Sql)

    $cmd = $conn.CreateCommand()
    $cmd.CommandText = $Sql
    $cmd.CommandTimeout = 120

    $adapter = New-Object System.Data.Odbc.OdbcDataAdapter($cmd)
    $table = New-Object System.Data.DataTable
    [void]$adapter.Fill($table)

    return $table
}
```

Example:

```powershell
$conn = New-Object System.Data.Odbc.OdbcConnection("DSN=COMPANY1;")
$conn.Open()

function Run-Query {
    param([string]$Sql)

    $cmd = $conn.CreateCommand()
    $cmd.CommandText = $Sql
    $cmd.CommandTimeout = 120

    $adapter = New-Object System.Data.Odbc.OdbcDataAdapter($cmd)
    $table = New-Object System.Data.DataTable
    [void]$adapter.Fill($table)

    return $table
}

$sql = @"
SELECT TOP 50
    Code,
    InvTypeCode,
    Status
FROM Invoice
ORDER BY DateCreated DESC
"@

$data = Run-Query $sql
$data | Format-Table -AutoSize

$conn.Close()
```

---

## 6. Inspect available tables

The database has a large number of tables. This command is useful for finding likely tables by name:

```powershell
$conn = New-Object System.Data.Odbc.OdbcConnection("DSN=COMPANY1;")
$conn.Open()

$tables = $conn.GetSchema("Tables")

$tables |
    Where-Object {
        $_.TABLE_NAME -match "Invoice|Customer|Model|Serial|Labor|Misc"
    } |
    Sort-Object TABLE_NAME |
    Select-Object TABLE_NAME |
    Format-Table -AutoSize

$conn.Close()
```

Useful ePASS tables we confirmed include:

```text
Customer
Invoice
InvoiceArchive
InvoiceItem
InvoiceLabor
InvoiceMisc
InvoiceModel
InvoiceSerial
InvoiceComment
InvoiceNote
LaborRate
Model
```

There are matching `InvoiceArchive...` tables for many historical detail types, although the archive table currently appears to be used mainly for `Q` invoice types rather than R/S/SV/WTY history.

---

## 7. Inspect columns in a table

Before writing a query against an unfamiliar ePASS table, inspect its columns first.

Example for `InvoiceMisc`:

```powershell
$conn = New-Object System.Data.Odbc.OdbcConnection("DSN=COMPANY1;")
$conn.Open()

$columns = $conn.GetSchema("Columns")

$columns |
    Where-Object { $_.TABLE_NAME -eq "InvoiceMisc" } |
    Sort-Object { [int]$_.ORDINAL_POSITION } |
    Select-Object COLUMN_NAME, TYPE_NAME, ORDINAL_POSITION |
    Format-Table -AutoSize

$conn.Close()
```

This is safer than guessing column names.

---

## 8. Important invoice type codes

Current Wilson ePASS invoice types we identified:

| InvTypeCode | Meaning |
|---|---|
| `R` | Retail appliance sale |
| `S` | Package / project appliance sale |
| `AC` | HVAC / AC sale |
| `CAB` | Cabinet sale |
| `SV` | Customer-pay service |
| `WTY` | Warranty service |
| `Q` | Quote |

Typical invoice number prefixes correspond roughly to:

```text
R000...   Retail sales
S000...   Package/project sales
AC000...  HVAC sales
CB000...  Cabinet sales
SV00...   Service tickets
```

For service, the **invoice number remains SV00...**, while `InvTypeCode` distinguishes customer-pay service (`SV`) from warranty (`WTY`).

---

## 8b. Finished orders (OE-23 replacement) and open quotes (2026-09-22)

The sales bundle also carries `open-quotes` (Quote Follow-Up) and, since
2026-10-07, `open-quote-lines`: `InvoiceModel` rows for those open quotes
joined to `Model` (BrandCode, ProductCode, SupplierCode, Description), `Brand`
(Description) and `Supplier` (Description). The server stores them in `quote_followup_lines` (replaced per
quote on each pull; lines for quotes that have since closed are kept so
converted/lost rows keep their brands) and the board's Brands drawer filters
opportunity cards to those carrying at least one model of the chosen brands
— e.g. a Sub-Zero/Wolf price increase: check every quote with the brand.
Guarded like `open-quotes`: a failure logs and the bundle continues. A third
bundle, `epass-finished-orders` (own outbox, first pull of each hour), carries
`finished-orders` + `finished-serials/items/labor/misc/warranty` +
`salespeople`: every invoice finished since the 1st of the previous month
(`UPPER(Status) IN ('FINISHED','NOT POSTED')`, not void,
`InvFinishDate >= since OR DateFinished >= since`), with the cost columns of
its lines. `-FinishedSince yyyy-MM-dd` widens the window for a one-time
backfill. The server rebuilds the OE-23 tickets from these
(`lib/epass-feed-finished.js`); doc 20 §7b has the column mapping and the
compare tool for checking it against a real OE-23.

## 8b2. PO link paths for open service tickets (2026-09-23)

The first pull with `open-service-po-items` carried 21 lines against ~90
open office items, so the service bundle now tries four link paths from a
ticket's part to a PO line — `POItem.BackOrderInvoiceCode`, the
`InvoiceItem.PODateStamp/POLineTimeStamp` = `POItem.DateStamp/LineTimeStamp`
stamps, `POItem.Reference` = ticket, and `PO.ShipToCode` = ticket — all
shaped alike (the ticket as `BackOrderInvoiceCode`), deduplicated on
ticket|PO|item, each row tagged with the path that found it. And a probe,
`open-service-parts-pending`: every part line on an open ticket with
`QtyOrdered > QtyShipped`, with its link columns (`SupplierCode`,
`OrderFromSupplierCode`, `AutoBackorder`, `Reference`, `PODateStamp`,
`DateCommitted`). Service Office Queues' top line reads both: "parts still
on order: N on M tickets, K linked to a PO line" — if K stays far below N
after this pull, the pending lines' raw columns (`epass_open_service_parts_pending.raw`)
show what ePASS actually stores for an ordered part. Column lists came from
`odbc/PO.csv`, `odbc/POItem.csv`, `odbc/InvoiceItem.csv` (the `-Discover`
output); `LaborRate`'s price column is `List`.

### 8b3a. Which units the shop may sell (2026-09-25)

An ALL-type unit is offered online only when nothing in ePASS has a claim on
it: `Serial.InvoiceCode` empty (not written on an invoice); **`OrderedForInvoiceCode`
empty or pointing at an invoice that is no longer open** (the "Ordered for
Inv" box — the same "spoken for" rule the ordering report uses; the open set is
`epass_open_orders` + `epass_open_service`, so a unit ordered for a sale that
finished, cancelled or was re-sourced and then unreserved rotates back into
stock and the shop); **`DateReserved` empty and `ReserveExclusive` off** (a live
reservation holds the unit whatever the ordered-for says). Held units stay in
the snapshot with `writtenTo` (the invoice) or `reserved` (the date /
`exclusive`) set — the cosmetic-damage form and the written-to history still
see them; a released unit keeps its old invoice in `orderedFor`. The Shop
Orders stock table shows "+N held" per model. `shop.lastRebuild` on
`/api/epass/open-orders/status` reports `spokenFor`, `reservedOnly`,
`orderedForClosed` (released units), `openInvoices` (size of the open set)
and `availBit` — how often `Serial.Available` (ePASS's own free flag)
disagrees with this rule (`falseButFree` / `trueButHeld`). If those two stay
at zero across a few bundles, `Available` alone could carry the rule. A
change in ePASS reaches the shop on the next sales bundle (15 min).

### 8b3c. Cart add-ons belong to their appliance; program days (2026-09-26)

Every install / hookup part in the online cart is tied to the appliance it
was picked for (`addonLines: [{ id, itemId, qty }]` on the page; the order
payload sends `itemId` and the stored order line carries `forItemId` /
`forModel`). Removing the appliance removes its add-ons; removing a part an
install can't happen without (`requires` groups in `data/shop-addons.json`)
warns that the install goes too, then removes both. A delivered appliance
with no installation gets a **$0 "Uncrate, set in place"** line (added
server-side in `priceShopCart`, shown in the cart and on Shop Orders) so the
order says what happens at the door; pickup orders get none.

The same-day install program has **program days** (`shop_express_settings.days`,
0 = Sunday … 6 = Saturday; default Mon–Sat) on Online Shop Orders: same-day is
offered only on an enabled day before the cutoff, and the fast next-day slots
land only on enabled days; with no days enabled the program is off and the
standard 3-working-day schedule applies.

### 8b3d. ePASS discounts netted onto the model line (2026-09-26)

ePASS's **Invoice Discount** never stores a discounted price. It writes one
Misc line (the chosen discount code, e.g. `SZ-WOLF-REMODEL`, `SZ-FRESH-PRO`)
**per selected model line**, and stamps each with the model line it belongs
to: `InvoiceMisc.InvoiceModelInvoiceCode` + `InvoiceModelLineTimeStamp` =
`InvoiceModel.InvoiceCode` + `LineTimeStamp` (plus `InvoiceModelCode` /
`InvoiceModelDateStamp`). A 5% program discount on four models = four Misc
lines (R00015288: 8,175 → −408.75, 2,235 → −111.75, 10,600 → −530, 2,520 →
−126; accessories untouched). The model line keeps its full `SellingPrice`,
so every report reading model prices overstated them.

- **Pull:** `finished-misc` now carries the link columns and `MiscDesc`; a new
  `finished-models` dataset carries the `InvoiceModel` lines (price per line).
- **Feed:** `modelDiscountsFromFeed` matches each linked Misc to its model
  line (by stamp; by `InvoiceModelCode` when the stamp is blank) →
  `sales_line_discounts` (invoice, line, model, price, discount, net, codes)
  and `sales_order_detail.product_discount` (the invoice's sum, negative — it
  is already inside `list_misc`; nothing about the invoice total changes).
  An OE-23 upload of the same invoice leaves the discount in place.
- **Sales Order Detail:** line rows show the netted revenue with "list $X ·
  disc $Y" under it; the XLSX carries List-before-discount / ePASS Discount
  columns and Product (net) / Product (ePASS list) / Misc (excl. discount).
- **Brand Sales:** brand and model revenue are net of the discounts.
- **Commissions:** the Crystal commission report prints the full model
  price; `listLineDiscountsForInvoices` feeds the engine, which nets
  discount ÷ units off each of that model's lines on the invoice before
  margin and payout (a list-price override still wins). Statements show a
  "discount −$X" badge per line, an "ePASS discounts netted" tile / PDF
  summary row, and the rep page shows "list $X · discount $Y" under the
  revenue. Trailing-revenue eligibility is netted the same way. HVAC jobs
  were already right (whole-invoice revenue includes the negative Misc).
- Discounts exist only for invoices the finished-orders feed has processed
  since this change (plus any `-FinishedSince` backfill); older months pay
  on list until re-pulled.

### 8b3e. Finance discovery for margin / cash projections (2026-09-26)

`tables.csv` (9/21) shows ePASS carries full finance modules — `InvoicePayment`,
AR (`ARCurrent`, `ARHistory`, `ARTransaction`, `ARDepositBatch`, Collections*),
AP (`APCurrent`, `APCurrentPO`, `APHistory`, `APTransaction`, `APCheck`,
`POSupplierInvoice*`), GL (`GLMaster`, `GLTransaction`, `GLFinancialData`,
`GLBudget`), `ProjectForecast`, floor-plan fields (`Serial.FloorPlan` /
`FloorPlanDueDate`, `PO.FloorPlan` / `Paid` / `DatePaid`, `Supplier.POFloorPlanDays`
/ `DueDays` / `DueDateTerms` / `DiscountDays`). Whether Wilson *uses* them (or
NetSuite is the book of record) is what `-DiscoverFinance` answers: for each
table a column list, a profile (row count + min/max of its date columns) and a
200-row sample, plus probes (on-hand units on floor plan and their due months,
PO paid status, open PO cost by ETA month, invoice payments by type and
month). Output: `C:\Agility\epass\schema\finance\` — the column lists and
profiles can be copied to the repo's `odbc/finance/`; **`finance\samples\`
stays on the server** (customer / supplier data). Extra deny rules for the
run: EFT / bank / supplier-account identifiers, check numbers, card tokens,
gateway request / response payloads; `CustomerCreditCards` and every
`*RequestData` / `*Receipt` / `*Signature` table are never read.

### 8b3f. Cash Ops Projection (2026-09-26)

Executives only, Accounting menu (`cash-projection.html`). ePASS is the book
of record for AR / AP (Andrew 9/26), so the page reads the ledgers rather than
modeling them. Feed: the **`epass-finance`** bundle (sixth), pulled on the
first run of each hour with finished-orders (or `-Finance`): `ar-current`
(ARCurrent), `ap-current` (APCurrent) + `ap-current-po` / `ap-transaction-po`
(bill ↔ PO links), `payments` (InvoicePayment, 13 months, explicit column
list — never a card column), `payment-types`, `suppliers` (terms columns),
`open-po-lines` (POModel still to receive + PO header, ordered in the last 18
months, released), `po-received` (POs received / costed in 120 days),
`supplier-invoices`, `ar-customers` (Customer master names for every code in
ARCurrent — the codes are phone numbers; the page shows the bill-to name and
drills into that customer's open AR invoices and open sales orders with the
ship-to name). Stored by `lib/epass-finance-postgres.js`
(`epass_ar_current`, `epass_ap_current`, `epass_ap_current_po`,
`epass_payments`, `epass_payment_types`, `epass_suppliers`,
`epass_po_open_lines`, `epass_po_received`, `epass_supplier_invoices`,
`epass_finance_meta`); a dataset that failed on the pull leaves its previous
rows in place.

`lib/cash-projection.js` builds the months: **in** = open book by
ScheduleDate (deposits already held vs cash at delivery, firm D3/D4+ vs soft
D1/D2; past-schedule and unscheduled orders shown as separate buckets), AR
netted per **invoice family** by due month (overdue → this month) — ePASS
splits a builder order into sub-invoices as it delivers (`S00063116-5`, `-6`,
`-9` finished, `S00063116` still open) and keeps the deposit as a negative AR
row on the base, so per family: AR due = max(0, delivered-unpaid − deposits),
the deposit left = max(0, deposits − delivered) is what still offsets the
open base (cash at delivery = order left − deposit left), and a family with
nothing open carries any surplus as an unapplied credit. `PT` on an AR row is
a payment transfer (deposit moving across), not a payment type owed; **out** = AP netted
per bill by due month (overdue → this month), POs received in 120 days with
no AP link scheduled on supplier terms from receipt, open PO lines (qty × cost)
scheduled on terms from ETA (late ETA → now; no ETA → listed, not scheduled);
**GM** = open-book model revenue net of linked discounts vs the line cost
ePASS carries (landed → average → last → standard → original), plus the
finished months' actual GM from Sales Order Detail. Actual payments by month
and type sit beside it.

**Supplier payment terms** (`supplier_payment_terms`, edited on the page):
invoices batch on billing-close days; each installment is due on the first
due day on/after close + N days. Default `*` row: close 5/20, due 8/23, 50% at
30 days, 50% at 60 (Andrew 9/26). Per-supplier rows override it. Floor-plan
fields (`FloorPlanDueDate`, `PO.Paid`) are not maintained in ePASS and are
not read. Expenses are out of scope until the budget tool (GLBudget /
GLFinancialData are there for it).

### 8b3g. Purchase Order Health (2026-09-27)

`po-health.html` (Purchasing menu; anyone with Ordering Report access) —
every open PO line in ePASS (`open-po-lines` in the finance bundle now
carries ALL lines with `QtyOrdered > QtyReceived`, any age, released or not,
plus the PO header's `Confirmed` / `DateConfirmed` / `Unreleased` /
`RequestedDeliveryDate` / ship-to), rolled up per PO by `lib/po-health.js`
with flags: **late** (requested delivery date in the past), **no date** (no
requested date and no ETA), **ETA passed**, **unconfirmed** (no supplier
confirmation), **ticket closed** (`BackOrderInvoiceCode` not on the open
book), **stale** (open 180+ days), **partial**, **unreleased**. ePASS's
`1899-12-30` dates read as blank. Tiles filter, PO rows expand to lines, CSV
export. The Cash Ops Projection keeps only released POs ordered in the last
18 months in its outflows (`po.skippedStale` / `skippedUnreleased` show what
it left out); the health page shows everything.

### 8b3h. Brand Sales from the serial feed (2026-09-28)

`brand-sales.html` no longer reads the commission-report Model lines. The
finished-orders bundle's `finished-serials` (every `InvoiceSerial` row of
every finished invoice in the window) now also carries `ModelLineTimeStamp`
/ `ModelDateStamp` / `DateCommitted` / `LocationCode`, and a new guarded
dataset `finished-model-master` brings `Model.Code / BrandCode /
Description / ProductCode / SKU` plus `Brand.Description` for every model
sold in the window. `lib/epass-sold-serials-postgres.js` keeps one row per
unit in `epass_sold_serials` (invoice, serial, model, seq — pseudo serials
like `00001` can repeat on a line), priced from the `InvoiceModel` line the
serial was committed to (`SellingPrice`; stampless serials take the first
line of that model on the invoice), the line's linked ePASS discount split
evenly across its units (8b3d), and `InvoiceSerial.UnitCost`. Brands live in
`epass_model_master`, which accumulates across bundles so history keeps its
brand. Every bundle rewrites the invoices it carries and drops any invoice
inside its window that no longer comes back (voided / reopened). Returned
units stay in the table flagged `returned` and are excluded from units,
revenue and cost. `/api/brand-sales` rolls this up per brand and model
(revenue net of discounts, cost, margin, GM %, returned, orders,
`unpriced` = serials with no model line); `/api/brand-sales/model` lists the
units behind one model. The storefront's best-seller ranking reads the same
table. Backfill history once with `-FinishedSince yyyy-mm-dd`.

**Written vs delivered (same day):** each serial row also keeps the
invoice's `InvStartDate` (else `DateCreated`) as `start_date`, and the
report counts every model two ways side by side: *delivered* = finish date
in the window (revenue / cost / margin), *written* = start date in the
window — the serial table by `start_date` plus the `InvoiceModel` lines of
invoices still open in ePASS (`epass_open_orders` / `epass_open_order_lines`,
`QtyOrdered`, no serials yet), so a ticket written this month and not yet
delivered still counts as written. Returned units are excluded from both.
The model drawer lists the open, undelivered lines above the delivered
serials. Sort by delivered revenue, units written, units delivered or
margin; the CSV carries both sets of columns.

### 8b3i. Storefront thumbnails from the RetailDeck feed (2026-09-28)

The nightly MAP/UMRP fetch (`SHOP_MAP_PRICE_URL`, the RetailDeck
`whse_inventory_and_prices.xlsx`) now also keeps each row's `thumbnail`
(`url300`) keyed by `pn` / `manufacturer_pn` / `wf_pn` — the streaming
scanner in `lib/retaildeck-prices.js` captures it alongside the floors, and
`saveShopModelImages` replaces `shop_model_images` (every model in the feed,
~100k rows) in one transaction. `computeShopCatalog` looks up just the
listed models there and falls back to the hand-built `data/shop-images.json`
(which only ever covered the clearance list — the reason in-stock models had
no pictures). The Shop Orders MAP feed line shows the thumbnail count; the
Refresh button reloads both.

### 8b3j. Shopper profile ↔ ePASS customer (2026-09-28)

The finance bundle carries a daily `customers` dataset (the 5 o'clock run,
or `-Finance`): the Customer master's contact and address columns only —
never employer, credit or ID fields. `lib/epass-customers-postgres.js`
upserts it into `epass_customers` (phones as 10-digit strings, emails
lower-cased, GIN-indexed) so a shop profile finds its customer by phone /
email exactly, with last name + ZIP as the weak fallback. Nothing links
itself: Shopper Profiles shows ranked suggestions in an "ePASS customer"
column and a person clicks to confirm (or searches the master by hand);
the link is `shop_shoppers.epass_customer_code` (+ who / when). A confirmed
code opens a history drawer — finished invoices (`sales_order_detail`),
the appliances on them (`epass_sold_serials` + model master) and open
tickets (`open_sales_orders`), child accounts (`ParentCompanyCode`)
included for builders. Routes: `/api/shop-shoppers` (suggestions ride
along), `POST /api/shop-shoppers/:id/epass-link` `{code}` (empty clears),
`GET /api/epass-customers?q=`, `GET /api/epass-customers/:code/history`.
The same link is what a shop-side "my purchases" view and a builder
invoice view will read next.

### 8b3k. Events on the service site (2026-09-28)

`event-rsvps.html` ("Events & RSVPs") lets anyone with the page set up an
event — name, subtitle, when/where, description + highlights, hero image,
total spots, max people per RSVP, RSVP deadline, guest types with target
seats (e.g. Designer 18–20 / SZ-Wolf Rep 2 / Wilson Sales 2–4; types can be
roster-only), listed or link-only — and publish it. Publishing posts
`https://service.wilsonappliance.com/events/<slug>` (`event.html`, with the
RSVP form and an add-to-calendar link) and, when listed, a card on
`/events` (`events.html`). The roster under each event is the RSVP tracker
in a table (Planned / Pending / Confirmed / Declined / Waitlist, invited
by, follow-up, notes): paste names, or import the tracker workbook
(`inviteesFromGrid` reads the Invitee / Company / Guest Type / Invited By /
Status / Date Invited / Follow-Up / Notes columns). An online RSVP attaches
to its roster row by email, then name, or adds a walk-in row; a full event
puts new yeses on the waitlist. Storage is Postgres (`lib/events-postgres.js`:
`events`, `event_invitees`, `event_rsvps`); the old `data/events.json` +
`data/event-rsvps.json` are imported once at boot. Public API:
`/api/public/events`, `/api/public/events/:slug`, `POST …/:slug/rsvp`;
the legacy Fire & Flavor page's endpoint writes to the same tables.

### 8b3l. Ordering Report ship-to drawer (2026-09-29)

The ☰ beside the customer name on an Ordering Report ticket opens a drawer
with the invoice header's sold-to (ship-to) name, address, phones and email,
the bill-to when it differs, the dispatch email, the ticket's comment lines
and its model lines — each with a Copy button and a "Copy address block"
(name / street / city ST zip, one per line) for vendor portals. It reads the
15-minute open-orders feed (`epass_open_orders.raw` already carries the
`SoldTo*` / `BillTo*` columns); the comment lines are a new guarded
`open-order-comments` dataset (`InvoiceComment` for open invoices) stored in
`epass_open_order_comments`, which only replaces itself when the bundle
carries it. Route: `GET /api/written-models/ship-to?invoice=`.

### 8b3b. Shop prices from ePASS price levels (2026-09-24)

`model-list-prices` (sales bundle) carries `ModelListPrice` for every model
in stock — one row per model per `ListPriceCode`. Codes seen on open lines:
L1, L2, L3, LOWES, **RETAIL** (the retail deck — MAP / PMAP) and brand
floors SZ-UMRP, WOLF-UMRP, BESTMAP, SCOTMAP. Stored in
`epass_model_list_prices`. The Express Assortment sells an in-stock model at
its Shop Orders override, else **RETAIL**, else a brand UMRP/MAP code, else
L1 (then `Model.ListPrice`). The advertise floor is RETAIL or the brand code:
at or above it the price shows on the card; below it (an override) it shows
in the cart only. No price level at all → "Call for price". Since 11/18 a
brand on the catalog's **Use L1 as MAP** list takes L1 as the floor when a
model has neither (docs/shop/pricing-visibility.md).

**Brands never sold online** (they don't allow e-commerce): Sub-Zero (SZ),
Wolf (WOLF), Wolf Gourmet (WG), Cove (COVE), Gaggenau (GAGGE) — kept off
the shop entirely, clearance and in-stock; the catalog shows them as "brand
doesn't allow online sale". Since 9/25 the list lives in `shop_blocked_brands`
and is edited on **Online Shop Orders → Brands not sold online** (entries are
brand names or ePASS brand codes; 4+ letter entries also match longer names
that start with them). It is seeded once from the code default (or
`blockedBrands` in `data/shop-map-policy.json`, if present) and read from
memory, refreshed on every change and every 5 minutes.

Since 12/9 that list is a grid, on its own page since 12/21, **Website Brand Rules**:
each brand is on one of four steps (show nothing, show only open box, the
usual MAP rules, any price on the card) and can be excluded from promo codes.
Sub-Zero, Wolf, Cove and Gaggenau moved to "show only open box"; Wolf Gourmet
stays on "show nothing". See docs/shop/brand-grid.md.

**Express Assortment Catalog** (`shop-catalog.html`, Sales menu; anyone who
can open Online Shop Orders can open it) is the in-stock models table, moved
off Shop Orders. Filters: free text, **Brand** and **Merch Class** — both from
the NetSuite item catalog import on ePASS Uploads (`model_brand_map` now
keeps `merch_category` / `merch_class` / `merch_subclass` from the export's
"Merch Category" / "Merch Class" / "Merch Subclass" columns, e.g. "120
Dishwasher"). Models not in the import fall back to the ePASS brand and sit
under "no merch class" until the next import.

### 8b4. Keeping the feed alive (2026-09-24)

At 09:21 on 9/24 the Agility server fell over while it post-processed a
47 MB sales bundle and a 15 MB service bundle arrived — and the pull's
in-process agent call left the 09:15 run "running", so Task Scheduler
skipped every later trigger and the feed stopped. Since then:

- The pull starts `epass-agent.ps1` as its **own process with a 12-minute
  cap**; a stuck agent is stopped, the pull finishes, the next quarter-hour
  runs, and unsent files wait in the outbox.
- The agent holds a **single-run lock** (`Global\AgilityEpassAgent`); the
  pull-launched run and the agent's own task never push at the same time.
- Upload timeout is **5 minutes** (was 15): Agility acknowledges a bundle
  as soon as it is stored and processes afterwards.
- Agility keeps only what the post-processing queue needs from a sales
  bundle (Ordering Report rows, open quotes) and drops the rest before the
  queue runs; the shop snapshot is built first, from the stored tables, and
  again at boot when it is older than the feed.
- Belt and braces on the ePASS server: Task Scheduler → the pull task →
  Settings → **"Stop the task if it runs longer than 30 minutes"**.

### 8b3. Serial inventory from the feed (2026-09-24)

The `on-hand-serials` view (every `Serial` with a blank Status, joined to
`Model` for brand / description / product / SKU / list) now **replaces the
ExportModel (Model Maintenance) upload**: each 15-minute sales bundle
rebuilds the shop inventory snapshot (`saveShopInventorySnapshot`, the same
keys and unit shape the workbook parser produced — unit = model|serial,
"written to" = `Serial.InvoiceCode`, type = `SerialTypeCode`). The shop's
availability, the cosmetic-damage form's "units on this ticket" lookup and
the written-to history all read it unchanged. `postProcessing.inventory` on
`/api/epass/open-orders/status` shows rows / units / withModel / saved. Off
switch: service-journey setting `feed.inventory_enabled = false` makes the
ExportModel upload the source again (the `inventory` agent kind still works
either way — newest snapshot wins).

### 8b4. Clearance Hit List from the feed (2026-10-08)

The hit list (`clearance.html`, `/api/clearance`) is no longer the August
workbook; it is a query over `on-hand-serials` (`lib/clearance-live.js`):
`SerialTypeCode = 'OPEN'` (never DISPLAY), `ALL` received more than 365
days ago, and `ALL` with a `Serial.UniqueSellPrice`. For that the view now
selects `s.UniqueSellPrice, s.TagPrice` too — tried first, dropped if ePASS
rejects them, so the shop's availability never depends on the new columns.
Price = `UniqueSellPrice`, else the workbook's price for that serial, else
"needs price" (on the list, not for sale, until an executive override). The
storefront sells the same list; unpriced units fall through to the regular
stock listing. Ids stay `MODEL|SERIAL#1` so holds / sold marks / overrides
re-attach. Until the updated pull script runs, rules 1 and 2 work from the
columns already in the feed; rule 3 starts with the first pull that carries
`UniqueSellPrice`.


### 8b5. Recently modified quotes for the executive review (2026-11-12)

Quotes are never closed or archived in ePASS, so a quote's status and created
date say nothing about whether it is live. What does: the header's
`Invoice.DateModified` (a date; the time is text in `TimeModified`, the user
in `UserModified`). **Any edit to a line stamps the header** (Andrew, 11/12),
so the header alone identifies a touched quote. A brand-new quote can have no
modified stamp yet, so `DateCreated` counts as activity too.

The 15-minute sales bundle carries four more datasets, all read-only SELECTs
joined to `Invoice` on `InvTypeCode IN ('Q','QUOTE')`, not void, and
`DateModified >= since OR DateCreated >= since` — **any status**:

| Dataset | Table | What it adds |
| --- | --- | --- |
| `recent-quotes` | `Invoice` | created / modified date, time and user; both salespeople; customer; the header totals |
| `recent-quote-lines` | `InvoiceModel` (+ `Model`, `Brand`) | model, description, qty, price, total, color, the line's own stamps, and its cost columns (`StandardCost` = "Std. Cost" on the line screen, then `LandedCost`, `AverageCost`, `LastCost`, `ReplacementCost`) |
| `recent-quote-items` | `InvoiceItem` | item lines with `UnitCost` |
| `recent-quote-misc` | `InvoiceMisc` | misc lines with the `InvoiceModel*` link columns, so an Invoice Discount shows under its model line (8b3d) |

**Window.** Agility keeps what it receives, so a pull only reaches back to the
day *before* the last successful pull — "yesterday and today" in normal
running, because the column has no time. The date of the last good pull is
kept in `epass\recent-quotes-last-pull.txt`; if the server was off for days the
next pull stretches to cover the gap by itself. The first run (no file) sends
seven days. `-RecentQuoteDays N` overrides for one run (seed a month of
history, or re-pull a window); the cap is 31 days. Each dataset is guarded: a
failure logs and the bundle goes without it, and the stamp only advances when
both the headers and the model lines arrived.

**Server.** `recentQuotesFromFeed` / `saveRecentQuotes` (`lib/quote-followup-postgres.js`)
write `quote_review_quotes` and `quote_review_lines`: each quote's lines are
replaced as a set per pull (only the kinds that arrived), an older bundle that
lands late never overwrites a newer one, and about 400 days are kept. These
tables are separate from the board's `quote_followup_*` tables — nothing about
the salespeople's board, its matching or dispositions changed.

**Page.** Quote Follow-Up → **Recently Modified** (executives only; also
`quote-follow-up.html#recent`): quotes newest first for the last 1–90 days,
each with its model, item and misc lines. A discount tied to a model line is
folded under it and netted before margin. Margin is per model line and for
the quote's model lines together, counting only lines that carry a cost; a
margin under 10% shows red. Header amounts that no listed line carries (labor,
warranty) are flagged as not itemised. `GET /api/quote-followup/recent?days=N`
is behind `requireExecutiveApi` because it carries cost.

**Install.** Push Agility, then copy `scripts/epass-odbc-pull.ps1` over the
copy on the showroom server (Andrew only). No task or key changes. An older
Agility simply ignores the new datasets; an older script simply leaves the
view empty.

### 8b6. Finance bundle "timed out" in the agent log (2026-11-12)

`RETRY [epass-finance] … (after 300s) The operation has timed out` is not the
ODBC pull failing — the pull had already written the file. It is the agent's
upload waiting more than its 300 seconds (`epass-agent.ps1`, `-TimeoutSec`)
for Agility to answer, and Agility only answers the finance bundle after it
has stored it. `replaceEpassFinance` used to write the hourly ~47,000 rows
mostly one INSERT at a time (~17,600 round trips to Postgres): about 100
seconds on a quiet server, 180–300 during the business day while the other
bundles' post-processing shares the server. Nothing was lost — the agent
leaves the file in the outbox and the next run delivered it 20–27 minutes
later — but the server did the same work twice.

Fix: `insertMany` in `lib/epass-finance-postgres.js` writes 400 rows per
statement (~125 statements). Same rows, same order, same single transaction;
checked byte-for-byte against the old code on a production-sized sample.

How to read the log: the seconds in `(… KB, 204s)` are upload + parse + store
for the bundles that store before answering (finance, open-service), and
upload + parse only for the ones that answer first and process afterwards
(open-orders, finished-orders — their replies say `"postProcessing":"running"`).
Finished-orders moving 11 MB in 14 seconds shows the line itself is not the
bottleneck. Open-service stores ~24,000 rows the old way before answering and
runs 205–236 seconds in business hours: the next one to watch.

## 8b9. The Customer Master bundle (2026-11-20)

The seventh bundle, kind `epass-customers` (own outbox `W:\Agility\outbox\epass-customers`), feeds the **Customer Master** page (`docs/sales/customer-master.md`). It runs once a day, on the first run at or after 5 AM; the date of the last good run is kept in `epass\customers-last-pull.txt`, and `-Customers` forces a run. It goes up as `epass-customers-<stamp>-master.json`. The kind isn't a snapshot on the agent.

**Retired the same day:** the `totals` and `brands` parts below re-read every invoice since 2006 each morning. They now come once from the ePASS history export (§8e), and Agility adds its own finished orders after the export date. The rows below are kept for reference; Agility still accepts these datasets if an older pull sends them.

| Part | Dataset | Query |
|---|---|---|
| master | `customers` | The same Customer master SELECT as the finance bundle (contact and address columns only). |
| master | `customer-extras` | `Customer.Code, LastActivityDate, PreferredContact`. It's its own query so a missing column can't stop the master. |
| totals | `customer-sales` | Every finished sales invoice ever, totalled per `BillToCode, SoldToCode`: `COUNT(*)`, the pre-tax revenue sum, and the earliest and latest `InvFinishDate` / `DateFinished`. Sales means `R, S, AC, CAB, MOD`, `FINISHED` / `NOT POSTED`, not void. |
| totals | `customer-service` | The same for `InvTypeCode = 'SV'`. |
| brands | `customer-brands` | `InvoiceModel` joined to `Invoice`, `Model` and `Brand` on those sales invoices, per customer pair and `BrandCode`: line count and the last finish date. |

- **Safe to fail one at a time.** Each query is guarded on its own: a failure is logged in `odbc.log`, and the other datasets still go.
- **What Agility stores** (`lib/customer-master-postgres.js`):
  - The pair is credited to the bill-to, else the sold-to, and summed per customer.
  - Totals go to `epass_customer_totals` (the sales and service halves are replaced independently), brands to `epass_customer_brands`, and the extras to `epass_customers.last_activity` / `preferred_contact`.

## 8e. The ePASS history export instead of ODBC backfills (2026-11-20)

Andrew put a full ePASS export in `data/EPASS_FULL_EXPORT_20260917_0729/`: November 2006 to November 18, 2026, refreshed 11/18. `scripts/epass-export-import.mjs` turns it into `epass-history` bundles on the laptop, and the agent sends them (see `docs/epass-history-import.md`). They take the place of these ODBC readings:

| ODBC reading | Now |
|---|---|
| `-FinishedSince` backfills | Finished sales orders back to 2006 load from the export as history only: Sales Order Detail, Brand Sales and the lookups, never commission or Performance months. Months the live feed already has are skipped. |
| `-CatalogueBackfill` | The service catalogue back to 2006 loads from the export. Tickets already loaded over ODBC are left alone. |
| `customer-sales` / `-service` / `-brands`, daily | Retired. The lifetime totals come from the export, with Agility's own finished orders added after 11/17/26. |
| `service-history`, every 15 minutes | Retired. The board's history drawer reads the catalogue, which the pull now tops up hourly (the last 3 days). |

The export can't replace the tax backfill (`-TaxBackfill`), because its service file has no tax columns. Anything current still comes from the pull.

## 8c. The service catalogue (2026-09-23)

A fourth bundle, `epass-service-catalogue` (own outbox), carries every
finished SV/WTY ticket in a date slice — `catalogue-history` (header +
`SvcComplaintDesc` + `SvcPerformedDesc` + unit + payer + totals; since 12/16
also `TimeCreated`, the time of day the ticket was written, which the Service
Dashboard's turn time uses: `docs/service/service-dashboard.md`),
`catalogue-parts` (`InvoiceItem` with `SellingPrice` / `UnitCost`),
`catalogue-labor` (`InvoiceLabor` + `LaborRate.Description`) — and, on the
last slice, `labor-rates` (`SELECT lr.* FROM LaborRate`, the flat-rate book
as ePASS holds it). The slice filter is `InvTypeCode IN ('SV','WTY')`,
`UPPER(Status) = 'FINISHED'`, not void, `DateFinished` or `InvFinishDate`
inside the slice.

When it runs: by itself on the 6:00 pull (the last 21 days), and since 11/20 on the first pull of each other hour (the last 3 days, no labor-rates), or by hand —
`-CatalogueBackfill` writes one bundle per year since 2005 (run it once,
off-hours, from `C:\Agility`), `-CatalogueSince yyyy-MM-dd [-CatalogueUntil
yyyy-MM-dd]` one slice. Agility upserts by invoice number
(`lib/epass-catalogue-postgres.js`), so a slice can be pulled again at any
time. This is what the tech field tool's customer history, Model Insight and
component labor picker read, and the board's history drawer (doc 22).

## 8d. The sales tax bundle (2026-09-23)

The Crystal TAX REPORT (DatePosted · Sales Invoice · SoldToCity · SoldToState
· Tax2Code · Tax2Total · GrossTotal, one row per invoice posted in the
month) rebuilt as Agility's **Sales Tax Report** (Accounting, executives
only). A sixth bundle, `epass-tax` (own outbox): `tax-invoices` — every
invoice of any type with `DatePosted` inside the slice, not void, with
sold-to / bill-to city-state-zip, `Tax2Code`, `Tax2Percentage`,
`Tax3Percentage`, the three `TaxNExempt` flags, `TTRJurisdictionCode`, the
five pre-tax totals and `Tax1/2/3Total` — plus `tax-models`, `tax-items`,
`tax-misc`, `tax-labor` (those invoices' lines, each with its `Tax1/2/3`
flags, `LineCode` / `LineDesc` / `Qty` / `SellingPrice` / `Total`).

When it runs: by itself on the 6:00 pull (the last three posted months), or
`-TaxBackfill` (one bundle per **quarter** from `-TaxBackfillFrom`, default
2022 — the audit window; quarter-sized so each bundle stays well under the
60 MB upload limit and each query is short enough to run during the day). The agent pushes slice bundles **all, oldest first** — only the
open-orders / open-service / finished-orders feeds are snapshots where a
pile-up keeps just the newest (`$SnapshotKinds` in `epass-agent.ps1`;
before 9/23 every `epass-*` kind superseded, which shelved 18 of 19 quarter
bundles as `processed\epass-tax\superseded-…`) or `-TaxSince yyyy-MM-dd [-TaxUntil yyyy-MM-dd]`. Agility
(`lib/tax-report-postgres.js`) upserts by invoice code, derives
`gross` = Serial + Item + Labor + Misc + Wty totals (Crystal's GrossTotal —
a $157 diagnostic carries $12.95, 8.25%), and the **taxable / exempt base**
per invoice from the lines' `Tax2` flag. `/api/tax-report?from&to` and the
Excel export (`/api/tax-report/export.xlsx`: sheet 1 is Crystal's seven
columns in Crystal's order — with the auditor's later ask, **ship-to and
bill-to first and last name** (ePASS `SoldToFirstName/LastName`,
`BillToFirstName/LastName`, already in the bundle), slotted after the
invoice number as four separate columns — then Detail, By city, Totals). Every run and
export is audited (`tax_report_run`, `tax_report_exported`).

## 9. Service history logic

Do not filter finished service history based only on `JobStatusCode`.

Job status codes have changed over the years, and multiple finished outcomes matter. For example, `SO7` can represent a customer declining a repair and purchasing new equipment.

The safer service-history rule is:

```sql
WHERE (InvTypeCode = 'SV' OR InvTypeCode = 'WTY')
  AND Status = 'Finished'
```

Keep `JobStatusCode` as a field for analysis rather than using it as the primary inclusion filter.

### In the feed (2026-09-22): `service-history`

**Retired 11/20.** The board's history drawer reads the service catalogue instead (§8c, topped up hourly; history before 11/18/26 comes from the ePASS export, §8e). The last `service-history` rows stay in `epass_service_history` as the drawer's fallback. What follows describes what it was.

`scripts/epass-odbc-pull.ps1` now adds a `service-history` dataset to the
service bundle: the finished SV/WTY invoices of the last three years for
every customer who currently has an open ticket (`SoldToCode IN (open
tickets)`), header columns only — dates, tech (`Salesperson1Code`), brand /
model / serial, complaint and performed descriptions, totals. It lands in
`epass_service_history` (keyed by invoice, indexed by customer code, phone,
address+zip and serial) and is what the dispatch board's **Service history**
drawer shows under "Other visits", alongside the tickets Agility itself has
tracked. It is scoped to open-ticket customers on purpose: a full history
pull is tens of thousands of rows every 15 minutes for no benefit; when a
customer calls, their ticket is open and their history is already there.

Example:

```powershell
$sql = @"
SELECT TOP 100
    Code AS ServiceInvoice,
    InvTypeCode,
    Status,
    JobStatusCode,
    DateCreated,
    SvcBrandCode,
    SvcModel,
    SvcSerial,
    SvcComplaintDesc,
    SvcPerformedDesc,
    SvcInWarranty,
    Warranty
FROM Invoice
WHERE (InvTypeCode = 'SV' OR InvTypeCode = 'WTY')
  AND Status = 'Finished'
ORDER BY DateCreated DESC
"@
```

Useful service header fields include:

```text
SvcBrandCode
SvcProduct
SvcProductCode
SvcModel
SvcSerial
SvcDatePurchased
SvcComplaintCode
SvcComplaintDesc
SvcPerformedCode
SvcPerformedDesc
SvcRepairCode
SvcRepairCategory
SvcInWarranty
Warranty
JobStatusCode
```

---

## 10. Service parts

Service part / item detail is stored in `InvoiceItem` and joins to the service ticket through `InvoiceCode`.

Example:

```powershell
$sql = @"
SELECT
    p.InvoiceCode,
    p.ID,
    p.TripNo,
    p.ItemCode,
    p.ItemDesc,
    p.QtyOrdered,
    p.QtyShipped,
    p.SellingPrice,
    p.Total,
    p.UnitCost,
    p.Warranty,
    p.Installed,
    p.FailureCode
FROM InvoiceItem p
INNER JOIN Invoice i
    ON p.InvoiceCode = i.Code
WHERE (i.InvTypeCode = 'SV' OR i.InvTypeCode = 'WTY')
  AND i.Status = 'Finished'
"@
```

Keep individual part lines rather than flattening them into the service header.

---

## 11. Service labor with readable descriptions

`InvoiceLabor` contains the labor code, technician, trip, rate, total, etc.

The human-readable labor description comes from `LaborRate`.

Join:

```sql
LEFT JOIN LaborRate lr
    ON l.LaborRateCode = lr.Code
```

Example:

```powershell
$sql = @"
SELECT
    l.InvoiceCode,
    l.ID,
    l.TripNo,
    l.ServiceDate,
    l.TechnicianCode,
    l.TechnicianDesc,
    l.LaborRateCode,
    lr.Description AS LaborDescription,
    lr.BrandCode AS LaborBrandCode,
    l.Rate,
    l.Total,
    l.Warranty
FROM InvoiceLabor l
INNER JOIN Invoice i
    ON l.InvoiceCode = i.Code
LEFT JOIN LaborRate lr
    ON l.LaborRateCode = lr.Code
WHERE (i.InvTypeCode = 'SV' OR i.InvTypeCode = 'WTY')
  AND i.Status = 'Finished'
"@
```

This lets a code such as:

```text
ZN2-WOLF
```

be exported together with its readable description, such as:

```text
Service Zone 2
```

Always keep both `LaborRateCode` and `LaborDescription`.

---

## 12. Sales appliance model lines

Appliance / model lines live in `InvoiceModel`.

Typical join:

```sql
INNER JOIN InvoiceModel im
    ON i.Code = im.InvoiceCode

LEFT JOIN Model m
    ON im.ModelCode = m.Code
```

Useful fields include:

```text
InvoiceCode
LineTimeStamp
ModelCode
ModelDesc
QtyOrdered
QtyShipped
SellingPrice
Total
Status
LocationCode
POCode
Reference
InPackage
```

The `Model` master table can enrich the invoice line with:

```text
BrandCode
ProductCode
Description
SKU
ManufacturersWarranty
```

Example filter for sales families:

```sql
WHERE i.InvTypeCode IN ('R','S','AC','CAB')
```

---

## 13. Sales serial numbers

Serial numbers are stored separately in `InvoiceSerial`.

Important fields include:

```text
InvoiceCode
ModelCode
ModelLineTimeStamp
SerialCode
Status
Returned
Taken
TakenDate
LocationCode
```

The safest relationship back to the specific model line is:

```text
InvoiceCode
+ ModelCode
+ ModelLineTimeStamp
```

Do not join serials to sales model lines using only `InvoiceCode`, because one invoice can contain multiple appliance lines.

---

## 14. Miscellaneous sales lines

Install-related labor, materials, and other sales detail lines are stored in:

```text
InvoiceMisc
```

This is separate from:

```text
InvoiceModel
InvoiceItem
InvoiceLabor
```

For a complete sales-detail pull, include the `InvoiceMisc` rows along with model lines.

The safest workflow is to inspect the current `InvoiceMisc` schema first:

```powershell
$conn = New-Object System.Data.Odbc.OdbcConnection("DSN=COMPANY1;")
$conn.Open()

$columns = $conn.GetSchema("Columns")

$columns |
    Where-Object { $_.TABLE_NAME -eq "InvoiceMisc" } |
    Sort-Object { [int]$_.ORDINAL_POSITION } |
    Select-Object COLUMN_NAME, TYPE_NAME, ORDINAL_POSITION |
    Format-Table -AutoSize

$conn.Close()
```

Then join the misc lines to invoices through `InvoiceCode`.

Conceptually:

```sql
FROM Invoice i
INNER JOIN InvoiceMisc m
    ON i.Code = m.InvoiceCode
WHERE i.InvTypeCode IN ('R','S','AC','CAB')
```

---

## 15. Customer master

The customer master is stored in:

```text
Customer
```

Useful fields include:

```text
Code
AccountType
FirstName
LastName
Contact
ParentCompanyCode
BillToAccount
ProjectCode
Address1
Address2
Suite
City
State
ZipCode
Phone1
Phone2
BusinessPhone
Email
BillingEmail
PreferredContact
SalespersonCode
BranchCode
DateCreated
DateModified
LastActivityDate
```

### Data minimization

The Customer table also contains sensitive fields that generally should **not** be exported for sales/service analysis, including things such as:

```text
SSN
BirthDate
WebPassword
WebPassword2
```

Only select fields actually needed for the task.

---

## 16. Large exports: stream rows instead of loading everything into memory

For large historical exports, avoid loading 100,000+ rows into a PowerShell DataTable if possible, especially because this is 32-bit PowerShell.

Use an ODBC DataReader and stream rows directly to CSV.

Reusable example:

```powershell
function Convert-ToCsvField {
    param($Value)

    if ($null -eq $Value -or $Value -is [System.DBNull]) {
        return '""'
    }

    $s = [string]$Value

    if ($Value -is [string]) {
        $s = $s.Trim()
    }

    $s = $s.Replace('"', '""')

    return '"' + $s + '"'
}

function Export-OdbcQuery {
    param(
        [System.Data.Odbc.OdbcConnection]$Connection,
        [string]$Sql,
        [string]$Path,
        [string]$Name
    )

    Write-Host ""
    Write-Host "Starting: $Name"

    $cmd = $Connection.CreateCommand()
    $cmd.CommandText = $Sql
    $cmd.CommandTimeout = 0

    $reader = $cmd.ExecuteReader()

    $utf8 = New-Object System.Text.UTF8Encoding($true)
    $writer = [System.IO.StreamWriter]::new($Path, $false, $utf8)

    $count = 0

    try {
        $headers = @()

        for ($i = 0; $i -lt $reader.FieldCount; $i++) {
            $headers += Convert-ToCsvField $reader.GetName($i)
        }

        $writer.WriteLine(($headers -join ","))

        while ($reader.Read()) {
            $row = @()

            for ($i = 0; $i -lt $reader.FieldCount; $i++) {
                if ($reader.IsDBNull($i)) {
                    $row += '""'
                }
                else {
                    $row += Convert-ToCsvField $reader.GetValue($i)
                }
            }

            $writer.WriteLine(($row -join ","))

            $count++

            if (($count % 10000) -eq 0) {
                Write-Host "${Name}: $count rows..."
            }
        }
    }
    finally {
        $writer.Close()
        $reader.Close()
        $cmd.Dispose()
    }

    Write-Host "${Name} COMPLETE: $count rows"
    return $count
}
```

Example use:

```powershell
$conn = New-Object System.Data.Odbc.OdbcConnection("DSN=COMPANY1;")
$conn.Open()

$sql = @"
SELECT
    Code,
    InvTypeCode,
    Status,
    DateCreated
FROM Invoice
"@

Export-OdbcQuery `
    $conn `
    $sql `
    "$env:USERPROFILE\Desktop\epass_invoice_export.csv" `
    "Invoice Export"

$conn.Close()
```

---

## 17. Useful table relationships

The most important relationships we confirmed are:

```text
Customer.Code
    -> Invoice.BillToCode / Invoice.SoldToCode

Invoice.Code
    -> InvoiceModel.InvoiceCode
    -> InvoiceSerial.InvoiceCode
    -> InvoiceItem.InvoiceCode
    -> InvoiceLabor.InvoiceCode
    -> InvoiceMisc.InvoiceCode
    -> InvoiceComment.InvoiceCode

InvoiceModel.InvoiceCode
+ InvoiceModel.ModelCode
+ InvoiceModel.LineTimeStamp
    -> InvoiceSerial.InvoiceCode
    -> InvoiceSerial.ModelCode
    -> InvoiceSerial.ModelLineTimeStamp

InvoiceLabor.LaborRateCode
    -> LaborRate.Code

InvoiceModel.ModelCode
    -> Model.Code
```

Added from the 2026-09-21 discovery run (`-Discover`, files in `odbc/`):

```text
Serial (the serial master — one row per physical unit, ~122k)
    Status                 '' = on hand (4,391), SOLD, TAKEN, RETURNED
    ModelCode              -> Model.Code
    OrderedForInvoiceCode  -> Invoice.Code   the invoice the unit was special-ordered / reserved for
    InvoiceCode            -> Invoice.Code   set once the unit is taken/sold on that invoice
    POCode, PODateStamp    -> PO.Code        how it arrived
    DateReceived, DateReserved, ReserveExclusive, LocationCode, BinLocationCode, Cost

InvoiceSerial only holds TAKEN units (97 rows on 622 open tickets) — it is not
where "reserved" lives. A unit promised to an open order is a Serial row with
Status blank and OrderedForInvoiceCode = that invoice. Every one of the 244
"Quantity Spoken For" rows on the 9/18 OE-04 matched an InvoiceModel line whose
POCode was set and whose unit had arrived.

PO.Code
    -> POModel.POCode      (line: ModelCode, QtyOrdered, QtyReceived, QtyPrevReceived,
                            ETADate, ETADateMostUpdated, RequestedDeliveryDate, RSDConfirmed,
                            Received (BIT), DateStamp — there is NO DateCreated on POModel)
POModel.BackOrderInvoiceCode
    -> Invoice.Code        the invoice a PO line was cut for (special order)
PO.SupplierCode / SupplierDescription, DateOrdered, DateConfirmed, Confirmed (a confirmation
number, not a flag), Buyer, RequestedDeliveryDate

InvoiceModel.POCode        set = already on a purchase order (the Ordering Report drops it)
Invoice.JobStatusCode      D1 "Waiting to Order", D2 "Procurement", D2R "Routed Before Prod Arrival",
                           D3 "Serials Reserved; Unassigned", D4 "Models Reserved Date Confirmed",
                           D5/D6 delivery, D7 complete, D8 cancelled — full list in odbc/lookup-JobStatus.csv
```

---

## 18. Important ePASS behavior / lessons learned

### Use exact database fields instead of assuming report behavior

ePASS screens and Crystal reports can hide how the data is actually stored. Inspecting the schema directly is often faster than guessing.

### Do not rely on `DateFinished` alone

Some service-history records did not behave as expected when filtering on `DateFinished`. For service history, the reliable working filter was:

```sql
Status = 'Finished'
```

### Preserve job status instead of filtering on specific status codes

Historical service status coding has changed. Keep `JobStatusCode` in the export instead of assuming only one completion code matters.

### Preserve negative lines

Service labor can contain positive and negative offsetting lines when labor is removed/rebooked. Do not collapse or delete negative rows before understanding them.

### Preserve `TripNo`

Both service parts and labor can be tied to individual trips. `TripNo` is useful for reconstructing multi-visit repairs.

### Preserve raw invoice numbers

Some service invoices can have suffixes such as:

```text
SV00121288-1
```

Do not strip these suffixes unless the business relationship has been explicitly verified.

### Trim text when exporting

Some ePASS/Caché text fields are space-padded. The streaming CSV helper above trims string values during export.

---

## 19. Known historical depth from the current Invoice table

At the time this guide was created, the current `Invoice` table contained data back to approximately:

| Type | Earliest DateCreated |
|---|---|
| `SV` | September 2006 |
| `WTY` | November 2006 |
| `S` | October 2006 |
| `AC` | August 2019 |
| `CAB` | August 2019 |
| `R` | August 2023 |

The relatively recent start of `R` may reflect a change in how retail sales were coded historically. Older retail appliance sales may exist under `S`, so do not assume `R` alone represents all historical retail activity.

---

## 20. Troubleshooting

### `DSN=COMPANY1` not found

Make sure you are using **32-bit PowerShell**:

```text
C:\Windows\SysWOW64\WindowsPowerShell\v1.0\powershell.exe
```

Check the DSN in the **32-bit ODBC Administrator**:

```text
C:\Windows\SysWOW64\odbcad32.exe
```

### Access denied / Native 417

The normal ePASS application username/password is not necessarily a database login.

Use the existing `COMPANY1` DSN with its stored database credentials:

```powershell
$conn = New-Object System.Data.Odbc.OdbcConnection("DSN=COMPANY1;")
$conn.Open()
```

Do not try to recover or expose the stored database password.

### Query creates an empty CSV unexpectedly

Make the script stop on SQL errors rather than silently continuing:

```powershell
$ErrorActionPreference = "Stop"
```

Wrap `ExecuteReader()` in a try/catch if needed:

```powershell
try {
    $reader = $cmd.ExecuteReader()
}
catch {
    Write-Host $_.Exception.Message
    throw
}
```

### Query is slow

For historical pulls, use:

```powershell
$cmd.CommandTimeout = 0
```

and stream results to CSV rather than loading everything into RAM.

---

## 21. Safety / operating rules

Use this connection as **read-only** unless specifically authorized otherwise.

Safe examples:

```sql
SELECT ...
```

Avoid commands such as:

```text
UPDATE
INSERT
DELETE
DROP
ALTER
TRUNCATE
```

Also avoid extracting sensitive customer data unless it is actually needed for the business task.

---

## Quick-start template

For a colleague who just needs the shortest working example:

```powershell
# Run this in 32-bit Windows PowerShell:
# C:\Windows\SysWOW64\WindowsPowerShell\v1.0\powershell.exe

$conn = New-Object System.Data.Odbc.OdbcConnection("DSN=COMPANY1;")
$conn.Open()

$sql = @"
SELECT TOP 100
    Code,
    InvTypeCode,
    Status,
    JobStatusCode,
    DateCreated,
    SoldToCode,
    SoldToFirstName,
    SoldToLastName
FROM Invoice
ORDER BY DateCreated DESC
"@

$cmd = $conn.CreateCommand()
$cmd.CommandText = $sql

$adapter = New-Object System.Data.Odbc.OdbcDataAdapter($cmd)
$table = New-Object System.Data.DataTable
[void]$adapter.Fill($table)

$table | Export-Csv "$env:USERPROFILE\Desktop\epass_test.csv" -NoTypeInformation

$conn.Close()

Write-Host "DONE"
```

If `epass_test.csv` appears on the Desktop with data, the colleague is successfully querying ePASS through ODBC.
