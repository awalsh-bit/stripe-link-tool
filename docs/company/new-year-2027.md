# New Year 2027: glasses on the logo, balloons and confetti on the dashboard

*Andrew, 12/26: "I'd like to do a landing page theme for the new year. Can we put a pair of 2027 glasses on the agility logo where the Santa hat was and add some balloons and confetti where the snowflakes were?"*

*And on seeing it, the same morning: "The balloons and confetti should both be falling and they should be 50% gold and 50% black."*

*That afternoon: "make the balloons smaller, less frequent, and no strings on them. they look weird falling in reverse haha"*

## What it does

- **A pair of 2027 party glasses sits on the handwritten "Agility"** in the header's logo, on every page with the header, for someone signed in.
- **Balloons and confetti fall over the dashboard** (`dashboard.html`), half gold and half black, exactly. No other page has them. The balloons are small (16 to 24 wide, about half what they were) and have no strings. There are 2 on a phone or tablet and 4 on a desktop, and each waits out of sight for 10 to 17 seconds between falls, so one or two are on screen at a time where there were 4 to 10. Confetti is as it was: 18 pieces on a phone, up to 40 on a wide screen. In the dark scheme the black ones have a thin light edge, or they would not show.
- **It starts as soon as it is pushed and ends by itself when Monday 1/4/2027 begins, Central time.** He gave no end date; this covers New Year's weekend. To change it, change `HOLIDAY_GONE`, the first day without it.
- A page left open over that midnight loses it within ten minutes. It does not come back next year.

## What it leaves alone

- With nobody signed in, and after 1/3, the header is word for word what it was before any holiday theme. The shop and the service forms do not use this header.
- The logo is the same picture, size and place. Clicks go through to what is underneath, the menu opens over it, and nothing is printed.
- A device set to reduce motion gets the glasses only.
- Nothing is loaded from anywhere, and the logo file is not changed.

## Tested

Locally, with a made-up signed-in salesperson, a copy of the dashboard with no data, and a clock set by the test (70 checks in a real browser): the glasses' place; balloons and confetti all falling, half gold and half black; the balloons' number, size and no string; no sideways scroll; clicks and the menu; another page; nobody signed in; on in the first minute of 12/26, at midnight on New Year's and at 11:59 PM on 1/3, off as 1/4 begins, on 1/5 and a year later; a page left open; less motion; print; all four colour schemes at desktop and phone width.

Not tested: the real dashboard with real payments on it, a real phone, and browsers other than Chrome's engine.

## Where the code is

`internal-shell.js`: the block headed **New Year 2027**, just above `buildHeader`, and two lines marked `New Year 2027`. Delete the block, put the logo line back to the plain `<img>` and delete the `holidayStart` line to take it out. It does nothing after 1/3 either way. No version note: it is a decoration.
