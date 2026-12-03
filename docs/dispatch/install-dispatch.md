# Install Dispatch: one tool, its own shell

Andrew, 12/3: "Can there be a unique shell for the Install Dispatch Tool? We need to quickly toggle between the Capacity Engine (can you update the name), Install Route Board, and eventually the Field Tool Dashboard (the place where the installer's Field Tool inbound info will land for review)."

## What it is

On a page that belongs to Install Dispatch, the header names the tool, **Install Dispatch**, and a row under it has the tool's pages side by side:

| Tab | Page | State |
| --- | --- | --- |
| **Capacity Engine** | `capacity.html` (was "Capacity") | Built. `docs/dispatch/capacity-engine.md` |
| **Install Route Board** | `route-board.html` (was "Route Board") | Built. `docs/dispatch/route-board.md` |
| **Field Tool Dashboard** | none yet | Not built. Shown greyed, marked "soon". It is where what the installers send in from the Field Tool will land for review. |

The page you are on is filled in. One click, or one tap, goes to the other.

## Switching keeps your place

- With a **day** open (a day's window in the Capacity Engine, or the day view on the Install Route Board), the other page opens on that day.
- Otherwise it opens on the same **week**.
- The day or week rides in the address for the one hop (`?day=2026-12-05` or `?week=2026-12-07`) and is taken off again on arrival, so a refresh does not jump back. Anything that is not a real date, or a day the calendar does not cover, is ignored.
- Arriving on a day shows the board's day view for that visit only. The saved choice of week or day view is left as it was.

## Who sees what

A person sees the tabs for the pages they are granted. Someone granted only the Capacity Engine (a sales consultant) sees that tab and the greyed one. Dispatch and executives see both. The grants themselves did not change; in User Admin they are now listed as Capacity Engine and Install Route Board.

## The names

Changed 12/3: the menu, the page headings and browser tabs, the grant names in User Admin, and the links other pages use to point at the two (Fleet Management, Services, Connectors & Accessories, and each other). The file names and addresses did not change, so bookmarks still work. Running text that says "Capacity" or "the board" for short was left alone.

## Adding the Field Tool Dashboard

In `internal-shell.js`, `SUITES` lists the tool's pages. When the dashboard exists, give its entry an `href` in place of `soon` and it becomes a live tab; add its path to the page grants in `server.js` like any other page. A new page says which day or week it is showing by setting `document.body.dataset.suiteDay` / `suiteWeek` (YYYY-MM-DD), and reads `?day=` / `?week=` when it opens.

## Code

- `internal-shell.js`: `SUITES`, `buildSuiteBar`, `wireSuite`. Any other tool made of several pages can be given a shell the same way.
- `internal-shell.css`: `.internal-shell-suite`, `.internal-shell-suite-tab` (all four colour schemes).
- `capacity.html`: `sayWhere()`, and the `arrive` block at the end.
- `route-board.html`: sets where it is in `render()`, and reads `?day=` / `?week=` at start.

## Tested

12/3, in a real browser on the made-up world: the shell on both pages; a day and a week carried each way; nonsense and past dates in the address ignored; who sees which tab; an ordinary page (Fleet Management) unchanged; contrast in green, red, purple and dark; a phone. The Capacity Engine and Install Route Board suites were rerun with the new names.
