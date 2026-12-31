# Promotion Maximizer in Agility (Cayden's Thermador builder quote tool)

*Named "Thermador Builder Quote" on 12/30/2026 and "Promotion Maximizer" from 12/31 (Andrew's mock-up, below). The page is still `/thermador-quote.html`, so nobody's access changes.*

*Installed 12/30/2026. Cayden's own notes are beside this file, unchanged: `START_HERE.md` and `HOW_A_QUOTE_IS_READ.md`. Read those for what the tool does. This file is what Agility does around it.*

## What Andrew asked

Andrew, 12/30/2026, 10:28 PM: "there's a folder called thermador-pricing-engine in the wilson-agility folder now. This is a tool that Cayden built that allows the sales team to configure a range of items and optimize program rules. I'd like you to review what he built and see how it works and how it could fit into agility for the team to use today."

Asked four questions after the review, he answered:

- How v1.0 should go in: "As he built it, now".
- Dealer cost and margin on the page: "Leave cost out of v1.0".
- BSH's 2027 price form and gift terms: "Assume that they stay the same, we usually get BSH price sheets the first week of the new quarter and if they are changing the rules, we find out a few weeks before the change. I haven't heard anything, so I'll assume they stay the same".
- The next kind of program for a general engine: another maker's package program. See `docs/sales/program-engine-plan.md`.

## What is in the repo

Cayden's files, byte for byte as he delivered them (hand-off v1.1):

- `thermador-quote.html`
- `thermador-quote-assets/engine.js`, `quote-reader.js`, `models.json`, `promo.json`, `vendor/` (pdf.js 3.11.174 and its licence)

Not copied in: `cost.enc.json` (below), his tests and their fixtures, and the single-file copy. The hand-off folder itself, `thermador-pricing-engine/`, is git-ignored and stays on Andrew's computer like his other hand-offs.

Because his files are unchanged, a later hand-off replaces them with nothing to merge. Each quarter that is `models.json` and `promo.json`.

## What Agility adds (`lib/thermador-quote.js`)

Nothing is edited in his page. These are put into it when it is served:

1. **The Agility menu.** The shell's stylesheet, its header (inside his page's own column) and its script. The shell also gives the page the same width as every other internal page.
2. **No Cost and margin.** His page opens dealer cost with BSH's quote-form password, which every dealer has. No cost or margin goes on a screen the sales floor sees, so the panel is not shown and the encrypted cost file is not in the repo. Its address answers 404.
3. **The two data files.** `models.json` is BSH's Preferred Builder price list (911 models: UMRP, builder price, upgrade price). `promo.json` is the gift program's rules. Agility's static guard refuses every `.json`, so these two are served by a route, only to someone who has the page. The routes are registered above the static guard for that reason.
4. **The colour scheme is Agility's, not the device's.** His page has light colours and dark ones and, by itself, picks by how the phone or computer is set. In Agility it shows his dark colours with Agility's Dark and his light ones with Green, Red and Purple. Left to itself, a phone set to dark gave a dark page under a menu drawn for a light one, and the page's name in the menu could not be read. The light colours put back are read from his own file each time, not copied.
5. **A phone layout** (Andrew, 12/30, 10:56 PM: "can you make sure the thermador pricing tool is well formatted on mobile?"). His page already stacks its two columns on a phone. Three things did not fit, and one stylesheet rule at phone width (640px and under) fixes them:
   - The two tables (Quote lines, and the quote check) ran off the side, with the prices out of sight. Each line of the quote is now one block: model and quantity, the description, then each figure under the heading its column had.
   - The package total broke over two lines. The four figures are now one to a line, name on the left and amount on the right.
   - Boxes are 16px so an iPhone does not zoom in when one is tapped, and buttons are 44px high.

   Wider than a phone none of it applies, and the tables are the tables he drew.
