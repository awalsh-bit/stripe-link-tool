# Raffle Prizes

*Added 12/4. Andrew: "Can you build a quick raffle prize page everyone has access to through midnight tonight? I need to title it and add a picture." What it is for: "See the prizes and explain the rules. Employees may enter using their casino tickets. Only employees may win. Must be present to win."*

## What the team sees

While a raffle is open, **Raffle Prizes** is at the top of the menu, right under Home, for everyone signed in to Agility. Nobody has to be given access. The page shows:

- the **title**, and a line saying how long the page is open ("through midnight tonight", or the day);
- the **prizes**: each one a picture, a name and a short note, any of which can be left out. One picture on its own is shown as large as the screen allows; several show as a row of cards. Tapping a picture shows it large;
- **the rules**, one to a line.

Nobody enters on this page. It shows what can be won and how; employees enter with their casino tickets at the event.

At **midnight Central** at the end of its last day the page closes by itself:

- Raffle Prizes leaves everyone's menu;
- anyone who still has the page open sees it change to "This raffle has closed";
- anyone who opens the address afterwards is told it has closed, with its title and last day. The prizes, the rules and the pictures are no longer sent to them.

Before a raffle has been set up, the page is not in the menu, and its address says "There is no raffle on right now".

## What an executive does

Executives always have Raffle Prizes in the menu, **under HR**, after Christmas Party Planning (moved there on 12/7; the team's link stays at the top while a raffle is on). Under what everyone sees is **Set up this page**, which only executives see:

1. **Title.** Required.
2. **Open through midnight on.** Starts as today. A day that has passed can't be picked.
3. **The rules.** One to a line. It starts filled in with the three rules above; change them as needed.
4. **Prizes and pictures.** *+ Add a picture* takes one picture or several at once, from a phone's camera roll or a computer. Each becomes a prize; a name and a note are optional. *+ Add a prize without a picture* is for a prize that is only words. Move up, Move down and Remove put them in order.
5. **Save.** The page above changes at once, and it is in everyone's menu from that moment.

Nothing shows to the team until Save is pressed, and leaving with unsaved changes asks first.

**To run another raffle later**, or to open a closed one again, change the day (and anything else) and press Save. There is one raffle page at a time; saving replaces what was there.

**Taking it down early:** there is no button for that yet. The page closes at midnight on its last day, and what it shows can be changed at any time before then. A Close now button is a small addition if it is wanted.

## Limits

- Title 120 characters, rules 4,000, 40 prizes, prize name 120, note 300.
- A picture is brought down to 1,600 pixels on its long side in the browser before it is sent, so a phone photo loads quickly for everyone. A file the browser can't open as a picture is refused with a sentence ("Save it as a JPEG or PNG and add it again"). The server takes pictures only, 8 MB at most.

## What is kept

- The page is one row in the database (`raffle_page`): title, rules, last day, the prizes in order, who saved it and when.
- The pictures are in the database too (`raffle_photos`). A picture no prize uses is removed the next time the page is saved, once it is an hour old.
- Each save is in the Activity Audit as `raffle_page_saved`, with the title, the day and how many prizes and pictures.
- Nothing about who looked at the page is kept, and there are no entries to keep.

## For developers

- **`raffle.html`:** one page for both. `renderView()` draws what everyone sees from `GET /api/raffle`; the `#editor` block is shown when the answer has `canEdit`. `shrink()` downsizes a picture on a canvas; `addPicture()` sends it to `POST /api/raffle/photo` straight away and keeps the id that comes back; Save sends the whole page to `POST /api/raffle`. `watchClose()` sets a timer for `closesAt` so an open screen asks again when the raffle closes.
- **`lib/raffle-postgres.js`:** `getRaffle`, `saveRaffle`, `saveRafflePhoto`, `getRafflePhoto`, `cleanRafflePrizes`, `RAFFLE_LIMITS`. Both tables are created on first use.
- **`server.js`, "Raffle Prizes" block (after `/api/auth/session`):**
  - `/raffle.html` is in `INTERNAL_PAGE_PATHS` and `EVERYONE_PAGE_PATHS`, so any signed-in user may open it.
  - `pagesWithRaffle(pages, user)` takes it back out of a non-executive's page list in `/api/auth/session` unless a raffle is open. That list is what the menu is drawn from, so the link comes and goes with no change to the menu code.
  - `rafflePayload(raffle, user)` decides what one person is sent. Prizes and rules go only to an open raffle's viewers and to executives.
  - `GET /api/raffle/photo/:id` gives a non-executive a picture only when it is on a prize of the open raffle.
  - `raffleClosesAt(throughDate)` is the first moment of the next day in `APP_TIMEZONE`, worked out by `appWallTime()` so the two daylight-time changes are right. `raffleIsOpen()` is checked against the clock on every request; the 15-second `currentRaffle()` cache holds the row, never the open/closed answer, and a save replaces it at once.
- **`internal-shell.js`:** the Raffle Prizes link after Home for everyone but an executive, under HR for an executive (`session.canManageUsers`), and the `gift` icon.

## Tested

Local stand-in server and database only (12/4): 53 checks of the server side (who is sent what signed out, as an employee and as an executive; saving and its refusals; pictures; limits; old pictures cleared; the activity log; closing and reopening), 13 of the closing time across both daylight-time changes and the year end, and 55 in a real browser (setting it up, a 4032 x 3024 phone photo, several prizes, reordering, unsaved changes, the employee's view, a phone, the page closing on an open screen, after it has closed). Every other page in each test user's list was unchanged.
