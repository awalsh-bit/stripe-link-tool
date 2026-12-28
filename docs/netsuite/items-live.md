# Items come from NetSuite itself

*Andrew, 12/27/2026: "We need to use the NetSuite to Agility connection as the source of truth for items live now instead of the export. I know I had the import in the Ordering report but that can be retired now that the connection is live"*

## What it does

- **Agility reads NetSuite's items by itself, over the NetSuite link.** Nobody exports or uploads anything. An item made or changed in NetSuite is in Agility within about five minutes, or straight away with **Update now**.
- **It fills the same two tables the export's upload filled**, `netsuite_items` and `model_brand_map`, so every page that read them reads them still and none of them was changed: the Ordering Report, Brand Sales, the shop's buckets and Specs tab, Inventory Lookup, Catalog Check, Quote Follow-Up, Stock SKU Check, Website vs NetSuite, Capacity.
- **The Ordering Report's second card** now reads "From NetSuite · 23,062 items · checked 12/27/2026, 1:05 PM" with **Update now**. If NetSuite cannot be read, the card says when and why in red, with NetSuite's own reason, and when the items on file are from. The items on file stay as they are.
- **The export's upload is retired** on the Ordering Report and on the Upload Center: while the list comes from NetSuite, a whole item list is refused there with one sentence. On a server with no NetSuite link (a local start), both uploads work exactly as before and the card is drawn exactly as before.
- **Points still go in by file.** NetSuite has no Points field yet, so a file of model numbers and Points is still taken on the card, and Points on file stay through every read. Minutes in such a file are left out: Time (in minutes) is NetSuite's.

## How it stays up to date

| When | What is asked of NetSuite |
| --- | --- |
| Every five minutes (and about half a minute after a start) | One small question: how many items there are, the newest one's number, and when an item last changed. If the answer is the one kept from the last read, nothing more is asked. |
| When that answer differs, when six hours have passed, or when someone presses Update now | The items, 1,000 at a time; the suppliers' names; the Base Price level, 1,000 at a time. About 33 questions for 23,000 items, one at a time, each its own request so another page's question can go between two of them. |

Then, in Agility:

1. **The read must hold up beside what is on file**: at least nine in ten of the items, and of the items with a brand, with a supplier, with a type (once 200 are on file). A read that falls short is not taken, and the card says, for example, "NetSuite gave 2,104 items where 23,062 are on file. Nothing was changed."
2. **Only what differs is touched.** `syncNetsuiteItems` files each item under its number and, when its display name differs, under that too, as the upload did, and writes only the rows that are new, changed or gone. With nothing changed it writes nothing (a tenth of a second for 23,000 items locally).
3. **`model_brand_map`** (brand, description, merch category, class and subclass, supplier) is brought in line by the upload's own code whenever those rows differ from the last ones sent. As with an upload, a model that leaves NetSuite stays on the brand map, which Brand Sales needs for old sales.
4. **The pages are told** (the shop catalog, the inventory index and Catalog Check drop what they hold) and the read goes in the Activity Audit as `netsuite_items_read`, with who asked (a person, or the clock), how many were added, changed and removed, and up to twelve names of each. A read that moves nothing is not in the audit.

The rows from NetSuite are handed to the export's own reader under the export's own headings (`netsuiteItemsFromRows` in `lib/written-models.js`), so a width written `30"`, a capacity written `3.5/7.0`, or a supplier is treated one way whichever way it came in.

## What each field is in NetSuite

| The export's column | NetSuite |
| --- | --- |
| Model Number | `itemid` |
| Display Name | `displayname` |
| Type | the item's type as NetSuite shows it (Inventory Item, Service, Non-inventory Item, Other Charge, Discount, Kit/Package) |
| Brand | Brand (`custitem_waca_brand`), as shown |
| Short Description | `description` |
| Long Description | `custitem32`. The export had the column and nothing read it; since the second step on 12/27 it is filed on `netsuite_items` for the shop's product details (below). |
| Primary Finish (Color) | `custitem11` |
| Supplier | Primary Supplier (`custitem8`): the supplier's number and company name, "0021 ORourke Sales Company" |
| Merch Category, Class, Subclass | `cseg1`, `cseg2`, `cseg3`, as shown ("25 Laundry Appliances") |
| Base Price | the price at level 1, "Wilson Price (Base Price)". A selling price; no cost is read. |
| Nominal Capacity, Width, Height, Depth | `custitem18`, `custitem28`, `custitem27`, `custitem29` |
| ADA Compliant | `custitem14`, as shown |
| Time (in minutes) | `custitem_waca_appt_duration` |

