# Brand Pricing Strategy

*Andrew, 12/26/2026, answering the questions in the ePASS import write-up: "I think we need a brand pricing strategy page. Can you pull the price levels from NetSuite?" and "I think the pricing strategy page will be the best method for managing pricing because I want to pull the price levels from NetSuite that we've created by brand and then set either Builder UMRP, or cost plus, or discount from MAP, etc. I think we should use an online price too that could be flexible by brand depending on their restrictions." Later that day: "Let's do the Brand Pricing Strategy page. I think it will be critical to mapping the pricing into NetSuite in a digestible way and then cascading it to the website".*

**Admin → Brand Pricing Strategy** (`brand-pricing.html`). Executives only, because a brand's price file carries dealer cost and a rule can hold a percent over it.

*Andrew, 12/27/2026: "I'd like to finish the Brand Pricing Strategy - add the import for each brand with all of the pricing columns and then I can choose which columns to use for price and or cost, markup or discount for each price level".*

*Andrew, 12/27/2026, 1:16 AM: "Yes build the step that sends it to NetSuite and check the logic on the pricing settings. I want to be able to review the columns from the import and the pick from the column headers and take that field (like UMRP) and say [Use Column Value] or apply a margin rate to cost or discount from the column value."*

## What it is, today

Brand by brand: **add the brand's price file, pick the column for its cost and for each price level, see every price that makes, and send them to NetSuite.**

- Nothing on the page changes ePASS. **The shop and the website change only for a brand switched on under *Website* in its drawer** (12/28: [../shop/website-prices.md](../shop/website-prices.md)); every brand starts off. **NetSuite changes only from *Send to NetSuite***, after every change has been set out, and only an item's prices and the cost rows that go with them (see *Sending to NetSuite*).
- The file is kept in Agility's database, dealer cost included. The page and every one of its routes are executives only.
- The brands, their suppliers, their levels and today's prices come from NetSuite through the link ([agility-link.md](agility-link.md)). The files and the rules are Agility's own.

## The list

One row per NetSuite brand, under its supplier.

- **Price file**: its name, how many items, and when its prices start where the file says so for all of them.
- **Cost** and **Prices**: the rules in a few words. `Online Price 5% off Wilson Price (Base Price), minimum Net Price`. A level with no rule yet is dashed and says *not set*. One not used is grey. One RetailDeck fills is shaded. One whose column is not in the brand's file is amber, and the row says *Not in the file: Net Price*.
- **Edit** opens the brand. **Prices** shows every price, once the brand has a file and a level is set, and is where *Send to NetSuite* is.
- A brand is **finished**, and ticked, when it has a file, its cost is picked, every level has a rule, and every column those use is in the file. The levels RetailDeck fills do not count.
- **Find a brand**, **Hide finished** and **Refresh** as before. Refresh reads NetSuite again; otherwise the page uses the link's last read, kept ten minutes.

**Every brand with items in NetSuite is listed**, including those with no price at any level yet (SKS, True, Perlick, Gaggenau, Cornufe, Chateau, Evo, Trade-Wind, Gozney and Sharp on 12/27). Until 12/27 they were missing, because the page listed brands from their prices, and their first file would have had nowhere to go.

**A brand's levels** are the ones NetSuite has a price or a cost row at for that brand, any level a rule has been saved for, and **Base Price, Online Price and Employee Price for every brand**. *Andrew, 12/26/2026: "yes, every product needs a base price", and a minute later, "same with employee price, every item needs one".* Base is NetSuite's level number 1; the page finds it by "Base Price" in its name, Online Price by a name starting "Online" and Employee Price by a name starting "Employee".

## The price file

An Excel file, 12 MB at most, one brand to a file. The tab called **Prices** is read, or the first tab that has the headings. Everything else in the workbook is ignored.

