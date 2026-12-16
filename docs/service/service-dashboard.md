# Service Dashboard

*Added 12/10. Andrew: "I also need a service department dashboard with KPIs. # of open service orders - # of warranty and # of COD orders with %. # of finished service orders for the month - $ of each type billed and $ actually collected for each type billed. start there, we'll do more later"*

*Later 12/10: "For the service dashboard, I need a count of the number of zero dollar service tickets where there was a call run. I'd also like to pull the finished results by salesperson (labeled technician), month and the year independently for filtering and then a run button so it does auto update. I'd also like on the technician report to be able to tap or click on a tech and see the calls that they're getting credit for, inclusive of zero dollar tickets."*

Page: `service-dashboard.html`, under Client Care. Its own grant ("Service Dashboard"); executives see it, nobody else gets it until it is granted.

## What it shows

**Open service orders.** How many service tickets are open in ePASS, then how many of them are COD, manufacturer warranty and WACA warranty, each with its share of the total. Each box also shows the **median age** of its tickets (12/15, below). The time of the last ePASS update is on the right. The filters below do not change it.

**Filters.** Technician (or all), Month (or all months) and Year (or all years), each on its own. Nothing changes until **Run** is pressed. The page opens on this month of this year for every technician. December with all years gives every December; a year with all months gives the whole year.

**Finished.** One row per type: tickets finished, **$0 with a trip**, billed, collected and **median turn time** (12/15, below), with a total.

