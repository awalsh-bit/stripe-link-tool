# The NetSuite link: Agility reads from NetSuite

*Andrew, 12/26/2026: "We need an Agility to NetSuite link. Maybe we do that now?" It came out of the 2027 price sheet work: he wants a Brand Pricing Strategy page that pulls "the price levels from NetSuite that we've created by brand".*

## What it does

- **Agility can ask NetSuite questions.** It signs in by itself, asks a SuiteQL `SELECT`, and gets rows back.
- **It is read-only.** Agility cannot create, change or delete anything in NetSuite. Three things hold that:
  1. `lib/netsuite.js` has two calls and no others: the sign-in, and the question.
  2. `suiteql()` refuses anything that is not a single `SELECT`, before it is sent.
  3. The NetSuite role it signs in with ("Agility Link") is View-only.
- **The NetSuite Link page** (`netsuite-link.html`, executives only, in the Admin menu) shows whether the link works and the price levels it reads:
  - Connected, Not set up (with the names of the settings still needed) or Not working (with NetSuite's own reason).
  - **Check now** asks one small question (how many items). Opening the page checks by itself when the last check failed or is over ten minutes old.
  - **Price levels**, by level and by brand: how many items carry a price at each level, and how many have a cost row in Purchase Rate Mapping. Counts only. No price, no cost and no customer is read or shown.
  - **By brand is grouped by assigned supplier** (*Andrew, 12/26/2026: "can you group the brand view by assigned supplier please? looks a mess right meow"*). A brand's supplier is the Primary Supplier on its items (`custitem8`); if a brand's items name more than one, it goes under the one most of them carry. Suppliers are A to Z by name with their number beside it, brands A to Z under each, and brands whose items have no supplier come last under "No supplier". If the role cannot read supplier records the groups are headed "Supplier 0013"; if it can read neither, the brands are listed without groups, largest first, as before.
  - Answers are kept for ten minutes. **Refresh** reads again.
- Writing to NetSuite is a separate decision for later. It would need its own role, its own code and Andrew's say-so.

## Setting it up (Andrew, once)

NetSuite stops accepting new token-based integrations in 2027.1, so the link uses OAuth 2.0 client credentials with a certificate.

1. **Role.** A copy of the role the chat connection uses, named "Agility Link": Items, Suppliers and Custom Record Entries at View; REST Web Services; Log in using OAuth 2.0 Access Tokens; and **SuiteAnalytics Workbook** (Permissions > Reports), which NetSuite requires before it will answer any question asked this way (found on the first live check, 12/26). Add **Accounting Lists (View)**, which is on the role's **Permissions > Setup** subtab, so every price level can be listed. Without it the page lists the levels in use and says the list is not complete. Give the role to the person in step 4.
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
- One question at a time, so NetSuite's limit on simultaneous requests is never met. Two copies of the server (during a deploy) each keep their own pass; nothing runs on a timer.
- The pass and the key are never logged and never sent to a browser. The page gets the account number and the names of missing settings, nothing else.

From NetSuite's help, read 12/26/2026: [OAuth 2.0 Client Credentials Setup](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_162686838198.html), [The Request Token Structure](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_162790605110.html), [POST Request to the Token Endpoint](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_162755359851.html), [Preparing for TBA End of Support](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_0525020842.html).

## What it reads today

| Read | Questions |
| --- | --- |
| Check now | `SELECT COUNT(*) AS n FROM item` |
| Price levels | every level (`pricelevel`, needs Accounting Lists); prices by level and by brand (`itemprice`, `item`); cost rows by level and by brand (`customrecord_ns_prm`, Purchase Rate Mapping); each brand's supplier (`item` joined to `vendor`, needs Suppliers; without it, the supplier's number from the item alone) |

New reads go in `lib/netsuite-reads.js`. Keep them to what a page needs, and to counts wherever counts will do.

**Brand Pricing Strategy uses the price levels read too** (12/26): the brands, their suppliers and their levels on that page are this read, and its saves check against the last one kept (`netsuitePriceLevelsKept()`), so a save never waits on NetSuite. See [brand-pricing-strategy.md](brand-pricing-strategy.md).

## What a person is told when it fails

