# Route Board

The dispatcher's board: each crew's route for each day, moved around by dragging. Built 12/2 as the step after the capacity calendar, laid out the way Will's Install Dispatch board is. It runs on the live ePASS pull and on Capacity's crews, trucks, skillsets and minutes (`docs/dispatch/capacity-engine.md`), and what is done on it is shared by everyone, not kept in one browser.

It does not write to ePASS. It does not text or email anyone.

## What comes from ePASS, and what lives here

Andrew, 12/2: "The only ePASS thing we need for the bridge to all Agility/NetSuite is for the ticket to be matched to the correct date, status D4 and D2R ... All aspects of routing like the stop order, timing, delivery confirmations, etc live in Agility."

| | Where it lives |
| --- | --- |
| A ticket's **date** | ePASS. ePASS's date always wins. |
| A ticket's **status** (D4, D2R) | ePASS |
| Which **crew** a ticket is on | Agility. Never keyed into ePASS. |
| The crew's **truck** and **people** for the day | Agility (Capacity's day changes) |
| **Stop order** and **timing** | Agility. ePASS holds no stop order, and none is read from it. |

A crew does not carry an ePASS route. The route code ePASS has on a ticket is not read.

## Where

**Install Route Board** in the menu (Delivery): `route-board.html`. It was called Route Board until 12/3; the rest of this page still says Route Board for short. It is one of the pages of **Install Dispatch**, with a switcher to the Capacity Engine at the top: `docs/dispatch/install-dispatch.md`.

| Who | What they can do |
| --- | --- |
| Dispatch (granted **Dispatch Work** or **Delivery Dispatch**) and executives | Everything, with no grant of their own |
| Anyone granted **Route Board** | Look. Nothing can be dragged and nothing can be changed. |

## What is on it

**Rows are crews**, the named crews set up under Capacity, Crews. **Columns are days**, a week at a time. A crew on a day is a lane: its people for that day, its truck for that day, and its route, which is its stops in order.

**A ticket comes onto the board when ePASS has it dated and as D4 or D2R.** That is what the DispatchTrack export carries today. It arrives on its ePASS date in the top row, **No crew yet**, and Dispatch drags it onto a crew.

- A dated ticket in any other status (D1, D2, D3 and so on) is not on the board and holds no time: Capacity does not count it either. Each day says how many there are ("1 not D4/D2R"), and the day view lists them with their status, so a date nobody is holding can be seen.
- A ticket with no date is not on the board. Find it by number or name in the box at the top and drag it on (see "A plan" below).
- Customer pickups and quotes (job status starting CPU or QUOTE) are never truck work and are not even listed. Invoice types other than R and S are left out, the same as in Capacity.
- Tickets at one address on one day in one lane are one stop.
- In the week, a crew's day with more than nine stops shows the first eight and "+ N more". The day view always shows them all.

The status names shown are ePASS's own (its Job Status table): D4 is "Models reserved, date confirmed", D2R is "Routed before product arrival".

## D4 and D2R

**D4** says every unit on the ticket has a serial number reserved. The board checks it: for each product line it takes the most of ePASS's own reserved count on the line, the serial numbers on the invoice, and the units in stock promised to the invoice. A D4 stop with a unit short is marked "D4 · 1 not reserved" and flagged on its lane.

**D2R** is a ticket routed before its product arrived. It is **yellow everywhere it shows**, on the Route Board and in Capacity, until ePASS has it as D4, and it always says so in words as well.

- **Waiting on product** (a button on the Route Board; a list under the calendar in Capacity, for Sales) lists every dated D2R ticket, soonest first: its day, how far off that is, the salesperson, its crew, what is not reserved yet, and the purchase order tied to it with its ETA.
- Each one is marked: *due before the day*; *product due late* (the ETA is on or after the delivery day); *no date for the product* (nothing on order for it, or no ETA); or *all reserved: make it D4*.
- On a lane, a late ETA is flagged as a problem, and so is a D2R stop due on a truck today or tomorrow with a unit still to come.
- Capacity's calendar marks each day that has one.

A purchase order is tied to a ticket when ePASS has the ticket as its back-order invoice, or when the PO's number is on the ticket's line.

A routed stop ePASS has as **D7** (job complete) shows as complete. One it has as **D8** (cancelled) is flagged.

## Who has been to the house

A stop names the installers and service techs who have been to that house in the last year. It shows on a stop with no crew yet (which is where it helps decide who to send) and in any opened stop.

