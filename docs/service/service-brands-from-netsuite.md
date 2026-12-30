# Service brands: the request form's brand list comes from NetSuite (12/30)

Read beside `longer-warranty-no-card.md` (12/29), whose drawer this one grew out of.

## What Andrew asked

Andrew, 12/30/2026, 9:17 AM, with a picture of the Warranty brands drawer offering "AGA (only if we sold the unit)": "somehow this extra note about 'only if we sold the unit' ended up in the coding for AGA brand. Can we set up the brand matrix here to populate the form and to pull from the brands list in NetSuite? Then we need an exclusion list to omit brands we don't service".

## What it does

- The brands are NetSuite's **Brand** list (the list behind an item's Brand), spelled the way NetSuite spells them.
- On the Service Request Queue, **Warranty brands** is now **Service brands**. Under the warranty list is every NetSuite brand with a tick. A ticked brand is on the request form. Unticking one takes it off.
- Nothing is typed in the drawer. A brand that is missing is added in NetSuite, and it then shows here.
- The request form asks for the list when it opens. Both brand boxes and the warranty drop-down use it.

## The day it starts

The form must not change by itself, so the first time NetSuite's list is read:

- A NetSuite brand the form already offered starts **ticked**. That is all 52 the form had (see below).
- Every other NetSuite brand starts **unticked** (34 on 12/30: bedding, parts, "Generic", "Wilson AC & Appliance", and brands such as Hotpoint and Frigidaire that the form never listed). Someone ticks the ones we do service.

Two things do change that day:

1. **Nine brands take NetSuite's name.** AGA (the note is gone), Asko (was ASKO), Cafe (was Café), DCS (was DCS Appliances), Janitrol (was Janitrol / Goodman), Kalamazoo (was Kalamazoo Outdoor Gourmet), Mitsubishi Electric (was Mitsubishi), SKS (was Signature Kitchen Suite), True (was True Manufacturing). To change a name, change it in NetSuite.
2. **"AGA (only if we sold the unit)" is "AGA".** That note was on the public form itself, not only in the drawer.

Rheem and Sunstone Metal Products were not in NetSuite's Brand list and would have come off the form. Andrew, 12/30, 9:55 AM, asked whether to add them: "Yes". Both were added to the Brand list in NetSuite that morning, so they start ticked and the form keeps all 52 brands.

## After that

- A brand added to NetSuite's Brand list is **on the form until someone unticks it**. This is what an exclusion list means, and it is the thing to know when a brand is added in NetSuite for another reason.
- A brand removed from NetSuite's list, or made inactive there, comes off the form. If it returns it has the tick it had.
- NetSuite's list has Perlick and SKS twice. Each shows once.
- The last ticked brand cannot be unticked.

## Requests already on file, and forms left open

- A request on file keeps the brand it was sent with. Opened from a link, it shows under NetSuite's name where the brand was one of the nine, and a brand the form no longer offers (Rheem) stays on that request so it can still be sent.
- The old name and the new one are one brand wherever a brand is compared: a warranty kept under "True Manufacturing" covers "True".
- A form left open over the change keeps the list it had. For the eight warranty brands it behaves as before. If a longer warranty is later given to one of the renamed brands, a form still open under the old name asks for a card, as every form did before 12/29.

## When NetSuite cannot answer

- A copy of the list is kept, so the public form never waits on NetSuite. The copy is read again when the drawer is opened, and otherwise at most every half hour.
- If NetSuite cannot answer, or answers with nothing or with fewer than half the brands, the last list stands.
- If the Brand list itself cannot be read (the link's role may not be allowed to see it) the brands on NetSuite's items, which Agility already keeps, are used until it can. Six brands have no items and would be missing from the drawer; none was on the form. When the list can first be read those six arrive unticked.
- Before any list has been read, and whenever the form cannot fetch it, the form uses the 52 brands written into it.

## Choices made

- NetSuite brands the form did not offer start unticked, rather than everything in NetSuite going onto the public form on the first day.
- The AGA note was removed, as a mistake. If it is a real rule it needs its own place: a line a brand can carry on the form.
- The two brands NetSuite did not have were added to NetSuite, not kept by a second list in Agility. NetSuite is the one list.
- The drawer keeps its warranty part as it was. A brand's months also show beside its tick.

## Where the code is

- `lib/service-brands.js` (new): the copy of NetSuite's list (`service_brands`, `service_brands_read`), the starting rule (`planBrandRead`, `FORM_BRANDS_BEFORE`), the old names (`NOW_CALLED`, `serviceBrandKey`), the tick (`setBrandServiced`).
- `lib/service-warranty.js`: brands compared by `serviceBrandKey`; `formBrandAnswer` (what the form is sent); the drawer's routes, with `POST /api/service-warranty/brands/serviced`. The audit gains `service_brand_serviced` and `service_brand_not_serviced`.
- `appliance-service-calls.html`: the Service brands drawer (`#sbBlock`, `.sb-*`).
- `applianceservice.html`: `applyServiceBrands`, `setBrand`, and "AGA" in the list written into the page.
- `server.js`: not changed. The form's call and the drawer's calls were already there.

## How it was checked (12/30, local, made-up requests, a stand-in for NetSuite holding brand names only)

- The library on an empty local Postgres: 82 checks. The first read; ticks; later reads (added, removed, returned, inactive, respelled); NetSuite failing four ways; two servers starting together six times; the brands on items standing in and then the list arriving; the warranty rule old against new on 12,168 requests with the same answer every time; old names; what the form is sent; every route, with someone signed out and someone without the queue refused.
- A real browser: 94 checks. The form's brand lines on a cut-down page (the same list of changes that was applied to the real form), old beside new: the same brands in the same order under NetSuite's names (run before Rheem and Sunstone were added to NetSuite, so with 50); ticks and unticks; no list; the list failing; a request on file under an old name, in both orders of arrival; a brand picked before the list arrives; the warranty drop-down, word for word against the old page. The real queue page: the drawer, a tick, an untick, a save that fails, the warranty part as before, NetSuite down, an old queue page over the new library, and all four colour schemes on desktop and phone (lowest contrast 4.7).
- Read as someone at the service desk: the drawer's second line was changed from "Untick a brand we don't service" to "Tick the brands we service", since most of the work on day one is ticking.

**Not tested:** the whole request form in a browser (only its brand lines, on the cut-down page), Agility's own NetSuite link reading the Brand list (the names were read through the chat's NetSuite connection, which is a different sign-in), the real server, and the live queue.
