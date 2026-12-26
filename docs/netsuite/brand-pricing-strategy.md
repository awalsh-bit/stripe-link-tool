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
- **Prices** shows each of the brand's levels with its rule in a few words: `UMRP price sheet`, `House Pro Builder 18% off UMRP · own cost`, `Online Price same as UMRP`. A level with no rule yet is dashed and says *not set*. A level that is not used is grey.
- A brand is **finished**, and ticked, when its cost is chosen and every one of its levels has a rule. The line under the title counts them: "46 brands · 7 finished · from NetSuite 2:40 PM".
- **Find a brand** looks in brand and supplier names. **Hide finished** leaves the brands with something still to set.
- **Refresh** reads NetSuite again. Otherwise the page uses the link's last read, which is kept ten minutes.

**A brand's levels** are the ones NetSuite has a price or a cost row at for that brand, any level a rule has been saved for, and **Online Price for every brand**, whether or not NetSuite has online prices for it yet. Items with no brand are left out.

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
| Price sheet | The supplier's sheet gives this price: an MSRP, a UMRP, a MAP, a builder program price | `sheet` |
| Same as | The same price as another of the brand's levels ("Builder UMRP") | `same`, the level |
| Percent off | A percent under another level ("discount from MAP") | `off`, the percent, the level |
| Percent over | A percent above another level | `over`, the percent, the level |
| Cost plus | Cost × (1 + percent). 28% on a $1,000 cost is $1,280.00. | `plus`, the percent |
| Margin | Cost ÷ (1 − percent), Trey's way for an accessory with no MAP. 22% on a $1,000 cost is $1,282.05. | `margin`, the percent |
| Not used | The brand does not use this level | `none` |

- **Cost plus and Margin show a round example** under the percent, so one is not mistaken for the other.
- **Has its own cost** marks a level where the supplier gives a different cost, as a builder program does. A cost-plus or margin rule on such a level means that level's cost. Without the tick the level uses the brand's cost.
- **Add a level** lists NetSuite's levels the brand does not have yet. A level added and left *Not set* is not kept.
- **Copy from** lists the brands that have rules. It lays that brand's cost and level rules over this one, adding any level this brand lacks, and saves nothing until Save. The note is not copied. It is meant for brands of one supplier that share a program.
- **Note**, up to 500 characters, for what a rule cannot say.

**What is refused, in words:** a percent off or a margin that is not between 0 and 100; a cost plus or percent over that is not above 0 (up to 500); a level that follows no level, itself, or a level that is not used; two levels that follow each other; a brand or a level NetSuite does not have.

A brand whose every choice is taken back off is removed from the table.

## Names

- A brand is the same brand whatever its capitals, spaces and punctuation, and "&" is "and". It is saved under NetSuite's spelling.
- A level is known by NetSuite's number for it and shown under NetSuite's name, so renaming a level in NetSuite renames it here.
- **A brand with rules that NetSuite no longer lists** (renamed there, or its prices taken off) stays on the page, last, marked *Not in NetSuite*, and can still be edited.

## When NetSuite is not answering

The page says so, with NetSuite's reason, and lists the brands that already have rules, A to Z, with the levels saved for them. They can still be edited. A brand with no rules cannot be started and no level can be added, because neither can be checked. Nothing is ticked finished, since what is left to set cannot be known. **Saving never waits on NetSuite**: it checks the brand and the levels against the link's last read.

## Choices made that Andrew may want different

1. **Rules only for the first version.** No worked prices on the page beyond the two round examples.
2. **Executives only.**
3. **Online Price is on every brand's list**, so every brand needs an online rule (or *Not used*) to be finished.
4. **The cost is one choice per brand**, with *Has its own cost* per level, instead of a full cost rule for every level.
5. **Both "Cost plus" and "Margin"** are offered, because ePASS priced accessories by margin and "cost plus" usually means a markup.
6. **Not here yet:** rounding (to .99, to the dollar), a fall-back for a model the sheet gives no price for, effective dates, and any rule below the brand (by class or by model).

## What comes next

