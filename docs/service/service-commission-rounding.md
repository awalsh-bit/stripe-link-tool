# Service Commissions: attainment to two decimal places

*Changed 12/15. In a review of the pay code, Andrew was told that a tech's quarter attainment was rounded to a whole percent before the commission was worked out. Andrew: "it should round to two decimal places, not a whole percent."*

## What changed

A tech's commission for a quarter is:

> OTE × (weeks in the quarter ÷ 52) × attainment, less the base for the quarter, never below $0

Attainment is dollars attained in the completed weeks over the quota for those weeks.

- **Before:** attainment was rounded to a whole percent first. 66.78% became 67%.
- **Now:** attainment is rounded to two decimal places of a percent. 66.78% stays 66.78%.

One point of attainment is worth 1% of the quarter's OTE: $245 at a $24,500 quarter OTE. The old rounding could move a quarter's check by up to half a point either way, about $122 on that OTE. Rounding up and rounding down were equally likely, so some checks go up a little and some go down.

## Where it shows

- **My Service Commission:** the dial reads to two decimal places (66.78%), and the trending commission is worked out from that number.
- **Repair Service Commissions:** each tech's attainment in the grid reads to two decimal places.
- The line "Commission starts above …% attainment" now shows a base that is not a whole percent as it is (62.5%, not 63%).
- Weekly percentages in the week table, and the department tiles, still show whole percents. They are for reading and no pay is worked out from them.

The dollar figures on both pages are shown in whole dollars; the commission itself is kept to the cent.

## What did not change

Dollars attained, quotas, which tickets count, held and lost tickets, the base, pay at 100% of quota, and the per-ticket rows in a week's ticket list.

## Checked

On a real Postgres database built from the real table definitions, with made-up tickets and plans, the old code against the new:

- The only figures that differ anywhere in two quarters' boards are attainment percent, the commission worked out from it, and the profitability estimate that uses that commission.
- By hand: a made-up tech at $1,259.34 of $1,885.68 is 66.7844%. Old: 67%, $1,715.00. New: 66.78%, $1,661.10.
- In a browser, four colour schemes, desktop and phone: the dial and the manager's grid read 66.78%, the longer number fits in the dial, and the week ticket list still opens.

**Not tested:** the live database and the whole server running.

## For developers

`lib/service-commissions-postgres.js`, `buildServiceCommissionBoardFresh`: `pct = r2x(toDate / quotaToDate, 4)` (was `r2`, two decimals of the ratio, which is a whole percent); `breakEven` likewise. `my-service-commissions.html` and `service-commissions.html`: `pct2()` prints the quarter attainment.
