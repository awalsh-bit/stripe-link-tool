# Website Brand Rules: the brand sheet

*Added 12/21. Andrew, with two workbooks of Trey's: "I want the brand rules page to have all of the columns from Trey's spreadsheet including the links to the brand page and the distributor sites and I want to control pricing like all of those columns".*

**Sales → Website Brand Rules → Brand sheet**, under the grid. One row per brand. Anyone who can open the page can change it.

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
- **Add a brand** puts a row on the sheet. **Remove from the sheet**, in the Edit box, takes one off.

## Never in Agility: sign-in names and passwords

Trey's workbook has columns with the sign-in names and passwords for the makers' asset libraries. **They are not read, stored or shown.** The reader drops a column by its heading (Login, PW, password, user name) before it looks at a single cell, and says how many it dropped. A link that carries a name and password inside it is not kept either. Keep those in a password manager.

## Pricing: where every brand starts, and what it does today

**Every brand starts with Display pricing on site ticked and Display MAP ticked**, MSRP and UMRP unticked. The workbook's own pricing ticks are not read: all 81 were unticked there, and following them would have taken every price off the website.

**The four switches do not change anything yet.** The group is headed *Pricing · not live yet* on the page. They are saved and audited, and the website's stock lookup does not read them. Wiring them is the next piece, and it needs these settled first:

- With pricing off for a brand: no price on the website at all, or "See price in cart" for what is in stock?
- Whether Agility can tell a UMRP from a MAP. The nightly price file gives one advertised floor per model.
- Where an MSRP would come from. NetSuite's base price is the likely source and has not been checked against real items.

Until then the grid above the sheet is still what decides what a brand shows.

## Bringing the workbook in

**Import workbook** takes the `.xlsx` as it is. It reads the sheet named *Brands*, or the first sheet.

- A brand not on the sheet is added, on the starting pricing.
- A brand already on the sheet has the workbook's columns put back as the workbook has them. Its pricing switches, its NetSuite brand and its brand page are left as they are.
- The line beside the button says what happened: "81 brands read: 76 added, 5 updated. 3 sign-in and password columns were not read."
- A heading the reader does not know is named there, so a new column in the workbook is noticed.

Trey's workbook as attached on 12/21, read by this reader in the test workspace: 81 brands; images approved 63 yes, 9 pending, 9 no; 76 need a landing page; 8 marked add to site; 60 with an asset link; 3 with a sales rep. Three columns left out as sign-in or password, four as pricing, none unknown. **The workbook has not been imported into Agility: that is done on the page after the push.**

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

## Not tested

- The full server. The real NetSuite brands. Trey's workbook through the page (only through the reader).
- **The pricing switches against the website**, because they are not wired.

## Where the code is

- `lib/website-brand-sheet.js` (new): table `website_brand_sheet`, made on first use; `BRAND_SHEET_FIELDS`, `PRICING_START`; `listBrandSheet`, `saveBrandSheetRow`, `removeBrandSheetRow`; `brandRowsFromWorkbook`, `importBrandSheet`; `listNetsuiteBrands`, `matchBrandSheet`.
- `lib/website-catalog.js`: `brand_not_in_netsuite`, `brandSync`.
- `server.js`: `GET` / `POST /api/shop/brand-sheet`, `DELETE /api/shop/brand-sheet/:brand`, `POST /api/shop/brand-sheet/import`, behind the Website Brand Rules or Online Shop Orders grant. Audited as `brand_sheet_set`, `brand_sheet_added`, `brand_sheet_removed`, `brand_sheet_imported`.
- `website-brand-rules.html`: the Brand sheet card and its Edit box. `catalog-check.html`: the sixth tile.
