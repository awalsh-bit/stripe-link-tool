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

## Code

- `lib/model-replacements.js`: table `model_replacements` (created on first use), `listModelReplacements`, `setModelReplacement`, `removeModelReplacement`, `createReplacementIndex` (`finalOf`, `directOf`, `predecessorsOf`).
- `server.js`: `GET/POST /api/model-replacements`, `/search`, `/candidates`; `compareBrandSales(cur, old, basis, repl)`; `replacement` on `/api/brand-sales/model`.
- `lib/epass-sold-serials-postgres.js`: `findModelMasterByKeys`, `findModelMasterBySku`, `searchModelMaster`.
- Page registration: rides the Brand Sales grant through `PAGE_IMPLIED_BY`.
