# Agility: start here

For a Claude session picking up work in this folder. Written 2026-12-10 by the session that built most of Agility between July and December 2026, when the project moved to the company's Claude account. It replaces `SESSIONCONTEXT20260712.md` as the first thing to read. Nothing in this file is secret. Keep it that way: no keys, no customer data, no personal email addresses.

## 1. Who and what

- **Agility** is Wilson AC & Appliance's own web app: the internal tools at agility.wilsonappliance.com (dashboards.wilsonappliance.com until 12/2026), the public Express shop at shop.wilsonappliance.com, and the public service forms. One Node/Express server (`server.js`, about 31,000 lines, ES modules), about 120 modules in `lib/`, about 140 static HTML pages in the repo root, Postgres on Render. It talks to Stripe, Podium, Resend, Samsara, Mapbox, Google Maps and Steel Cod, takes a read-only feed from ePASS, and since 12/26 reads from NetSuite through a read-only link (`docs/netsuite/agility-link.md`).
- **Andrew Walsh** owns the company and this project. He is not an engineer. He judges a change by the screen, he commits and pushes himself, and Render deploys on push.
- **Cayden** leads Wilson Guardian (maintenance plans, temperature monitoring) and the site walk tool. His work arrives as a zip with a prompt written for "Andrew's Agility Claude". **Jack** shares the service request queue and Service Journey with Cayden. **Gavin** works on wilsonappliance.com, a separate site that calls Agility's shop (`docs/shop/website-integration.md`). **Will** made the install dispatch board that the Install Route Board follows.

## 2. Read these next

| File | Why |
| --- | --- |
| `docs/DEV-NOTES.md` | The rules for words on a screen, and the read-through owed before every hand-over. Read it before writing anything a person will see. |
| `docs/WILSON-COMPANY-CONTEXT.md` | The company, its people, its systems, its public prices. Written 9/3. Still right, except there are four colour schemes now and the app is far larger. |
| `docs/WHY-AGILITY.md` | One page. The ePASS error that sums up why we're building Agility. |
| `docs/company/version-notes.md` | How a change is announced to the team, and how its number is given. |
| `docs/<area>/` | Every change since October has its own doc: what Andrew asked for in his words and the date, what it does, how it was checked, where the code is. Read the area's docs before touching the area. |
| `docs/ACCESS-CONTROL.md`, `docs/security/audit-2026-10.md` | How sign-in, page permissions and the static-file guard work. |
| `docs/epass-odbc.md`, `docs/EPASS-AGENT.md` | How ePASS data reaches Agility. |
| `docs/guardian/temperature-monitoring-plan.md` | The open Guardian plan (section 8). |
| `ns-data/INDEX.md` | The NetSuite migration workspace: about 960 files of templates, exports and price sheets, kept beside Agility since 12/10 and git-ignored. Read the index and open only what it points to. Never scan the folder. Keep the index true when a file there is added or retired. |
| `docs/AGILITY-BACKLOG.md`, `SESSIONCONTEXT20260712.md` | Older deferred items and the July hand-off. History, not instructions. |

## 3. The loop that worked

1. **Start from the file on Andrew's computer.** Take its checksum and modified time before changing anything. Never build from memory or from an old copy: he and others change files between sessions.
2. **Build and test away from production.** A copy of the repo, a local Postgres, made-up data, stand-ins for Stripe, Podium and Resend (section 5). Never his real data and never the live site.
3. **Change as little as the request needs.** Generate the new file from the old one with a small script, so the change can be re-made and compared.
4. **Prove what should not change.** Run the same requests against the old code and the new and compare the answers. This caught more than the new tests did.
5. **Read the screen as a line-level user** (`docs/DEV-NOTES.md`): signed in as someone who is not an executive, on a phone and a desktop, in all four colour schemes (green, red, purple, dark). Pages use `internal-shell.js` and its colours.
6. **Write the doc** in `docs/<area>/`, and correct any other doc the change makes wrong.
7. **Add the version note** with the change and tell Andrew what it says. He no longer approves each one (12/26), as long as it doesn't sound weird or restrictive to anyone who sees it: `docs/company/version-notes.md`. It goes at the END of `lib/version-notes-list.js`. A small wording or sort change gets no note; say so.
8. **Save to his folder only if the file is unchanged since step 1.** Then check the saved file's checksum and run `node --check` on it there.
9. **Hand over in plain words.** What changed. The choices you made that he may want different. What you read, as whom, and what that changed. What was tested and what was not. One question at most, at the end.

