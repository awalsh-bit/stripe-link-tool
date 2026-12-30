# The NetSuite link: Agility reads from NetSuite, and sends it prices

*Andrew, 12/26/2026: "We need an Agility to NetSuite link. Maybe we do that now?" It came out of the 2027 price sheet work: he wants a Brand Pricing Strategy page that pulls "the price levels from NetSuite that we've created by brand".*

## What it does

- **Agility can ask NetSuite questions.** It signs in by itself, asks a SuiteQL `SELECT`, and gets rows back.
- **Since 12/27/2026 the item list every page uses comes from NetSuite this way**, read every few minutes, in place of the items export (*Andrew, 12/27: "We need to use the NetSuite to Agility connection as the source of truth for items live now instead of the export"*). See [items-live.md](items-live.md).
- **Since 12/27/2026 it can change three things in NetSuite, and nothing else.** Two are for prices (*Andrew, 12/27: "Yes build the step that sends it to NetSuite"*): an item's prices, and a Purchase Rate Mapping row, the cost that goes with a price. The third is an item's Lifecycle Status and Replacement Model (*Andrew, 12/27: "I think we should do that via the Model Replacements page in Agility"*; see [model-replacements.md](../sales/model-replacements.md)). Until 12/27 it was read-only. What holds it to those three:
  1. `lib/netsuite.js` has five calls and no others: the sign-in, the question, `netsuiteSetItemPrices()`, `netsuiteSetCostRow()` and `netsuiteSetItemLifecycle()`. Each of the last three goes to one fixed place and refuses anything that is not exactly its own kind of change before a word is sent: another kind of record, anything that is not a number where a number belongs, a price or cost of zero, a blank. There is no call that deletes.
  2. `suiteql()` refuses anything that is not a single `SELECT`, before it is sent.
  3. Only Brand Pricing Strategy's send calls the first two, from an executive's click, after every change has been shown ([brand-pricing-strategy.md](brand-pricing-strategy.md), *Sending to NetSuite*). Only *Send* on a row of Model Replacements calls the third, one model at a time, from a click by someone who can use that page. No change runs on a timer. (One read does: the item list, [items-live.md](items-live.md).)
  4. The NetSuite role it signs in with ("Agility Link") has View on everything but Items and Custom Record Entries.
