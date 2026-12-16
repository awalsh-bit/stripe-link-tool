# Service Commissions: a week opens to its tickets

*Added 12/15. Diogo asked why week 42 showed $268 of COD labor when three of his tickets that week came to $582. Two diagnostic-fee credit tickets under his code (–$157 each) had finished the same week. Andrew: "leave it as is, and add a feature that each week should expand to show all tickets that have attainment impact with columns for ticket number, customer, service model, service serial, labor billed, parts margin billed, percentage collected from payments, and attainment % impact (that ticket's labor and parts margin / quarter's quota) and then compensation for that ticket (attainment % impact times OTE number)."*

## What it is

On **My Service Commission**, each week in the *Week by week* table has a **▸** button. It opens a list of every ticket that moves that week.

| Column | What it shows |
|---|---|
| Ticket | The SV number. Tags: **warranty** (labor only), **held** (balance still open), **lost** (written off), **paid late** (released from an earlier quarter) |
| Customer | The name on the ticket |
| Model, Serial | The appliance serviced, from the service catalogue feed. A dash when the catalogue doesn't have the ticket yet |
| Labor billed | The ticket's labor |
| Parts margin | Parts billed less parts cost, COD tickets only |
| Collected | How much of the ticket's total has been paid. A dash when the ticket has no total to collect (a warranty ticket, a credit) |
| Attainment impact | Labor plus parts margin, over the **quarter's quota** |
| Compensation | Attainment impact × the **quarter's on-target earnings** (OTE × weeks ÷ 52) |

- A **credit or billing-correction ticket** is a row with minus numbers in red. That rule did not change: it comes off the week the credit ticket is finished.
- A **held** or **lost** ticket is listed in grey with what it billed, and no impact.
- A ticket **paid after its quarter's check went out** is listed in grey in the week it was finished, tagged with the date it counts, and again as **paid late** in the week it was paid, where it counts. (Added 12/15 in the review: before, it was simply missing from its finish week.)
- A **quota credit** is its own row.
- A ticket with no labor and no parts margin is left out.
- The last row totals the counted tickets and equals the week's attainment.

On **Repair Service Commissions** (the manager's grid), each week cell has a **tickets** link that opens that tech's page with the week already open. Like the existing *tech view* link, viewing another tech's page is for executives.

## About the Compensation column

The quarter's commission is OTE × (weeks ÷ 52) × attainment, less the base for the quarter, never below $0. The Compensation column is each ticket's share of the first part, worked out from the unrounded share so each row is right to the cent. The check is the quarter's total less the base already paid, so one row is not money in hand by itself.

**The rows add up to the check within a dollar or two.** The commission is worked out from the quarter's attainment rounded to two decimal places of a percent (87.34%), since 12/15: see `service-commission-rounding.md`. Before that it was rounded to a whole percent, and the rows could differ from the check by up to half a point of OTE. The note under each list says the check can differ from the rows added up by a dollar or two.

## Checked

**12/15 review, on a real Postgres database built from the real table definitions, with made-up tickets** (the earlier checks used a stand-in that could not catch a wrong column name):

- **Old against new:** every number the board already produced, for two quarters, is the same; only the lists are new.
- **54 checks of the numbers against arithmetic done by hand:**
  - a copy of Diogo's week (three tickets, two credit tickets, parts margin) gives $268.00 and $271.34;
  - each row's compensation to the cent;
  - in every week of both techs, the counted rows plus credits equal the week's attainment;
  - a half-paid ticket is held at 50% collected with no impact, and a written-off one is lost;
  - a $0 ticket is left out;
  - a tech's list holds only that tech's tickets;
  - a ticket paid after the check is listed with no impact in its own quarter and counts once in the week it was paid;
  - the quarter's rows add up to the OTE share of attainment.
- **Browser, 88 checks:** the page drawing that board, four schemes, desktop and phone. A customer name, model, serial and credit note made of HTML and script were shown as text and nothing in them ran.

The page already scrolled a little sideways on a phone before this change (459px wide on a 390px screen); that is unchanged.

**Not tested:** the live database, and the whole server running. A read-only check on Andrew's computer confirmed every name `server.js` imports from its own modules exists (1,231 names across 119 modules), so the two new imports cannot stop the server from starting.

## For developers

- `lib/service-commissions-postgres.js`:
  - `svTicketsBetween` and `svReleasedTicketsBetween` also read `customer_name` and `invoice_total`; `attachServiceUnits` adds `model` / `serial` from `epass_service_catalogue` and tolerates the table being absent.
  - `ticketImpactRow(t, { quarterQuota, quarterOte })` builds a row; status is counted, released, held, lost or deferred.
  - Each week row carries `ticketList` and `impactTerms`.
- `my-service-commissions.html`: `ticketsHtml(w)`, the `.wk-open` buttons, `?week=` in the address.
- `service-commissions.html`: the `tickets` link in each week cell.