When his stated principle already answers a question, apply it and tell him. Do not offer him the choice again.

**Working through the desktop link from a cloud session** (how this was built): his folder is `C:\dev\wilson-agility`. Stage a file to read it, send the finished file to the chat, then commit it to the folder with the modified time from step 1 as the guard. If the link is down, say so, deliver in the chat, and save when it is back. Files cannot be deleted over the link: move them to `_to_delete/` and tell him.

**Working on the computer itself:** the same rules. Do not read `.env`. Do not start the server against the production database.

## 4. Standing rules

These are Andrew's. They outrank a request that seems to conflict; ask him.

**Git**
- Never run any git command on his computer over the desktop link. Even a harmless one can leave a lock file the link cannot delete. Never commit or push for him. He does both.

**Customers**
- No surprise automated customer contact. A text or email to a customer comes from a person's click, or from a switch an executive turned on. New automated texts ship switched off (Text Automations, with its "only text these numbers" list).
- Tests never text or email a real person. No Agility activity may leave a Podium conversation closed.
- The phone number shown to customers is always 512-894-0907.
- Customer copy is premium in tone, with no low-price messaging. Never reproduce a manufacturer's text word for word.
- Do not open a customer's live prefill or card link if one is pasted into the chat. Never sign in to Agility as him.

**Cards and money**
- No plain-text card handling, ever: Stripe's own elements only. Real cards are never entered anywhere. Stripe is tested only against a local stand-in.
- Nothing is charged online at checkout. The shop saves a card (SetupIntent); a consultant confirms and charges.
- Agility never stores an SSN or a driver's licence number. Trade partner registration never asks for a tax ID, SSN, licence, bank or card details.

**Secrets and data**
- Keys live only in Render's environment, never in the repo or the chat.
- Real ePASS data stays on his computer. Work on it there, print totals and counts only, never rows, and never copy it to the cloud. In `data/EPASS_FULL_EXPORT_*`: never copy emails, tax-exempt numbers, credit fields or notes, and never read files 08 and 09.
- Per-account rebate worksheets stay in the git-ignored `_rebate-model` folder and are never printed. The fleet workbook's "Insured Drivers" sheet is never read, stored or repeated, and the workbook stays out of the repo.
- No cost or margin on any screen the sales floor sees. The Sales Tax Report is executive-only.
- Outside web pages are read only through the session's own search and fetch tools, never by a script.

**ePASS**
- The ODBC connection is read-only: SELECT only. Anything on the ePASS server is done by Andrew himself. Agility never writes a date to ePASS. The cloud never reaches into the building; a script on site pushes outward.

**Other people's work**
- Service Journey is Cayden's and Jack's. The site walk is now Agility's to change (Andrew, 12/11: "now that they have been tested and integrated into agility, now they can be modified by us"). Change it the same careful way as anything else, write down in `docs/site-walk/` what changed, and tell Cayden, since he built it and may still send updates. Do not run his module tests on Andrew's computer.
- A hand-off folder stays on Andrew's computer and off GitHub (`wilson_site_walk_agility_handoff/`, `guardian/`: both git-ignored). So does `ns-data/`, which is business data. Only the files built or copied out of it belong in the repo.
- Andrew's own edits to `data/why-wilson.json` are never overwritten.