| What happened | On the page |
| --- | --- |
| A setting is missing | Not set up, and the setting's name |
| NetSuite will not accept the sign-in | "NetSuite did not accept Agility's sign-in. Check the Client ID, the Certificate ID and the private key." and NetSuite's reason (`invalid_client`, `invalid_grant`) |
| The key has a password | Said in those words |
| The key cannot be read | "The NetSuite private key cannot be read." and why: it is the certificate; it is a public key; only part of it arrived; it is not the key's text (a name or a path); its text is damaged. With the number of characters that arrived, never any of them. |
| The role lacks a permission | "NetSuite refused the question." and which permission, where NetSuite's reason says: SuiteAnalytics Workbook (NetSuite's "Your current role does not have permission to perform this action"), a permission NetSuite names, or the record the role cannot read. Otherwise "The Agility Link role may be missing a permission." NetSuite's own reason is always shown under it. |
| Too many requests | "NetSuite is busy. Try again in a minute." |
| No answer in 30 seconds | "NetSuite did not answer. Try again in a minute." |

## Tested

Locally, against a stand-in for NetSuite that checks the signed request with the public certificate, as NetSuite's help describes. Throwaway keys made with the command above, made-up levels and brands. Nothing reached NetSuite and nothing was sent anywhere.

- **The library** (100 checks): the key however it is pasted, with or without its BEGIN and END lines; an unreadable key and the reason given; a missing permission named; missing settings; RSA and EC keys; one sign-in for many questions, and never two questions at once; long answers collected; the pass renewed before it ends and after NetSuite turns it down; each failure and what is said; ten things that are not a SELECT refused before sending; the exact address and signed request for a production and a sandbox account; price levels with and without the permission to list them; brands under their supplier, a brand with two suppliers, a role that cannot read supplier records, and one that can read neither; the ten-minute keep; no ID, pass or key in any message.
- **In a browser** (79 checks), with the routes as written in `server.js`: not set up; connected; brands opening and closing; By brand grouped by supplier, by supplier number, and ungrouped; Refresh; NetSuite failing while the page is open and coming back; a refused sign-in; someone who is not an executive; the menu; four colour schemes at phone and desktop width, 320 and 768 wide.
- **The grouped view at real size**: 45 made-up brands under 14 made-up suppliers and "No supplier", in the four colour schemes at 390, 768, 1280 and 1720 wide. Nothing runs off the side, every heading and chip passes the contrast check, and the supplier headings stand apart from the column headings (the shell's dark scheme greys every `th`, so the dark rule for them is marked important).
- **The supplier question against NetSuite**, through the chat's own connection on 12/26: both forms answer, 41 brands with one supplier each.

**The first live run, 12/26/2026.** Andrew pushed at 1:52 PM and set the link up as he went. Three things stopped it, in order, and each is now in the steps above or handled by the code:

1. Saving the integration record failed with "Invalid Redirect URI": Authorization Code Grant was ticked.
2. "NETSUITE_PRIVATE_KEY is not a private key Agility can read": the key had been pasted without its BEGIN and END lines. Agility now reads a key pasted that way, and an unreadable key says why.
3. "Your current role does not have permission to perform this action": the role had no SuiteAnalytics Workbook permission. The page now names it.

At 1:59 PM the page read **Connected, 22,832 items**, the same count the chat's own NetSuite connection gives. That proves the sign-in and a question against NetSuite itself, and the full `server.js` start on Render.

The price levels card read live in the same minute: **20 levels**, the same 20 the chat's connection finds in use, with "levels with no prices are not listed". So prices and cost rows are read; the full list of levels is not (the role has no Accounting Lists, or SuiteQL does not name the list `pricelevel`: not yet known which).

Not yet seen live: By brand grouped by supplier (saved 12/26 after that run), and whether the Agility Link role can read supplier names or only their numbers.

## Where the code is

- `lib/netsuite.js`: settings, sign-in, `suiteql()`, `netsuiteStatus()`.
- `lib/netsuite-reads.js`: `netsuitePriceLevels()`, `netsuitePriceLevelsKept()`, `NO_BRAND`.
- `server.js`: `GET /api/netsuite/status`, `GET /api/netsuite/price-levels`, both executives only; the page in `INTERNAL_PAGE_PATHS`, `EXECUTIVE_ONLY_PAGE_PATHS` and `PAGE_LABELS`.
- `netsuite-link.html`; the Admin menu in `internal-shell.js`.
- For a local start: leave the NetSuite settings unset (the page says Not set up), or set `NETSUITE_API_BASE` to a local stand-in. Never point a test at NetSuite.
