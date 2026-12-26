# Brand Pricing Strategy

*Andrew, 12/26/2026, answering the questions in the ePASS import write-up: "I think we need a brand pricing strategy page. Can you pull the price levels from NetSuite?" and "I think the pricing strategy page will be the best method for managing pricing because I want to pull the price levels from NetSuite that we've created by brand and then set either Builder UMRP, or cost plus, or discount from MAP, etc. I think we should use an online price too that could be flexible by brand depending on their restrictions." Later that day: "Let's do the Brand Pricing Strategy page. I think it will be critical to mapping the pricing into NetSuite in a digestible way and then cascading it to the website".*

**Admin → Brand Pricing Strategy** (`brand-pricing.html`). Executives only, because a rule can hold a percent over cost.

## What it is, today

**A place to write down, brand by brand, how each NetSuite price level is priced.** It is rules only:

- Nothing on the page changes a price in NetSuite, in ePASS or on the shop.
- No price and no cost is kept. A rule is a choice and, for some choices, a percent.
- Nothing reads the rules yet. They are for the 2027 item build, and after that for the website (see *What comes next*).

The brands, their suppliers and their levels come from NetSuite through the link ([agility-link.md](agility-link.md)). The rules are Agility's own.

## The list

One row per NetSuite brand, under its supplier, the same grouping as NetSuite Link's *By brand*.

- **Cost** says where the brand's cost comes from.
- **Prices** shows each of the brand's levels with its rule in a few words: `UMRP from the sheet`, `Wilson Price (Base Price) sheet UMRP`, `House Pro Builder 18% off UMRP · own cost`, `Online Price same as UMRP`. A level with no rule yet is dashed and says *not set*. A level that is not used is grey. A level RetailDeck fills is shaded and says *RetailDeck*.
- A brand is **finished**, and ticked, when its cost is chosen and every one of its levels has a rule. The levels RetailDeck fills do not count. The line under the title counts them: "46 brands · 7 finished · from NetSuite 2:40 PM".
- **Find a brand** looks in brand and supplier names. **Hide finished** leaves the brands with something still to set.
- **Refresh** reads NetSuite again. Otherwise the page uses the link's last read, which is kept ten minutes.

**A brand's levels** are the ones NetSuite has a price or a cost row at for that brand, any level a rule has been saved for, and **Base Price, Online Price and Employee Price for every brand**, whether or not NetSuite has those prices for it yet. Items with no brand are left out.

*Andrew, 12/26/2026, asked whether Base Price should be listed on every brand the way Online is: "yes, every product needs a base price". A minute later: "same with employee price, every item needs one".* Until then a brand with no Base Price in NetSuite (Whirlpool's and GE's families, Sub-Zero, Wolf) did not show the level unless it was added by hand. Base is NetSuite's level number 1; the page finds it by "Base Price" in its name, Online Price by a name starting "Online" and Employee Price by a name starting "Employee".

## Edit: one brand's rules

**Edit** opens a drawer, down the right side on a desktop and up from the bottom on a phone. Everything in it is saved together with **Save**. **Cancel** throws the changes away. Escape, or a click outside, closes the drawer only when nothing has changed; otherwise it says "Save or Cancel."

**Cost**

| Choice | Meaning |
| --- | --- |
| Not set | Not chosen yet |
| Price sheet | The cost on the supplier's sheet |
| Lower of sheet and quote | The lower of the sheet's cost and a quote. Whirlpool's AO3 and GE's meet-comp are quotes (Andrew, 12/26: "MC and quote is the primary method we get pricing from GE that's actually good"). |
| Less SPA (a tick) | An off-invoice allowance comes off after that |

**Prices**, one box per level, with how many of the brand's items NetSuite has priced at it and how many have a cost row (Purchase Rate Mapping):

