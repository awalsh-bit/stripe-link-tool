# Site walks in Agility: how it was put in (11/18), and brought to v0.9.90 (12/3)

Cayden's handoff v0.9.85, installed as he asked: `drop-in/` copied whole, nothing in it changed. These docs
(`START_HERE.md` onward) are his, copied from the handoff's `docs/`.

**What is installed now is v0.9.90.** The 12/3 update is the last section of this page.

## What was added to Agility

| Where | What |
| --- | --- |
| repo root | `site-walk.html`, `site-walk-office.html`, `site-walk-report.html`, `site-walk-sw.js`, `site-walk.webmanifest`, `site-walk-assets/` (as delivered) |
| `lib/` | `site-walk-postgres.js`, `site-walk-routes.js`, `site-walk-rules.js`, `tests/` (as delivered) |
| `server.js` | `registerSiteWalkRoutes(app, { requirePagePermission, recordAudit })`, placed **just before the global `express.json` (10 MB)**, after sign-in, CORS and the host and path checks. A walk is posted whole and can pass 10 MB; the routes carry their own 32 MB parser. Every other route keeps 10 MB. |
| `server.js` | The three pages in `INTERNAL_PAGE_PATHS`, `PAGE_LABELS` ("Site Walks", "Site Walk — field", "Site Walk — builder packet"), the Test Modules category, and `PAGE_IMPLIED_BY` (field and packet ride the office grant). |
| `server.js` | `/site-walk-sw.js` is sent with `Cache-Control: no-cache` (handoff §3). |
| `server.js` | `GET /login` forwards to `/login.html`, keeping `?next=`. The site walk's settings file sends a signed-out phone to `/login?next=<the walk>`; this keeps that file as delivered. |
| `login.html` | Honours `?next=` (a path on this site only, never `/api/` or the sign-in page itself): after signing in you land back on the walk. |
| `internal-shell.js` | Menu: Project Management → **Site Walks**. |
| `.gitignore` | The handoff folder itself stays off GitHub. |
| `lib/` + `server.js` | Added later the same day: `site-walk-reporting.sql` and `site-walk-reporting.js`, Cayden's reporting tables and views as Postgres views over the stored walks, put in place 9 seconds after start. Not part of his drop-in. See `REPORTING.md`. |

## Who can use it

Grant **Site Walks** (`/site-walk-office.html`, under Test Modules in User Admin) to each person who builds,
walks or signs off. That one grant opens the phone page and the packet too. Executives need no grant.

## Checked before delivery (local copy of the real `server.js`, test database)

- Cayden's module tests: 24 of 24 against Agility's own `lib/data-postgres.js`. On Node 21 or newer run them as
  `node --test "lib/tests/*.test.js"` (a bare folder name no longer works there).
- Cayden's journey test with Agility's real sign-in: 46 checks, all passing (the 47th reads the stand-in's audit
  list; here the `site_walk.*` rows were checked in `access_audit_log` instead).
- His 16 page suites, signed in with a session cookie, in order on empty tables: 555 checks, all passing.
- Gates: granted person opens all three pages; a person without the grant gets 403 on the pages and the API;
  signed out gets the sign-in page and 401; `lib/` and the test fixtures are never served; a 12 MB walk reaches
  the walk route while every other route keeps the 10 MB limit.

Not checked here: a real phone on the https address (Cayden's dry run: open from the link, airplane mode,
measure, reconnect, sign off, print).

## Brought to v0.9.90 (12/3)

Cayden's seven-file update, put in the way its README asks: the seven files copied over the installed ones,
nothing in them changed. They are `site-walk-sw.js` beside the pages and, in `site-walk-assets/`,
`site-walk-core.js`, `site-walk-field.js`, `site-walk-office.js`, `site-walk-report.js`,
`site-walk-specpkg.js` and `site-walk.css`. Afterwards every one of the 36 files in the new handoff's `drop-in/`
is byte for byte what the repo holds. No table, route or `lib/` module changed, and `server.js` was not touched.

His docs that changed (`START_HERE.md`, `TESTING.md`, `RULES_REGISTER.md`, `SPEC_READING.md`,
`rules-register.json`) replace the 11/18 copies here. `START_HERE.md` has his own account of what is new.

### What people will notice

- On the jobsite access screen, "How do they come in?" and "Is the route clear today?" can be tapped. They
  could not before.
