# Service Dashboard

*Added 12/10. Andrew: "I also need a service department dashboard with KPIs. # of open service orders - # of warranty and # of COD orders with %. # of finished service orders for the month - $ of each type billed and $ actually collected for each type billed. start there, we'll do more later"*

Page: `service-dashboard.html`, under Client Care. Its own grant ("Service Dashboard"); executives see it, nobody else gets it until it is granted.

## What it shows

**Open service orders.** How many service tickets are open in ePASS, then how many of them are COD, manufacturer warranty and WACA warranty, each with its share of the total. The time of the last ePASS update is on the right.

**Finished this month.** For the month chosen (this month first, back 12 months), one row per type: how many tickets finished, what they billed, and what has been collected on them, with a total.

## How the numbers are made

Nothing here is new data. The page reads what the ePASS feed already keeps.

- **Types** are the three the service commission report already uses (`serviceTypeForTicket` in `lib/salesperson-activity.js`): bill-to 5128940907 is **WACA warranty**; a bill-to that is a maker's code (not a phone number) is **manufacturer warranty**; anything else is **COD**. An open ticket typed WTY in ePASS counts as manufacturer warranty even if its bill-to has not been moved to the maker yet.
- **Open** = `epass_open_service`: SV and WTY tickets that are not finished and not void. Tickets with status NOT POSTED are left out, because the finished-orders feed already counts them as finished.
- **Finished** = `sales_order_detail` rows whose invoice starts SV and whose finish date falls in the month (the same rows the service commission report reads).
- **Billed** = the ticket's invoice total, tax included.
- **Collected** = billed, less what is still owed on the ticket, less anything written off. "Still owed" is the same per-ticket balance the service commission report uses to hold a commission (`invoicePaidStatus` in `lib/service-commissions-postgres.js`: A/R first, then the feed's own balance). Write-offs are payments whose type matches the commission report's "lost payment types" setting. When no A/R or balance data has arrived, Collected shows a dash rather than a guess.

## Choices made that Andrew may want different

- **Three types, not two.** Andrew asked for warranty and COD. Warranty is split into manufacturer and WACA because they are paid differently: a maker pays a manufacturer warranty claim, and WACA warranty is billed to Wilson itself, so its "collected" is a transfer, not money in.
- **Billed includes tax**, so that it compares with what was collected (payments include tax).
- **A month is by finish date.** A ticket finished in November and paid in December counts in November's "collected".

## Where the code is

- `lib/service-dashboard.js`: `buildServiceDashboard({ month })`, `openTicketType`, `monthBounds`, `currentMonth`.
- `server.js`: `GET /api/service-dashboard?month=YYYY-MM` behind `requirePagePermission("/service-dashboard.html")`; the page is in `INTERNAL_PAGE_PATHS`, `PAGE_LABELS` and the Client Care lists.
- `internal-shell.js`: the menu entry under Client Care.
- `service-dashboard.html`: the page.

## Tested (12/10, local only, made-up tickets)

A local server and Postgres with invented tickets, A/R rows and payments.

- Open: five open tickets (2 COD, a WTY ticket billed to a maker, a WTY ticket still billed to the customer, one WACA) plus a NOT POSTED one. Result: 5 open, 2 / 2 / 1, 40% / 40% / 20%.
- December: covered a COD ticket paid in full, a COD ticket with $50 still owed, a maker claim still open in A/R, a maker claim settled, a WACA ticket, a COD ticket written off, a November ticket and a sales invoice. Result: COD 3, $580 billed, $450 collected; manufacturer 2, $650 billed, $250 collected; WACA 1, $120 and $120. November showed only its own ticket; an empty month says so; a month in the future falls back to this month.
- A user without the page is refused both the page and its data.
- The same requests to the code before this change gave the same answers, apart from the new page now appearing in the menus and page lists.
- Read in a browser as a service manager who is not an executive, on a desktop and a phone, in all four colour schemes.

## Not tested

- Real ePASS data. How many open tickets carry a maker's bill-to, and how A/R records a maker's claim payment, have not been checked against the live feed. Compare the first real numbers with ePASS before relying on them.
- The live start on Render.