- **It needs** a *NetSuite ID* (or *Internal ID*) column and a *Model* column, with one row per item. The heading row can have a title above it.
- **Every column with dollar amounts is kept, under its own heading.** There is no set list: a brand's *Builder Q1* column is offered the same as *MSRP*. Columns of words, dates, percents, item numbers and UPCs are not offered, nor is a column with no amounts in it.
- **A blank, a zero and a word are all "no price", never $0.** GE's sheet prints 0.00 where it has no program price.
- An amount can be a number or text ("$1,299.00"). *Starts* and *Ends* are shown only where every item has the same date. GE's sheet dates each model, some back to 2014, and that is not the edition's date.
- **What a column means is the manufacturer's word, not ours. On GE's sheet MSRP is the only selling price.** List Price, Program Price and Net Price are what GE charges us: Net is Program less PTS, and both run at our cost (Program is 0 to 4% over Net on all 834 items that have one). A level priced at Program Price as is would sell at cost, and the margin under the pick says so. GE's selling prices come from MSRP less a discount, our cost with a markup or margin, or a level RetailDeck fills.
- **The drawer lists the file's columns** under its name: each heading, how many items have an amount in it, and its lowest and highest. Those are the columns every pick offers.
- The headings our own files are built with are in `ns-data/EPASS-IMPORT-METHODS.md`, section 11 (on Andrew's computer, not in the repo).

**The file is kept the moment it is chosen; it does not wait for Save.** *Replace* puts a newer edition in its place and **the rules stay**, matched by heading whatever its capitals and spaces. A rule whose column the new file lacks is marked until it is picked again. *Remove* asks once, then takes the file off and leaves the rules. Only the latest file is kept.

**Refused, in words, with the file that was there left alone:** a file for another brand; two brands in one file; an item listed twice; two columns with the same heading; no NetSuite ID or Model column; no items; no prices; formulas that Excel has never worked out. Rows with a model and no NetSuite ID are left out and counted.

## Picking a price

Every level has one line: **a column heading** (or our cost, or another level), **what to do with it**, and a percent where one is needed. The choices are worded for where the line starts:

| It starts from | The choices | |
| --- | --- | --- |
| **A column of the file** (*UMRP*, *Program Price*, whatever the file has) | **Use column value** | The amount in the column |
| | Discount | 5% off $699.00 is $664.05 |
| | Markup | Amount x (1 + percent) |
| | Margin | Amount / (1 - percent), for a column that is a cost |
| **Our cost** | **Margin** | Cost / (1 - percent), Trey's way for an accessory with no MAP. 22% on a $1,000 cost is $1,282.05. |
| | Markup | Cost x (1 + percent). 28% on a $1,000 cost is $1,280.00. |
| | At cost | The cost itself |
| **Another level** | Same price | *Online* the same as *Base* |
| | Discount, Markup | *Online* 5% off *Base*; a level RetailDeck fills can be followed too |

- Before a brand has a file the usual headings are offered, so its rules can be set first.
- **Our cost** is the level's own cost where it has one, otherwise the brand's.
- **Moving a line:** from one column to another it keeps what was being done to it (a 5% discount stays a 5% discount). From a column to our cost it starts on *Margin* and waits for a rate; to a column or a level it starts on the value itself.
- A rule saved with a choice its list does not offer (a discount from cost) still shows it and still works.

**Under each pick** is one of the brand's own items worked through (`ACM100: $699.00 -> $664.05`), then how all of them come out: *436 of 595 priced, 24% margin (the middle one), 3 under cost*. It follows every change, before anything is saved.

**The row that opens** holds four more, all optional:

- **If blank**: a second pick, with its own choices, for an item the first one gives nothing. About a third of GE's items have no program price and no net price.
- **Round**: to the cent, to the dollar, to a whole dollar ending in 9, or to .99. Always to the nearest, and an amount exactly half way goes up. An amount too small for a 9 or a .99 is left alone.
- **Minimum**: a column, our cost or another level the price may not go under. It has the last word, after rounding. An item it holds up is marked *minimum*. It is there so Online cannot go under a protected price.
- **Cost**: the level's own cost, where a supplier gives a different one, as a builder program does. An item whose column is blank uses the brand's cost.

**The brand's cost** is a column too: its value, less a percent or plus one. Its extra row has *If blank*; **Or, if lower**, a quote that takes its place when it is lower (Whirlpool's AO3, GE's meet-comp: *Andrew, 12/26: "MC and quote is the primary method we get pricing from GE that's actually good"*); and **Less**, an off-invoice allowance (GE's SPA) that comes off last.

**How the arithmetic is done.** Every amount is worked to the cent at each step a person can see: the cost, then the level, then a level that follows it. It is done in whole numbers (the amount in ten-thousandths of a dollar, the percent in hundredths), so half a cent always goes up and the answer never depends on how a computer holds a fraction. *Checked 12/27 by working every price a second, separate way: see Tested. That check found the first version sometimes rounding an amount exactly half way (333.50 to the dollar) down instead of up: 4 of 18,004 trial prices on the real GE files. Fixed the same night, before any price had gone anywhere.*

**Add a level**, **Copy from** and **Note** are as they were. Copy from brings a brand's cost and level rules over this one's, by heading, and works them on this brand's own file; nothing is saved until Save.

**Save** keeps the rules. Escape, or a click outside, closes the drawer only when nothing has changed.

**Refused, in words:** a pick with no column; a discount or a margin that is not between 0 and 100; a markup that is not above 0 (up to 500); a level that follows itself or one that is not used; levels that follow each other in a circle, through a second pick or a minimum as well; a brand or level NetSuite does not have. While someone is still picking, an unfinished pick only counts as not set.

## Seeing the prices

**See prices** in the drawer works on the picks as they stand, saved or not, and says *not saved yet* when they are not. **Prices** on the list uses the saved ones.

- **A card per level**: items priced; the margin, the middle one with the lowest and highest; how many used *If blank*; how many the minimum held; how many are under cost; and, against NetSuite today, how many go up, go down, stay the same or are new.
- **Every item**: our cost, and each level's price with its margin and what NetSuite has now (*was $665.00*, *same* or *new*). Under cost is red.
- **File columns** (a tick) adds the file's own columns beside them, as they came in, so a price can be read against the column it was picked from.
- **Find a model**, and show only the ones with no price, under cost, at the minimum, going up, going down or new. 200 at a time.
- Closing it takes the costs off the page.

"NetSuite today" is one question to NetSuite for that brand's selling prices, kept ten minutes. The drawer does not ask it unless a level follows one RetailDeck fills. If NetSuite is not answering the prices are still worked out, without the comparison.

## Sending to NetSuite

*Andrew, 12/27/2026: "Yes build the step that sends it to NetSuite".* The day before: "it will be important to bring sell price and the corresponding cost through via price levels in Netsuite".

**Prices → Send to NetSuite.** It is offered for saved rules only: what goes is what is saved, never what is half picked in the drawer.

**What goes.** For each item in the brand's file and each price level the rules set:

- **The price**, onto the item's price list at that level. The item's other levels are not touched.
- **The cost that goes with it**, as the item's Purchase Rate Mapping row for that level (`customrecord_ns_prm`: item, price level, PO rate, US Dollar). A row that is there has its rate changed. Where there is none, one is made.

Only what differs from NetSuite is sent.

**1. Every change, before anything is sent.** Opening the screen reads NetSuite as it is that minute, for exactly the items in the file.

- A card per level: prices *new*, *up*, *down*, *the same* and *with no price*; cost rows *new*, *changed*, *the same*, *with no cost* and *with two rows in NetSuite*; how many are under cost; how many move by more than 20%.
- Each level has a tick. Unticked, it is counted and not sent.
- Every item, with each price beside NetSuite's and each cost beside NetSuite's. Find a model, or show only what is to send, under cost, changing over 20%, or left out.
- The first line says what will go: "1,785 prices and 1,785 cost rows to send, on 595 items."

**What is never sent**

| | |
| --- | --- |
| An item the rules give no price | NetSuite is left as it is. A price is never blanked or set to zero. |
| An item NetSuite has no item for under that number | Left out whole, and said |
| An item NetSuite calls something else than the file does | Left out whole, with NetSuite's name beside it. Capitals and spaces do not count, and "parent : child" is the child. |
| An item that is inactive in NetSuite | Left out whole |
| An item that is neither an inventory item nor a serialized one | Left out whole. Those two kinds are every item with a supplier today (13,727 on 12/27). |
| A cost row where NetSuite already has two for the item and level | Left alone and said (every Zephyr item has two). The price still goes. |
| A price with no cost known | The price goes without a cost row, and the card counts them |

**A price under its cost is sent like any other, and stays in red** (changed 12/28). *Andrew, 12/28, 12:21 AM: "Online prices can be under standard cost. That just means there is a retail SPA or other off invoice deal Agility isn't aware of"; 12:29 AM: "Don't worry about being under cost holding things back, just continue to flag it. I'll know when it is wrong."* Until then it was held back unless *Send the N under cost too* was ticked; the tick is gone. Each card still counts them, the *Under cost* filter still lists them, and the price and its cost are red on the item's row. Checked 12/28: on 400 made-up plans the new plan is exactly the old plan with the tick on, and the count of flagged prices is unchanged. The send's earlier checks that counted the held-back price now count it as sent, each by that one price and its cost row.

**2. The send.** *Send to NetSuite*, then *Yes, send 1,785 prices and 1,785 cost rows*. Two clicks; nothing goes on the first.

- The second click is given the fingerprint of the plan that was on the screen. If NetSuite or the rules have changed since, nothing is sent: "Something changed since you looked. Check NetSuite again."
- **The page has to stay open.** It asks Agility for the next few changes again and again, and shows how far it has got. Nothing runs on a timer: a closed page is a paused send. Opening the screen again shows "Not finished. 240 of 2,380 done." with **Continue** and **Stop**, and sends nothing until Continue is pressed.
- One change at a time, each item's cost rows before its prices, so a price is not in NetSuite ahead of its cost.
- **Stop** drops what has not gone. What has gone stays. Up to six changes that were already on their way still go.
- One unfinished send per brand.

**3. When NetSuite will not.**

| What happened | What the page does |
| --- | --- |
| The role may not change items or cost rows | Waits, and says which permission: "NetSuite did not allow the change. The Agility Link role needs the 'Lists -> Items' permission at Edit." Nothing is marked as failed. Continue once it is given. |
| NetSuite is busy, does not answer, or will not let Agility in | Waits, with NetSuite's reason. Continue when ready. |
| NetSuite turns one change down | That one is listed under *not sent* with NetSuite's own reason, and the send goes on |
| It turns down five in a row | Waits for a person instead of working through the rest |
| An answer never arrives for a cost row that was in fact made | Before any cost row is made NetSuite is asked whether one is there now, so going on finds it and does not make a second |
| A cost row turned up after the plan was read | It is changed, not doubled. Two turning up are left alone and said. |

NetSuite itself is the last guard against a doubled cost row: each one Agility makes carries an external id of its own (`agility-<item>-<level>`), and NetSuite refuses a second with the same.

**4. Afterwards.** NetSuite is read again and every price and cost row that was sent is compared with what is there: "Checked against NetSuite: every one is there", or how many differ and which.

- **What NetSuite moved by itself is said too.** Online Price and Employee Price look to be worked out by NetSuite from Base Price (Online is Base x 0.95 on every item that has a Base Price), so sending Base alone may move them. If it does, the check says so: "NetSuite also changed Online Price on 595 items."
- **Download what was sent**: one line per price and per cost row, with what NetSuite had, what was sent and how it went. It is kept for every send, and is what a way back would be built from.
- The screen names the brand's last send. The audit log says who started and finished it and how many went, never an amount.

**What Andrew has to do in NetSuite first.** On the **Agility Link** role: **Items** from View to **Edit**, and **Custom Record Entries** from View to **Edit**. Until then the first change is refused and the page says which permission. See [agility-link.md](agility-link.md).

**How long.** NetSuite takes each change in turn. An item's prices are one change however many levels; each cost row is one more. GE's 595 items at three levels is about 2,400 changes. It has not been timed against NetSuite itself.

## Levels RetailDeck fills

*Andrew, 12/26/2026: "NMG Retail, Best Buy, and Home Depot are auto pulled from the RWS Retail deck feed. NetSuite integrated it in a similar way that we already did, so those shouldn't have conflicting options in the strategy, just pull the info out of retail deck".*

- **NMG Retail Price, Home Depot and Best Buy take no rule.** On the list they are shaded and say *RetailDeck*. In the drawer they say *From RetailDeck* and offer nothing to choose.
- **They do not count** toward a brand being finished.
- **Another level can follow one**: "Online Price 3% off Home Depot". They are in the list of what a price can start from, and one can be added to a brand that has no prices there yet so that it can be followed.
- **A rule sent for one is dropped**, and a rule saved on one before 12/26 afternoon is no longer shown and goes the next time the brand is saved.
- They are known by NetSuite's name for the level (`FEED_LEVELS` in `lib/brand-pricing.js`). A new retailer's level from the same feed has to be added there.

## Names

- A brand is the same brand whatever its capitals, spaces and punctuation, and "&" is "and". It is saved under NetSuite's spelling.
- A level is known by NetSuite's number for it and shown under NetSuite's name, so renaming a level in NetSuite renames it here.
- **A brand with rules that NetSuite no longer lists** (renamed there, or its prices taken off) stays on the page, last, marked *Not in NetSuite*, and can still be edited.

## When NetSuite is not answering

The page says so, with NetSuite's reason, and lists the brands that already have rules or a file. They can still be edited, and a file can be replaced. A brand with neither cannot be started and no level can be added, because neither can be checked. Nothing is ticked finished. **Saving never waits on NetSuite**: it checks the brand and the levels against the link's last read.

## Rules saved before 12/27

The first version (12/26) kept a sheet price as *MSRP, UMRP, MAP or Program price* and had its own words for each way of pricing. Those rules are read as today's: *Program price* is the *Program Price* column; *Cost plus 28%* is *Our cost, Markup 28%*; *Same as*, *Percent off* and *Percent over* start from the level they followed; *Lower of sheet and quote* is *Cost, or Quote Cost if lower*; *Less SPA* is *Less SPA*. *Has its own cost* never said which cost, so that level asks for a column. They are kept in today's form the next time the brand is saved.

## Choices made that Andrew may want different

1. **Only the latest file is kept.** Replacing one does not keep the old one; his folder does.
2. **A brand needs a file to be finished.**
3. **The minimum beats the rounding**, so a price held at the minimum may not end in 9.
4. **Our cost on a level means that level's own cost** where it has one.
5. **A level follows another's finished price**, after its rounding and its minimum.
6. **Not here yet:** rules below the brand (by class or by model), a price typed for one item, and more than one set of dates.
7. **A send goes only while the page is open**, one change at a time. Slow and easy to stop, on purpose, for the first version.
8. **Under cost is sent and flagged**, never held back (his word, 12/28). Before that it needed a tick each time.
9. **Inactive items are left out.** A discontinued model that still needs a price would have to be made active first.
10. **No price is ever taken off an item.** A level set to *Not used* stops being sent; what NetSuite already has there stays.
11. **There is no undo button.** Each send keeps what NetSuite had, as a record. Sending again after correcting the rule is the way to put a wrong price right.
12. **The cost row is sent for every level that has a price**, Online and Employee included, at the level's own cost or the brand's.

## What comes next

- **The first real send.** Nothing has been sent to NetSuite by Agility yet. The request Agility sends is NetSuite's documented one, and it has run only against a stand-in. Start with Haier (13 items), and read the check and the record before a larger brand.
- **A way back as a button**, from the record each send keeps.
- **A send that goes on with the page closed**, and more than one change at a time, once it has been seen to run.

- **The files.** *Andrew, 12/26: "I can have you build an updated version from the raw sheet and upload the 1-5 brand files ... and I control both POS and Online prices".* GE's five (GE, Cafe, GE Profile, Hotpoint, Haier) are in `ns-data/2027 brand files/` on his computer, ready to add. Whirlpool's wait for his quote. Items come first: a brand's new items are made in NetSuite before its file is built, because a row needs its NetSuite ID.
- **The website.** Built 12/28: a brand's drawer has a **Website** card with its Strikethrough price and a switch that makes its Online Price the website's and the checkout's price ([../shop/website-prices.md](../shop/website-prices.md)). It works from the file and the saved picks in Agility, so it does not wait on a send to NetSuite. The shop's rule stands: a price the manufacturer does not let us advertise is never sent to a shop page. Still to do: Website Brand Rules' own strikethrough and selling price choices ([../shop/brand-sheet.md](../shop/brand-sheet.md)) are older and do nothing; that page is to show this one's choices, read-only, with a link.

## Tested

Locally, on 12/27: a stand-in for NetSuite, an empty local Postgres, made-up brands, models, prices and files, and the same version of the spreadsheet library Agility runs. **Nothing reached NetSuite.**

- **The price rules worked a second, separate way.** A second program, written from the rules above and not from Agility's code, in exact decimal arithmetic, works the same files and rules, and every answer is compared: **240,762 prices on 1,300 made-up files and rules, none different**, with every cost, every minimum and every count. Run against the first version (saved 12/27 around 1 AM) it found 89 of 73,777 prices a cent or a dollar off, all of them amounts exactly half way; that is the flaw described under *How the arithmetic is done*.
- **On the five real GE files**, on Andrew's computer, counts only: 1,286 items under four trial sets of rules, 18,004 prices and 23,148 costs, none different from the second working. (The first version differed on 4.) Every one of the 1,286 models is NetSuite's own name for that item number, none is inactive, 1,258 are serialized and 28 are not. `ns-data/_tools/check_prices_real.mjs` runs it again.
- **The file and the rules** (91 checks): reading a file every way above and refusing it every way above; each kind of pick worked by hand; the second pick, rounding, the minimum and a level's own cost; cost with a lower quote and an allowance; levels following levels; circles; a new edition with a column gone; unfinished picks; rules saved by the 12/26 code read by this one; NetSuite away; a brand NetSuite drops.
- **The send** (95 checks), against a stand-in that takes the two changes as NetSuite's help describes them: seventeen things that are not one of the two changes refused before a word is sent (another kind of record, a path in place of a number, a price of zero, a blank, a third decimal); the exact request for an item's prices, for a cost row made and for one changed; other levels left alone; each of NetSuite's refusals and what is said; changes one at a time and never beside a question; the plan (new, up, down, same, held, left out, the fingerprint); a send to the end and its read-back; what NetSuite works out by itself reported; the role not allowed, NetSuite busy, one item turned down, five in a row, an answer that never came, a cost row made by someone else, two rows turning up; Stop; three pages at one send (every change sent exactly once); a server that stopped half way; NetSuite unreadable for the check; 2,604 items.
- **In a browser** (115 checks for the page as it was, 95 for what is new), with the send's routes run from the module itself: the file's columns; the choices in their new words and what moving a line does; File columns; no Send while unsaved; the changes, the ticks, the two clicks; sent, read back and the record downloaded; closed and opened again; Continue; one item turned down; Stop; NetSuite changed after the look; what NetSuite moved by itself; items left out with their reasons; NetSuite not answering; a member and someone signed out refused on all six send routes; the audit entries, which hold no amount; four colour schemes on a phone and a desktop.
- **What should not change**: NetSuite Link's own 100 library checks and 79 browser checks pass on the two files this shares with it, after three of them were rewritten to say the link is no longer read-only.
- **Against NetSuite itself, by reading only**, through the chat's connection: an item's price list is laid out as the request expects (currency 1, quantity 0, the level's number); Purchase Rate Mapping rows are named by NetSuite, carry no external id today, and are all in US Dollar; every item with a supplier is an inventory item or a serialized one; there is one price row per item and level.

### Not tested

- **A real change in NetSuite.** No price and no cost row has been sent to NetSuite, by Agility or by the chat, for this. The role cannot change anything yet.
- The full `server.js` start with this change: it parses.
- How long NetSuite takes for each change.
- Two executives saving the same brand at once: the last save wins, whole.

## Where the code is

- `lib/brand-pricing.js`: the rules. Table `brand_pricing_rules`, made on first use. `listBrandPricing()`, `brandPricingRule()`, `saveBrandPricing()`, `looseBrandRule()`, `brandPricingView()`, `brandPricingKey()`, `headKey()`, `brandPricingFeed()`, `PICK_HOW`, `PRICE_ROUND`, `USUAL_HEADS`.
- `lib/brand-pricing-file.js` (new, 12/27): the files and the prices. Table `brand_pricing_files`, made on first use, one row per brand. `readBrandFile()`, `saveBrandFile()`, `brandFile()`, `listBrandFiles()`, `removeBrandFile()`, `workPrices()`, `needsMarketPrices()`.
- `lib/brand-pricing-send.js` (new, 12/27): the send. Tables `brand_pricing_sends` and `brand_pricing_send_tasks`, made on first use; they hold dealer cost. `brandSendPlan()`, `startBrandSend()`, `stepBrandSend()`, `stopBrandSend()`, `checkBrandSend()`, `brandSendView()`, `openBrandSend()`, `lastBrandSends()`, `brandSendRecord()`.
- `lib/brand-pricing-send-routes.js` (new, 12/27): `addBrandSendRoutes(app, ...)`: `POST /api/brand-pricing/send/review`, `/start`, `/step`, `/stop`, `/check` and `GET /api/brand-pricing/send/:id/record.csv`, all executives only. Audit: `brand_prices_send_started`, `brand_prices_sent`, `brand_prices_send_stopped`.
- `lib/netsuite.js`: `netsuiteSetItemPrices()` and `netsuiteSetCostRow()`, the only two changes Agility can make in NetSuite ([agility-link.md](agility-link.md)).
- `lib/netsuite-reads.js`: `unpriced` on the price levels read; `netsuiteBrandPrices(brand)`; `netsuiteItemsNow(ids)` and `netsuiteCostRowsNow(ids)` for a send.
- `server.js`: `GET` and `POST /api/brand-pricing`, `POST /api/brand-pricing/file`, `/file/remove` and `/prices`, all `requireExecutiveApi`, and one line that adds the send's routes. Audit: `brand_pricing_set`, `brand_pricing_cleared`, `brand_price_file_added`, `brand_price_file_removed`.
- `brand-pricing.html`; the Admin menu in `internal-shell.js`; the version notes `brand-pricing-strategy`, `brand-pricing-price-files` and `brand-pricing-send`.
- `ns-data/_tools/second_way.py`, `second-way.mjs` and `check_prices_real.mjs` (on Andrew's computer, not in the repo): the second working, and its run on the real brand files.

- What a saved brand looks like in `data`: `{ "cost": { "pick": { "src": "col:Cost", "how": "as" }, "or": null, "low": "", "less": "" }, "levels": [{ "id": "5", "name": "Online Price", "use": "set", "pick": { "src": "level:1", "how": "off", "pct": 5 }, "or": null, "round": "9", "floor": "col:MAP", "cost": null }], "note": "" }`.