6. **Always compliant, and groups from NetSuite** (below). Agility's own file, `thermador-quote-agility.js`, is loaded between his two libraries and his page.
7. **The Promotion Maximizer screen** (12/31, below): the name, a Brand box, four search cards, Gift, an upload button and less explaining text. `thermador-quote-agility.js` builds it on his page once it is open, with `thermador-quote-agility.css`.
8. If a later hand-off changes the page so those additions no longer fit (the cost panel is renamed, say), the page is refused with a message rather than served with cost showing or without Agility's rules.

## Always compliant, and groups from NetSuite (12/30, late)

Andrew asked whether the tool goes back to UMRP when cooking is left off or only one or two categories are in the package. It did not: his engine priced every line at the builder price whatever the package check said, and only wrote "Not met." in a panel lower down. Asked what a package that breaks the rules should be priced at, Andrew, 12/30/2026, 11:24 PM:

"let's build it so that when the rules for preferred builder are broken, it shows the full value of the gift savings and full UMRP so the tool is always compliant. Also, let's call all items that are Thermador branded from NetSuite and by merch class display the groups each item belongs to. Refrigerators (include all freestanding and built ins). Ventilation (include all vent classes including downdraft). Dishwasher I guess is just the one built-in dishwasher category. Cooking includes ranges, cooktops, microwave and wall ovens."

### The four groups

A Thermador model's group comes from its merch class in NetSuite, which Agility already keeps (`model_brand_map`, brought in line by the NetSuite item read).

| Group | NetSuite classes |
|---|---|
| Refrigeration | 102 Freestanding Refrigeration, 104 Built-in Refrigeration |
| Ventilation | 152 Ventilation, every kind: under-cabinet, wall, island, liner and insert, telescopic downdraft |
| Dishwasher | 120 Dishwasher |
| Cooking | 130 Professional Range, 132 Standard Range, 134 Cooktop, 136 Rangetop, 138 Built-in Wall Oven, 140 Built-in Microwaves |

- Two subclasses sit in a group's class without being the appliance, and are in no group: 1130 Built-in Refrigeration Panels and 1406 Microwave Trim Kits.
- In no group, because the list does not name them: 108 Undercounter Refrigeration, 142 Warming Drawer, 154 Ventilation Components (blowers), 160 Built-in Coffee, and the accessory classes.
- A model NetSuite does not have takes the group of Cayden's own category for it. On 12/30 that was 33 appliances on BSH's form that are not yet items in NetSuite (31 refrigerators and columns, 2 coffee machines). For the 326 Thermador models that are in both, his categories and NetSuite's classes give the same group every time.
- Each Thermador line shows its group and NetSuite's kind under its description: "Cooking · Dual Fuel Pro Range".

### The Preferred Builder check

Corrected twice on 12/31, both times because the first build was looser than Thermador's program.

Asked whether a cooktop alone or a microwave alone should pass as cooking, Andrew, 12/31/2026, 10:18 AM: "darn, yes. the program must include cooking by Thermador's program rule to qualify as "cooking" which means a range or wall oven and cooktop or rangetop"

Told that one column still counted as refrigeration, Andrew, 10:59 AM: "needs any two columns, but stupidly a freestanding refrigerator counts or a built in on it's own. I'm guessing we should have it pull from the merch classes or subclasses to remain consistent across brands for how we apply promotions"

So the server sends each Thermador model with the part it plays in the rules, read from NetSuite's class and subclass (`thermadorPart` in `lib/thermador-quote.js`), and the check in the browser counts those parts:

| Part | NetSuite |
|---|---|
| Range | class 130 Professional Range, 132 Standard Range |
| Cooktop or rangetop | class 134 Cooktop, 136 Rangetop |
| Wall oven | class 138 Built-in Wall Oven, every subclass (single, double, steam, speed and microwave combination ovens) |
| A refrigerator on its own | class 102 Freestanding Refrigeration; class 104 Built-in Refrigeration, any subclass that is not a column and not the panels |
| Column | class 104, a subclass named a column: 1110 All Refrigerator Column, 1114 All Wine Column, 1116 Freezer Column |

