# Service request form: no card inside a brand's longer warranty

**Asked for by Andrew, 12/29/2026.**

9:45 AM: "On the service request form, please turn off credit card capture when the brand selected stays speed Queen only for three years and subzero, wolf, cove, Miele, Jenn air, monogram, Thermador for two. Mixed brand submissions that contain an only one year brand still need it, but speed Queen is at least three years on everything and the rest two so no need to capture SETI for this".

10:03 AM, on the first version (a second question above the authorization box, asked in years): "I'd like it to be a bit different. leave the first question, no doubt. then 'are you submitting for one of these brands with a drop down' and when the user selects the brand, it asks was this X brand appliance purchased in the last Y months? Yes / No. also, can you add to the service request queue a drawer that allow us to add and remove a mapping of brand and warranty so Jack can change it? Allow the warranty months entry for the agility user on the service request queue drawer to be entered in years by default but allow a months entry too. The service request queue should always present to the client in months for consistency."

## What the client sees

1. "Was this appliance purchased within the last 12 months?" as always. Yes means no card.
2. If that is not Yes: **"Are you submitting for one of these brands?"** with a drop-down of the office's brands, starting on "None of these".
3. Picking a brand asks **"Was this Speed Queen appliance purchased in the last 36 months?"** Yes / No. Always in months.
4. Yes: the authorization box and the card step go away and the button sends the request. No: the card step. Once asked, it has to be answered.

Picking a brand in the drop-down also sets the appliance's brand further down, when that is still empty, so it is not picked twice.

**Every appliance on the request has to be one of those brands.** If the appliance's brand is changed to one that is not on the list, or a second appliance of another brand is added, the months question goes away and the card step is back. Two appliances that are both on the list are asked together about the shorter of the two ("Were both appliances purchased in the last 24 months?"). An answer is cleared whenever the question's words change.

A card link the office sends for a request already on file never shows the drop-down. With no brands on the list, or if the list cannot be read, the form is exactly as it was.

## What the office sees: Warranty brands

*12/30/2026: the drawer is now **Service brands**. This list is its first part, "Longer warranty", unchanged. The Brand box offers the brands we service (NetSuite's brands, ticked in the same drawer), not the form's own list. See `service-brands-from-netsuite.md`.*

On the Service Request Queue, the **Warranty brands** button opens a drawer:

- each brand with its warranty in years and months ("3 years · 36 months"), and Remove;
- Brand (the request form's own brand list), Warranty, and In: **Years** by default, or Months. Add; for a brand already listed the button says Change.

Kept in whole months, more than 12 and up to 20 years. 2.5 years is 30 months; 2.3 years is refused, with a line saying to enter it in months. The list started as Andrew's eight: Speed Queen 36; Sub-Zero, Wolf, Cove, Miele, JennAir, Monogram, Thermador 24. Anyone with the Service Request Queue can change it, and each change is in the audit log. The form picks a change up the next time it is opened.

On a queue row (and in the archive), "Purchased within 12 months: No" adds " · within 36 months: Yes" (or No) when the client was asked. A Yes row is stored with no card required.

## Choices made

- **The server decides.** A row's "card required" is worked out on the server from the brands on the request and the list as it stands when the request arrives, never from the months the page sends.
- **The 12-month answer is left meaning what it says**, because the queue and Service Journey read it as "inside the first year". The months answer is kept beside it (`purchasedWithinWarranty`, `warrantyMonths`, `warrantyBrand`).
- **"None of these" is the start.** A client who leaves it there is never asked, even if the appliance further down is a Speed Queen.
- **Service Journey is not touched** (Cayden's and Jack's). It still treats a request as warranty by the 12-month answer or an extended warranty, so a Speed Queen at 30 months is not marked warranty there.

## Where the code is

- `lib/service-warranty.js` (new): the list (`service_warranty_brands`), `parseWarranty`, the rule (`requestWarrantyMonths`, `serviceWarrantyAnswer`, `serviceCardRequired`), and the routes: `GET /api/service/warranty-brands` (the form, no sign-in), `GET` and `POST /api/service-warranty/brands`, `POST /api/service-warranty/brands/remove` (the queue's page).
- `applianceservice.html`: `#warrantyBrandField`, `#warrantyField`, `loadWarrantyBrands`, `syncWarrantyQuestion`, `warrantyBrandPicked`; `syncPaymentRequirement`, `getPayload`, the Continue button's checks and the confirmation's card line take the answer into account.
- `appliance-service-calls.html`: the Warranty brands button and drawer (`.wb-*`, `warrantyBrandsDrawer`), and the row's added words. `archive-service-calls.html`: the added words.
- `server.js`: the import; the form's list among the service address's public paths; the routes; and in `/api/service/submit-request` the list is read once and the three places a row's `cardRequired` is set use it.

## How it was checked (12/29, local, made-up people; no card service involved)

- `lib/service-warranty.js` on an empty local Postgres: 297 checks. The list starts as the eight, once, and does not come back after being emptied; years and months entry and every refusal; add, change, remove; 126 combinations of brands and answers give the right "card required"; the page's months are never believed; the routes, with and without the queue page.
- A real browser, old pages beside new: 109 checks. The drop-down and each of the eight brands; None of these; a brand off the list; two appliances; the office's list driving the form (added, changed, emptied, unreadable); the office's card link; the drawer (add in years, change in months, refusals, remove, audit, Escape); the form picking up the drawer's changes; green, red, purple and dark at desktop and phone width. With a first-year Yes, or None of these, the new form sends word for word what the old one sent and goes to the card step exactly as it did.

**Not tested:** the changed lines of `server.js` in the real server (it parses; each is a call into the tested file), Stripe (not reached on the no-card path, unchanged on the card path), the queue on real rows, and the live form.
