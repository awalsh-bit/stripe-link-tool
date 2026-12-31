# Thermador builder quote for Agility — start here

Andrew: this is a small sales tool, ready to drop into `wilson-agility`. It is one page and one folder of assets. It adds no routes, no tables and no server code, and it stores nothing.

## What it does

- **Prices a package.** Paste Thermador, Gaggenau or Bosch model numbers and it gives the Preferred Builder price for each line from BSH's Q4 2026 quote form, the package total, and which 2026 Gift with Purchase items take the most off. It also checks the package against the per-order rules for Preferred Builder pricing.
- **Checks a quote that is already built.** Drop the quote PDF that ePASS prints onto the page. It pulls the models and quantities, compares every BSH line's price with the form, and says whether the gifts on the quote are the best ones available. The PDF is read in the browser; it is not uploaded.
- **Shows dealer cost and margin** to someone who types the BSH quote form's password. Cost is encrypted in the asset folder and is never on the page until then.

## What is in the folder

| Folder | What it is | Goes into the repo? |
|---|---|---|
| `drop-in/` | `thermador-quote.html` and `thermador-quote-assets/` | **Yes**, as it stands, at the repo root |
| `single-file/` | The same tool as one HTML file with everything inside it, and an example quote PDF | No. Open it in a browser to try the tool |
| `tests/` | The quote reader's tests and their fixtures | Your call |
| `docs/` | This file and how a quote is read | Wherever you keep feature docs |

## Putting it in

1. Copy the contents of `drop-in/` to the repo root. Nothing in it has the name of an existing Agility file or of a site-walk file.
2. Register the page. Names are from `12_Agility_Platform_Notes.md` §5, as in the site-walk handoff; if the real ones differ, the intent is one internal page with one menu entry.

   ```js
   INTERNAL_PAGE_PATHS   += "/thermador-quote.html"
   PAGE_LABELS["/thermador-quote.html"]     = "Thermador Builder Quote"
   PAGE_CATEGORIES["/thermador-quote.html"] = "test_modules"     // or wherever sales tools sit
   ```

3. Serve `/thermador-quote-assets/**` from the root, the way the repo's other static files are. Read the next section before deciding who can fetch it.
4. Grant `/thermador-quote.html` to sales.

## The one decision: who can fetch the assets

The site-walk assets hold no data, so they are served with no login. Three files here are different:

- `models.json` is BSH's Preferred Builder price list: 911 models with UMRP, builder price and upgrade price. BSH gives it to dealers for builder sales only.
- `cost.enc.json` is dealer cost, encrypted (AES-GCM, key from PBKDF2-SHA256 at 250,000 rounds) under the BSH form's password. That keeps cost off the screen of someone who does not have the password. It is not a substitute for the login, because BSH hands the same password to every dealer.
- `promo.json` is the gift program's rules, which are public.

So `models.json` and `cost.enc.json` should sit behind the session. If Agility's static folders are open, put those two behind `requirePagePermission("/thermador-quote.html")`. The page fetches them by relative address on the same origin, so nothing in the page changes whichever way you do it. `engine.js`, `quote-reader.js` and `vendor/` hold no data.

## Things to know

- **Cost unlock needs https.** It uses the browser's WebCrypto, which exists only on a secure page (the same condition the site walk's offline worker has).
- **Nothing is fetched from outside.** The page uses system fonts here (Segoe UI, Consolas). The copy Cayden has in Claude loads web fonts; this one does not.
- **The PDF reader is pdf.js 3.11.174** (Mozilla, Apache 2.0; licence in `vendor/`). It is loaded the first time someone drops a file, and it runs on the page itself, so no Worker is started. It is a separate copy from the site walk's on purpose: either tool can be changed or removed without touching the other.
- **Nothing is stored.** No cookies, no browser storage, no requests other than its own files. The quote check is gone when the page is reloaded.
- **It draws its own header** and does not load `internal-shell.js`. Add that script to `thermador-quote.html` if you want the Agility menu on it.
- `window.claude` in the page script is for Claude's own viewer. It is absent on Agility and the page takes the other branch.
- The asset folder's location is one attribute: `<html data-assets="thermador-quote-assets/">`. Change it there and in the two `<script src>` tags if you move the folder.

## Each quarter

BSH sends a new quote form each quarter. `models.json`, `promo.json` and `cost.enc.json` are built from it; Cayden rebuilds them with Claude (the build scripts are in the Wilson SightLine project as `thermador_quote_extract.py` and `thermador_quote_build_data.py`). An update is those three files and nothing else.

`promo.json` carries the gift program's end date, 31 Dec 2026. After that date the page shows a warning that the gift suggestions use the 2026 rules, until `promo.json` is replaced with the 2027 program. BSH had not posted 2027 terms when this was built.

## Checking it

```
node tests/test_reader.js        # 62 checks, no database, no network
```

In a browser: open `/thermador-quote.html` and drop `single-file/example-quote.pdf` on it. The page should say:

- "Pulled 7 models from Q00000000."
- 8 model lines and 10 other lines read on 2 pages, adding up to the subtotal, $36,385.55.
- 1 of 7 BSH lines is not at a price from the form, $290.89 over it (the MicroDrawer is keyed at UMRP).
- The gifts on the quote take $3,519.14 off; the best use takes $4,208.11 off, $688.97 more.
- Left out: Zephyr PRCG15P0AP.
- Package at builder price $30,538.06.

With the BSH form password in "Cost and margin", a cost and margin line appears in the check and two columns appear in the lines table.

What was run before this was handed over: the pricing engine against the BSH workbook's own formulas (1,580 checks; not shipped because they need the workbook, which holds dealer cost); the reader's 62 checks; and a browser run in Chromium of five real quotes and the example quote on this `drop-in/` served by a plain static server, on the single file over http and opened from disk, and in Claude's viewer.

## Read next

`HOW_A_QUOTE_IS_READ.md`, if a quote ever reads wrong.