- **Cooking, required:** a range, or a cooktop or rangetop with a wall oven. A microwave is in the Cooking group and its line says so, and it does not make a package qualify.
- **Refrigeration:** one refrigerator on its own, or any two columns (two of the same model count).
- **Dishwasher, Ventilation:** one model of the group.
- **Three of the four groups.** Cooking and Refrigeration are counted only when their rule above is met.
- **Four serialized pieces.** Cayden's count, unchanged (a Pro range counts as 2, a hood and its blower as 1).

A model NetSuite does not have takes its part from Cayden's own category for it. On the 12/31 check, cooking and refrigeration came out the same as Cayden's own rules for every one of 6,000 random packages from the real list.

One place where the group count still differs from Cayden's: an over-the-range microwave (MU30WSU) is in the Cooking group by its class, so it no longer counts as ventilation. That is the stricter reading.

**A wine column on its own** (Andrew, 12/31, 11:10 AM: "i forgot that a wine column on its own counts though check me there"). Checked and not built: nothing that could be read says so. BSH's public 2026 Gift with Purchase sheet asks for a bottom-freezer or any two columns for the refrigeration gift, and takes a wine column as the additional refrigeration unit for the third gift, which may be what is remembered. Cayden's reading of the rep's Preferred Builder sheet is also a bottom-freezer or two columns. The rep's sheet itself is not in the hand-off. If it does say a wine column counts alone, it is one line in `thermadorPart`: subclass 1114 becomes a refrigerator on its own.

One thing for NetSuite: T30IR905SP is a fresh food column on BSH's form and sits in subclass 1116 Freezer Column. It is a column either way, so nothing here is affected.

The gift rules (which purchases earn a gift) are the gift program's own and are not changed.

### When the rules are not met

- Every Thermador line is priced at full UMRP. The Builder column reads "none".
- A gift is worth its full UMRP value: a free item takes its UMRP off, half off is half of UMRP, an upgrade is UMRP less the fixed upgrade price.
- The total is named "Package, Thermador at full UMRP", at the top and in the last row, and one sentence in the Gifts panel says why.
- Bosch and Gaggenau lines are left as the form prices them. The rules are Thermador's, and Cayden's notes say the check does not cover those brands. A list with no Thermador on it is not changed at all.
- A quote that is dropped on the page is held to the same thing. A Thermador line at the builder price on a package that has not earned it is reported as "Builder price: Preferred Builder price, which this package has not earned", with the total it is under UMRP. His check passed such a quote.

The page is **Thermador Builder Quote** on the Sales menu, `/thermador-quote.html`. It has its own grant: give it to the sales team in User Admin.

## The Promotion Maximizer screen (12/31)

Andrew sent a marked-up picture of the page, 12/31/2026, 10:18 AM: "I did a mock up for next v1.3 - name change, search and select by category, gift drag and drop, limit on screen explainer text". On the picture: "Promotion Maximizer" over the heading, the heading and the line under it struck out, "Upload ePass Quote" at the top right, "BRAND DROP DOWN - START WITH THERMADOR AS THE ONLY OPTION FOR NOW", "Add Four Card Wide Search and Select for the four categories right here to build", and a GIFT button: "The gift button is a drag and drop over to the product tile that you want to apply the gift discount line to".

Asked whether that was a new page or a brief for Cayden, 10:59 AM: "this is a revamp of the thermador engine, we enhanced Cayden's page, no reason for a whole new page as this should facilitate the function of Cayden's design".

So it is still his page and his files are still byte for byte. Agility's file adds to the page after it opens and works it the way a person would:

- **The name.** The heading, the browser tab, the menu and the list of pages in User Admin say Promotion Maximizer.
- **Brand.** A box with Thermador as its only choice. It does nothing yet.
- **Four cards:** Refrigeration, Ventilation, Dishwasher, Cooking. Each has a search that finds that group's Thermador models by model number or description. Choosing one writes it into his "Models, one per line" box, so it is priced exactly as if it had been typed. His box is still there and still takes anything, including models in no group and other brands.
- **The models in the package** are drawn under their group, each with its quantity (+ and -) and its gift if it has one. Models in no group are under "Also in the package", so a warming drawer can take a gift too.
- **Gift.** Drag it onto a model, or tap Gift and then the model (dragging does not work on a phone). The gift is set with his own "Choose myself" boxes, so every figure is his (which offer goes on is under "One drop of Gift is one gift" below). The x on a gift takes it off. The number on the button is how many earned gifts are not placed. Gifts placed by hand stay where they were put when a model is added from a card or a quantity is changed (typing in his box still goes back to the best gifts, as his page always did).
- **Upload ePass Quote** opens his own file box. His drop area is off the screen; a PDF dragged onto the page is still read.
- **Less text.** The line under the heading, the drop area's explanation and the two hints under his boxes are not shown. His notes at the foot are folded under "Sources and notes".

- **Pictures, and tiles** (Andrew, 12/31/2026, 11:49 AM, with a picture of the search list on his phone: "Can we add the main photo from wilsonappliance.com or Retail Deck thumbnail to the left of each item and make them more of a tile instead of this list with no delineation?"). Each model a search finds is now a tile with a border and a gap, its picture on the left. The models in the package have their pictures too. The picture is the RetailDeck thumbnail the shop already keeps (`shop_model_images`, refreshed nightly); for a model RetailDeck does not have, it is the main photo from the website's own list (`website_models`). RetailDeck's goes first because it is a small picture made for a list and covers nearly every model. The server sends the address with the model (`img`), https only; nothing is copied or stored. A model with no picture, or one whose picture does not load, keeps an empty frame so the rows line up. Pictures chosen by hand for the shop (`shop_model_photos`) are not used here.