- **The NetSuite Link page** (`netsuite-link.html`, executives only, in the Admin menu) shows whether the link works and the price levels it reads:
  - Connected, Not set up (with the names of the settings still needed) or Not working (with NetSuite's own reason).
  - **Check now** asks one small question (how many items). Opening the page checks by itself when the last check failed or is over ten minutes old.
  - **Price levels**, by level and by brand: how many items carry a price at each level, and how many have a cost row in Purchase Rate Mapping. Counts only. No price, no cost and no customer is read or shown on this page.
  - **By brand is grouped by assigned supplier** (*Andrew, 12/26/2026: "can you group the brand view by assigned supplier please? looks a mess right meow"*). A brand's supplier is the Primary Supplier on its items (`custitem8`); if a brand's items name more than one, it goes under the one most of them carry. Suppliers are A to Z by name with their number beside it, brands A to Z under each, and brands whose items have no supplier come last under "No supplier". If the role cannot read supplier records the groups are headed "Supplier 0013"; if it can read neither, the brands are listed without groups, largest first, as before.
  - Answers are kept for ten minutes. **Refresh** reads again.
- Anything else written to NetSuite is a separate decision. It would need its own code and Andrew's say-so.

## Setting it up (Andrew, once)

NetSuite stops accepting new token-based integrations in 2027.1, so the link uses OAuth 2.0 client credentials with a certificate.

1. **Role.** A copy of the role the chat connection uses, named "Agility Link": Items, Suppliers and Custom Record Entries at View; REST Web Services; Log in using OAuth 2.0 Access Tokens; and **SuiteAnalytics Workbook** (Permissions > Reports), which NetSuite requires before it will answer any question asked this way (found on the first live check, 12/26). Add **Accounting Lists (View)**, which is on the role's **Permissions > Setup** subtab, so every price level can be listed. Without it the page lists the levels in use and says the list is not complete. Give the role to the person in step 4. **To send prices (12/27): Items at Edit, and Custom Record Entries at Edit**, both on the role's Permissions > Lists subtab. Edit is enough to make a cost row as well as change one. If Purchase Rate Mapping keeps a permission list of its own, the role needs Edit there instead; NetSuite's reason on the page will say so.
2. **Integration record.** Setup > Integration > Manage Integrations > New, named "Agility". On the Authentication tab tick **Client Credentials (Machine To Machine) Grant** and the **REST Web Services** scope, and nothing else. **Authorization Code Grant must be unticked**, or saving fails with "Invalid Redirect URI". Copy the Client ID. The Client Secret is not used.
3. **Key pair**, made on Andrew's own computer, outside the repo:
   `openssl req -x509 -newkey rsa:4096 -sha256 -nodes -days 730 -subj "/CN=Agility" -keyout agility-netsuite-key.pem -out agility-netsuite-cert.pem`
   The certificate is the public half. The key is private: never in the repo, an email or a chat.
4. **Mapping.** Setup > Integration > Manage Authentication > OAuth 2.0 Client Credentials (M2M) Setup > Create New: the person, the Agility Link role, the Agility application, and the certificate file. Copy the Certificate ID.
5. **Render's environment:**

| Setting | Value |
| --- | --- |
| `NETSUITE_ACCOUNT_ID` | 11349778 |
| `NETSUITE_CLIENT_ID` | from step 2 |
| `NETSUITE_CERTIFICATE_ID` | from step 4 |
| `NETSUITE_PRIVATE_KEY` | the whole text of the key file, `-----BEGIN PRIVATE KEY-----` to `-----END PRIVATE KEY-----`. Line breaks kept, lost or written as `\n` are all read, and so is a key pasted without those two lines (Andrew's first paste on 12/26 left them off, and the page could only say the key could not be read). `NETSUITE_PRIVATE_KEY_FILE` works instead: a Render secret file named `agility-netsuite-key.pem` is at `/etc/secrets/agility-netsuite-key.pem`. Keep the `.pem` ending: Render also puts a secret file in the service's root, and Agility refuses to serve `.pem` files. |

**The certificate runs out 730 days after it is made** (one made 12/26/2026 ends 12/25/2028). Sign-in then fails. Make a new pair and repeat steps 3 to 5 before that. NetSuite allows five live certificates for one mapping, so the new one can go in before the old one ends.

## How the sign-in works

- Agility builds a short signed request (a JWT): its heading names the Certificate ID; its body names the Client ID, the scope `rest_webservices`, the token address, and a life of five minutes (NetSuite allows under sixty). It is signed with the private key: PS256 for an RSA key, ES256/384/512 for an EC key.
- It posts that to `https://<account>.suitetalk.api.netsuite.com/services/rest/auth/oauth2/v1/token`. NetSuite checks the signature against the certificate and answers with a pass good for an hour. There is no refresh: Agility signs in again a minute before the hour, or at once if NetSuite turns the pass down.
- A question is a POST to `/services/rest/query/v1/suiteql` with the pass, `Prefer: transient` and `{ "q": "SELECT ..." }`. Long answers come 1,000 rows at a time and are collected.
- One request at a time, questions and changes alike, so NetSuite's limit on simultaneous requests is never met. Two copies of the server (during a deploy) each keep their own pass; nothing runs on a timer.
- A change is a `PATCH` or a `POST` to `/services/rest/record/v1/...` with the same pass. NetSuite's yes is a 204 with nothing in it. A change is never sent twice by the link itself: one that got no answer may or may not have been made, and the send decides what to do (it asks NetSuite what is there).
- The pass and the key are never logged and never sent to a browser. The page gets the account number and the names of missing settings, nothing else.

From NetSuite's help, read 12/26/2026: [OAuth 2.0 Client Credentials Setup](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_162686838198.html), [The Request Token Structure](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_162790605110.html), [POST Request to the Token Endpoint](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_162755359851.html), [Preparing for TBA End of Support](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_0525020842.html).

## What it reads today

| Read | Questions |
| --- | --- |
| Check now | `SELECT COUNT(*) AS n FROM item` |
| Price levels | every level (`pricelevel`, needs Accounting Lists); prices by level and by brand (`itemprice`, `item`); cost rows by level and by brand (`customrecord_ns_prm`, Purchase Rate Mapping); each brand's supplier (`item` joined to `vendor`, needs Suppliers; without it, the supplier's number from the item alone) |
| A brand's prices (12/27) | the item number, price level and price of one brand's items (`itemprice` joined to `item`), prices above zero only. Brand Pricing Strategy sets them beside the prices its file would make; executives only |

| A send's items (12/27) | for a list of item numbers: what each item is called, whether it is an inventory or a serialized item, whether it is inactive (`item`); its price at every level (`itemprice`); its cost rows (`customrecord_ns_prm`). Dealer cost: executives only. Asked 900 numbers at a time, and never kept |
| Model Replacements (12/27) | for a list of models: the items that go by each one, matched on letters and digits; each item's kind, whether it is inactive, its Lifecycle Status (`custitem34`) and Replacement Model (`custitemwaca_replacement_model`). 400 models at a time, never kept. And the Lifecycle Status list (`customlist1280`), kept ten minutes; if the role cannot read it, Discontinued, Limited Supply and Obsolete as they were numbered on 12/27 (5, 6, 7) |
| The item list (12/27) | every five minutes, how many items, the newest and when one last changed (`item`); when that differs, every active item with its brand, type, description, long description, finish, Primary Supplier, merch classes, nominal sizes, ADA and minutes (`item`, 1,000 at a time), the suppliers' numbers and names (`vendor`, needs Suppliers; without it, the number from the item), and the Base Price level (`itemprice`, level 1). No cost. `lib/netsuite-items.js`, [items-live.md](items-live.md) |

New reads go in `lib/netsuite-reads.js`. Keep them to what a page needs, and to counts wherever counts will do.

**Brand Pricing Strategy uses the price levels read too** (12/26), with the brands that have items and no price yet (`unpriced`, 12/27, which this page does not show): the brands, their suppliers and their levels on that page are this read, and its saves check against the last one kept (`netsuitePriceLevelsKept()`), so a save never waits on NetSuite. See [brand-pricing-strategy.md](brand-pricing-strategy.md).

## What it changes (12/27)

| Change | The request |
| --- | --- |
| An item's price at one or more levels | `PATCH /services/rest/record/v1/inventoryItem/<id>` (or `serializedInventoryItem`) with `{ "price": { "items": [{ "currencyPage": { "id": "1" }, "priceLevel": { "id": "<level>" }, "quantity": { "value": 0 }, "price": 699 }] } }`. NetSuite lays those lines over the item's price list by level and leaves the rest. |
| A cost row made | `POST /services/rest/record/v1/customrecord_ns_prm` with the item, the price level, the PO rate, currency 1 and an external id `agility-<item>-<level>`, so NetSuite refuses a second for the same pair |
| A cost row's rate changed | `PATCH /services/rest/record/v1/customrecord_ns_prm/<row>` with the rate alone |
| An item's Lifecycle Status and Replacement Model (Model Replacements) | `PATCH /services/rest/record/v1/inventoryItem/<id>` (or `serializedInventoryItem`) with exactly `{ "custitem34": { "id": "<status>" }, "custitemwaca_replacement_model": "<model>" }`. The model must read as a model number: letters, digits, spaces and `. _ / + # & ( ) -`, 80 characters at most. |

From NetSuite's help, read 12/27/2026: [Working with the Pricing Sublist on Item Records](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_159531460854.html), [Updating a Sublist](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_1545295601.html) ("Keyed sublist lines are updated if the key matches, otherwise, a new line is created"), [Inventory Item](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/article_161522936052.html), [Using CRUD Operations on Custom Records](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_158100110171.html). An item's price list was read through the chat's connection the same day and is laid out as the request expects.

**Not yet seen live:** no change has been sent to NetSuite by Agility. The first is to be a small one, read back afterwards. (The same Lifecycle Status change was made once by hand on 12/27, through the chat's NetSuite connection, on PDR108MB; NetSuite took it in that form.)

## What a person is told when it fails

| What happened | On the page |
| --- | --- |
| A setting is missing | Not set up, and the setting's name |
| NetSuite will not accept the sign-in | "NetSuite did not accept Agility's sign-in. Check the Client ID, the Certificate ID and the private key." and NetSuite's reason (`invalid_client`, `invalid_grant`) |
| The key has a password | Said in those words |
| The key cannot be read | "The NetSuite private key cannot be read." and why: it is the certificate; it is a public key; only part of it arrived; it is not the key's text (a name or a path); its text is damaged. With the number of characters that arrived, never any of them. |
| The role lacks a permission | "NetSuite refused the question." and which permission, where NetSuite's reason says: SuiteAnalytics Workbook (NetSuite's "Your current role does not have permission to perform this action"), a permission NetSuite names, or the record the role cannot read. Otherwise "The Agility Link role may be missing a permission." NetSuite's own reason is always shown under it. |
| The role may not make a change | "NetSuite did not allow the change." and what the role needs: the permission NetSuite names, at Edit; otherwise Items at Edit for a price, Custom Record Entries at Edit for a cost row. NetSuite's own reason under it. |
| NetSuite will not take a change | "NetSuite did not take that change." and NetSuite's reason. On a send that one change is listed as not sent and the rest go on. |
| Something that is not one of the three changes | "Agility will not send that to NetSuite:" and what it was. Nothing is sent. |
| Too many requests | "NetSuite is busy. Try again in a minute." |
| No answer in 30 seconds | "NetSuite did not answer. Try again in a minute." |

**Where the cost row's permission is (found 12/28, on the first real send, Monogram).** NetSuite refused the first cost row with "You need a higher permission for custom record type Purchase Rate Mapping", while the role's **Custom Record** tab showed Purchase Rate Mapping at Edit. That tab does not apply to this record type. Purchase Rate Mapping (`customrecord_ns_prm`, record type 1388) has the access type *Require Custom Record Entries Permission* (read from NetSuite 12/28: `usepermissions` F, `nopermissionrequired` F), so NetSuite goes only by the role's **Lists** tab: **Custom Record Entries**, which was below Edit (reads worked, so it had at least View). It needs **Edit**. Edit there covers every custom record type with that access type. The narrower way is to change Purchase Rate Mapping's own access type to *Use Permission List*, which makes the Custom Record tab count, and then every other role that uses the record has to be listed on it. Prices need **Lists, Items** at Edit on the same tab.

## Tested

Locally, against a stand-in for NetSuite that checks the signed request with the public certificate, as NetSuite's help describes. Throwaway keys made with the command above, made-up levels and brands. Nothing reached NetSuite and nothing was sent anywhere.

- **The library** (100 checks): the key however it is pasted, with or without its BEGIN and END lines; an unreadable key and the reason given; a missing permission named; missing settings; RSA and EC keys; one sign-in for many questions, and never two questions at once; long answers collected; the pass renewed before it ends and after NetSuite turns it down; each failure and what is said; ten things that are not a SELECT refused before sending; the exact address and signed request for a production and a sandbox account; price levels with and without the permission to list them; brands under their supplier, a brand with two suppliers, a role that cannot read supplier records, and one that can read neither; the ten-minute keep; no ID, pass or key in any message.
- **In a browser** (79 checks), with the routes as written in `server.js`: not set up; connected; brands opening and closing; By brand grouped by supplier, by supplier number, and ungrouped; Refresh; NetSuite failing while the page is open and coming back; a refused sign-in; someone who is not an executive; the menu; four colour schemes at phone and desktop width, 320 and 768 wide.
- **The grouped view at real size**: 45 made-up brands under 14 made-up suppliers and "No supplier", in the four colour schemes at 390, 768, 1280 and 1720 wide. Nothing runs off the side, every heading and chip passes the contrast check, and the supplier headings stand apart from the column headings (the shell's dark scheme greys every `th`, so the dark rule for them is marked important).
- **The supplier question against NetSuite**, through the chat's own connection on 12/26: both forms answer, 41 brands with one supplier each.
- **The third change (12/27)**: 113 library and route checks and 155 browser checks, listed in [model-replacements.md](../sales/model-replacements.md). The code is now checked to have exactly four places that can change a record and none that can delete; the earlier tests' count of three is the one check in each that no longer passes.
- **The two changes (12/27)**: 95 library checks and 95 browser checks, listed in [brand-pricing-strategy.md](brand-pricing-strategy.md). The library and browser checks above still pass (100 and 79), three of them rewritten: the status no longer says read-only, and the code is checked to have exactly three places that can change a record and none that can delete.

**The first live run, 12/26/2026.** Andrew pushed at 1:52 PM and set the link up as he went. Three things stopped it, in order, and each is now in the steps above or handled by the code:

1. Saving the integration record failed with "Invalid Redirect URI": Authorization Code Grant was ticked.
2. "NETSUITE_PRIVATE_KEY is not a private key Agility can read": the key had been pasted without its BEGIN and END lines. Agility now reads a key pasted that way, and an unreadable key says why.
3. "Your current role does not have permission to perform this action": the role had no SuiteAnalytics Workbook permission. The page now names it.

At 1:59 PM the page read **Connected, 22,832 items**, the same count the chat's own NetSuite connection gives. That proves the sign-in and a question against NetSuite itself, and the full `server.js` start on Render.

The price levels card read live in the same minute: **20 levels**, the same 20 the chat's connection finds in use, with "levels with no prices are not listed". So prices and cost rows are read; the full list of levels is not (the role has no Accounting Lists, or SuiteQL does not name the list `pricelevel`: not yet known which).

Not yet seen live: By brand grouped by supplier (saved 12/26 after that run), and whether the Agility Link role can read supplier names or only their numbers.

## Where the code is

- `lib/netsuite.js`: settings, sign-in, `suiteql()`, `netsuiteStatus()`, and the three changes, `netsuiteSetItemPrices()`, `netsuiteSetCostRow()` and `netsuiteSetItemLifecycle()` (12/27).
- `lib/netsuite-reads.js`: `netsuitePriceLevels()`, `netsuitePriceLevelsKept()`, `netsuiteBrandPrices()`, `netsuiteItemsNow()` and `netsuiteCostRowsNow()` (12/27), `netsuiteModelItems()` and `netsuiteLifecycleStatuses()` (12/27, for Model Replacements), `NO_BRAND`.
- `lib/model-replacements-netsuite.js`: the Model Replacements routes that use the third change.
- `server.js`: `GET /api/netsuite/status`, `GET /api/netsuite/price-levels`, both executives only; the page in `INTERNAL_PAGE_PATHS`, `EXECUTIVE_ONLY_PAGE_PATHS` and `PAGE_LABELS`.
- `netsuite-link.html`; the Admin menu in `internal-shell.js`.
- For a local start: leave the NetSuite settings unset (the page says Not set up), or set `NETSUITE_API_BASE` to a local stand-in. Never point a test at NetSuite.
