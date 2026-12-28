# Catalog Check: Website vs NetSuite

*Added 12/21. Andrew: "We need a wilsonappliance.com <--> NetSuite catalog mismatch alert function for sure". Asked which mismatches to be told about, he chose three: on the website and not in NetSuite; in stock and not on the website; brand or class differs. He left out "on the website, discontinued in NetSuite".*

**Purchasing → Catalog Check → Website vs NetSuite.** It is a second view of the page that was already there. The first view, NetSuite vs ePASS, is as it was. Anyone who can open Catalog Check can see both. Nothing on either view writes to NetSuite, ePASS or the website.

## What it reports

| Count | Means | What to do |
| --- | --- | --- |
| **On the website, not in NetSuite** | The website lists a model that NetSuite has no item for. On the website that model has no price, no stock and no buy button, only a quote. | Add the item in NetSuite, or have the website drop or correct the model number. |
| **In stock, not on the website** | A model with sealed stock, sold on the Express shop right now, that the website does not list. A shopper on the website cannot find it. | Have the website add it. |
| **Brand differs** | The website and NetSuite name a different brand for the same model. Aliases Catalog Check already knows (GE and GE Appliances, SZ and Sub-Zero) are not reported. | Correct whichever is wrong. |
| **Category differs** | The website files the model under a category whose other models nearly all sit in one NetSuite merch class, and this one sits in another. The row says which class "most are". | Correct the website's category or the item's merch class. |

| **Brand not in NetSuite** (added later on 12/21) | A brand on Website Brand Rules' brand sheet that NetSuite has no brand for. Andrew: "I need the brands to sync against the brands in NetSuite and a flag for when the brand doesn't exist in NetSuite", then "brand sync things should happen on the catalog sync." | Add the brand in NetSuite, or on the brand sheet pick NetSuite's name for it. See `docs/shop/brand-sheet.md`. |

A brand archived on Website Brand Rules is not flagged (12/21, evening): it is out of sight there, so it is not reported here. A brand row has the brand's name where a model would be. It is in the CSV and in the alert email like any other row. With no NetSuite brands on file, or the brand sheet unreadable, no brand is flagged and yesterday's are not announced again.

**Category differs needs no mapping to keep up.** A website category is judged once NetSuite classifies at least five of its models and four in five of them share a merch class. The table at the foot of the view, *Website category → NetSuite merch class*, shows every category and how cleanly it lands. A category split between classes is not judged at all.

A model number is matched with spacing, dashes and case ignored. A model the website knows by its name and NetSuite by its item number (Miele) is matched through NetSuite's display name, the way the stock lookup does it.

**Not reported:** a model on the website that NetSuite marks discontinued (not chosen); a brand held back from the website on *Website Brand Rules*, whose sealed units are not sold online and so are never "in stock" here.

## How Agility knows what the website lists

Best first. The line under the buttons says which one is in use.

1. **The website's own list.** A file the website publishes, with each model's brand and category. An executive sets its address on this view (**Website's list**). Agility reads it once a day and when **Read now** is pressed. It is believed for three days after the last good read. It is the only source for *Brand differs* and *Category differs*. The format is in `docs/shop/website-integration.md`, section 1e. Since 12/27 the list may also carry each model's page address, photo, title and barcode. Catalog Check does not use them: they are for Google's product file (`docs/shop/website-merchant-feed.md`).
2. **Until there is a list: what the website asks about.** Every product and category page on the website asks Agility's stock lookup about the models on it. Since 12/21 Agility remembers those model numbers, with no work on the website's side. A model asked about in the last 30 days counts as on the website. *In stock, not on the website* is only judged after a week of this, because before then Agility has seen too little of the site to say a model is missing from it.

Only requests from a browser on the website itself are remembered (wilsonappliance.com, www, and the test site). Only the model number is kept: nothing about the shopper, their address or what they did.

**If NetSuite's items are not on file** (never read from NetSuite or uploaded, or the read failed), nothing is reported and the view says so. Otherwise every model on the website would look missing.

## The alert

An executive lists who is emailed (**Email when something new shows up**, ten people at most). With nobody listed it is off, which is how it ships.

- Once a day, from 7 AM Central, and only when something is new since the last email.
- It lists what is new under each count, the first 25 of each, and links to this view. Model numbers and brands only.
- The first email after it is switched on lists everything standing that day.
- If the email cannot be sent, what was new stays new and goes out the next day. The view says the email did not go out.
- A morning when the shop's stock list is not ready does not announce yesterday's in-stock models again.

## Tested

On a local database with made-up models, brands and classes. Nothing was read from the internet and nothing was emailed.

- **The comparison and its tables** (69 checks): what is remembered from lookups and what is not (markup, a single letter, a lookup repeated within six hours); the website's list in three shapes, keeping only model, brand, category and type; an address that is not https, is on another site, carries a password or a port, or only looks like the website's, all refused; a failed read kept and shown without any inside detail; each count worked out by hand; a category of four models and one split 5 to 3 not judged; a model the website drops from its list no longer reported; a stale list set aside; no NetSuite items reporting nothing; the CSV, with a formula-like cell written as text; the alert with nobody listed, before 7 AM, sent once when two copies of the server run at the same moment, nothing new, one new model, the stock list missing for a morning, and email down.
- **In a browser** (75 checks): the first view beside the page as it was, word for word the same but for the two view buttons; the second view as a purchasing user with nothing from the website, with lookups, and with the list; as an executive, the address and the emails saved, refused and cleared; a brand with markup in it shown as text; the CSV; a user without the page refused everything; all four colour schemes at desktop and phone width, for contrast and for nothing running off the side.
- The routes were run as they are written in `server.js`, on a stand-in server.

**Also changed:** in the dark scheme the red and amber numbers on the tiles, and the red "differs" cells, were too dark to read on **both** views. They are lighter there now. The other three schemes are untouched.

## Not tested

- **The full server**, and the real stock lookup with the new line in it. The line was run inside a made-up lookup.
- **Real NetSuite items, real stock and the real website.**
- **A real email.**
- **How many real mismatches there are.** Expect the first look to be long.

## Where the code is

- `lib/website-catalog.js` (new): tables `website_models` and `website_catalog_settings`, made on first use; `noteWebsiteLookup`, `flushWebsiteLookups`; `parseSiteList`, `storeSiteList`, `checkListUrl`, `readSiteListFrom`, `maybeReadSiteList`; `compareWebsiteCatalog` (no database), `buildWebsiteCheck`, `websiteCheckCsv`; settings; `composeWebsiteAlert`, `runWebsiteAlert`.
- `lib/catalog-check.js`: `brandsAgree` is exported. Nothing else changed.
- `server.js`: `shopPartnerOriginOf`; one line in `GET /api/shop/stock`; `GET /api/catalog-check/website` and `.csv` (anyone with Catalog Check); `POST /api/catalog-check/website/settings` and `/read-list` (executives; settings changes are audited as `website_check_settings`, with how many people are listed and not who); a write once a minute and `websiteCheckHourly`.
- `catalog-check.html`: the two view buttons, `#viewEpass`, `#viewSite`; `#website` in the address opens the second view.

Both timers are safe when two copies of the server run during a deploy: a model written twice is one row, and the day's alert is claimed in one statement.