- **Service techs** come from ePASS's finished service tickets at the same street line and ZIP. The last year of those tickets is held in the server's memory and read again every half hour, so a ticket finished today shows on a stop within about half an hour of reaching Agility.
- **Installers** come from the board's own record: each day's routes as they stood (crew, the people on it that day, truck, tickets) are written down on the day, by themselves. That record starts the day the board is first used, because nothing before it says which people went to which house.
- A house is matched on its street line and ZIP, without the unit.

## Dragging

Everything that moves is dragged. While something is being dragged, every place it can go is outlined.

| Drag | Onto | What happens |
| --- | --- | --- |
| A stop | A crew on its own date | It is routed. Nothing to key into ePASS. |
| A stop | A crew or No crew yet on another day | A plan (below). Its date is to be keyed into ePASS. |
| A stop | A place in its own lane, or the upper or lower half of another stop | The stop order changes. |
| A whole route (the handle beside "2 stops", or "whole route" under a lane) | Another crew's day | With nothing there, the stops move. With stops there, it asks: trade the two routes, or add these stops to it. |
| A truck | Another crew, same day | That crew has it for the day. If that crew had a truck, the two trade. |
| A truck | Free this day (in the day view) | No crew has it that day. |
| A person | Another crew, same day | They are on that crew for the day and off their own. |
| A person | Free this day | They are on no crew that day. |
| "all" beside a crew's people | Another crew, same day | The two crews trade people for the day. Routes and trucks stay where they are. |

A truck or a person can only go to another crew on the same day. A stop or a route cannot go to a day that has passed, a day the store is closed, or past Capacity's horizon.

After a move a message says what happened, when that truck is now back, and offers **Undo**. Undo is for the person who made the move, once, for stop, route and order moves.

Without a mouse: Enter or a click on a truck or a person opens a short list of where it can go. A stop opened in the day view has a **Move to** form. On a phone that is how things are moved; dragging is for a desk.

## A plan, and ePASS's date

Putting a stop on a crew is not a plan and has nothing to key in. Moving it to **another day** is: the stop shows on that day as **planned** (or **not in ePASS** when ePASS has no date for it at all) until someone keys the date.

- **Changes for ePASS** lists what is left to key: a ticket's date, and the status of a ticket Dispatch has routed that ePASS does not have as D4 or D2R. Never a crew or a route. "Copy the list" puts it on the clipboard.
- When a pull shows the planned date, the plan is done. The stop stays on the crew Dispatch gave it.
- **Put back** drops a planned date: the stop goes back to its ePASS date, on the crew it had there.
- A plan whose day passes without being keyed is dropped.
- Capacity counts a planned D4 or D2R order on its planned day, straight away. A hold Sales had on that order is let go when Dispatch plans it, and it cannot be held again while the plan stands.
- An order Dispatch brings onto the board in another status (a D2 with no date, say) is on the lane and in its clock, flagged, but **holds no time in Capacity** until ePASS has it as D4 or D2R. A hold Sales has on it stays.

**ePASS's date always wins.** When a ticket's date changes in ePASS to anything other than what Dispatch planned, whoever changed it:

- the ticket goes to that date, with **no crew**;
- it is marked **re-dated in ePASS** and says where it was, and the top of the page says a stop needs routing again;
- the mark goes when Dispatch routes it.

A ticket whose date is taken off in ePASS leaves the board. An order that closes takes its place with it.

Moving a truck or a person for a day is the same day change Capacity has ("Change for this day"), and it shows in both places.

## What a lane tells you