- Every cooktop is measured as a countertop cutout, with a first question: is the countertop cut yet?
- Every check has a fourth answer, **Not yet**. The opening is finished and reads "Verify at set".
- 281 more models are in the built-in library.
- Two things behave differently. A cooktop is not finished until its countertop question and checks are
  answered. And a reading on any form that misses its figure, or a check answered "No", now makes the opening
  "Modification required" on its own; before, only width, depth and height did.
- A walk already signed off or sent is left as it stands.

### Where the update's own folders are kept

The zips were unpacked inside `site-walk-assets/`. That folder is served: anyone signed in to Agility gets the
scripts and pages in it, with or without the Site Walks grant, so the demo page and a second copy of the
scripts would have gone live, and GitHub would have taken them. They were moved, unchanged, to
`wilson_site_walk_agility_handoff/v0990/` (the full handoff, the seven-file update and
`site-walk-demo-v0990.html`), beside the 11/18 handoff and off GitHub with it. `.gitignore` also names the
update folder and the demo page, so one unpacked in the wrong place another time still stays off GitHub.

### Checked before it went in (local copy of the real `server.js`, a fresh test database)

- Cayden's module tests: 24 of 24.
- His journey test with Agility's real sign-in: 46 of 46 (as on 11/18, the 47th reads the stand-in's audit list).
- His 20 page suites, signed in with a session cookie, in order on empty tables: 724 checks, all passing.
  With the journey's 47 that is the 771 checks across 21 suites his notes give.
- Agility's own gates, 34 checks: the pages and API refuse a person without the grant, `lib/` and the test
  fixtures are never served, the offline worker is sent with `Cache-Control: no-cache`, a 12 MB walk reaches
  the walk route while every other route keeps 10 MB.
- The reporting views (`REPORTING.md`): all 28 read the walks v0.9.90 makes, with no error. "Not yet" arrives as
  `later` in `sw_report_prereqs.answer` and `sw_report_opening_form_checks.answer`. Cooktops that share a
  cutout are a merged opening, so `is_merge` and `sw_report_opening_merge_units` now cover cooktop runs as
  well as refrigeration columns; a count of merges counts both.
- The new files ask for the same server addresses as the old ones and name no new outside address.

### A phone that already has v0.9.85 (his suites start from a clean browser, so this was tested here)

A made-up walk built with v0.9.85, taken onto a test phone, two measurements entered with no signal, then the
server given v0.9.90. 24 checks, counting the ones behind the next section.

- With no signal the phone carries on from its saved copy and keeps the unsent measurements.
- When it next has signal, one visit is enough: the phone downloads the new copy, reloads itself onto v0.9.90,
  sends the measurements, and nothing it held is lost or altered. The walk opens in the new phone page, the
  desk page and the packet, and the phone then opens with no signal again.
- The download is larger: the phone's whole saved copy is 1.19 MB over the air (it was 0.97 MB), of which
  `site-walk-core.js` is 405 KB (it was 201 KB). Measured here with the server's own compression.

### One weakness found, for Cayden (it is in every version, not new in this one)

If the signal drops while a phone is downloading an update, the offline worker still finishes installing with
whatever files it got, deletes the complete old copy and takes over, and the page reloads itself. Tested by
letting ten requests through and then cutting the connection: the phone was left with 10 of 29 files, and until
it had signal again the Site Walk page was one unstyled line ("This device only. 3 openings are saved here.
Nothing is being sent anywhere."). Nothing was lost: the walk and its unsent measurement stayed in the phone's
storage, and on the next visit with signal the phone came up on v0.9.90, sent the measurement, and worked with
no signal from then on. The worker's code is the same in v0.9.85 and v0.9.90 apart from its version stamp, so
this is true of any update. The cure is his to make (do not replace the old copy until every file is down).

Until then: **after an update goes live, each person opens Site Walks once on a good connection before
heading to a job**, and updates are best pushed when nobody is mid-walk.

### Seen in the server log, harmless

One `Unhandled route error: POST /api/site-walk/library ... stream is not readable` during the page suites.
It is a library save whose browser had already gone (a test closing its page). Reproduced by cutting such a
request off at the right instant; nobody is waiting for the answer. The routes file is unchanged, so this was
equally possible on 11/18.

### Not checked here

- A real phone on the https address, and Cayden's dry run on it.
- An iPhone. Every browser test here and in his suites runs in Chromium; iPhones use Safari's engine.
- How long the larger download takes on a jobsite connection.

## Changed by Agility (12/11)

Walks are now kept in the phone's large store (IndexedDB) instead of the ~5 MB one, and the pages ask the browser to keep the data. What changed, how it was checked and what to tell Cayden: `STORAGE_ON_THE_PHONE.md`.
