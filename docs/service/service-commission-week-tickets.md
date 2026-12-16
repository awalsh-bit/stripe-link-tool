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
- A **quota credit** is its own row.
- A ticket with no labor and no parts margin is left out.
- The last row totals the counted tickets and equals the week's attainment.

On **Repair Service Commissions** (the manager's grid), each week cell has a **tickets** link that opens that tech's page with the week already open. Like the existing *tech view* link, viewing another tech's page is for executives.

## About the Compensation column

The quarter's commission is OTE × (weeks ÷ 52) × attainment, less the base for the quarter, never below $0. The Compensation column is each ticket's share of the first part. Over a quarter the rows add up to OTE × (weeks ÷ 52) × attainment. The check is that total less the base already paid, so one row is not money in hand by itself. The note under each list says so.

## Checked

Made-up tickets on a stand-in database and a stand-in page:

- **Old against new:** every number the board already produced is the same; only the lists are new.
- **Library, 13 checks:** week totals, a $0 ticket and an uncounted type left out, model and serial, a credit ticket as a minus, warranty labor only, held at 50% collected with no impact, lost, counted rows plus credit equal the week's attainment, a quarter's rows add up to the OTE share.
- **Browser, 89 checks:** four schemes, desktop and phone: opens, closes, the rows, tags, red minus numbers, the credit row, the total, a future week can't open, `?week=42` opens it.

The page already scrolled a little sideways on a phone before this change (459px wide on a 390px screen); that is unchanged.

**Not tested:** the live database, so real customer names, models and serials have not been seen in it.

## For developers

- `lib/service-commissions-postgres.js`:
  - `svTicketsBetween` and `svReleasedTicketsBetween` also read `customer_name` and `invoice_total`; `attachServiceUnits` adds `model` / `serial` from `epass_service_catalogue` and tolerates the table being absent.
  - `ticketImpactRow(t, { quarterQuota, quarterOte })` builds a row.
  - Each week row carries `ticketList` and `impactTerms`.
- `my-service-commissions.html`: `ticketsHtml(w)`, the `.wk-open` buttons, `?week=` in the address.
- `service-commissions.html`: the `tickets` link in each week cell.