Choices made, any of which Andrew may want different:

- **Inactive items are left out.** On 12/27 there were two, both named for deletion.
- **Discontinued is left unsaid**, as the export left it (it had no such column), so nothing about MAP on the shop changes. NetSuite's Lifecycle Status (Discontinued, Obsolete) is not read into it; that would be a decision about what the shop shows.
- **If the Agility Link role cannot read supplier records**, the item still gives the supplier's number, and the name already on file for that number is used. A supplier new since then shows as its number alone until the role can read suppliers.
- **Anyone with the Ordering Report can press Update now**, as anyone with it could upload.
- **Minutes pasted on Capacity's Settings** are replaced by NetSuite's at the next read, as an export's upload replaced them. Points pasted there stay.
- **`NETSUITE_ITEMS_LIVE=off`** in Render's settings goes back to the export's upload: nothing is read on a clock and both uploads are taken again.

## Everything else that was a copy of the export (12/27, 1:55 PM)

*Andrew, asked whether the shop's product details should come from NetSuite the same way: "Yes, let's get everything off the old export."*

Two more things in Agility were copies made from an items export. Both now come from the live list.

**The shop's product details** (the Details panel on a shop tile and on the landing page's best sellers) were `data/shop-product-details.json`, a one-time mapping on 11/12 of the Long Description column, for 161 models. Now:

- The Long Description is read with every item and filed on `netsuite_items`. `lib/shop-product-details.js` makes the same four things from it that the file held: the **headline** (its first part), three **features**, **more** (the rest) and the whole **description**. What the shop is sent has the same shape, so `shop.html` and the landing page were not changed.
- **Every model with a long description of two parts or more has details**, not only the 161. A model found under its display name has them too.
- **The three features are picked by rule.** On 11/12 they were picked by eye. The rule takes the first three parts that say something about the model (a capacity, a sound level, a named feature) and passes over the plain ones (how many cycles, temperatures or speeds; the controls; the handle; a reversible door; a drum light; the tub; Energy Star; RPM; ADA). With too few of the first kind it fills from the plain ones. Set on the 11/12 file's own text, the rule picks the same three as the eye on 68 of the 161 and at least two of the three on 144. The list of plain parts is `PLAIN` in the file, and is the place to change what is passed over.
- A change in NetSuite is on the shop within about six minutes: five for the look, one for the shop's own kept copy.
- **The file is still read, and used only when no long description is on file**: a server with no NetSuite link, or the minutes before the first read. An export's upload does not file long descriptions.
- All 161 models in the file have a long description in NetSuite today. 133 read as they did on 11/12; 28 were changed in NetSuite since, the Speed Queen fixes of 12/27 among them, and the shop now shows those.

**The promo code form's NetSuite items** (Online Shop Orders) were suggested from `data/netsuite-promo-items.json`, built 11/19 from the 11/17 export, joined with the item list. While the list comes from NetSuite the file is not read: the suggestions are the discount items on the live list. NetSuite has the same 26 today. **One thing is lost:** the file carried each discount's rate from the export's Base Price column, shown beside 13 names. NetSuite gives a discount's rate as a bare number that does not say whether it is dollars or percent, so it is no longer shown. Each of the 13 has the figure in its name ("Mailer $50", "Jenn-Air Curate 10%").

**Still kept by hand, because each is a decision and not a copy:**

- `MERCH_SUBCLASSES` and the shop's menu: which install set and which place in the menu a subclass gets (`docs/shop/merch-classes.md`). A subclass new in NetSuite arrives on its items by itself; it needs a place in that table before the shop's menu shows it.
- `data/shop-brand-names.json`: the ePASS brand code each NetSuite brand goes by, which NetSuite does not hold.

