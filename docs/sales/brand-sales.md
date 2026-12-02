# Brand Sales: vendor names, brand naming, replaced models

Notes on three things the Brand Sales report (`brand-sales.html`, `/api/brand-sales*`) does that are not obvious from the screen.

## Equivalent / vendor name beside the model (12/1)

Some vendors know an item by a different name or number than the one Wilson sells it under. The report shows that other name in a small box beside the model, on the model rows of all three views, in the heading of the units drawer, and as a **Vendor name** column (right after **Model**) in the summary CSV, the YoY CSV and the detail CSV.

| Brand | The model on the report | What the box shows |
| --- | --- | --- |
| Miele | Material number, e.g. `12497130` | Model name, `G 7216 SCU` |
| Sub-Zero, Wolf, Cove | Model, e.g. `UC-15IP` | Sub-Zero Group item number, `5311062` |
| Best, Scotsman, Fisher & Paykel, DCS | Model | The number keyed in the ePASS SKU field |

Nothing is typed into Agility for this. The name comes from two places, in this order:

1. **NetSuite's Display Name**, where it differs from the item number. This is the rule Inventory Lookup and the website lookup already use. It is preferred because it is complete.
2. **The SKU field on the ePASS model**, where it differs from the model. This field holds 20 characters, so a long Miele name is cut short there (`G 5266 SCVi SFP Acti`); that is why NetSuite goes first.

When neither has a different name, the row looks as it always did. Hovering the box says which of the two it came from, which is where to fix a wrong one. A SKU of `?`, `N/A` and the like is ignored.

Where the two sources overlap they agree: in the September ePASS export, 126 models have both and none disagree (16 are the ePASS name cut at 20 characters). About 930 models have only the ePASS SKU, which is where every Sub-Zero Group number comes from; NetSuite does not hold those.

The ePASS field is whatever was keyed there. A handful of Zephyr hoods carry an earlier revision of the same hood in it (`AK9346BS` shows `AK9346AS`); correct those in ePASS if they bother anyone.

Code: `brandSalesVendorNames()` in `server.js`; `sku` on `listSoldSerialsByModel()` and `skus` on `listSoldSerialDetail()` in `lib/epass-sold-serials-postgres.js`. The ePASS pull already sends the field (`finished-model-master` and the open-order lines), so nothing changes on the ePASS server.

## How a brand row gets its name (fixed 12/1)

ePASS files every model under a short brand code. The report gives each code one name: the brand NetSuite has for most of that code's models, then the brand table (`data/shop-brand-names.json`), then the ePASS brand description.

Until 12/1 "most" was wrong in one case. A NetSuite name containing a lower-case letter beat a name written in capitals before anything was counted. NetSuite writes LG in capitals, so the LG code took the name of its sub-brands and every LG model was filed under "LG Signature". The name also depended on which models were in the window, and the Brand filter worked it out from one sample model, so the three could disagree.

Now:

- Names are counted first. Proper case only chooses between two spellings of the same name.
- The count covers every model in the ePASS model master, so a code has the same name on the report, in the Brand filter, in the supplier map and in the exports, whatever dates are picked.
- A tie between two different brands goes to the one the brand table has for the code.

LG Studio and LG Signature models stay inside the LG row. ePASS has one LG code for all three and the report is built on the code. Run against the September export, LG was the only code this changed.

Code: `nameForCode` in `lib/brand-names.js` (also used by the Quote Follow-Up brand filter and the clearance list); `brandSalesResolver()` in `server.js`.

## Retired models in the YoY views (12/1)

A model that was replaced is counted on its replacement's row in the two year-over-year views, so last year's sales of the old model sit beside this year's sales of the new one. The pointers are kept by hand on Model Replacements, or from the strip at the top of any model's units drawer. Brand rows and totals do not change. See `docs/sales/model-replacements.md`.
