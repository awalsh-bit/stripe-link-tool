# Site walks: an Archive button on the list, and Agility's header and footer (12/11)

Two changes Agility made to the site walk on 12/11, under Andrew's rule from the same day that the site walk is now Agility's to change.

## What Andrew asked

- "Next, can you add an archive button for these walks?" He showed the **On Agility … walks · every device** list on the Site walks page.
- "site walks also needs the standard Agility header and footer". At the time the site walk pages had their own header, with two links, and their own footer.

## The Archive button

On the Site walks page (`site-walk-office.html`), every row of the **On Agility** list now has an **Archive** button.

- **The first tap only arms it.** The button changes to "Tap again to archive", and the second tap archives the walk. This is the same two-tap pattern as the "Archive walk" button already on a walk's setup page.
- **Archiving hides the walk; it deletes nothing.** The walk leaves this list and the phones' pick-up list. The server keeps it, marked archived, along with who archived it and when.
- **Show archived walks**, under the list, opens the archived ones. Each has a **Restore** button that puts it back in the list.
- **Unsent changes block it.** If the computer you are on holds changes to that walk that have not been sent yet, it is not archived. You see "This computer has changes to this walk that have not been sent yet. Let them send, then archive it."
- **Every walk is listed.** The list used to stop at 12, so one of the 13 walks in Andrew's screenshot was not shown. It now shows every walk on the server that is not archived.

This uses the archive and restore routes the server already had (`/api/site-walk/walks/<id>/archive` and `/restore`, `lib/site-walk-routes.js`). Both write to the Activity Audit. No server change was needed.

Code:
- `site-walk-core.js`: `archiveById` and `restoreById`.
- `site-walk-office.js`: the button column in `serverPanel`, `archivedPanel`, `fetchArchivedWalks`, and the `archiverow`, `restorerow` and `togglearchived` actions.

## Agility's header and footer

The three site walk pages now use Agility's own header and footer, from `internal-shell.js`, like every other internal page. The pages are `site-walk-office.html`, `site-walk.html` and `site-walk-report.html`.

- **The header and menu.** The header carries the Wilson Agility logo, the hamburger menu with every page the person may open, their initials (Personal Settings) and **Site Walks** as the page label.
- **The tabs.** The site walk's two links, **Site walks** and **Field tool**, are now tabs under the header. This is the same row the Install Dispatch pages have, added as a second tool in `SUITES` in `internal-shell.js`. The packet page has no tab of its own; it opens from a walk.
- **The footer.** The footer is the standard one: Home, Version notes, Page feedback and Sign Out.
- **Colour schemes.** Green, red and purple restyle the header, tabs and footer, while the walk itself keeps its own colours. The site walk screens have no dark version, so a person on the dark scheme sees these three pages in green. Their choice is kept, and every other page stays dark for them. This is a new opt-out in `internal-shell.js`: a page that sets `data-shell-no-dark="true"` on `<body>` shows the dark scheme as green.
- **With no signal**, the field tool still opens from the phone's saved copy, but without the Agility header. The header comes from the server, and the saved copy is only the site walk's own files. Nothing about measuring or saving changes.

The site walk's own header and footer code in `ui.js` is untouched. It draws nothing now, because the pages no longer have the places it draws into.

## Phones pick it up

`site-walk-sw.js` has a new release stamp (`…0.9.90-a2-…`), so phones and browsers take the new pages on their next visit with signal, as before.

## How it was checked

All tests were local. They used made-up walks, a local copy of the site walk server routes and a local test database.

- **Archive (11 checks, all passed).**
  - Three walks were sent to the server.
  - A browser that holds none of them sees an Archive button on each row.
  - The first tap arms the button and the second archives: the walk is off the server's list, off the screen, and in the archived list.
  - Show archived walks lists it, and Restore puts it back on the server and on screen.
  - A browser holding a walk with a change it could not send is refused, with the message above, and the walk stays.
  - There were no page errors.
- **Header and footer (42 checks, all passed).** The three pages were checked in all four schemes, on desktop and phone.
  - Agility's header and footer are there, and the old header is gone.
  - The office and field pages have the Site walks and Field tool tabs.
  - The scheme drawn is green, red or purple as picked. Dark draws green on these pages, and another Agility page (the Ordering Report) still draws dark.
  - There were no page errors.
- **Storage (28 checks, all passed).** The storage checks from `STORAGE_ON_THE_PHONE.md` were run again on the changed files, including opening and saving with the server off and sending when it came back.

## Not tested

- A real phone and a real iPhone. Only Chromium ran here.
- The live server. These were the same routes running locally.

## For Cayden

Cayden built the site walk. Tell him:

- the pages now use `internal-shell.js` for their header and footer;
- `site-walk-office.js` has the archive column;
- `site-walk-core.js` has `archiveById` and `restoreById`.

A future copy of his files should keep these changes, and the storage change, or they will be lost.
