# Site walk for Agility — start here

Andrew: this folder is the pre-delivery site walk tool, ready to drop into `wilson-agility`. It is written against `12_Agility_Platform_Notes.md`. I did not have the repo, so the two places where it meets your code (`server.js` and `lib/data-postgres.js`) are tested against a stand-in built from those notes. Everything else is tested as it will run.

## The one thing to know

**Please do not port or rewrite anything.** The Python server in the standalone tool has already been ported; `lib/site-walk-postgres.js` is the port. The pages are the same scripts the standalone tool runs, moved under `site-walk-assets/`. If something here does not fit Agility, change the fit (the routes file, the settings file, the shell) and leave the rules alone. `docs/RULES_REGISTER.md` lists the rules and the test that proves each one.

## What is in the folder

| Folder | What it is | Goes into the repo? |
|---|---|---|
| `drop-in/` | Three pages, their assets, the offline worker, and `lib/` (data module, rules, routes, tests) | **Yes**, as it stands, at the repo root |
| `stand-in/` | A small Express + Postgres server that imitates the parts of Agility the drop-in touches | No. It is how this was tested without the repo |
| `acceptance/` | Browser tests that run against any server address, stand-in or staging | Your call; they need Playwright |
| `docs/` | This file, the registration lines, the journey, the walk record, the rules register, the open questions | Wherever you keep feature docs |
| `demo/` | The whole tool as one HTML file with example walks, for clicking through with no server | No |
| `tools/` | The scripts that built `drop-in/` and `acceptance/suites/` from the standalone tool, and the register checker | No |

## Putting it in

1. Copy the contents of `drop-in/` to the repo root. Nothing in it has the name of an existing Agility file: pages are `site-walk*.html`, assets are under `site-walk-assets/`, modules are `lib/site-walk-*.js`.
2. Add the routes and register the pages. The exact lines are in `AGILITY_REGISTRATION.md` (two lines for the routes, four small additions for the pages).
3. Deploy. The tables (`sw_walks`, `sw_walk_events`, `sw_photos`, `sw_spec_library`) are created on first use, like every other module.
4. Grant `/site-walk-office.html` to whoever should use it. The phone page and the packet page ride that grant.

## Checking it

```
node --test lib/tests/                                   # 24 tests; the database ones skip without DATABASE_URL
SW_COOKIE="<session cookie>" node acceptance/run.mjs https://<staging>     # browser tests against staging
```

`TESTING.md` has the details, including how to run the stand-in locally and what the acceptance run printed on it.

## What step one covers, and what it leaves

Step one is everything needed to walk jobs: build a walk at the desk from a Steel Cod spec package, open it on a phone from a link, watch it fill in, sign it off, send the packet. Each walk is one row with the walk stored whole as JSONB.

It also includes the shared spec library (added in v0.9.85, after the first handoff). What people correct or add in the library, and the opening numbers they confirm against a sheet, are rows in `sw_spec_library`, so a correction made at one desk is the library at every desk. A spec book can be added to the library with no walk. `SPEC_READING.md` says how a book is read and what is and is not done by code.

