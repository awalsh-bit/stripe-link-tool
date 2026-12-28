# Model Replacements

A hand-kept list of retired models and the model that took each one's place. Built 12/1 so the Brand Sales year-over-year compare can set last year's sales of an old model against this year's sales of its replacement. It is also meant to be the source for the website's "no longer available" pages when those are built.

Before this there was no general place for it. The Speed Queen truckload worksheet has its own list of predecessor models, which only that worksheet uses and which is unchanged.

## Where

- **Model Replacements** in the menu (Sales Tools, under Brand Sales): `model-replacements.html`. The whole list, a form to add to it, and a worklist of models that look retired.
- **The units drawer on Brand Sales.** Click any model; the strip at the top shows where it points and lets you set, change or remove the pointer without leaving the report. The report refreshes when the drawer closes.

Anyone granted **Brand Sales** can open both and can edit. Every save and removal is in the Activity Audit as `model_replacement_changed`.

## The rules

| | |
| --- | --- |
| One pointer per retired model | Saving the same old model again changes its pointer. |
| Many to one | Several old models can point at the same new one. |
| Chains | A to B and B to C: A is counted with C. The list shows both steps. |
| No circles | A to B then B to A is refused, with the path shown. |
| A model cannot replace itself | |
| The new model does not have to exist yet | A replacement can be recorded before its first sale. It is saved as typed and tagged "not on file", so check the spelling. |

Models are matched on letters and digits only, so `UC15IP`, `uc-15ip` and `UC-15IP` are the same model. What you type is stored the way the catalog writes it.

You can type the vendor's name instead of the model. `G 7216 SCU` finds Miele `12497130` (NetSuite's Display Name) and `5311062` finds Sub-Zero `UC-15IP` (the ePASS SKU field). If more than one model goes by that name, the save is refused and lists them.

## What Brand Sales does with it

**The two YoY views** (written and delivered). A retired model has no row of its own. Its numbers are added to the row of the model it ends at, and that row says so: *Includes TR7003WN (3 prior, 0 now), which it replaced*. Units, revenue, cost and margin are summed for both years; GM % and the % change are worked on the sums. The YoY CSV names the included models in a last column.

- Brand rows and report totals never change. Only the model rows inside a brand are combined.
- If the replacement is filed under a different brand, nothing is combined. The old model keeps its row and notes where it points. Moving its sales would change two brands' totals.
- If the replacement has not sold in either window, it still takes the row: last year's sales against zero.
- The line under the filters says how many retired models were combined in this run.

**The current view** is one window, so nothing is combined. A retired model that is still selling shows *replaced by X* after its description.

The detail CSV is unit by unit and is not affected.

## Models that look retired

The button at the bottom of the page lists models that sold in the twelve months ending a year ago, have sold nothing in the twelve months since, and have no pointer. Largest revenue first, up to 150. It is a worklist: a model that simply stopped selling needs no pointer. If the sales history on file does not reach back two years the page says the earlier year is partial.

## For the website's "no longer available" pages

Nothing public reads this list yet. The table holds what those pages need: the old model, the model it was replaced by, the model the chain ends at, and a note. When the pages are built, the natural place to answer is the stock lookup the website already calls (`/api/shop/stock`), with a `replacedBy` beside each model. That is a small addition and is deliberately not switched on, because it would publish pointers nobody has reviewed for that purpose.

Export CSV on the page gives the list with brand, descriptions, vendor names and the final model, if the website team wants it sooner.

## Marked in NetSuite (12/27)

*Andrew, 12/27/2026, after asking for PDR108MB to be made obsolete and PDR108B made as a new item: "Have we updated Lifecycle Status at all? I think we should do that via the Model Replacements page in Agility. I've added a Replacement Model free form text field in NetSuite".*

The answer to his question was no: on 12/27 one item in NetSuite had a Lifecycle Status (a Sub-Zero, Active) and none had a Replacement Model. PDR108MB was then marked by hand through the chat's NetSuite connection: Obsolete, replaced by PDR108B.

**What the page does now.** When the NetSuite link is set up, *Replacements on file* has a **NetSuite** column. For each retired model it shows what NetSuite holds:

| The cell | Means |
| --- | --- |
| A status in green, "Replaced by ..." under it | NetSuite already says it: the status is Obsolete, Discontinued or Limited Supply, and its Replacement Model is this pointer's. Nothing to press. |
| "No status", or another status, with a status box and **Send** | Not marked, or marked with something else. Pick Obsolete (the first choice), Discontinued or Limited Supply and press Send. |
| Not in NetSuite | No item goes by that model. |
| More than one item in NetSuite | Two items go by it (PDR108-MB and PDR108MB, say). Neither is changed from here. |
| Not an inventory item | A kit, a lot-numbered item, a service. Not changed from here. |