| Choice | Meaning | Kept as |
| --- | --- | --- |
| Not set | No rule yet | nothing |
| Sheet price | The manufacturer's sheet gives this price, and a second list says which of the sheet's prices: **MSRP, UMRP, MAP or Program price** (a builder or trade program's price). See *Where a sheet price comes from*. | `sheet`, and `sheet`: `msrp`, `umrp`, `map` or `program` |
| Same as | The same price as another of the brand's levels ("Builder UMRP") | `same`, the level |
| Percent off | A percent under another level ("discount from MAP") | `off`, the percent, the level |
| Percent over | A percent above another level | `over`, the percent, the level |
| Cost plus | Cost × (1 + percent). 28% on a $1,000 cost is $1,280.00. | `plus`, the percent |
| Margin | Cost ÷ (1 − percent), Trey's way for an accessory with no MAP. 22% on a $1,000 cost is $1,282.05. | `margin`, the percent |
| Not used | The brand does not use this level | `none` |

- **Cost plus and Margin show a round example** under the percent, so one is not mistaken for the other.
- **Sheet price starts on the level's own price** where the level is named for one: the MSRP level on MSRP, UMRP on UMRP, MAP on MAP, a builder or trade level on Program price. Base, Online and the rest start on *Pick a price*.
- **Has its own cost** marks a level where the supplier gives a different cost, as a builder program does. A cost-plus or margin rule on such a level means that level's cost. Without the tick the level uses the brand's cost.
- **Add a level** lists NetSuite's levels the brand does not have yet. A level added and left *Not set* is not kept.
- **Copy from** lists the brands that have rules. It lays that brand's cost and level rules over this one, adding any level this brand lacks, and saves nothing until Save. The note is not copied. It is meant for brands of one supplier that share a program.
- **Note**, up to 500 characters, for what a rule cannot say.

**What is refused, in words:** a sheet price with no price picked; a percent off or a margin that is not between 0 and 100; a cost plus or percent over that is not above 0 (up to 500); a level that follows no level, itself, or a level that is not used; two levels that follow each other; a brand or a level NetSuite does not have.

A brand whose every choice is taken back off is removed from the table.

## Where a sheet price comes from

*Andrew, 12/26/2026, with the page live: "For brand pricing strategy - I'm confused where the price sheet price is going to come from?"*

**Not from this page.** The page does not read a price sheet and holds no price. *Sheet price* records that the manufacturer sets that level's number and nothing works it out. The number itself arrives when a sheet is turned into NetSuite prices: the manufacturer's file goes into `ns-data/mfg raw price sheets/<year>/`, a review workbook is built from it for Andrew to check, and the checked numbers are loaded into NetSuite (`ns-data/EPASS-IMPORT-METHODS.md`, section 8, for the first one).

Until 12/26 afternoon the choice read *Price sheet* and did not say which of the sheet's prices. That was clear for a level named UMRP and a guess for Base or a builder level. It now says which, so the rule can be followed by whoever, or whatever, builds the prices: Base = the sheet's UMRP; a builder level = the sheet's program price.

A rule saved before then reads *sheet price* on the list. Opening the brand fills in the level's own price where its name gives one, and saving keeps it.

## Levels RetailDeck fills

*Andrew, 12/26/2026: "NMG Retail, Best Buy, and Home Depot are auto pulled from the RWS Retail deck feed. NetSuite integrated it in a similar way that we already did, so those shouldn't have conflicting options in the strategy, just pull the info out of retail deck".*

- **NMG Retail Price, Home Depot and Best Buy take no rule.** On the list they are shaded and say *RetailDeck*. In the drawer they say *From RetailDeck* and offer nothing to choose.
- **They do not count** toward a brand being finished.
- **Another level can follow one**: "Online Price 3% off Home Depot". They are in the lists of *Same as*, *Percent off* and *Percent over*, and one can be added to a brand that has no prices there yet so that it can be followed.
- **A rule sent for one is dropped**, and a rule saved on one before 12/26 afternoon is no longer shown and goes the next time the brand is saved.
- They are known by NetSuite's name for the level (`FEED_LEVELS` in `lib/brand-pricing.js`). A new retailer's level from the same feed has to be added there.

## Names

- A brand is the same brand whatever its capitals, spaces and punctuation, and "&" is "and". It is saved under NetSuite's spelling.
- A level is known by NetSuite's number for it and shown under NetSuite's name, so renaming a level in NetSuite renames it here.
- **A brand with rules that NetSuite no longer lists** (renamed there, or its prices taken off) stays on the page, last, marked *Not in NetSuite*, and can still be edited.

## When NetSuite is not answering

The page says so, with NetSuite's reason, and lists the brands that already have rules, A to Z, with the levels saved for them. They can still be edited. A brand with no rules cannot be started and no level can be added, because neither can be checked. Nothing is ticked finished, since what is left to set cannot be known. **Saving never waits on NetSuite**: it checks the brand and the levels against the link's last read.

## Choices made that Andrew may want different

1. **Rules only for the first version.** No worked prices on the page beyond the two round examples.
2. **Executives only.**
3. **Base Price, Online Price and Employee Price are on every brand's list**, so every brand needs a rule for each to be finished. Any of them can still be set to *Not used*; the page does not stop that.
4. **The cost is one choice per brand**, with *Has its own cost* per level, instead of a full cost rule for every level.
5. **Both "Cost plus" and "Margin"** are offered, because ePASS priced accessories by margin and "cost plus" usually means a markup.
6. **Not here yet:** rounding (to .99, to the dollar), a fall-back for a model the sheet gives no price for, effective dates, and any rule below the brand (by class or by model).

## What comes next

- **The 2027 item build.** `ns-data/EPASS-IMPORT-METHODS.md` (on Andrew's computer, not in the repo) is Trey's method by supplier. These rules are meant to replace the part of it that ePASS did inside its brand attributes: for each brand and level, where the price comes from and which cost goes with it.
- **The website.** Website Brand Rules already has, per brand, a strikethrough price (MSRP, UMRP) and a selling price (MSRP, UMRP, MAP), saved and not live ([../shop/brand-sheet.md](../shop/brand-sheet.md)). Its open questions were where an MSRP would come from and how to tell a UMRP from a MAP. With each brand's levels ruled here and priced in NetSuite, the answer is the NetSuite level of that name, and Online Price is the level for what the website sells at.
- **Reading prices.** The link reads counts today. Showing or sending a price needs a new read in `lib/netsuite-reads.js`, and the shop's rule stands: a price the manufacturer does not let us advertise is never sent to a shop page.

## Tested

Locally: a stand-in for NetSuite, an empty local Postgres, made-up brands, suppliers and levels. Nothing reached NetSuite and nothing was sent anywhere.

- **The library** (81 checks): the table made on first use; brands under suppliers; items with no brand left out; the online level added once; each way of pricing a level; names taken from NetSuite, never from the sender; the same rules saved twice changing nothing; "&" and "and"; a level added by hand; every refusal and its wording; percent edges; a chain of levels and a circle of them; a brand emptied and removed; NetSuite not answering; a brand NetSuite drops; a read with no suppliers; no online level; nothing kept that is a price or a cost.
- **In a browser** (178 checks), with the two routes run from the same text that is in `server.js`: the list before anything is set; the drawer and its eight choices; the two examples; Escape and a click outside with and without changes; refusals shown in the drawer; Save, the row afterwards, the audit entry, a reload; Cancel; a level set to Not used; Add a level; Copy from; Find a brand; Hide finished; a brand cleared back to nothing; NetSuite refusing, coming back, and not set up; saving while NetSuite is away, and saving asking NetSuite nothing; a member and someone signed out refused; the menu; four colour schemes at phone and desktop width, the list and the drawer: readable, nothing off the side, buttons big enough, Save in reach; 320, 768 and 1720 wide.
- **At real size**: 46 made-up brands under 14 made-up suppliers, four colour schemes at 390, 768, 1280 and 1720 wide, list and drawer: no problems.
- **Sheet price and RetailDeck (12/26 afternoon)** are in those counts: a sheet price with none picked refused; each of the four kept; the level's own price filled in; a rule saved before the change still reading; the three market levels marked, not counted and offering nothing; a level following one; a rule sent for one dropped, by the page and straight to the server; the RetailDeck chips readable in all four schemes (the first try was too faint in red).
- **What should not change**: NetSuite Link's own checks (100 library, 79 browser) pass on the two files this touched, `lib/netsuite-reads.js` and `internal-shell.js`.
- **Read as a user**: every word on the page and in the drawer, as an executive, on a phone and a desktop.

### Not tested

- **The real NetSuite and the real brands.** The page has not been opened against the live link.
- The full `server.js` start, so the page's place in User Admin and the executive guard on the page itself are read from the code (they copy NetSuite Link line for line), not run.
- Two executives saving the same brand at once: the last save wins, whole.

## Where the code is

- `lib/brand-pricing.js` (new): table `brand_pricing_rules` (`brand_key`, `brand`, `data`, `updated_by`, `updated_at`), made on first use; `listBrandPricing()`, `saveBrandPricing()`, `brandPricingView()`, `PRICE_KINDS`, `SHEET_PRICES`, `COST_FROM`, `brandPricingKey()`, `brandPricingFeed()`.
- `lib/netsuite-reads.js`: `NO_BRAND` is exported; `netsuitePriceLevelsKept()` hands back the last read without asking NetSuite.
- `server.js`: `GET` and `POST /api/brand-pricing`, executives only; the page in `INTERNAL_PAGE_PATHS`, `EXECUTIVE_ONLY_PAGE_PATHS` and `PAGE_LABELS`. Audit: `brand_pricing_set` and `brand_pricing_cleared`, each with the brand, what it was and what it is now.
- `brand-pricing.html` (new); the Admin menu in `internal-shell.js`; the version note `brand-pricing-strategy`.
- What a saved brand looks like in `data`: `{ "cost": { "from": "sheet", "lessSpa": false }, "levels": [{ "id": "12", "name": "UMRP", "kind": "sheet", "ownCost": false, "sheet": "umrp" }, { "id": "8", "name": "…", "kind": "off", "ownCost": true, "pct": 18, "base": "12" }], "note": "" }`.
