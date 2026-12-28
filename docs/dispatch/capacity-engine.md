# Capacity engine

For each date, how much more delivery and install work can be taken: in crew time and in truck space, overall and for each skillset. Built 12/2 as the first piece of scheduling. It does not plan routes, does not call a map, and does not write to ePASS.

Three things decide whether work fits a day: **time** (the crew's day), **skillset** (what the crew can do) and **vehicle** (what its truck can carry). The truck layer and NetSuite's minutes were added 12/2, after the first version.

Two words that used to be one:

- **Points** now only ever means the size of a box. One point is 1% of a 53-foot trailer, taken as 3,800 cubic feet, so a point is 38 cubic feet and a full trailer is 100.
- **Units** is ePASS's own figure on a misc charge (its column is called Points in ePASS). It feeds the calibration curve and nothing else.

The flow it is built for: someone finds room in Agility, puts that date on the order in ePASS, and the next 15-minute pull counts the order. A hold keeps the room in between.

## Where

- **Capacity Engine** in the menu (Delivery): `capacity.html`. It was called Capacity until 12/3; the rest of this page still says Capacity for short.
- It is one of the pages of **Install Dispatch**, with a switcher to the Install Route Board at the top: `docs/dispatch/install-dispatch.md`.
- **Skillsets** are named on Services, Connectors & Accessories, on its own tab. See `docs/shop/services-map.md`.
- **Route Board** in the menu is the dispatcher's board built on this engine: crews by days, stops dragged between them. See `docs/dispatch/route-board.md`.

| Who | What they can do |
| --- | --- |
| Anyone granted **Capacity** | The calendar, any day's detail, Find a date, place a hold, release their own hold |
| Dispatch (granted **Dispatch Work** or **Delivery Dispatch**) and executives | All of that with no grant of their own, plus Crews, Trucks, People, Settings, adjustments, changing a crew or its truck for a day, releasing anyone's hold, and placing a hold on a day it does not fit |

Capacity is in the Sales and Delivery page groups in User Admin. It has to be granted to each consultant who will use it.

## What a day is made of

**Crew time (supply).** A crew is named people. Its day is the hours they *all* work, inside the route window (8:30 to 5:00), less a 30-minute break on days over five hours and a 15-minute buffer. This is route time, not person-hours: three people on a 90-minute job use 90 minutes.

- Each person's hours come from **Work Schedules**, less approved **Time Off**. Nothing about hours is kept on the Capacity page. Pending requests do not count. The page says "time off" and never the kind of leave.
- Someone with no schedule on file is assumed to work the route window Monday to Friday, and the People tab says so.
- A crew with fewer people in than it needs (two, unless the crew says otherwise) is **not counted** that day and is flagged. Dispatch fixes it for the day by adding someone.
- A person is counted in one crew a day. If Dispatch moves someone onto another crew for a date, that crew takes them and their usual crew goes without.
- Someone Dispatch names on a crew for one date counts even if their schedule has that day off (a Saturday catch-up). Approved time off still takes them out.
- On a closed day (company holidays and the days on the shop's Closed days list) no crew is counted.

**Booked work (demand).** Every open order in the last ePASS pull that has a schedule date, is invoice type R or S, and that ePASS has as **D4** (models reserved, date confirmed) or **D2R** (routed before product arrival). Those two are the only tickets that hold time on a route and a truck (Andrew 12/2: "the only tickets that we are telling clients are holding time on routes/trucks are D2R and D4. Everything else should be left out of the capacity engine"). An order dated in any other status, D1, D2, D3, a pickup, a quote, a cancelled or a finished job, holds nothing. This is a rule in the code (`HOLDING_STATUSES` in `lib/capacity-engine.js`), not a setting. Orders at the same address on the same date are one stop. A stop's time is:

- **On site**, from NetSuite's minutes. Every line on the ticket is joined to its NetSuite item and takes that item's **Time (in minutes)**, times the quantity, and the lines are added up. A product line is joined by its model number. A service line (an ePASS misc charge) is joined through the NetSuite service that code is tied to (see "ePASS codes and NetSuite services" below). A line NetSuite has no minutes for takes Agility's standard for that line instead (Dispatch Work's delivery level, product handling or install standard), and the stop says how many of its lines did. A stop where NetSuite had minutes for none of its lines is timed by the standards outright and says so.
- **Getting there**: 35 minutes fixed, plus the one-way drive from the store at 40 mph. Road miles are 1.3 times the straight line. The miles come from the stop's coordinates if the store's coordinates are entered in Settings, otherwise from that ZIP's miles on the delivery-area list, otherwise 16. The list's miles are taken as straight-line miles unless Settings says they are already road miles.

The route day and the trip numbers are the ten-week calibration of 9/1 to 11/11 and every one is a setting.

Time on site has three other choices in Settings, for comparison or as a fallback: the **calibration curve** (ePASS units: 1 to 6 units is 40 minutes plus 10 a unit, 7 or more is 105 plus 8 a unit), **Agility's standard minutes**, or the **larger** of the three. Settings can also add a fixed number of minutes to every NetSuite-timed stop, for the walk-through and paperwork; it starts at none. Settings saved before this change, when the curve was the starting choice, are read as NetSuite's minutes; the curve has to be chosen by name.

**Truck space (supply).** A truck is a vehicle in Fleet Management. Its size is its **Capacity points** there, and that one number can be set from either screen. A truck is its own thing, paired with a crew:

- The standing pairing is set from the truck's side (Capacity, Trucks) or from the crew's side (Capacity, Crews). A truck has one crew and a crew has one truck; giving a truck to a crew takes it from whoever had it.
- For one date, the pairing can be changed in that day: "Trucks this day" from the truck's side, or "Change for this day" on a crew. A truck goes out with one crew a day. A crew whose truck went to another crew for the day goes without unless it is given another.
- A truck Fleet has marked **out of service** is not counted on any day. One marked **in the shop** is not counted today and is counted from tomorrow, with a note on the crew to give it another truck if it will not be back.
- A truck with no size, or one that is no longer active in Fleet, carries nothing and the day says so. An estimated size (12/3, `docs/dispatch/truck-sizes.md`) counts like any other. More people on a crew than its truck has seats is flagged.
- A truck's space for the day is its size times "loads a truck takes in a day" (a setting, 1 to start).

**Truck space (demand).** Every product on a stop takes its Points times its quantity. Where an item's Points come from, best first:

1. The **Points** on its NetSuite item record. NetSuite does not have that field yet, so Points come in by file or by paste (see *Getting NetSuite's minutes and Points in*). 0 on the record means the item takes no room.
2. Its **width, height and depth**, when all three are on the record: cubic feet, plus 20% for the box, divided by 38. Today only a handful of items have all three, so this rarely applies.
3. A **table by ePASS product type** in Settings (RE 1.5, REBI 1.8, RA 0.7, DW 0.4 and so on; the longest code that starts the product's type wins). These are rough carton sizes entered as a starting point and are meant to be corrected.
4. None. The item takes no room and the day warns that it has no size.

The day and each stop say how much of the load is estimated (anything not from the item record).

Truck space is **only checked once a crew has a truck with a size**. Until then the page says so and works on time alone. From then on:

- Work that has something to carry can only go to a crew with a usable truck. Work with nothing to carry (0 points) needs no truck.
- Time and space are each solved the way time always was (see the next section), and a day's state is the worse of the two.

**Plans from the Route Board.** When Dispatch drags an order to another day on the Route Board, that is a plan, kept until the date is keyed into ePASS. Capacity counts a planned D4 or D2R order on its planned day straight away, dated in ePASS or not, and stops counting it where ePASS still has it. A planned order in any other status holds nothing until ePASS has it as D4 or D2R. Which crew an order is on does not change what Capacity counts.

**Waiting on product.** A dated order ePASS has as D2R (routed before its product arrived) is yellow in the day view, the calendar marks each day that has one, and "Waiting on product" under the calendar lists them soonest first with what is not reserved yet and the purchase order's ETA. It is the same list Dispatch has on the Route Board. The Route Board carries the same two statuses Capacity counts, D4 and D2R; a dated order in another status is on neither, and the Route Board's day view lists those so a date nobody is holding can be seen.

**Holds and adjustments** are described below. They take or add room the same way booked work does.

## Skillsets, and why a crew is not counted twice

Skillsets are separate qualifications, not levels. Each service calls for one. A person can hold several. A crew holds whatever its people in that day hold between them. A stop needs a crew that holds every skillset its services call for.

A crew that holds both Gas and Built-in is still one crew with one day. So the room for each skillset is not a separate bucket. Each day is solved as one problem: booked minutes are poured into the crews able to take them, and "room for Gas" is how much more Gas work would still fit after that, with other work free to move to other crews. Two consequences worth knowing:

- The rooms by skillset do not add up to the day's total. They overlap.
- It treats minutes as divisible, so it is a ceiling on what fits. It is not a route and it does not promise an arrival time.

Work whose services have no skillset can go to any crew. The page lists service codes on scheduled orders that have none yet.

## The calendar

Four weeks at a time, from this week to 45 days out. Each day shows a state and the time left:

| State | Means |
| --- | --- |
| Open | Room left |
| Tight | Under 1 h 30 min, or under 5 points of truck space, left |
| Full | Nothing left |
| Over | More is booked than the crews can take, in time or in truck space. The tile says which and by how much. |
| No truck | There is a crew, and none of the crews able to do this work has a truck |
| No crew | No crew is counted that day |
| Closed | The store is closed |

Once trucks are set up each tile also has a truck line ("Trucks: 37.3 of 40 pts left"), and the state is the worse of time and truck space.

"Show room for" switches the whole calendar to one skillset. Click a day for its crews and their trucks, room by skillset in time and in space, each booked stop with how its time and its load were worked out, its holds, and (Dispatch) the trucks for that day and its adjustments.

Today is shown as a whole day. It does not shrink as the day goes on.

## Find a date

Enter an ePASS order number, or describe work that is not in ePASS yet (minutes on site, Points if it has a load, ZIP, skillsets). It shows the crew time and the truck space the job takes, line by line for an order, and every day through the horizon it fits on, with the time and the truck space it would leave.

A job fits a day when there is room for its minutes among the crews holding every skillset it needs, room for its Points in those crews' trucks, **and** one of those crews has both a day long enough and a truck big enough for it on its own. Two crews with four hours each do not make room for a seven-hour job, and a crew with the hours and a small truck plus a crew with the big truck and a short day do not make room either. A day it does not fit says which of those is short.

An order that already holds time in ePASS (dated, D4 or D2R) says so; it is counted there already. An order that is dated in another status says that too, and that it holds no time until ePASS has it as D4 or D2R: its date is then just another day to fit it into.

## Holds

A hold reserves minutes, and Points when the job has a load, on a date, for given skillsets, until the order holds time in ePASS: dated, and D4 or D2R.

- It **ends at midnight** (Central) the day it is placed.
- With an ePASS order number on it, it **lets go by itself** as soon as a pull shows that order dated as D4 or D2R. The order then takes the room, so nothing is counted twice. A date alone does not release it: an order dated as D2 holds nothing, so the hold is still what keeps the room, until midnight. The order number can be added to a hold afterwards.
- A hold with no order number cannot know its order has arrived. Release it by hand once the order shows on the day, or it will be counted beside the order until midnight.
- One hold per order. An order that already holds time (dated, D4 or D2R) cannot be held, and nor can a D4 or D2R order Dispatch has planned on the Route Board (it is counted there). A hold on such an order is let go when Dispatch plans it. An order in any other status can be held whether or not it is dated or on the board, because it holds nothing by itself.
- A hold that does not fit is refused with the reason. Dispatch can place it anyway with a reason, and it is marked.
- Two people going for the last room at the same moment are taken one at a time; the second is told it no longer fits.

## Dispatch's controls

- **People**: who can be put on a crew, the skillsets each holds, whether they drive. Added from the employee directory. **The installers were put on once, by themselves** (Andrew 12/3: "can you preload all of the installers and senior installers with this schedule? one time thing I don't need to manually execute"): see "The one-time installer preload" below.
- **Crews**: name, the weekdays it runs, who is on it, optional hours, the fewest people it can run with, its usual truck. A crew carries no ePASS route: which crew a ticket is on is set on the Route Board and lives only in Agility.
- **Trucks**: every active vehicle in Fleet Management with its year, model and plate, its size in Points, its seats, what Fleet says about it, and the crew it goes with. To size a truck, measure the cargo box in feet, multiply length by width by height and divide by 38; enter what would really be loaded if that is less than the full box. A size marked **Estimate** (12/3) was filled in from published figures for that kind of vehicle and says what was assumed; pressing Save on it, with the number as it is or with a measured one, takes the mark off. The research, the list and the rules for filling are in `docs/dispatch/truck-sizes.md`.
- **Change for this day** (in a day): other people, other hours, a note, another truck or none, or not running. "Back to the standing crew" undoes all of it.
- **Trucks this day** (in a day): which crew each truck goes out with on that date.
- **Adjustments** (in a day): add or take off minutes on the whole day, one crew or one skillset, with a reason. For a truck down, a job known to run long, help borrowed for an afternoon. Removed, not edited.
- **Settings**: every number above, how time on site is worked out, the truck numbers (cubic feet in a point, the box allowance, loads a day, the Tight line, the product-type table), which invoice types count (which job statuses hold time is fixed: D4 and D2R), a default skillset for work with no service line, and which ePASS column holds the curve's units. A value out of range is refused with a sentence.
- **An item's minutes and points** (in Settings): look up one model to see its minutes and how its size was arrived at, or paste model numbers with their Points (and minutes, if wanted) from a spreadsheet. A paste only updates models already on NetSuite's item list and names the ones it skipped.
- **What the engine is reading** (bottom of Settings): the last pull; how many items have minutes and how many have Points; how the stops ahead were timed and how many of their lines fell back to a standard; which ePASS codes on those stops are tied to a NetSuite service; how their load was sized (item record, dimensions, product type, none); where their miles came from; and the curve's units beside ePASS's own Dispatch Units, which is only a check on the units column.

Every change is in the Activity Audit: `capacity_hold_placed`, `capacity_hold_released`, `capacity_hold_ticket_set`, `capacity_adjusted`, `capacity_adjustment_removed`, `capacity_crew_saved`, `capacity_crew_removed`, `capacity_crew_day_set`, `capacity_crew_day_cleared`, `capacity_truck_paired`, `capacity_truck_size_set`, `capacity_person_saved`, `capacity_person_removed`, `capacity_item_facts_pasted`, `capacity_settings_saved`, `skillsets_changed`, and from the items upload `netsuite_items_uploaded` and `netsuite_item_facts_uploaded`.

## The one-time installer preload

The first time Capacity or the Route Board is opened after the 12/3 deploy, with nobody pressing anything:

- **Who:** everyone in the employee directory whose job title has the word "installer" in it (Appliance Installer, Senior Installer and the like), HVAC installers apart, archived people apart.
- **What:** they go on the People list as a driver with no skillsets ticked, the same as "Add to the list" does. Skillsets and crews are still set by hand.
- **The schedule:** an installer's job that has no schedule of its own is given the schedule for the job. That is the one another installer's job already has (Appliance Installer's Monday to Friday 8:00 AM to 5:00 PM, with its lunch setting), or Monday to Friday 8:00 to 5:00 with the weekend off when none has one. The People list then reads "Mon to Fri 8:00 AM to 5:00 PM, Sat to Sun off (the schedule for the job)".
- **What it leaves alone:** anyone already on the list (skillsets, driver, crew); anyone's own schedule; a job that already has a schedule.
- **Once.** Someone taken off the list afterwards stays off. Someone hired afterwards is added by hand. A job schedule changed afterwards stays changed.
- If nobody in the directory holds an installer's job yet, nothing is done or recorded, and it looks again the next time the server starts.
- The audit log gets one entry, `capacity_people_preloaded`, in nobody's name: who was added, who was already there, and which job was given the schedule.

Code: `preloadInstallers()` in `server.js` (called from `capacitySupply`), `preloadCapacityPeople()` and the `cap_once` table in `lib/capacity-postgres.js`.

## Getting NetSuite's minutes and Points in

Both are on the NetSuite item list Agility holds. **Since 12/27 that list comes from NetSuite by itself** (`docs/netsuite/items-live.md`), so nothing is uploaded for minutes:

- **Time (in minutes)** is read from every item, appliances and services alike, every few minutes. Minutes pasted in Settings or sent in a file are replaced by NetSuite's at the next read.
- **Points** are not in NetSuite yet. A file with model numbers and Points is still taken on the Ordering Report's item card, and a paste in Settings still works. Points on file stay through every read. When NetSuite gains a Points field, `lib/netsuite-items.js` is where it is read.
- On a server with no NetSuite link the items export is uploaded as before, and its Time (in minutes) column is read.
- Or paste them in Capacity, Settings.

## ePASS codes and NetSuite services

ePASS is still where tickets are written, so a ticket's service lines are ePASS misc charges. Each code is tied to the NetSuite service it stands for, on Services, Connectors & Accessories under Skillsets (`docs/shop/services-map.md`). The tie gives the line that service's minutes and, unless the code has a skillset of its own, that service's skillset.

The list starts from the 62 matches marked Sure in the draft match file of 12/2 (`data/epass-service-links.json`). Those were never confirmed line by line, so they are a starting point: anything chosen on the screen wins over the file and is kept in the database. A code tied to nothing takes Agility's standard minutes, and Settings lists the ones on scheduled work.

## What it does not do yet

- No routes, no stop order, no arrival windows, no map. Mapbox is not used.
- Appliance delivery and install only. Service calls, HVAC and cabinets are not counted (cabinet orders can be switched on in Settings by adding CAB to the invoice types, but they have no points).
- It does not check that the product is in stock or when it arrives. It answers "is there crew time and truck space", nothing else.
- It counts an open order's whole work on its schedule date. It does not know a line was already delivered. (ePASS carries a shipped quantity on each line that could be used for this later.)
- Truck space is volume only. It is not a load plan: no weight, no shape, no order of loading, and haul-away coming back takes no room. Like time, it treats a load as divisible, so it is a ceiling.
- NetSuite gives nearly every appliance the same few minutes today, so most of a stop's time comes from its service lines. A stop with products and no service line will read short until the item minutes are filled in or minutes are added to every stop in Settings.

## Code

- `lib/capacity-engine.js`: the math, pure functions with no database. `personDay`, `crewDay`, `assignTrucks`, `orderWork`, `onsiteMinutes`, `boxPoints`, `buildStops`, `computeDay`, `jobFit`, `normalizePolicy`, `DEFAULT_POLICY`. A day is two max flows over the same crews, one in minutes and one in Points.
- `lib/capacity-postgres.js`: tables `cap_people`, `cap_crews` (with `vehicle_id`), `cap_crew_days` (with `vehicle`: empty, `none` or a vehicle id), `cap_adjustments`, `cap_blockers` (holds, with `points`), `cap_settings` (all created on first use); `setCrewTruck`, `setCrewDayTruck`, `setTruckPoints`; and the reads of the ePASS pull (`readScheduledOrders`, `readOpenOrder`, `readServiceCodes`).
- `lib/skillsets.js`: tables `skillsets`, `skillset_items`, `service_code_links`; `serviceLinkResolver`, `codeSkillsetResolver`.
- `lib/written-models.js`: `netsuite_items.time_minutes` and `netsuite_items.points`; `parseNetsuiteItemsCsv` reads both columns; `mergeNetsuiteItemFacts`, `listNetsuiteItemFacts`, `getNetsuiteItemFacts`.
- `server.js`: `/api/capacity`, `/api/capacity/day`, `/api/capacity/find`, `/api/capacity/holds`, `/api/capacity/adjustments`, `/api/capacity/setup`, `/api/capacity/crews`, `/api/capacity/trucks`, `/api/capacity/people`, `/api/capacity/items`, `/api/capacity/settings`, `/api/skillsets`. Booked work is read from `epass_open_orders` and its lines once per pull and kept in memory until the next one; the item list's minutes and Points are kept in memory until the list changes.
- Reads, never writes: Work Schedules (`loadOrgContext`, `scheduleStateFor`), Time Off (`listApprovedPtoBetween`), closed days, the delivery-area ZIP list, Dispatch Work's standards and line rules (`getDispatchConfig`, `classifyLine`). Fleet Management's vehicles are read (`listFleetVehicles`); the one thing written there is a vehicle's Capacity points, when a truck's size is set from the Trucks tab (which also takes off the Estimate mark: `capacity_source`, `capacity_basis`). The sizes filled at a deploy come from `lib/fleet-capacity-estimates.js`, applied by `lib/fleet-postgres.js` (`docs/dispatch/truck-sizes.md`).