**The shop**
- A price the manufacturer does not let us advertise is never sent to a shop page (`docs/shop/pricing-visibility.md`).
- Sub-Zero, Wolf, Cove and Gaggenau: new units are never sold online. Clearly labelled open-box units are (12/9). The brand grid on Website Brand Rules holds this (`docs/shop/brand-grid.md`).
- A promo code is private until someone switches it on for the shop.
- The Meta pixel and Google tag run only on the shop host, with advanced matching off and no personal data in them.

## 5. Testing

- **The server builds its own tables.** Started against an empty Postgres with `STORAGE_MODE=postgres`, it creates what it needs (checked 12/10: 82 tables at start, more as modules are first used). The files in `sql/` were never needed for local testing.
- **Stand-in settings for a local start:** `DATABASE_URL` (the local database), `STORAGE_MODE=postgres`, `DATA_DIR` (a scratch folder), `STRIPE_SECRET_KEY` and `STRIPE_PUBLISHABLE_KEY` (dummy test values), `STRIPE_API_BASE` (a small local stand-in for Stripe), `STOP_WAIT_MS=1500`, `PORT`. Leave every Resend and Podium setting unset so nothing can be sent. Leave the NetSuite settings unset too (the NetSuite Link page then says Not set up), or point `NETSUITE_API_BASE` at a local stand-in; never test against NetSuite.
- **Hosts matter.** Public shop routes answer only on the shop host: send `Host: shop.wilsonappliance.com`. Internal routes need a signed-in session. The lists are `SHOP_PUBLIC_PATHS`, `SERVICE_PUBLIC_PATHS` and `ALWAYS_PUBLIC_PATHS` in `server.js`.
- **Test users** go straight into `app_users` and `user_page_permissions`: an executive, a salesperson, an office user, and one with no pages. Check that the user without the page is refused.
- **Three layers per change:** requests against the real `server.js`; a real browser (Playwright) on desktop and phone; the old-against-new comparison from section 3.
- **Use invented units, customers and prices**, and say in every test file that it is local and made up.
- **Say what was not tested.** Usually: real ePASS data, the live Render start, and wilsonappliance.com.

## 6. Where things are

`server.js` is too large to read whole: search it. Most `lib/*-postgres.js` files hold one feature's tables and queries.