- **Back about 3:40 PM.** The route's clock: leave at the crew's start; each stop costs 35 minutes plus the drive from the stop before (straight line times 1.3, at 40 mph), then its time on site; then the drive home. Those are Capacity's settings, and time on site is Capacity's (NetSuite's minutes on each line). A stop whose order has no coordinates takes an allowance from the store by its ZIP instead, and is marked "no map point".
- **Stop order.** As dragged, when Dispatch has dragged it. Otherwise: morning windows first, afternoon windows last, and inside each the nearest stop next. "Automatic order" under a lane drops a dragged order.
- **Flags**, counted on the week and spelled out on the day:
  - back after the crew's day ends;
  - the crew does not hold a skillset a stop needs (also marked on the stop);
  - a load and no truck, a truck that cannot go out, or more Points than the truck holds (once trucks are set up in Capacity);
  - fewer people in than the crew needs, and who is out (time off is never named by kind);
  - stops on a crew that does not run that day;
  - a D4 without every serial reserved; product due after the delivery day; a routed stop ePASS has cancelled, or has in a status other than D4 or D2R.
- Each day's heading carries Capacity's state for the day (Open, Tight, Full, Over).

The times are a model. They are not a promise of an arrival time and nothing here calls a map.

## How long it takes to load

Andrew, 12/3: "the route board load time is very long, is there any way to speed it up?"

Beside "Booked work as of" the board now says **loaded in 0.4 s**. Hover over it for where the server's part went: *orders* (reading the pull), *crews* (people, schedules, time off, trucks), *routes* (working out each lane) and *who has been there*. A load of three seconds or more spells that out on the page without being asked, and the server logs it ("Route board slow").

What was slow, found by building a made-up copy of the database at the real size (about 119,000 finished service tickets, about 600 open sales orders) and counting what each load read:

| | Before | Now |
| --- | --- | --- |
| **Who has been to the house.** Asked for every house not looked up in the last ten minutes. | Read the whole service catalogue, every ticket back to 2006 (171 MB on the test copy), each time. No index could answer the way it asked. | The last year is read once by the finished-date index (23 MB on the test copy) and held in memory. Re-read every half hour: after an ePASS pull when it is due, otherwise behind whoever is looking. Another week's board asks the database nothing. |
| **Putting a ticket on a crew.** | The first drag of any ticket re-read the whole pull: every order, line, misc charge, serial and purchase-order line. | The pull is read once per pull. It is read again only for an order ePASS has no date for, or one that is not D4 or D2R, the first time it is brought on. |
| **The item list** (minutes and Points for every NetSuite item). | Re-read every ten minutes by whoever happened to load next. | Re-read behind them: they get the list as it is on file. |

Both versions were run side by side on the same data and give the same board, stop for stop and name for name.

The test copy runs on a fast machine with everything in memory, so its own times are small either way (a drag went from about 270 ms to about 115 ms; another week from 216 ms to 72 ms). What matters on the live server is the megabytes: reading 171 MB from a small database's disk is seconds, and that is gone. **The live server's times were not measured**: nothing here can see them. The "loaded in" note is how to see them; if it is still slow after this, the note says which part.

## What it does not do yet

- No delivery confirmations. That is where this is going (Andrew 12/2); a routed stop ePASS has as job complete shows as complete, and that is all so far.
- No map, no printed route sheets, no crew phone view, no automatic routing and no swap suggestions. Will's board has these; they were left for later rounds.
- It does not write the date or the status to ePASS. Someone keys the changes.
- A stop's morning or afternoon window is still read from ePASS's dispatch time, when it says AM or PM. Nothing here sets one yet.
- A plan is for a whole ticket. Part of an order cannot be planned separately.
- The store's coordinates default to the dock's. Enter them in Capacity, Settings, if they should be something else.
- It was built and tested on made-up orders. How ePASS fills the reserved count on a line, the serials on an invoice and the back-order invoice on a purchase order was read from its table layouts, not seen on real tickets. If a D4 that is fully reserved shows as short, or a D2R shows no purchase order when it has one, that reading is what to correct.

## Code

- `lib/route-board.js`: pure functions. `placement` and `onBoard` (where a ticket sits, and whether it is on the board), `reconcile` (what a pull does to what Dispatch placed: ePASS's date wins), `changeFor` (what is left to key), `productState` (what is reserved, what is to come), `buildLaneStops`, `orderStops`, `routeClock`, `laneDay` (a lane's stops, times and flags), `BOARD_STATUSES`, `JOB_STATUS_NAMES`.
- `lib/route-board-postgres.js`: the last year of service history by house, held in memory (`readServiceYear`, `warmVisitors`); tables `rb_plans` (one row per ticket Dispatch has placed: day and crew, the ePASS date at the time, and where it was if ePASS re-dated it), `rb_seqs` (a lane-day's dragged stop order), `rb_undo` (what a change replaced, kept two days), `rb_visits` (who was routed to which house on which day); `applyBoardChange`, `undoBoardChange`, `reconcilePlans`, `recordVisits`, `visitorsAt`.
- `lib/capacity-postgres.js`: `readProductState` (serials on the invoice, units in stock promised to it, purchase-order lines tied to it), `searchOpenOrders`, `releaseHoldsForTickets`, `tidyCrewDays`. The pull's `QtyReserved` and `POCode` are read with each line.
- `server.js`: `/api/route-board` and `/api/route-board/search`, `/stop`, `/route`, `/order`, `/plan`, `/truck`, `/person`, `/crew`, `/undo`. Placements are applied and reconciled in `capacityContext()`, which is how Capacity counts them. `capacityWaiting()` is the D2R watch list, on the board and on `/api/capacity`. Today's routes are written to `rb_visits` whenever the board is worked out with today in view and after each ePASS pull.
- Audit actions: `route_stop_moved`, `route_moved`, `route_order_set`, `route_plan_cleared` (by hand or by the ePASS feed, with the reason), `route_redated_in_epass`, `route_change_undone`, and `capacity_crew_day_set` for a truck or a person moved for a day.