**No longer read by anything:** `items/Items10.csv` (the 11/17 export) and the two Brand Item Import workbooks beside it. They are left where they are for Andrew to remove.

## Safe to run twice

Two copies of the server run side by side during a deploy. Each asks its own questions; the filing is behind one database lock, so they go one after the other, and the second finds nothing to change. Only SELECTs are sent: this file has no call that can change NetSuite.

## Tested 12/27

Locally, against a stand-in for NetSuite (2,340 made-up items, so a read takes three pages) and an empty local Postgres. Nothing reached NetSuite from the tests.

- **99 checks on the library and the routes** (83 at the first step; 16 more for the long descriptions and the shop's details: the picking rule, a comma inside brackets, the file used when no long description is on file, the first read after an upload filling them and changing nothing else, a change in NetSuite reaching the details, and a list kept from before being read again once). The live read gives, item for item and field for field, the list the export's reader gives for an export of the same items. A read start to finish leaves both tables exactly as the export's upload left them, and again after an item is changed, made and made inactive in NetSuite. The new way of filing and the old leave the same table, with Points on file, a model gone, one changed and one new. One small question when nothing changed; a change seen at the next look; six hours; Update now; only a class changed. A read of 150 items where 2,331 are on file is not taken. Six ways NetSuite can fail (the role, busy, an error, an error part way through, prices unreadable, a field gone): each is said and nothing on file moves. Suppliers the role cannot read. Switched off, and no link: nothing is asked. What an upload is told. Someone without the page is refused before NetSuite is asked. The clock. Two at once.
- **186 checks in a browser** as a buyer who is not an executive, at 1280, 768, 390 and 320 wide in green, red, purple and dark: the card before a read, Update now, a refusal, a read that does not hold up, a Points file, an export refused, a tap on a phone, the keyboard; with no NetSuite link the three cards read and sit exactly as on the page as it was; every new word passes the contrast check (the red line needed its own colour in dark).
- **The export's reader before and after the change, on the real 11/17 export** (`items/Items10.csv`, 22,848 rows): the same list, item for item. **The two ways of filing, on the same real list**: the same 23,212 rows. Counts only were printed.
- **The new code's own questions against NetSuite itself**, through the chat's connection (read only): 6,298 of the 23,062 active items, from seven places in the list, and the whole Base Price level (6,010), put through the new reader and set beside the 11/17 export. Of the 6,064 items in both, 5,945 are the same in every field; model number, type and base price are the same on all 6,064; no supplier, category or brand is spelled a way the export did not spell it. The differences are items edited in NetSuite since 11/17 (49 descriptions, 66 suppliers filled in, 19 classes filled in, 31 widths). 234 of the sample were made since.
- **Not tested:** the read by Agility's own role. The chat's connection signs in as another role, so whether the Agility Link role can read every field, the suppliers and the Base Price level is first seen on Render: the card says which one it cannot. The real `server.js` start. How long a read takes on Render (about 33 requests, one at a time).

## Where the code is

- `lib/shop-product-details.js` (second step): `productDetailsFromLong`, `shopProductDetailsLive`, `shopProductDetails`. `server.js` calls the last in `loadShopDataFromDisk`, and `listPromoNetsuiteItems` skips its file while `netsuiteItemsLive()`.

- `lib/netsuite-items.js`: the questions, `readNetsuiteItems`, `readHoldsUp`, `refreshNetsuiteItems`, `netsuiteItemsStatus`, `netsuiteItemsUploadRefusal`, the clock, and the routes `GET` and `POST /api/written-models/items/live`. Table `netsuite_items_live` holds what is kept between reads (one row).
- `lib/written-models.js`: `netsuiteItemsFromRows` (the export's reader, apart from the file), `syncNetsuiteItems`, `netsuiteItemsOnFile`.
- `server.js`: one line adds the routes and starts the clock, after `POST /api/written-models/items`; that route and `POST /api/epass-uploads/model-catalog` each ask `netsuiteItemsUploadRefusal` first.
- `written-models.html`: `drawItemsLive`, `loadItemsLive`. `epass-uploads.html`: the catalog card's words.