| Area | Pages | Code | Docs |
| --- | --- | --- | --- |
| Payments: links, card reader, saved cards, refunds | `dashboard.html`, `terminal.html`, `charge-saved-card.html`, `refund-dashboard.html` | `lib/stripe.js`, `lib/data*.js` | `docs/sales/payment-link-*.md`, `docs/service/card-on-file.md` |
| Sign-in, permissions, audit | `user-admin.html`, `audit-log.html` | `lib/users-postgres.js` | `docs/ACCESS-CONTROL.md`, `docs/company/grant-by-page.md` |
| Express shop (public; since 12/27 Outlet Deals only, `docs/shop/outlet-only.md`) and its office side | `shop-outlet-home.html` (the landing page; `shop-home.html` is the one `SHOP_OUTLET_ONLY=off` brings back), `shop.html`, `checkout.html`, `shop-orders.html`, `shop-catalog.html`, `website-brand-rules.html` | `lib/shop-*.js`, `lib/clearance-live.js`, `shop-offers.js` | `docs/shop/` |
| Service: requests, queue, estimates, journey | `appliance-service-calls.html`, `service-estimates.html`, `service-journey.html` | `lib/service-*.js` | `docs/service/` |
| Dispatch: capacity engine, install route board, fleet | `capacity.html`, `route-board.html`, `dispatch.html`, `fleet.html` | `lib/capacity-engine.js`, `lib/route-board.js` | `docs/dispatch/` |
| Sales tools | `quote-follow-up.html`, `brand-sales.html`, `customer-master.html`, `inventory-lookup.html`, `trade-partners.html`, `commissions.html` | matching `lib/` names | `docs/sales/` |
| Purchasing | `written-models.html` (Ordering Report), `po-eta-import.html`, `catalog-check.html` | `lib/written-models.js` | `docs/purchasing/` |
| Company and HR | `employee-profiles.html`, `org-chart.html`, `time-off.html`, `work-schedules.html`, `ticket-audit.html`, `important-dates.html` | matching `lib/` names | `docs/company/` |
| NetSuite link, and Brand Pricing Strategy (executives): each brand's price file, its rules, and its prices and cost rows sent to NetSuite | `netsuite-link.html`, `brand-pricing.html` | `lib/netsuite.js`, `lib/netsuite-reads.js`, `lib/brand-pricing.js`, `lib/brand-pricing-file.js`, `lib/brand-pricing-send.js`, `lib/brand-pricing-send-routes.js`, `lib/model-replacements-netsuite.js` (Send on Model Replacements) | `docs/netsuite/agility-link.md`, `docs/netsuite/brand-pricing-strategy.md`, `docs/sales/model-replacements.md` |
| Items from NetSuite (12/27): the item list every page uses is read from NetSuite over the link every few minutes, in place of the items export | the item card on `written-models.html` | `lib/netsuite-items.js`; `syncNetsuiteItems` in `lib/written-models.js`; `lib/shop-product-details.js` (the shop's product details, made from NetSuite's long descriptions) | `docs/netsuite/items-live.md` |
| Price stamp on NetSuite order lines: a script that runs inside NetSuite, not in Agility, installed there by Andrew | none | `scripts/netsuite/waca_ue_price_stamp.js` | `docs/netsuite/price-stamp.md` |
| ePASS feed | `epass-uploads.html` | `scripts/epass-*.ps1`, `lib/epass-*.js` | `docs/epass-odbc.md`, `docs/epass-history-import.md` |
| Texting | `message-automations.html` | `lib/podium*.js` | `docs/service/request-received-text.md` |
| Site walk (Cayden's) | `site-walk*.html`, `site-walk-assets/` | `lib/site-walk-*.js` | `docs/site-walk/START_HERE.md` |
| Wilson Guardian (Cayden's prototype, mounted as a demo) | `maintenance/` | its own `assets/`; data lives in the browser | `docs/MAINTENANCE-MODULE.md` |

**Adding an internal page:** `INTERNAL_PAGE_PATHS`, `PAGE_LABELS`, `PAGE_CATEGORIES` (or `EXECUTIVE_ONLY_PAGE_PATHS`), the menu in `internal-shell.js`, `requirePagePermission("/<page>.html")` on its routes, and `JOB_CODE_PRESETS` if a job should get it by default. Then the shell, the four colour schemes, the doc and the version note.

## 7. Traps

- **The repo root is served.** Any signed-in user can open any file in it that the deny lists in `server.js` (`STATIC_DENY_DIRS`, `STATIC_DENY_FILES`) do not block. Never leave working files, exports or hand-off material in the root.
- **Files ending `-1`, `-2` ... are stale copies** made when a file was saved from a chat card into a folder that already had it (`server-4.js`, `lib/quote-followup-postgres-1.js`). They are git-ignored. Never read, edit or trust them.
- **The "What's new" popup covers the page** for a test user who has unread version notes. Mark them read before a browser test clicks anything.
- **Things are cached.** The shop catalog is held about 20 seconds. Brand rules, ZIP lists and closed days are re-read every 5 minutes and on every change.
- **Two copies of the server run for a minute or more during every deploy.** Anything on a timer must be safe to run twice.
- **The item list comes from NetSuite by itself** (since 12/27, `docs/netsuite/items-live.md`): `netsuite_items` and `model_brand_map` are brought in line every few minutes by `lib/netsuite-items.js`, which only asks questions. The export's uploads are refused while it does. With the NetSuite settings unset, as on a local start, nothing is read and the uploads work as they did.
- **Service cards are saved as one whole list** (`readServiceCards` / `writeServiceCards`). Two writers can overwrite each other.
- **The public shop lists Outlet units only** (since 12/27, `lib/shop-outlet.js`): open-box units, floor models and closeouts. New-in-box product is sold through wilsonappliance.com, whose stock lookup, cart links, handoffs and checkout in Agility are unchanged. A new unit is still in the catalog the shop page is sent, marked `notListed`. Anything that lists units on a public shop page goes through `shopListed`.
- **The shop's clearance list** carries open-box units, sealed units with their own Unique Sell Price (closeouts) and sealed units over a year old. Floor models never reach it. A model with one unit left is not listed unless it is set to show.
- **`ns-data/` is large and mostly archive.** 792 of its 964 files are old ePASS price files by brand and year. Go through `ns-data/INDEX.md`, not the folder. Nothing in Agility reads from it: what Agility needs is copied into `data/` or `items/`.
- **`maintenance/assets/plan-config.js` has forked** from Cayden's copy. Neither replaces the other (see the Guardian plan).
- **The NetSuite link can change NetSuite** (since 12/27): an item's prices and its Purchase Rate Mapping rows, from *Send to NetSuite* on Brand Pricing Strategy and nowhere else; and an item's Lifecycle Status and Replacement Model, from *Send* on a row of Model Replacements and nowhere else (`docs/netsuite/agility-link.md`). A test never points at NetSuite: leave the NetSuite settings unset, or set `NETSUITE_API_BASE` to a local stand-in. A brand's price file and the record of a send hold dealer cost: executives only, never in the repo or the chat.

## 8. Open work on 2026-12-10

1. **Brand grid** (`docs/shop/brand-grid.md`). Saved to this folder 12/9 and 12/10 with its version note. Check with Andrew whether it has been pushed. On the first start with it, Sub-Zero, Wolf, Cove and Gaggenau move to "show only open box".
2. **Guardian Temperature Monitoring.** Nothing is built. The answers, estimate and plan sent to Cayden are in `docs/guardian/temperature-monitoring-plan.md`. It ends with questions for Cayden and for Andrew, and four things must be settled before building. Cayden's 12/9 hand-off is in `guardian/` (git-ignored).
3. **Paid History refund summary** (`dashboard.html`). A refund is counted in the total but left out of a department's line when the refund row has no department. Andrew has the explanation. The fix was offered and not started: a refund takes the department of the payment it refunds, with a "No department" line for anything left over.
4. **Commissions: an even exchange should pay exactly once.** Raised and waiting on Andrew. Ask him before touching it.
5. **Small questions left with Andrew:** whether the Ordering Report's supplier blocks should also be A to Z; the requested date and comment in the Ordering Report's order export; Ordering Report rows in the dark scheme; a wording pass over older pages under `docs/DEV-NOTES.md`.
6. **Google's product file for the website** (`docs/shop/website-merchant-feed.md`, 12/27). Built and saved. It answers "try again" until the website's list carries each model's page address and photo (the website's work, `docs/shop/website-integration.md` 1e) and Andrew adds the address in Merchant Center. Special orders are left out: Andrew was asked on 12/27 what expected date to state. Ask him before building that.
7. **Brand Pricing Strategy on the website** (`docs/shop/website-prices.md`, 12/28). Built and saved: a brand's drawer has a Website card (Strikethrough price, and a switch that makes its Online Price the website's and the checkout's price). Every brand starts off. **The changed lines of `server.js` have never run in the real server:** the first brand Andrew switches on is the first real test, so start with a small one. Still to do: Website Brand Rules' "$" drawer is to show these choices read-only with a link (its own older choices do nothing), and "in cart" pricing, which Andrew said he will take up later.

## 9. What did not come with this folder

- **The test database and test scripts.** They lived in the earlier session's own workspace, not in the repo. Section 5 says how they were made. Rebuild them as each change needs.
- **The conversation.** Decisions that mattered are in `docs/`. If a doc and the code disagree, the code is what runs: check it, then ask Andrew.
- **Andrew's Render settings.** The instance type, database plan and backup window are not visible from the code.
