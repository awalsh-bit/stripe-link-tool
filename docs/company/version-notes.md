# Version notes

*Added 12/7. Andrew: "I'd like to do a new thing where we have a popup with version notes. Can you build auto-versioning where major features have a basic 26.12.001 style code for year and month they went live and then a number for the feature, bug-fix, etc. Users should get a notification of all version numbers as a one time alert if they have access to the page that changed."*

## What the team sees

The first time someone opens any Agility page after a change has gone live, a popup headed **What's new in Agility** lists the changes to the pages they can open. The heading stands alone; nothing on screen says whose pages they are (see "Changed on 12/9"). Each one has:

- its **number**, such as 26.12.006: the year and month it went live, then its number that month;
- a tag: **New**, **Improved** or **Fixed**;
  (Andrew, 12/11: **New** is for a new page or a big new feature. A change to something that already exists is **Improved**, even when it adds a step.)
- the day it went live, a title, and one or two short sentences;
- a link to the page it is about.

They are shown it once. Showing it is what counts: closing the tab without pressing **Got it** does not bring it back.

The footer of every page reads **Version 26.12.010**, the latest number. That link opens the full list for the pages that person can open, with anything they have not been shown yet marked "Unread".

## Who is told what

- A note belongs to one or more pages. Someone who can open any one of them is told. "Can open" is the same list their menu is drawn from, so an executive is told everything and a salesperson only what touches their pages.
- A note marked for everyone goes to everyone.
- A note is news for **45 days**. After that it is only in the full list, so someone given a page months later is not handed its history.
- Someone whose **account is made after** a note went live gets no popup for it. A new hire starts clean and can read the list from the footer.
- A note for Raffle Prizes follows the raffle: the team is told about it only while a raffle is on, because that is the only time the page is theirs. There is no such note at present (see "Changed on 12/9").
- Nothing about a page someone cannot open is sent to their browser at all.

## How a number is given

Nobody types a number. The first time the server starts with a note it has not seen, it gives the note the next number for that month, in the order the notes are listed, and stores it. From then on the number never changes and is never reused, even if the note is reworded, moved in the list or taken out.

"The month it went live" is the month of that first start, in Central time. A note pushed at 11:30 PM on New Year's Eve is 26.12; half an hour later it is 27.01.

## How a note gets written

Andrew, 12/7: "Claude automatically gives me the recommended package for a version number and I approve it. No manual work on Andrew's plate in Agility."

**Changed 12/26. Andrew: "Add all changes to version notes and honestly I'm good with you just adding them as long as they don't sound weird (and especially restrictive) for any users."** Notes no longer wait for his approval.

So each change comes with its note: what kind it is, its title, its sentences and which pages it belongs to. It goes into the list in the repo with the change, he is told what was added, and it gets its number when he pushes. There is nothing to do in Agility.

- **Not weird:** the words the reader would use, nothing about how Agility works inside.
- **Not restrictive:** a note says what someone can now do. It never says who can't, "only", "executives" or "if you have access".
- A change that only some of a page's people have goes to those people: choose `pages` so nobody is told about something they will not find. Weeks of supply (Manager mode on Inventory Lookup) is filed under the Ordering Report's page, which is what gives Manager mode, and links to Inventory Lookup.
- Holiday decorations and small wording or sort changes get no note.

The list is one file, `lib/version-notes-list.js`. Its header says how an entry is written. New entries go at the end. Cayden and Jack can add theirs the same way.

## What is kept

- `version_notes`: each note's id, its number and when it went live.
- `version_note_seen`: one row for each person and note they have been shown.

The words of a note live in the file, not the database, so a wording fix is just a push.

## Limits and failure

- A badly written entry (a duplicate id, no pages, an unknown kind) is left out and reported in the server log. It never stops the server or the other notes.
- If the notes cannot be read, signing in and the menu work as ever and no popup is asked for.
- The popup waits for the next page if another dialog is already open.

## Also changed on 12/7

- The word **Dashboards** above the menu's search box is gone.
- **Raffle Prizes** is under HR for executives (`docs/company/raffle-prizes.md`).

## Changed on 12/9

Andrew, on the popup reading "11 changes to the pages you can open": "take out this text about 'pages you can open' that sounds weird."

- The line under the heading is gone from the popup and from the full list (which read "Agility is at version 26.12.011. These are the changes to the pages you can open.").
- "New to you" in the full list is now "Unread". It sat beside a "New" tag.
- With nothing to show, the list says "No version notes yet."
- The eleven notes were cut to one or two short sentences each, 972 characters in all, down from 2,478. Their ids, kinds, titles and pages are unchanged, so nobody is shown one again.
- The rule for a note's text, at the top of `lib/version-notes-list.js`, is now one short sentence, two at most, about 140 characters.

- The Raffle Prizes note (26.12.005) was taken out of the list. Andrew: "you can delete the raffle prize one - I didn't end up using this time around." The other ten keep their numbers, 26.12.005 is not reused, and nobody is shown anything again. The page itself is untouched.

The standing rule behind this, and the read-through that goes with it, are in `docs/DEV-NOTES.md`.

## For developers

- **`lib/version-notes-list.js`:** `VERSION_NOTES`, the entries.
- **`lib/version-notes.js`:** `checkVersionNotes`, `registerVersionNotes` (numbers new entries inside one transaction behind an advisory lock, so two servers starting together agree), `versionPeriod`, `versionCode`, `versionNoteSeenIds` / `markVersionNotesSeen` (kept in memory for five minutes per person), `versionNoteUserSince`.
- **`server.js`, "Version notes" block:** `loadVersionNotes()` at start; `versionNotesForUser(user)`; `/api/auth/session` carries `versionNotes: { latest, unseen }`; `GET /api/version-notes` (`?unseen=1` for the popup) and `POST /api/version-notes/seen { codes }`.
- **`internal-shell.js`:** `openVersionNotes({ alert })`, opened once after the session loads when `unseen` is above zero, and from the footer link (`data-open-version-notes`). `window.openVersionNotes` is there for a page that wants its own link.
- **`internal-shell.css`:** `.internal-shell-notes`, `.isv-*`. The dialog frame is the profile dialog's.

## Tested

Local server and database only (12/7): 31 checks of the numbering (months and the Central-time turn of the year, order, later additions, removals, backdating, a bad entry, two servers starting together), 28 of the server side (who is sent which notes, once; a restart; a later deploy; a new account; old notes; the notes' table being unreadable), and 35 in a browser as an executive, a salesperson and an employee on a phone (the popup, the footer link, the links in a note, the two menu changes, a raffle opening, a later deploy). The raffle page's own checks (53 and 55), the confirmation text's (54 and 31), the Transition button's (19) and the service form's (54) still pass with it in place.

12/9, the wording: the same three sets again with the new words (31, 28 and 35), and 28 more that check each note against the rule and read the popup on screen as an employee on a phone, a salesperson, an office user and an executive.

## Not tested

- The first real start on Render, which is when the first ten notes get their numbers. If they are pushed in December they are 26.12.001 to 26.12.010 in the order listed.
- Every page with the popup over it. It is drawn by the shared shell, so it is the same on each, but only a handful were opened here.
