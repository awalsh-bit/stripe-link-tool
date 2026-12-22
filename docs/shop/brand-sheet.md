# Website Brand Rules: the brand sheet

*Added 12/21. Andrew, with two workbooks of Trey's: "I want the brand rules page to have all of the columns from Trey's spreadsheet including the links to the brand page and the distributor sites and I want to control pricing like all of those columns".*

**Sales → Website Brand Rules.** One row per brand. Anyone who can open the page can change it.

## One table (12/21, later the same day)

Andrew, with the page live and the sheet empty: "brand rules - it looks like nothing was loaded. I want to enhance the brand rules to include the brand sheet as the columns and use that on wilsonappliance.com". Then, with a screenshot of the empty sheet and its Import workbook button: "there's no need to import going forward - the brand rules for the website should be consistently updated only in Agility going forward".

- **The grid and the sheet are one table now.** Each brand has one row: what it shows on the website and whether promo codes leave it out (the grid's two settings, [brand-grid.md](brand-grid.md)), then the sheet's columns.
- **Every brand is there**: the brands the shop has a name for, and any brand on the sheet that the shop does not sell. A brand is shown once, under the shop's name for it, whatever other name it goes by.
- **What it shows** is a list of the four steps. Showing less saves at once. Showing more asks first, as the grid did. The requests are the grid's own, unchanged.
- **Trey's workbook is brought in once.** The button is there until a workbook has been brought in, and then it is gone: the rules are kept on this page from then on. See *Bringing the workbook in*.
- **The website reads the rules** from `GET /api/shop/brand-rules`: see *What the website reads*.

## What Andrew settled, 12/21

Put to him as three points, his answers in capitals:

- Every column from Trey's sheet as a column you can edit, filled from his 81 rows, with the links clickable: "GOOD".
- Leave out the sign-in name and password columns: "AGREED".
- The four pricing columns: "START THEM ALL ON AND WITH MAP CHECKED AND WE'LL EDIT FROM THERE".

Then: "I need the brands to sync against the brands in NetSuite and a flag for when the brand doesn't exist in NetSuite", and "I think that brand sync things should happen on the catalog sync."

## The columns

| Group | Columns |
| --- | --- |
| Source | NetSuite brand, Distributor / direct |
| Website | Lifestyle images approved (Yes, Pending, No), Needs landing page, Add to site, Brand page |
| Carries | Appliances indoor, Appliances outdoor, Cabinetry indoor, Cabinetry outdoor, Sinks / faucets, Countertops, Hardware |
| Pricing | Display pricing on site, Display MSRP, Display UMRP, Display MAP |
| Links | Digital asset link, 2nd digital asset link, Note |
| Sales rep | Sales rep, Rep email, Rep phone |

- **A tick or a choice saves at once.** Words and links are changed in the box that **Edit** opens beside the brand.
- **A link is clickable** when it starts with `http`, shows the site it goes to, and opens in its own tab. Anything else typed in a link box stays as words (the workbook has a few, such as the name of a portal).
- **Brand page** and **NetSuite brand** are not in the workbook. They start blank.
- **Add a brand** puts a row on the sheet. **Remove from the sheet**, in the Edit box, takes one off. A brand the shop sells stays on the list either way; only what the sheet held about it goes.

## Never in Agility: sign-in names and passwords

Trey's workbook has columns with the sign-in names and passwords for the makers' asset libraries. **They are not read, stored or shown.** The reader drops a column by its heading (Login, PW, password, user name) before it looks at a single cell, and says how many it dropped. A link that carries a name and password inside it is not kept either. Keep those in a password manager.

## Pricing: where every brand starts, and what it does today

**Every brand starts with Display pricing on site ticked and Display MAP ticked**, MSRP and UMRP unticked. The workbook's own pricing ticks are not read: all 81 were unticked there, and following them would have taken every price off the website.

**The four switches do not change anything yet.** The group is headed *Pricing · not live yet* on the page. They are saved and audited, and the website's stock lookup does not read them. Wiring them is the next piece, and it needs these settled first:

- With pricing off for a brand: no price on the website at all, or "See price in cart" for what is in stock?
- Whether Agility can tell a UMRP from a MAP. The nightly price file gives one advertised floor per model.
- Where an MSRP would come from. NetSuite's base price is the likely source and has not been checked against real items.

Until then **What it shows**, the first column, is still what decides what a brand shows.

## Bringing the workbook in

**Import workbook** takes the `.xlsx` as it is. It reads the sheet named *Brands*, or the first sheet. **It is offered until a workbook has been brought in once** (Andrew 12/21: "there's no need to import going forward"). A tick made on the page before then does not take the button away; a load does. Each load is one line in `website_brand_sheet_loads`: when, who, how many brands.

- A brand not on the sheet is added, on the starting pricing.
- **A brand the shop already has goes on that brand's row**, whatever the workbook calls it (the workbook's "Kitchen Maker" on the shop's "Kitchen Maker Appliances"). If two workbook rows are the same shop brand, the first takes the row and the others keep their own names.
- A brand already on the sheet has the workbook's columns put back as the workbook has them. Its pricing switches, its NetSuite brand and its brand page are left as they are.
- The line beside the button says what happened: "81 brands read: 76 added, 5 updated. 3 sign-in and password columns were not read."
- A heading the reader does not know is named there, so a new column in the workbook is noticed.

Trey's workbook as attached on 12/21, read by this reader in the test workspace: 81 brands; images approved 63 yes, 9 pending, 9 no; 76 need a landing page; 8 marked add to site; 60 with an asset link; 3 with a sales rep. Three columns left out as sign-in or password, four as pricing, none unknown. **The workbook has not been brought into Agility from here**: nothing in this workspace can write to the live database, and the workbook's asset links and rep contacts do not belong in the repo. It is one click on the page, once, by someone who has the file.

The route still answers after the button has gone (`POST /api/shop/brand-sheet/import`), for the day a load has to be repeated.

## What the website reads

`GET https://shop.wilsonappliance.com/api/shop/brand-rules`, no key, callable from the website's addresses like the stock lookup. Written up for the website in `website-integration.md`, section 1f.

- One entry per brand, the same rows as the page: `brand`, `shows` (`none`, `open_box`, `map`, `any`), `promoCodes`, `lifestyleImagesApproved`, `needsLandingPage`, `addToSite`, `brandPage`, `carries` (the seven ticks) and `pricing` (the four switches).
- **Not sent:** the distributor, the asset links, the note, the sales rep, the NetSuite brand, who changed the row. Those are for Wilson's team.
- `pricingLive: false` says the four pricing switches are not followed by the stock lookup yet.
- Held for a minute on the server, so a change on the page is in the answer within about a minute. A load of the workbook is in it at once.

## Against NetSuite's brands

Each brand is shown beside NetSuite's brand of the same name (capitals, spaces and punctuation aside). Where NetSuite spells it another way, pick NetSuite's name for it in the Edit box (**NetSuite brand**), and the two are tied.

- **A brand NetSuite has no brand for is flagged "Not in NetSuite"** on its row. **Only brands not in NetSuite** lists them.
- **Catalog Check counts them** on its Website vs NetSuite view, as *Brand not in NetSuite*, and the daily alert email names a new one. See `docs/purchasing/website-vs-netsuite.md`.
- NetSuite's brands are the brands on the NetSuite items last uploaded. With none on file, nothing is flagged.
- The answer also carries NetSuite's brands that have no row on the sheet (`netsuite.notOnSheet`). No screen lists them yet.

## Tested

On a local database with made-up brands. Nothing was sent anywhere.

- **The sheet's code** (34 checks): a made-up workbook with sign-in and password columns, a repeat brand, a row with no brand, a wrapped link, a link with a password in it and an unknown column; every brand starting on pricing on and MAP; an edit changing only what was sent; a bad choice refused; importing again keeping pricing and the brand page; NetSuite's brands counted once whatever the spelling; a brand matched by name, flagged, and tied by hand. Then Trey's real workbook, for counts only, with a check that none of its sign-in or password values is anywhere in what was read.
- **Catalog Check's code** (74 checks, 5 new): the brand count, the row, the CSV, the alert email naming a brand, and no brand flagged with no NetSuite brands on file.
- **In a browser** (64 checks): import; the flags; the starting pricing; a link; markup in a note shown as text; nothing secret on the page or in the server's answer; ticks and choices saving and surviving a reload; the Edit box; picking NetSuite's name clearing the flag; add and remove; a file that is not the workbook; a user without the page; Catalog Check's tile and row; all four colour schemes at desktop and phone width, with the sheet scrolling in its own box and the brand names staying put.
- The routes were run as written in `server.js`, on a stand-in server.

### The one table and the website's call (12/21)

- **In a browser** (47 checks), on a stand-in with the routes as written in `server.js`: one table under one heading; before a load, the shop's brands with their steps and promo boxes as set; a tick made before the load leaving the button there and landing on the same row as the workbook's; after the load the workbook's brands joined to the shop's, each once, and the button gone, still gone after a reload; showing less saving at once and showing more asking first, each with the request the grid has always made; a setting on a brand the shop does not sell; both filters; ticks, a link and a step surviving a reload; add and remove; the website's call listing every brand once with what was just set, and none of the distributor, asset links, note, rep or editor in it; someone without the page refused; all four colour schemes at desktop and phone width with the brand names staying put while the columns scroll.
- **The sheet's code**: the 34 earlier checks pass unchanged on the new file, and 6 new ones: a hand-saved row is not a load, a load is remembered, and a hand-set tick is kept through it.

## Not tested

- The full server. The real NetSuite brands. Trey's workbook through the page (only through the reader). The real shop brand list, so how many of Trey's 81 names fall on a shop brand's row is not known. The website calling `/api/shop/brand-rules`.
- **The pricing switches against the website**, because they are not wired.

## Where the code is

- `lib/website-brand-sheet.js` (new): table `website_brand_sheet`, made on first use; `BRAND_SHEET_FIELDS`, `PRICING_START`; `listBrandSheet`, `saveBrandSheetRow`, `removeBrandSheetRow`; `brandRowsFromWorkbook`, `importBrandSheet`, `brandSheetLoaded` (table `website_brand_sheet_loads`); `listNetsuiteBrands`, `matchBrandSheet`.
- `lib/website-catalog.js`: `brand_not_in_netsuite`, `brandSync`.
- `server.js`: `GET` / `POST /api/shop/brand-sheet`, `DELETE /api/shop/brand-sheet/:brand`, `POST /api/shop/brand-sheet/import`, behind the Website Brand Rules or Online Shop Orders grant. Audited as `brand_sheet_set`, `brand_sheet_added`, `brand_sheet_removed`, `brand_sheet_imported`. `GET /api/shop/brand-rules` (`brandRulesForWebsite`), public on the shop host, in `SHOP_PARTNER_PATH` and `SHOP_PUBLIC_API_PREFIXES`, on the stock lookup's rate limit.
- `website-brand-rules.html`: the one table (`join`, `drawSheet`, `saveShows`, `saveSheet`) and its Edit box. `catalog-check.html`: the sixth tile.