**Send** sets two fields on the retired model's item and nothing else: **Lifecycle Status** (`custitem34`, list `customlist1280`) and **Replacement Model** (`custitemwaca_replacement_model`), which gets the pointer's *Replaced by* as it is written on the page. Then it reads the item back and the row shows what NetSuite now holds, with one sentence above the list ("NetSuite now shows OLD as Obsolete, replaced by NEW."). If NetSuite says no, its reason is on the row in red and Send can be pressed again.

Choices made, any of which Andrew may want different:

- **One model at a time, from a click.** Nothing is sent when a pointer is saved, and nothing runs by itself. A pointer made for Brand Sales' compare does not always mean the item should be marked in NetSuite.
- **Anyone who can use the page can send**, the same people who can change a pointer. It is in the Activity Audit as `model_replacement_marked_in_netsuite`, with the status and replacement the item had before.
- **The replacement sent is the pointer's own**, not the end of a chain: A to B sends B even when B points on to C.
- **The new model's item is not touched.** Removing a pointer changes nothing in NetSuite.
- **Lifecycle Effective Date is not set.**
- **An item that is inactive in NetSuite can still be marked**; the cell says "inactive".
- A model is matched to an item on its letters and digits, so PDR108MB finds "PDR108-MB"; a model NetSuite writes with another mark in it (a plus, say) is found by its own spelling.
- The column is not shown when the NetSuite link is not set up, and the page is then exactly as it was. If NetSuite cannot answer, the list is shown without the column and one line says why, with *Try again*.
- Nothing is stored in Agility: the column is read from NetSuite when the list is drawn, in one question for the whole list (400 models at a time).

**Tested 12/27**, locally, against a stand-in for NetSuite and an empty local Postgres, with made-up models; nothing reached NetSuite from the tests.

- 113 checks on the library and the routes: 26 things that are not this change refused before anything is sent; exactly the two fields sent, to the right kind of item; a refused, failed, busy and lost answer; the same model written with a dash, a space, a slash and a plus; two items by one model; a kit and a lot item; someone without the page refused before NetSuite is asked; a status the list no longer has; three requests at once still go one at a time; the replacement is taken from Agility's own list whatever else arrives with the request; the audit entries.
- 155 checks in a browser as a salesperson who is not an executive, at 1280, 768 and 390 wide in green, red, purple and dark: each kind of cell, Send, Send again after NetSuite says no, the keyboard, a tap on a phone, text from NetSuite that looks like a tag shown as text, the page identical to the old one when NetSuite is not set up, and every new word passing the contrast check.
- The checks kept from the work before still pass against the changed library: Brand Pricing Strategy 91 of 91, its send 94 of 95 and the link 99 of 100. The one in each that fails counted three places in `lib/netsuite.js` that can change a record; there are four now, and the new test counts four.
- Against NetSuite itself, through the chat's connection: the question that finds items by their letters and digits answers, and returned PDR108MB as Obsolete, replaced by PDR108B.
- **Not tested:** a Send from Agility against NetSuite (the Agility Link role needs Items at Edit, and it is not known whether it can read the Lifecycle Status list; if it cannot, the three statuses are sent by the numbers they had on 12/27: 5, 6, 7), and the real `server.js` start.

## Code

- `lib/model-replacements-netsuite.js` (12/27): `GET` and `POST /api/model-replacements/netsuite`, `netsuiteStateOf`, `RETIRED_STATUSES`. Added to `server.js` with one line after the routes above, behind the same gate.
- `lib/netsuite.js`: `netsuiteSetItemLifecycle()`. `lib/netsuite-reads.js`: `netsuiteModelItems()`, `netsuiteLifecycleStatuses()`.
- `lib/model-replacements.js`: table `model_replacements` (created on first use), `listModelReplacements`, `setModelReplacement`, `removeModelReplacement`, `createReplacementIndex` (`finalOf`, `directOf`, `predecessorsOf`).
- `server.js`: `GET/POST /api/model-replacements`, `/search`, `/candidates`; `compareBrandSales(cur, old, basis, repl)`; `replacement` on `/api/brand-sales/model`.
- `lib/epass-sold-serials-postgres.js`: `findModelMasterByKeys`, `findModelMasterBySku`, `searchModelMaster`.
- Page registration: rides the Brand Sales grant through `PAGE_IMPLIED_BY`.
