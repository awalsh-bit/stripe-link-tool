# Commissions: a paid invoice held as Unpaid (A/R history)

*Fixed 12/14, corrected 12/15. Andrew, 12/14: "why is S00061523 showing unpaid in sales commissions?" ePASS showed it paid: $85,418.32 in payments, $0.00 balance.*

*12/15, Andrew: "make sure no corners were cut and the code is right. this is people's pay." The review found the 12/14 fix would have stopped working a few weeks after each invoice finished, and that the 12/14 explanation of the cause was wrong. Both are corrected here.*

## What was wrong

Agility decides whether an invoice is paid from up to three sources, in this order:

1. what is still open in A/R (ePASS's ARCurrent, sent whole);
2. A/R history (ePASS's ARHistory);
3. the ticket's own balance from the finished-orders feed (ePASS's total less the payments on the ticket).

**The feed sends only the last 13 months of A/R history and of payments** (`scripts/epass-odbc-pull.ps1`, `$paySince`). S00061523 was written 10/25/2024 with a deposit. On 12/14 the 13 months reached back to 11/1/2025, so that deposit was not in the feed. A/R history showed the $85,418.32 invoice and one payment, the $44,809.32 wire of 11/06/2026. Agility read the difference, $40,609, as owed and held the commission. The ticket's own balance was $0.

The 12/14 write-up said the rest "was paid on the ticket and never went through A/R". That was a guess and it was wrong. The cause is the 13-month window. Any invoice with a deposit older than 13 months is affected, which mostly means long builder jobs.

## What it does now

A/R history can overstate what is owed, because old payments are missing from it. The ticket's own balance has no such window. Neither can show less owed than is really owed. So, when nothing is open in A/R:

1. **A/R history and a current ticket balance both on file:** the lower of the two is the balance. (12/14)
2. **A/R history shows money owed, and the ticket read $0 the last time the feed saw it:** paid. (12/15)

Rule 2 is the correction. The feed refreshes a ticket's balance only while the ticket is inside its window: finished since the 1st of last month. After that the balance on file goes stale, the 12/14 rule had nothing to compare with, and the invoice went back to "held". S00061523 finished 11/24, so it would have flipped back to Unpaid in the first days of January. A ticket that read $0 at its last reading stays paid: a paid ticket does not become unpaid, and a payment charged back to the customer's account would be open in A/R, which is tested first.

Nothing else changes:

- Open in A/R still decides, and is tested first.
- A write-off still never pays.
- A ticket that last read with money owed proves nothing either way and is treated as before.
- An A/R-type invoice (paid on account, not on the ticket) is judged by A/R alone, as before.

The same check is used for service tickets in Service Commissions and for "collected" on the Service Dashboard.

## Post a month before it is paid

This is how the page already worked, but the fix makes it matter. A month's paid check keeps following ePASS until that month's statements are **posted to rep review**; then it is frozen.

- **A posted month:** a line that was held stays held there and is paid in the first later month that shows it paid. Nothing is lost.
- **A past month that was paid but never posted:** when a held invoice later reads as paid (the customer paid, or this fix), the line moves back into that old month as if it had been paid then. It never shows as "released", so the rep is never paid for it.

So every month should be posted before its commissions are paid. This fix will turn some held invoices to paid. In posted months they release into the current month. In unposted past months they would slide back.

## An assumption worth confirming

A ticket that the feed has stopped refreshing, with no A/R history and nothing open in A/R, counts as paid, even if its last reading showed money owed. That rule is older than this fix. It is right only if ePASS always carries a finished ticket's unpaid balance in A/R. Andrew or the office can confirm that from ePASS.

## Checked

12/15, on a real Postgres database built from the real table definitions, with made-up invoices. The same 13 cases were run through three versions of the code: before 12/14, the 12/14 fix, and now.

| Case | Before 12/14 | 12/14 | Now |
|---|---|---|---|
| Old deposit plus a wire, ticket read $0 today (S00061523's shape) | held $40,609 | paid | paid |
| The same, six weeks later, out of the feed's window | held $40,609 | **held $40,609** | paid |
| Last read $900 owed, history $900 owed | held | held | held |
| Last read $0, but $500 open in A/R | held $500 | held $500 | held $500 |
| Last read $0, balance written off | lost | lost | lost |
| Last read $0, no A/R history | paid | paid | paid |
| 3-cent residual settled through A/R | paid | paid | paid |
| Read $250 owed today, never in A/R | held | held | held |
| A/R-type invoice, history shows $700 owed | held | held | held |
| No ticket balance on file, history settled | paid | paid | paid |
| No ticket balance on file, history $300 owed | held | held | held |
| Read $400 owed today, history $1,000 owed | held $1,000 | held $400 | held $400 |
| Last read $900 owed, no A/R history, nothing open | paid | paid | paid |

**Not tested:** the live database. How many invoices this releases is not known.

`/api/epass/paid-status/<invoice>` (executives) shows every input and the verdict. `via` reads `feed (ar history higher)` for rule 1 and `feed, last read (ar history higher)` for rule 2.

## For developers

`lib/service-commissions-postgres.js` `invoicePaidStatus`:

- `fromFeed` holds ticket balances refreshed in the last 36 hours; `lastFeed` holds the older ones.
- With an invoice in `settled` (A/R history) and not in `balance` (open A/R): in `fromFeed` too, `bal = min(history, feed)`; otherwise, if `settled > 0` and `lastFeed < 0.05`, `bal = 0`.
