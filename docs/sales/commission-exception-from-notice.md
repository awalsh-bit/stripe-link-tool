# Commission exceptions: from the notice to the fix

**Asked for by Andrew, 12/29/2026, 8:22 AM:** "can you have commission exceptions link me to the sales commission page in the notification and instead of just the resolved comment box, wire the blue boxes I have highlighted? I don't need all of the discount lines brought over because those are legacy epass anyway, but the rest of them would be nice to live on the actual exception line instead of the notification, then I go to sales commission and see the same warning, and then I have to go hunt down one line in that particular salesperson, wiring straight to the top of the sales commission page for quick fix would be ideal". The boxes he highlighted on the line's editor: List $ override, Cost $ override, Vendor credit $, Payout % override, Note and Save.

## What it does

1. **The notice has a button.** On the dashboard, a Commission Exception notice shows **Open on Sales Commissions** beside Close. It works on the notices already there, because it is made from the notice's own reference, not from anything new stored with it.
2. **The button goes to the request.** It opens `commissions.html?exception=<the request>`. The page runs that request's month by itself and lists the request first, outlined. Open requests come next and resolved ones last. Opened any other way, Sales Commissions still runs nothing until Run.
3. **Each requested line has its boxes in the request.** Under the salesperson's note, every line shows what it is (model, ticket, client, list, margin, what it pays, commission) and the same boxes as its pencil: List $ override, Cost $ override, Vendor credit $, Payout % override, Note, Save. An EPIC Protect line has the price and the note only, as its pencil does. Saving runs the month again, so the line in the request and the statement below both show the corrected amounts.
4. **Answering is unchanged.** The response box and Resolve are still there. Saving a correction does not resolve the request.

## Choices made

- **Left out of the request's boxes:** the two ePASS discounts (Andrew: "legacy epass anyway"), Omit, the split's 100% credit, and Clear override. The pencil on the statement still has all of them.
- **Nothing a line already has is lost.** A save sends the whole correction, so the request's boxes carry the line's existing discounts, omit and split credit along unseen. Checked against the old pencil: the same typed amounts send the same words to the server.
- **A line held from an earlier month has no boxes** and says "held from Oct 2026: correct it on that month". It has no pencil on this month's statement either. A line that is no longer on the month's statements says so.
- **A resolved request shows its lines without boxes.**
- **Order:** the request the notice asked for, then open, then resolved. Before, resolved requests were listed above open ones.
- **The words in the notice are as they were** ("Review on the Sales Commissions page.").

## Where the code is

- `dashboard.html`: `openLink` in `renderOrderFlags()`, and the `a.oflag-open` style.
- `commissions.html`: `excOrder`, `excLineFind`, `excLineHtml` above `excPanelHtml`; `openExceptionFromLink` at the end; the `.exc-*` styles. Save is the pencil's own handler, which now reads the boxes it is in whether they are in a statement (`data-editor`) or a request (`data-exc-editor`).
- `server.js`: `GET /api/field-commissions/exceptions/:id`, behind the Sales Commissions page's own guard. It gives the request's id, month, salesperson code and status, and nothing else. Nothing else in `server.js` changed: saving a correction and resolving use the routes they always did.
- `lib/version-notes-list.js`: `commission-exception-from-notice`.

## How it was checked (12/29, local, made-up data)

A stand-in server with the real `lib/commission-review-postgres.js` on an empty local Postgres, the new route exactly as written for `server.js`, and made-up statements. A real browser, signed in as an office user who is not an executive and has the page. 113 checks, all passing:

- The new route: found, resolved, unknown (404), refused without the page (403) and when not signed in (401).
- The dashboard, old page beside new: the same rows and buttons, plus the link on each commission exception and on nothing else.
- The link: lands on Sales Commissions with the month run and the request first and on screen.
- Six kinds of line saved from the request and from the old page's pencil with the same amounts: a plain line, one with ePASS discounts already set, an omitted return, a split line credited in full, a Protect line, and a note alone. The request sent to the server was the same each time.
- After a save, blank boxes, a refused save (said beside the Save pressed), resolving, the pencils still working beside the requests.
- The statements on the new page are letter for letter the old page's.
- Green, red, purple and dark, at desktop and phone width: nothing wider than the screen, every word readable.

**Not tested:** the changed `server.js` running as the real server, real commission data, and the real November requests.
