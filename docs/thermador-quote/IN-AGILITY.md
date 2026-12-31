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
6. If a later hand-off changes the page so those additions no longer fit (the cost panel is renamed, say), the page is refused with a message rather than served with cost showing.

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

**Not tested:** the page with BSH's real price list (Cayden's notes list what it should say for the example quote), his own 62 reader checks (not run on Andrew's computer), the real server, and sign-in on the live site.