- **Gifts the package has not earned: no price until it is put right** (Andrew, 12/31/2026, 11:54 AM, with a picture of three gifts placed on a package that earns two: "There also needs to be a safe garden place where when the promo is broken, there is an error that must be resolved before it shows pricing again, because right now it's showing an error, but it still is also showing an excessive discount for free gifts that isn't real"). Cayden's engine prices whatever gifts are marked by hand and adds a warning. Now:
  - Gift, dragged or tapped onto a model, is placed only if the package has earned it. With no gift left it says "No gift is left. Take one off first." With one left, a model takes the gift that fits (a Sapphire dishwasher's upgrade, not its free offer, which takes two).
  - Every other way of getting there is caught: his own "Choose myself" boxes, a gift placed by hand and then the model that earned it taken out, a quote file's gifts applied as written, a list saved from before. When more gifts are placed than earned, or a model carries a gift the list does not give it, the figures, the quote lines and Copy lines are taken off the screen and one error is shown above the cards: "Fix the gifts to see pricing", how many are placed against how many are earned, each gift that is placed (and how many gifts it takes), and a "Use the best gifts" button. Taking gifts off on the tiles also clears it. The prices come back the moment it is right.
  - The package is marked in the browser file (`giftTrouble`, `q.blocked`) before his page draws, so the wrong price is never on the screen.
  - This is about gifts. A package that misses the Preferred Builder rules still shows its price, at full UMRP, as Andrew asked on 12/30.

- **One drop of Gift is one gift** (Andrew, 12/31/2026, 12:03 PM: "I also saw that sapphire is counting as free not upgrade. Can you confirm free, $500, $1000 star sapphire upgrade is working?"). The pricing was right and is Cayden's, checked against BSH's 2026 gift sheet: an Emerald (DWHD640) is free with one gift; a Sapphire (DWHD660) is $500 with one gift and free with two; a Star Sapphire (DWHD661) is $1,000 with one and free with three. What was wrong was Agility's Gift button, which put on whichever offer saved the most, so a Sapphire went straight to free and took two gifts. Now the first Gift on a model puts on what one gift gives it, and Gift on the same model again steps it up if the gifts are there. The tile says which it is: "Upgrade at $500", "Free, takes 2 gifts".

- **Gift credits** (Andrew, 12/31/2026, 12:18 PM: "Can you make it clear that free sapphire and free star sapphire are consuming "2 gift credits" and "3 gift credits" and ability to easily cycle through gift credits. I think talking about them in terms of "gift credits earned" will work the best").
  - Beside the Gift button: "3 gift credits earned · 1 left" ("per kitchen" when there is more than one kitchen; in red with "used" when more are used than earned).
  - A model with a gift shows every offer it can take, each with what it uses: "Upgrade at $500, 1 gift credit" and "Free, 2 gift credits" on a Sapphire; "Upgrade at $1,000, 1 gift credit" and "Free, 3 gift credits" on a Star Sapphire. The one that is on is filled in, and a tap on another changes to it. If there are not enough credits for it, it says so and nothing changes.
  - The messages and the "Fix the gifts to see pricing" box count in gift credits.
  - Cayden's own sentences in the Gifts panel and the quote lines are kept, with "gifts" changed to "gift credits" after his page draws them ("2 gift credits earned per kitchen", "Free using 2 gift credits"). His files are not changed. An earlier line in this file quotes the messages as first written ("No gift is left"); they now read "No gift credit is left. Take a gift off first."
- **The line naming the gift rules is off the screen, and so is the warning that takes its place** (Andrew, 12/31/2026, 12:38 PM: "kill the gift rules helper text in green too. not necessary"; told that from 1/1 his page swaps it for a warning that the 2026 terms have ended and to confirm the program with the rep, 12:44 PM: "hide the terms ended warning, I'm confident they'll stay the same"). The gift rules do not go by the date, so the tool works on the 2026 rules into 2027 with nothing on the screen saying so. `promo.json` is Cayden's and still ends 12/31/2026. When BSH's 2027 gift sheet arrives, that file is what changes; if the rules differ, this is the place the team would have been told.
- **Taking a model out with -** leaves the cursor nowhere (Andrew, 12/31/2026, 12:09 PM: "when I click on the - to remove an item it calls the search bar which is a bit annoying"). It had been put in that card's search, which opened the search and, on a phone, the keyboard.
- **A list with no groups on it.** If the price list ever reaches the page without Agility's groups, each model takes its group from Cayden's category, in the browser as on the server. Found on 12/31 when a check on Andrew's computer read his file directly and no dishwasher counted.

Choices made here that Andrew may want different: the four cards are in the order he listed the groups; one Gift is one gift, stepped up by dropping again (his "Choose myself" box on the line still offers every kind); the address of the page did not change.

## What the team will see that is worth knowing

- From 1/1/2027 the banner at the top reads that the 2026 Gift with Purchase terms ended Dec 31, 2026, that the gift suggestions still use those rules, and to confirm the program with the rep. That is Cayden's wording and it is true: Andrew is assuming the rules carry over until BSH says otherwise. When the 2027 terms arrive, `promo.json` is replaced and the banner goes back to green.
- The heading still says the prices are from BSH's Q4 2026 form until the Q1 form arrives and `models.json` is replaced.
- Nothing is stored. A quote PDF dropped on the page is read in the browser and is not uploaded.

## How it was checked (12/30, local)

BSH's price list did not leave Andrew's computer. The checks ran on Cayden's page and code as delivered, with a made-up list of eight models at invented prices, and his made-up example quote.

- 50 checks in a real browser. What the page works out (lines, gifts, the program check, three kitchens, the quote check from the example PDF) is word for word what his page works out served plainly with nothing added. The menu is on it. No Cost and margin heading, password box or button, and the words cost and margin are nowhere on the screen. The page never asks for the cost file. Nothing is fetched from outside and nothing is kept in the browser. Someone without the page is refused the page and both data files.
- 8 checks on the page as served: with Agility's additions taken back out it is his file byte for byte, a page that no longer fits is refused, and the light colours put back are his own.
- 47 checks at phone widths (360, 390, 430 and 640): nothing wider than the screen and nothing scrolling sideways, with a quote checked and with gifts chosen by hand; every price on the screen; every figure named with the page's own heading; forty kitchens of seven-figure totals on the narrowest phone; and at 641, 768 and 1400 the tables, figures and boxes styled exactly as on his page served plainly.
- 56 checks on colour: the four Agility schemes, on a device set to light and to dark, desktop and phone. The page looks the same either way, every word of it can be read, and the menu reads as it does on any other page.
- On Andrew's computer: the copied files match the hand-off's, and the server file still parses.

- 52 checks on the rules themselves, against his engine: the groups class by class; a package that meets the rules priced to the cent as his engine prices it; packages that break them; gifts of each kind at UMRP; Bosch and Gaggenau; the check of a written quote; and 3,000 random packages.
- 37 checks in a browser on a package with no cooking: the totals, each line, the names of the totals, adding a range to put it back, a cooktop with no oven, a cooktop with a wall oven, a microwave alone, three kitchens, gifts chosen by hand, a phone, and the four schemes.
- On Andrew's computer, with BSH's real price list and NetSuite's real classes, printing counts only (`real-check.mjs`): 6,000 random packages, 1,449 that met the rules and 4,551 that broke them (after the 12/31 correction). Every one that met them came to his engine's numbers exactly. Every one that broke them had Thermador at full UMRP and the other brands untouched, and none came out under his builder total. Nothing but the group and NetSuite's class is added to a row of his list.

**12/31, the rules by class and the Promotion Maximizer screen:**

- 62 checks on the rules (was 52): the part each model plays, class by class; two columns of each kind; one refrigerator of each kind; one column alone; a list sent without parts.
- 85 checks in a browser on the new screen: the name, the Brand box, what is off the screen, the four cards, search, quantities, Gift by tap and by drag, the warning for too many gifts, gifts kept when a model is added, the upload button with the made-up quote, a phone, and the four schemes (every new word reads at 4.5 or better).
- The earlier browser checks were run again with the new screen on the page and still pass: 52, 37, 47 and 56.
- Gifts not earned (12/31, noon): 8 more checks on the rules file and 29 more in a browser: each way of placing too many, what is taken off the screen, the error's words, each way of putting it right, the phone and the four schemes. All earlier checks run again: 127 on the new screen, 52, 37, 47 and 56 on the older ones, 73 on the rules, 11 on the page as served.
- The dishwashers as gifts (12/31, noon): 11 more checks on the rules file (each offer's price and the gifts it takes, to his engine's totals) and 11 more in a browser (Gift once and again on a Sapphire and a Star Sapphire, to his page's own figures). 84 and 138 in all, and the older browser checks pass again.
- Gift credits (12/31, noon): 8 more browser checks (each offer on the tile and what it uses, a tap between them, not enough credits, the count beside Gift, two kitchens, his sentences in the new words and otherwise unchanged). 147 on the new screen in all; the older browser checks pass again (53, 37, 47, 56).
- Pictures (12/31, noon): 13 more browser checks and 3 more on the rules file, with made-up pictures: one that loads, one that does not, models with none, another brand's. Not tested: the real RetailDeck and website pictures, which are only in the live database.
- On Andrew's computer, with BSH's real price list and NetSuite's real classes, printing counts only: 6,000 random packages, 1,249 that met the rules and 4,751 that broke them. Every one that met them came to his engine's numbers exactly; every one that broke them had Thermador at full UMRP and none came out under his builder total. Cooking and refrigeration, read from NetSuite's classes, answered as his own rules do for all 6,000. The whole check differed from his on 7, each with the over-the-range microwave in it. Of the 393 Thermador models, 34 are a refrigerator on its own, 27 a column, 24 a range, 19 a cooktop or rangetop and 30 a wall oven. The dressed page, the menu and the server file were checked there too.

**Not tested:** the page with BSH's real price list (Cayden's notes list what it should say for the example quote), his own 62 reader checks (not run on Andrew's computer), the real server, and sign-in on the live site.
