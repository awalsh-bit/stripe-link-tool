# Christmas 2026: a hat on the logo and snow on the dashboard

**Over, and taken out of `internal-shell.js` on 12/26.** The New Year theme took its place: [new-year-2027.md](new-year-2027.md). What follows is history.

*Andrew, 12/22: "Can you write some code to add snowflakes to the main dashboard page after users sign in and put a little santa hat on the agility logo until 12/26?"*

## What it does

- **A small Santa hat sits on the "A" of the handwritten "Agility"** in the header's logo, on every page that has the header, for someone who is signed in.
- **Light snow falls over the dashboard** (`dashboard.html`, where signing in takes most people). No other page has snow.
- **Both stop by themselves when 12/26 begins, Central time.** Christmas Day is the last day. Nothing has to be pushed to turn it off, and it does not come back next December: the dates are 12/1/2026 to 12/25/2026.
- A page left open over Christmas night loses both within ten minutes of midnight, without a reload.

## What it leaves alone

- **Nobody signed in, nothing added.** The header is word for word what it was, so no page a client can see is touched. The shop, the service forms and the sign-in page do not use this header at all.
- **After 12/26 the header is word for word what it was on 12/21.**
- The logo is the same picture, the same size, in the same place. The menu button and the page's name beside it have not moved.
- A click on a flake or on the hat goes to whatever is under it. The menu opens over the snow.
- **A device set to "reduce motion" gets the hat and no snow.**
- Neither is printed.
- Nothing is loaded from anywhere: the hat and the flakes are drawn in the page. The logo file is not changed.

## Choices made

- "Until 12/26" is read as: on through Christmas Day, gone on the morning of the 26th.
- The hat is on every page with the header, since the logo is. The snow is on the dashboard only.
- The snow keeps falling while the page is open. It is light: 14 flakes on a phone, up to 30 on a wide screen, pale blue on the light schemes and near white on the dark one.

## Tested

Locally, with a made-up signed-in salesperson, a made-up dashboard and a clock set by the test (69 checks, in a real browser):

- 12/22 on the dashboard: one hat over the tip of the A, the logo and its neighbours where they were, snow falling with some flakes already part-way down, no sideways scroll, the page no taller, clicks passing through, the menu over the snow.
- Another page: the hat and no snow. Nobody signed in: neither, and the header unchanged from the old file.
- Dates in Central time: on at 11:59 PM on 12/25 and in the first minute of 12/1; off at midnight as 12/26 begins, on 12/27, on 11/30 and on 12/20/2027, with the header then identical to the old file's.
- A page opened at 11:55 PM on Christmas Day: the ten-minute look changes nothing before midnight and removes both after it.
- Less motion: the hat only. Print: neither.
- All four colour schemes at desktop and phone width: hat on the A and on the screen, flakes visible, the hat still red where the dark scheme turns the logo white, the logo where it was.

## Not tested

- The real dashboard with real payments on it (the test used a copy of the page from 12/14 with no data).
- A real phone or tablet, and browsers other than Chrome's engine.

## Where the code is, and how to take it out

`internal-shell.js`: one block headed **Christmas 2026**, just above `buildHeader` (`holidayOn`, `holidayStyles`, `HOLIDAY_HAT`, `holidayLogo`, `holidayStart`), and two lines marked `Christmas 2026`: the logo line in `buildHeader` and `holidayStart(session)` after the session loads. Delete the block, put the logo line back to the plain `<img>`, delete the `holidayStart` line. It does nothing after 12/25 either way.

No version note: it is a decoration, not a change to how anything works.
