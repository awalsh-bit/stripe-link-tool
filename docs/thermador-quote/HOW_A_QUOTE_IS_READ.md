# How a quote is read

`quote-reader.js` has two functions and no dependencies. `readQuote(pages)` takes the text runs pdf.js returns for each page and gives back the quote's lines. `checkQuote(...)` compares those lines with the form using the same engine the rest of the page uses. The page's own part is small: load pdf.js, get the text runs, call the two functions.

## The print form

Every page repeats one table header: `QTY | MODEL # | DESCRIPTION | PRICE | EXT PRICE`. The reader finds that row on each page and takes the column edges from it, so it does not depend on fixed positions.

- A line starts at a row with a whole number in the QTY column.
- The model number is whatever sits in the MODEL # column on that row. Hyphens are kept (`PBD-1000A`, `BE1-36RC-L`).
- Description rows continue underneath. The last one is indented and reads `BRAND, PRODUCT TYPE, Colour`; the brand is taken from it.
- Service, parts and delivery lines have no model number. They are counted and otherwise ignored.
- Section headings and notes typed on the quote (`*****INSTALL*****`, `*HINGE SWING?`) have no quantity and are ignored.
- Reading stops at the terms block (`EXTENDED WARRANTY`). The subtotal is read from the totals block.
- Nothing above the table header is read except the quote number and the date. Customer, addresses, phone numbers and salesperson are never kept.

The reader adds up every line it read and compares the sum with the quote's subtotal. When they match, nothing was missed. When they do not, the page says so in the check.

## Gifts on a quote

Salespeople write a gift three ways, and all three are read:

| On the quote | Read as |
|---|---|
| The item at its price, then a line with quantity `-1` ("Luxury Gift with Purchase") taking money off | The credit is tied to the model line above it; the line's price is the net |
| The item keyed at $500, $600 or $1,000 | Upgrade price, where the form has that upgrade price for the model |
| `-` in both price columns | Free |

A line's net price is matched against the form's four cases for that model (regular, free, upgrade, half off), with one unit of a line allowed to carry the gift. Two lines of the same model are merged first.

## What counts as a match

Within $1 a unit. Quotes are usually keyed to the whole dollar and the form carries cents (a $947.30 blower is quoted at $947.00).

A line that matches none of the four cases is reported with what it does look like: UMRP, 5% off UMRP (the Thermador Builder UMRP program), or a percentage over or under the builder price.

## What the check reports

1. Whether the lines add up to the subtotal.
2. How many BSH lines are not at a form price, and by how much in total.
3. The gifts: the quote's gift choices are priced at the form's numbers and compared with the best choice the engine can find for the same models. Gifts that are not on the program's list, or more gifts than the package earns, are called out.
4. A model with a BSH brand name on its line that is not in the form (a typo, or a model newer than the form). It goes into the models box so the page lists the closest matches.
5. Other brands on the quote, by name, as left out.

## Limits

- It reads the PDF ePASS makes. A scan has no text and is refused with a message.
- If the print form's column headings are renamed, `columnsOf()` in `quote-reader.js` is the one place that names them.
- One unit per line can carry a gift. Two free units on one line read as one free and one mispriced.
- A quote that ePASS split into two documents is checked whole only if both PDFs are dropped together (up to four files are read as one package).
- It checks one kitchen. For a multi-unit job, check one unit's quote.
