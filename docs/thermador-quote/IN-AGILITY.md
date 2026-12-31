# Thermador Builder Quote in Agility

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
7. If a later hand-off changes the page so those additions no longer fit (the cost panel is renamed, say), the page is refused with a message rather than served with cost showing or without Agility's rules.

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

### The Preferred Builder check, on those groups

- Cooking has to be in the package: one model from the Cooking group.
- Three of the four groups.
- Four serialized pieces. This count is Cayden's, unchanged (a Pro range counts as 2, a hood and its blower as 1).

This is looser than Cayden's check in two places and tighter in one, and each follows from the groups as Andrew gave them:

- A cooktop or rangetop with no oven, or a microwave alone, is cooking. His check wanted a range, or a cooktop or rangetop with an oven.
- One column is refrigeration. His check wanted a bottom-freezer or two columns.
- An over-the-range microwave (MU30WSU) is cooking by its class. His check counted it as ventilation.

The gift rules (which purchases earn a gift) are the gift program's own and are not changed.

### When the rules are not met

- Every Thermador line is priced at full UMRP. The Builder column reads "none".
- A gift is worth its full UMRP value: a free item takes its UMRP off, half off is half of UMRP, an upgrade is UMRP less the fixed upgrade price.
- The total is named "Package, Thermador at full UMRP", at the top and in the last row, and one sentence in the Gifts panel says why.
- Bosch and Gaggenau lines are left as the form prices them. The rules are Thermador's, and Cayden's notes say the check does not cover those brands. A list with no Thermador on it is not changed at all.
- A quote that is dropped on the page is held to the same thing. A Thermador line at the builder price on a package that has not earned it is reported as "Builder price: Preferred Builder price, which this package has not earned", with the total it is under UMRP. His check passed such a quote.

The page is **Thermador Builder Quote** on the Sales menu, `/thermador-quote.html`. It has its own grant: give it to the sales team in User Admin.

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

- 49 checks on the rules themselves, against his engine: the groups class by class; a package that meets the rules priced to the cent as his engine prices it; packages that break them; gifts of each kind at UMRP; Bosch and Gaggenau; the check of a written quote; and 3,000 random packages.
- 35 checks in a browser on a package with no cooking: the totals, each line, the names of the totals, adding a range to put it back, three kitchens, gifts chosen by hand, a phone, and the four schemes.
- On Andrew's computer, with BSH's real price list and NetSuite's real classes, printing counts only (`real-check.mjs`): 6,000 random packages, 2,268 that met the rules and 3,732 that broke them. Every one that met them came to his engine's numbers exactly. Every one that broke them had Thermador at full UMRP and the other brands untouched, and none came out under his builder total. Nothing but the group and NetSuite's class is added to a row of his list.

**Not tested:** the page with BSH's real price list (Cayden's notes list what it should say for the example quote), his own 62 reader checks (not run on Andrew's computer), the real server, and sign-in on the live site.
