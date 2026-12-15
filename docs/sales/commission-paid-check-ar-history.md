# Commissions: a paid invoice held as Unpaid (A/R history)

*Fixed 12/14. Andrew: "why is S00061523 showing unpaid in sales commissions?" ePASS showed it paid: $85,418.32 in payments, $0.00 balance.*

## What was wrong

Agility decides whether an invoice is paid from up to three sources, in this order:

1. what is still open in A/R;
2. A/R history;
3. the ticket's own balance from the finished-orders feed.

S00061523 had nothing open in A/R. Its A/R history held the $85,418.32 invoice and only one payment against it, the $44,809.32 wire of 11/06. The other $40,609 was paid on the ticket itself and never went through A/R. The ticket's own balance in the feed was $0, but A/R history came first, so Agility read $40,609 owed and held the commission.

## What it does now

A/R history and the ticket's own balance each miss payments that the other one sees. Neither one shows less owed than is really owed. When both have the invoice and nothing is open in A/R, the lower of the two is the balance.

Nothing else changes:

- Open in A/R still decides.
- A/R history alone still decides when the ticket's balance is missing or stale.
- A write-off still never pays.

The same check is used for service tickets in Service Commissions, so they follow the same rule.

## Checked

Made-up invoices on a stand-in database, old code against new:

| Case | Old | New |
|---|---|---|
| Paid on the ticket plus one wire through A/R (S00061523's shape) | held, $40,609 | paid |
| 3-cent write-off through A/R | paid | paid |
| $500 open in A/R | held | held |
| A/R history settled, ticket balance stale | paid | paid |
| Ticket owes $1,000, no A/R history | held | held |
| Both owe $1,000 | held | held |
| A/R history owes $400, ticket $1,000 | held, $400 | held, $400 |

**Not tested:** the live database. Other invoices with the same shape will release too; how many there are isn't known.

## A month already posted

A month whose statements were posted to rep review keeps the paid check it had when it was posted. If November was posted, S00061523's lines release into December's statement. An executive's **refresh from ePASS** on November re-reads it now.

`/api/epass/paid-status/<invoice>` (executives) shows every input and the verdict; `via` reads `feed (ar history higher)` when this rule decided.

## For developers

`lib/service-commissions-postgres.js` `invoicePaidStatus`: with an invoice in both `settled` (A/R history) and `fromFeed` (a fresh ticket balance), and not in `balance` (open A/R), `bal = min(history, feed)`.
