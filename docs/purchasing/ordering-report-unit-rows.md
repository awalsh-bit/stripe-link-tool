# Ordering Report: one row per unit

*Added 12/18. Andrew, with a screenshot of S00065423, where a wall oven line read "qty 3" in small print in the middle of the row: "quantity kills me - can you please break multiples into individual lines?"*

## What changed

A line for more than one unit is now one row per unit. A line of 3 is three rows, each a quantity of 1.

- **Each row has its own three buttons.** The cart marks that one unit ordered and takes that row off the report. Order-later marks that one row.
- **Where "qty 3" was, each row reads "1 of 3", "2 of 3", "3 of 3"**, so three identical rows are plainly one line and not a mistake.
- **Sell, cost and margin on a row were already per unit**, so they read as they did.
- **A return of two is two return rows.**
- **A line of 1 is the row it always was.**

Nothing else on the page moves: the tiles, each supplier's totals and each order's header (items, units, sell, cost, margin) are worked out as before and read the same. An order's header still counts a line of 3 as one item and three units.

Three counts now count rows, because rows are what is on the screen: the **Return lines** tile, **Show handled (n)** and **Hide 0%-paid COD (n)**.

## Sending a line back is still the whole line

The red button on any of a line's rows opens the same box, which now says "sends back all 3". The salesperson gets one flag and one email for the line, never one per unit. Every row of the line that is not already ordered reads *sent back*, a row set aside for later included.

- Taking the send-back off (the box's own button) is for the whole line too.
- Marking one unit ordered, or order-later, on a sent-back line takes the line back first, as a click on the cart always has. The salesperson's flag is retired, that unit is marked, and the line's other rows are ordinary rows again.

## A unit already in the building

A line from the ePASS feed knows how many of its units are already on hand for that order (a serial "ordered for" the ticket). Before, such a line still read "qty 2" and only the export took the unit off. Now that unit has its own row, tagged **On hand for this order**, and the export leaves it out. It keeps its buttons, so it can be cleared off the report.

A line whose units are all in the building, or that is on a PO, is not on the report at all, as before.

## Lines marked before 12/18

A line marked ordered or order-later before this change was marked as a whole. Every one of its rows shows that mark. Putting one row back leaves the others as they were, with the name and time of whoever marked them.

## The export, the gear and the CSV

- **Export** gives the same file as before: the rows of one line add up to its quantity (`ordering-report-order-export.md`). With one of three units marked ordered, it asks for two.
- **The gear** on a row opens the same inventory position, and still shows the line's own quantity.
- **Download CSV** is unchanged: one row a line, with its quantity.

## How big this is

On the 11/18 ePASS export (Andrew's computer, counts only), 133 of 8,232 sales model lines written in 2026 were for more than one unit: 121 of 2, the rest of 3 to 8. So a few rows more on the report, and no line that turns into dozens.

## Choices Andrew may want different

- **"1 of 3" on each row.** It can come off, leaving identical rows.
- **Each unit is marked on its own**, so a line of 3 is three clicks of the cart. There is no "all three" button.
- **The unit already in the building is shown and tagged**, not hidden.
- **Sending back is the whole line**, and ordering one unit of a sent-back line takes the line back.
- **Return lines, Show handled and Hide 0%-paid COD count rows.**

## Tested

Made-up orders on a local Postgres with the real table definitions, through the real feed reader:

- **The marks** (24 checks): one unit ordered, order-later and put back; a fourth unit of a line of three refused; sending back from a unit's row marks the line once; an ordered unit keeps its mark beside a sent-back line; a line marked as a whole before 12/18 keeps its other units as they were, by whom and when; marking a whole line answers exactly as the old code did; the marks kept through the next ePASS update and dropped when a line leaves or its quantity changes; a sent-back line whose delivery date moves still turns back on its own.
- **Nothing else moved:** with no unit marked, the board the server builds is byte for byte what the old code builds.
- **In a browser** (98 checks), the old page beside the new on the same report: tiles, supplier totals and order headers the same; 9 lines become 19 rows; the export file for every order byte for byte the same; one unit ordered, shown again, put back; order-later on one row; a send-back sending one flag and one email; ordering one unit of a sent-back line retiring the flag; lines marked before today; all four colour schemes at desktop, half-screen and phone width; a user without the page refused.

The marking route was run as it is written in `server.js`, on a stand-in server, with stand-ins that recorded the flag and the email and sent nothing.

## Not tested

- The full server, and live data.
- A report from an uploaded OE-04 file. Its lines take the same path, without the "on hand for this order" part, which only the feed knows.

## Left alone

- A page left open from before the push keeps working. It marks a line as a whole, and it does not show marks made unit by unit until it is reloaded.
- The rows of the Ordering Report are still hard to read in the dark scheme. That was so before this change.

## For developers

- `written-models.html`: `unitLines(l)` and `splitUnits(board)` turn the board's lines into unit rows as it is loaded (`load()`), so everything after that works on rows of 1. A row's `id` is `<line id>~<unit>`; `lineId`, `lineQty`, `unit`, `of`, `onHandForOrder` and `lineHandled` ride along. `markLine` sends the unit's id for ordered and order-later, and the line's id for a send-back or to take one off.
- `lib/written-models.js`: `splitUnitId`, `unitId`, `lineUnits`. `setWrittenLineHandled` takes a unit id; a line marked as a whole is first given to each of its units when one of them changes; a send-back on a unit id marks the line and clears its units' order-later marks. `saveWrittenModelsSnapshot` keeps a unit's mark while its line is on the report with that many units. `buildWrittenModelsBoard` adds `unitMarks` to a line that has any.
- `server.js` is unchanged. The marks are still one JSON value, `handled_lines`, in `written_models_settings`.