**By technician.** The same per technician (the ticket's Salesperson 1, the one the service commission report credits; tickets with none are "No technician"). Tapping or clicking a technician opens their calls in the filters, $0 tickets included and marked **$0**: ticket, finished date, customer, type, trips, billed, collected, turn time. Tapping again closes it.

## How the numbers are made

Nothing here is new data except the trip count. The page reads what the ePASS feed already keeps.

- **Types** are the three the service commission report already uses (`serviceTypeForTicket` in `lib/salesperson-activity.js`): bill-to 5128940907 is **WACA warranty**; a bill-to that is a maker's code (not a phone number) is **manufacturer warranty**; anything else is **COD**. An open ticket typed WTY in ePASS counts as manufacturer warranty even if its bill-to has not been moved to the maker yet.
- **Open** = `epass_open_service`: SV and WTY tickets that are not finished and not void. Tickets with status NOT POSTED are left out, because the finished-orders feed already counts them as finished.
- **Finished** = `sales_order_detail` rows whose invoice starts SV and whose finish date falls in the filters (the same rows the service commission report reads).
- **Billed** = the ticket's invoice total, tax included.
- **Collected** = billed, less what is still owed on the ticket, less anything written off. "Still owed" is the same per-ticket balance the service commission report uses to hold a commission (`invoicePaidStatus` in `lib/service-commissions-postgres.js`: A/R first, then the feed's own balance). Write-offs are payments whose type matches the commission report's "lost payment types" setting. When no A/R or balance data has arrived, Collected shows a dash rather than a guess.
- **$0 with a trip** = billed $0.00 and at least one trip. **Trips** are counted by the finished-orders feed from ePASS's labor lines (`InvoiceLabor`): the number of different trip numbers on the ticket, a labor line with no trip number counting as one (`lib/epass-feed-finished.js`, kept as `detail.trips` on the ticket). The feed re-reads tickets finished since the 1st of last month, so November and December get trips on the next pull. An older ticket the feed has not re-read has no trip count; for those, "a trip" means labor cost was recorded on the ticket, and the Trips column shows "yes" or "—".

## Choices made that Andrew may want different

- **Three types, not two.** Andrew asked for warranty and COD. Warranty is split into manufacturer and WACA because they are paid differently: a maker pays a manufacturer warranty claim, and WACA warranty is billed to Wilson itself, so its "collected" is a transfer, not money in.
- **Billed includes tax**, so that it compares with what was collected (payments include tax).
- **A month is by finish date.** A ticket finished in November and paid in December counts in November's "collected".
- **The technician credited is Salesperson 1**, as in the service commission report, not every tech who ran a trip on the ticket.
- **Collected for older periods.** Payments come from the last 13 months of ePASS payment history and the A/R snapshot; for periods before that, Collected leans on the ticket's own balance as the feed last saw it.
- **On a phone**, money shows in whole dollars so every column fits. Since 12/15 median turn time shows as "6.5 d" there, and a call's own turn time is left off, as its customer and type are.

## Where the code is

- `lib/service-dashboard.js`: `buildServiceDashboard({ year, month, tech })`, `serviceDashboardTickets({ year, month, tech })`, `readFilters`, `openTicketType`, `monthBounds`, `currentMonth`.
- `lib/epass-feed-finished.js` (`finishedTicketsFromFeed`: `trips`) and `lib/sales-order-detail-postgres.js` (`detail.trips`).
- `server.js`: `GET /api/service-dashboard?year=&month=&tech=` and `GET /api/service-dashboard/tickets?year=&month=&tech=` behind `requirePagePermission("/service-dashboard.html")`; the page is in `INTERNAL_PAGE_PATHS`, `PAGE_LABELS` and the Client Care lists.
- `internal-shell.js`: the menu entry under Client Care.
- `service-dashboard.html`: the page.

## Tested

12/10, first version: a local server and Postgres with invented tickets, A/R rows and payments.

- Open: five open tickets (2 COD, a WTY ticket billed to a maker, a WTY ticket still billed to the customer, one WACA) plus a NOT POSTED one. Result: 5 open, 2 / 2 / 1, 40% / 40% / 20%.
- December: covered a COD ticket paid in full, a COD ticket with $50 still owed, a maker claim still open in A/R, a maker claim settled, a WACA ticket, a COD ticket written off, a November ticket and a sales invoice. Result: COD 3, $580 billed, $450 collected; manufacturer 2, $650 billed, $250 collected; WACA 1, $120 and $120.
- A user without the page is refused both the page and its data. Read in a browser as a service manager who is not an executive, on a desktop and a phone, in all four colour schemes.

12/10, filters, $0 with a trip and the technician report (local, made-up tickets):

- The feed: two trip numbers → 2 trips; no labor lines on the ticket → 0; a labor line with no trip number → 1; a pull with no labor lines → unknown. Saved on the ticket; a later pull without labor lines leaves it unknown.
- 19 checks of the numbers: this month by default; a $0 ticket with a trip counted, one with no trip not, one with no trip count but labor cost counted; per type and per technician; a technician for a whole year; December across every year; one technician across everything; a technician's calls with the $0 ones marked; "No technician"; nonsense filters fall back to this month; calls need a technician; a technician with nothing in the period.
- The routes, with the page, on a stand-in server running the route code exactly as written in `server.js` (the full server could not be started in that session): refused without the page; "Pick a technician." without one.
- In a browser as a service manager who is not an executive, desktop and phone, all four colour schemes: changing a filter changes nothing until Run; Run applies all three; a technician opens to their calls. The first phone look had columns running off the side; fixed (whole dollars and wrapping headings) and checked at 390 px. At 360 px the technician table scrolls sideways a little.

## Not tested

- Real ePASS data: how many $0 tickets carry labor lines, and whether a trip number is always filled in. Compare the first real numbers with ePASS before relying on them.
- The full Agility server with these changes, and the live start on Render.

## Department attainment dial (added 12/15)

*Andrew, 12/15: "on the service dashboard, add at the top a true attainment for the department that's the total dollars actually billed and collected for the quarter in a dial just like the my service commission page."*

The first panel on the page. It always shows the **current fiscal quarter**; the filters below do not change it.

- **The dial** is collected attainment for the completed weeks, over the department quota for those weeks. It is the same "to date" reading as the dial on My Service Commission, with the same colours: green at 100% or more, amber from 60%, red below.
- **Collected, completed weeks:** the dollars behind the dial, and the quota they are compared with.
- **Collected this quarter:** completed weeks plus this week so far, and its share of the whole quarter's quota.
- **Billed this quarter:** collected, plus what is still owed, plus what was written off.
- **Billed, not yet collected:** tickets finished with a balance still open, and anything written off.

### What counts

- **Attainment dollars**, the service commission plan's measure: labor plus parts margin on COD tickets, labor only on manufacturer and WACA warranty tickets. It is not the invoice total, so it will not match the Billed and Collected columns further down the page, which are invoice totals with tax.
- **Every finished service ticket**, the techs on the plan and the house (office staff, techs with no plan).
- **Collected** means ePASS shows the ticket paid in full. A ticket half paid counts as not yet collected.
- **Quota credits are left out.** They are not dollars from tickets. This is why the dial can read lower than the department figure on Repair Service Commissions.
- The **department quota** is the one set in the quarter plan. If none is set, the techs' weekly quotas are added up. With no quota at all the dial shows a dash.

### Choices Andrew may want different

- "Billed and collected" was read as attainment dollars, because the quota is set in those dollars. Invoice totals against that quota would overstate attainment.
- The dial reads completed weeks only, like a tech's. The whole-quarter percentage is in the second box.
- Anyone with the Service Dashboard grant sees it. It shows department totals only: no tech's numbers and no pay.

### Tested

Made-up tickets, local:

- The numbers: a tech's paid ticket, a house ticket, a warranty ticket, a held ticket, a written-off ticket, a ticket in the current week and a quota credit. Collected, held, written off, billed, quota to date and both percentages came out right, with the credit left out.
- In a browser, all four colour schemes, desktop and phone: the panel is first, the numbers and the quarter label show, no sideways scroll. A failed load shows a plain message and the rest of the page still loads. No quota shows a dash.

Not tested: the full server with the new route, and real data.

### Where the code is

- `lib/service-commissions-postgres.js`: `departmentTrueAttainment(board)`.
- `server.js`: `GET /api/service-dashboard/attainment`, behind the page's grant.
- `service-dashboard.html`: `gaugeSvg`, `renderAttainment`, `loadAttainment` (loaded on its own, so the page never waits for it).

## Median ticket age and turn time (added 12/15, the clock changed 12/16)

*Andrew, 12/15: "The service dashboard needs a median ticket age and turn time metric for the dashboard"*

*Andrew, 12/16, on the first version, which counted calendar days from the ePASS created date for every finished ticket:*

- *"the clock should start when the business is open and the service ticket exists in the queue - so a ticket submitted at 3pm counts the day it is submitted, anything within the last hour of operation or over the weekend waits until the next business day to start the count of day 1"*
- *"yes, waiting on parts is time the client waits, so it counts"*
- *"every finished SV ticket except canceled status SO9 should count - that should mean that we never ran the call - we can find a more definitive measure in the Agility service work order system when we build it"*

What is on the page:

- **Median age** is on the open orders: one for all open tickets and one for each type.
- **Median turn time** is a column on Finished and on By technician, so it follows the filters. A technician's calls show each ticket's own turn time; hovering it shows when the ticket was created and, if different, the day it was counted from.

### The clock

- **Day 1** is the day the ticket was created, when that is a business day and the ticket was created before the last hour of operation.
- Created **in the last hour, after closing, on a weekend or on a closed day**: day 1 is the next business day.
- **Business days** are Monday to Friday, less closed days. The hours are the ones the service request forms give a client, "staffed Monday through Friday from 8:30am - 5pm", so the last hour starts at 4:00 PM. They are `SERVICE_HOURS` in `lib/service-dashboard.js`; there is no screen for them.
- **Closed days** are the paid holidays in the Time Off policy and the days on Online Shop Orders' Closed days list: the same two lists the shop and the capacity engine use.
- **From day 1 every calendar day counts**, weekends included, through the day the ticket was finished (turn time) or through today (age). A ticket finished on its day 1 is 1 day.
- **Age is 0** while an open ticket's clock has not started. **Turn time is at least 1**: a ticket finished before its clock would have started is 1 day.
- **A canceled ticket (job status SO9) has no age and no turn time.** It is still counted in Open, Orders, Billed and Collected.
- A ticket is also left out of a median, and still counted everywhere else, when it has no created date, or its created date is after its finish date (or after today, for an open ticket). A box or row where no ticket has a figure shows a dash.
- **Median** is the middle ticket: half are at or under it. With an even number of tickets it is halfway between the two middle ones, so it can end in .5.

### Where "created" comes from, and what it cannot do yet

- **Date and job status:** the service catalogue (`epass_service_catalogue`) for a finished ticket, which ePASS tops up every hour; ePASS's open list (`epass_open_service`) for an open ticket and for one that is finished but not yet posted.
- **Time of day:** ePASS keeps it as text in `TimeCreated`. Open tickets already arrive with it. Finished tickets did not, because the catalogue pull never asked for it. `scripts/epass-odbc-pull.ps1` now does: one more column in a read-only SELECT. **Until the updated script is on the ePASS server, a finished ticket has no time of day and is taken as created before the last hour.** Once it is there, each ticket finished from then on carries its time, and so does every ticket of the last 21 days after the 6 AM pull. Older tickets get it only if they are pulled again (`-CatalogueSince`).
- **The clock starts at the ePASS ticket, not at the client's online request.** Nothing ties a request in the Service Request Queue to the SV ticket it became: the queue keeps no SV number, and ePASS keeps no request number (`ServiceRequestID` is empty on every ticket in the 11/18 export). So the time a request waits in the queue before someone writes the ticket is not counted. Counting it needs the SV number recorded on the request when it is handed off. Put to Andrew 12/16.

### Choices Andrew may want different

- **Calendar days after day 1**, because waiting counts. Counting business days only would read about five sevenths of these figures.
- **A ticket with no time of day is taken as created before the last hour.**
- **SO9 is left out of age as well as turn time.** His rule was for finished tickets; a canceled ticket still open in ePASS is not a client waiting either.
- **The hours are in the code**, not on a settings screen.
- **By type and by technician**, because the tables already are. A technician's turn time is for the tickets credited to them (Salesperson 1).
- **Median age is as of today**, for the open tickets ePASS last sent.
- **On a phone** median turn time shows as "7 d", a call's own turn time is left off, and the cells sit a little closer so six columns fit at 360 px with a technician's calls open. Before 12/15 the opened calls ran 23 px off the side at that width.

### Measured on the 11/18 ePASS export

On Andrew's computer, totals only, finished service tickets since July:

- **SO9 is 455 of 2,924**, about one in six. Leaving them out raises a month's median by 1.5 to 4 days.
- **13 of 2,924 were created on a weekend.** The weekend rule moves little while the clock starts at the ePASS ticket, because the office writes tickets on weekdays. It would matter far more if the clock started at the online request.
- **With this clock** (the export has no time of day, so without the last-hour rule): median turn time of 22, 20, 18, 17 and 17.5 days for July to November, and a median age of 17 days for the tickets open on 11/18, three canceled ones left out.

### Tested

Made-up tickets, dates and times, on a local Postgres with the real table definitions:

- **The clock, with no data behind it** (24 checks): 3:00 PM and 3:59 PM count that day; 4:00 PM, 4:30 PM and 7:15 PM wait for the next business day; 6:00 AM counts; no time of day counts; Saturday and Sunday wait for Monday; Friday's last hour waits for Monday; a closed day and the last hour before one; Thanksgiving, Christmas on a Friday and New Year's Eve; the ways ePASS may write a time; a weekend in the middle counting.
- **The closed days** read from the Time Off policy and Online Shop Orders' list.
- **The numbers by hand** (18 checks). Open: twelve tickets, among them one created in Friday's last hour, one on a Saturday, one after closing the day before, one in today's last hour (age 0), one canceled, one with no date and one dated after today. Finished: eleven December tickets, among them a same-day ticket, a credit finished before its clock started, one created in the last hour before Thanksgiving, one canceled, one with no created date, one created after it was finished and one whose created date was only on the open list. The next day every open ticket is a day older and the last-hour ticket starts.
- **Nothing else moved** (12 checks). The code as it was before 12/15 and the new code were run on the same data for nine sets of filters and three technicians' calls. With the new figures taken off, every answer was identical.
- **It still loads** with the closed-days list unreadable (the holidays alone are used) and with the catalogue table missing.
- **In a browser**, all four colour schemes, at 1500, 390 and 360 px (219 checks): the figures above on screen, "1 day" against "days", the hover text, the canceled ticket's dash, the filters changing turn time but not age, a refused user getting nothing, no sideways scroll, the new text readable in each scheme. Read as a service manager who is not an executive.

### Not tested

- The full server and live data. Nothing in `server.js` changed.
- **The changed pull script against ePASS.** It cannot be run from here. `Invoice.TimeCreated` is already read by the same script's quote pull, so the column is there. If the catalogue pull ever fails, the script logs `service-catalogue ... FAILED` and the other bundles are not affected.
- How the time arrives from ePASS for a finished ticket. The reader takes "2:32 PM", "14:32:05" and a date with a time; anything else is treated as no time.

### Where the code is

- `lib/service-dashboard.js`: `SERVICE_HOURS`, `CANCELED_JOB_STATUS`, `clockTime`, `isBusinessDay`, `clockStart`, `daysOnClock`, `serviceClosedDays`, `daysBetween`, `median`, `todayCentral`; `openSection` (`medianAge`, `aged`); `finishedTickets` (`created`, `createdTime`, `clockStart`, `canceled`, `turnDays` on each ticket); `summarize` (`turnMedian`, `turnCount`). `buildServiceDashboard(query, { now })` takes a date for tests.
- `service-dashboard.html`: `days`, `daysCell`, `turnTitle`, and the extra column in `renderFinished`, `renderTechs` and `callsHtml`.
- `scripts/epass-odbc-pull.ps1`: `i.TimeCreated` in the `catalogue-history` SELECT.