Left for step two, on purpose: the reporting tables (the 25-table projection in the standalone tool's `sql/sitewalk_schema.sql`), pushing notifications onto dashboards, and the ePASS ticket comparison (Phase A, already with you). `sw_walks.payload` already stores every derived value those need, so step two reads stored rows; no phone has to re-send anything.

## If v0.9.86 is already installed

v0.9.90 changes seven files and adds none (it includes v0.9.87, v0.9.88 and v0.9.89, built in the days before it): in `site-walk-assets/`, `site-walk-core.js`, `site-walk-field.js`, `site-walk-office.js`, `site-walk-report.js`, `site-walk-specpkg.js` and `site-walk.css`; and `site-walk-sw.js` (its version stamp, which is what makes phones and browsers take the new pages). Copy those over the ones in the repo, or copy `drop-in/` whole; the result is the same. No table, route or `lib/` module changed, so there is nothing to migrate, and files of your own beside ours in `lib/` are not touched. If v0.9.85 or any of v0.9.87 to v0.9.89 is what is installed, the same copy brings it to v0.9.90. One thing is bigger: `site-walk-core.js` grows from 0.86 MB to 1.93 MB (416 KB gzipped) because it now carries 281 more models; the service worker caches it as before.

Walks already stored keep working: the new fields on an opening (`top`, `formSpec`, `merge.kind`) are absent on old walks and read as "not answered". A check can now hold a fourth value, `"later"` ("Not yet"), beside `yes`, `no` and `na`, in `formChecks` and in the walk's `prereqs`; it is stored and sent like the others, and `lib/site-walk-rules.js` did not change because "Not yet" counts as answered. A walk that is signed off or sent is left as it stands; one still in the field will ask its cooktops the countertop question before they read as finished.

What changed, and why: Cayden's first live walk is a Gaggenau kitchen with three modular cooktops flush in one countertop cutout, and the tool measured a cooktop as a width and a depth.

- **Every cooktop is measured as a countertop cutout**, not only the ones this job has: Wolf's, and one the library has never seen. Rule CUT-7.
- **A countertop cutout is measured as what it is.** A flush mount is a through cutout plus a rebate, each with the sheet's own tolerance, and a rebate depth. Gas units whose knobs mount through the cabinet front ask for the holes. The walker first answers whether the countertop is cut; if it is not, nothing in the stone is judged and the packet gives the fabricator the figures to cut to. Rules CUT-1, CUT-2, CUT-3 and CUT-5.
- **Cooktops that share one cutout are one opening** (the merge that columns already had). The combined cutout is the manufacturer's printed figure where one exists; otherwise it is worked from the printed rows, offered, and not used until a person accepts it. Wolf's printed module combinations are in too, and a hood is sized against the whole run. Rules CUT-4 and CUT-8.
- **A three-dimensional drawing** of the cutout on the phone and in the packet, drawn in SVG by `cutout3dSvg` in the core. No library was added. Rule CUT-6.
- **Fifteen models from spec book S00063549 are in the built-in library**, each figure with its page; a library variation can now carry its own readings and checks (the ovens' clear height on the cabinet face, for one). Rule LIB-10.
- **The contents page of a spec book lists a model whose sheet is one page.** Three models were being skipped. Rule LIB-11.
- **A model can be left out when a walk is set up, and put back**; adding a model is offered at the top of the list. Rule LIB-12.
- **"Not yet" is a fourth answer on every check**, for a job that is not far enough along to say. The opening is finished and reads "Verify at set"; the trade gets an open item tagged "To verify", never a correction; Wilson gets a re-check on its own pages. Rule JOB-2.
- **A range is measured beside and behind**, wherever the sheet prints the figure, and the riser or backguard a combustible wall needs is asked as a question for sales. Wolf cooktops carry their side clearance. Rule KIND-3.
- **The Thermador PRG486WDH was re-read against the manufacturer's installation instructions** and corrected in four places; the entry says where the spec sheet and the instructions disagree. Wolf's side-by-side cutout table went from five rows to the guide's nine. Rules LIB-13 and CUT-8.
- **A model the library does not hold lands on the right form more often.** The descriptions of every model sold in three years were run through the form chooser; an over-the-range microwave no longer walks as a range, a downdraft cooktop no longer walks as a hood, and an ice machine no longer walks as a plain cavity. No library model changed form. Rule KIND-4.
- **A bug you may already have seen on a live walk: the jobsite access screen's choices could not be tapped.** "How do they come in?" and "Is the route clear today?" were drawn with no click handler (so were two smaller buttons on that screen). Fixed in `site-walk-field.js`; the tests now tap them and check that every button the phone draws has a handler. Rule PHONE-3.
- **281 more models are in the built-in library**, read from nine Steel Cod spec books Cayden pulled for the purpose: every model on a site-walk job in three years that the library lacked, the best-selling and open-order built-ins, and the top laundry models. Each number is printed on the page its entry cites; the verbatim text behind every one ships in the standalone module as `docs/steelcod-request-sources.json`. Figures that exist only inside drawings are held back until read a second time, and each entry says how many. Coverage of units on site-walk jobs went from 60% to 92%. Rule LIB-14.
- **The importer takes a contents row whose sheet sits on two page spans** ("31-32, 35-36"). It was the one model the importer missed across the nine books. Rule LIB-15.
- **The packet holds long sheet text**: a block that ends in the page's bottom padding moves on, and the reference-basis table is paged by row height. Rule PACKET-8.
- Two behaviour changes to know about: a cooktop is not finished until its countertop question and checks are answered; and a reading on any form that misses its figure, or a check answered "No", now makes the opening "Modification required" on its own. Before, only width, depth and height did.

Tests: three more acceptance suites since v0.9.86, `verify-cutouts` (73 checks), `verify-notyet` (52 checks) and `verify-library-round` (27 checks, generated from the library entries it guards): 21 suites and 771 checks in all. The module tests are unchanged at 24. `demo/site-walk-demo.html` has a third example walk built on these models, and `demo/gaggenau-example-walk.json` is that walk as data.

## Read next

- `AGILITY_REGISTRATION.md` — the lines to add.
- `QUESTIONS_FOR_ANDREW.md` — eight decisions that are yours, each with a default already built so nothing is blocked, and a proposed order for step two.
- `JOURNEY.md` — what the people do, screen by screen.
- `WALK_RECORD.md` — the data.
- `RULES_REGISTER.md` — the rules that must survive, each with its function and its test.
- `SPEC_READING.md` — how a spec book is read today (no model, no tokens), and the options for making it more accurate.