- **The 2027 item build.** `ns-data/EPASS-IMPORT-METHODS.md` (on Andrew's computer, not in the repo) is Trey's method by supplier. These rules are meant to replace the part of it that ePASS did inside its brand attributes: for each brand and level, where the price comes from and which cost goes with it.
- **The website.** Website Brand Rules already has, per brand, a strikethrough price (MSRP, UMRP) and a selling price (MSRP, UMRP, MAP), saved and not live ([../shop/brand-sheet.md](../shop/brand-sheet.md)). Its open questions were where an MSRP would come from and how to tell a UMRP from a MAP. With each brand's levels ruled here and priced in NetSuite, the answer is the NetSuite level of that name, and Online Price is the level for what the website sells at.
- **Reading prices.** The link reads counts today. Showing or sending a price needs a new read in `lib/netsuite-reads.js`, and the shop's rule stands: a price the manufacturer does not let us advertise is never sent to a shop page.

## Tested

Locally: a stand-in for NetSuite, an empty local Postgres, made-up brands, suppliers and levels. Nothing reached NetSuite and nothing was sent anywhere.

- **The library** (62 checks): the table made on first use; brands under suppliers; items with no brand left out; the online level added once; each way of pricing a level; names taken from NetSuite, never from the sender; the same rules saved twice changing nothing; "&" and "and"; a level added by hand; every refusal and its wording; percent edges; a chain of levels and a circle of them; a brand emptied and removed; NetSuite not answering; a brand NetSuite drops; a read with no suppliers; no online level; nothing kept that is a price or a cost.
- **In a browser** (157 checks), with the two routes run from the same text that is in `server.js`: the list before anything is set; the drawer and its eight choices; the two examples; Escape and a click outside with and without changes; refusals shown in the drawer; Save, the row afterwards, the audit entry, a reload; Cancel; a level set to Not used; Add a level; Copy from; Find a brand; Hide finished; a brand cleared back to nothing; NetSuite refusing, coming back, and not set up; saving while NetSuite is away, and saving asking NetSuite nothing; a member and someone signed out refused; the menu; four colour schemes at phone and desktop width, the list and the drawer: readable, nothing off the side, buttons big enough, Save in reach; 320, 768 and 1720 wide.
- **At real size**: 46 made-up brands under 14 made-up suppliers, four colour schemes at 390, 768, 1280 and 1720 wide, list and drawer: no problems.
- **What should not change**: NetSuite Link's own checks (100 library, 79 browser) pass on the two files this touched, `lib/netsuite-reads.js` and `internal-shell.js`.
- **Read as a user**: every word on the page and in the drawer, as an executive, on a phone and a desktop.

### Not tested

- **The real NetSuite and the real brands.** The page has not been opened against the live link.
- The full `server.js` start, so the page's place in User Admin and the executive guard on the page itself are read from the code (they copy NetSuite Link line for line), not run.
- Two executives saving the same brand at once: the last save wins, whole.

## Where the code is

- `lib/brand-pricing.js` (new): table `brand_pricing_rules` (`brand_key`, `brand`, `data`, `updated_by`, `updated_at`), made on first use; `listBrandPricing()`, `saveBrandPricing()`, `brandPricingView()`, `PRICE_KINDS`, `COST_FROM`, `brandPricingKey()`.
- `lib/netsuite-reads.js`: `NO_BRAND` is exported; `netsuitePriceLevelsKept()` hands back the last read without asking NetSuite.
- `server.js`: `GET` and `POST /api/brand-pricing`, executives only; the page in `INTERNAL_PAGE_PATHS`, `EXECUTIVE_ONLY_PAGE_PATHS` and `PAGE_LABELS`. Audit: `brand_pricing_set` and `brand_pricing_cleared`, each with the brand, what it was and what it is now.
- `brand-pricing.html` (new); the Admin menu in `internal-shell.js`; the version note `brand-pricing-strategy`.
- What a saved brand looks like in `data`: `{ "cost": { "from": "sheet", "lessSpa": false }, "levels": [{ "id": "12", "name": "UMRP", "kind": "sheet", "ownCost": false }, { "id": "8", "name": "…", "kind": "off", "ownCost": true, "pct": 18, "base": "12" }], "note": "" }`.
