# Service Request Queue: the table fits the window

*Fixed 12/15. Andrew, with a screenshot: "something happened to service request queue where it is cut off and they can't copy SETI."*

## What was wrong

The queue table refused to be narrower than 1,350 pixels. Long content, such as an email address or the **Transition to Podium Conversation** button, pushed it wider still. On a window narrower than that, the last column, **Stripe Refs** (the SetupIntent and its **Copy** button), sat past the right edge. The table did scroll sideways, but the scrollbar is at the bottom of the whole list, hundreds of rows down, so it looked cut off.

## What it does now

- The table fits the window down to 1,000 pixels wide. Below that, on a phone, it still scrolls sideways as before.
- A long email address, and the SetupIntent id, wrap onto a second line instead of widening the table. Other words don't break.
- Nothing else on the page changed.

## Checked

Made-up requests on a local stand-in, at window widths 1,140, 1,280 and 1,440:

- **Old page:** at 1,140 and 1,280 the SetupIntent Copy button was past the right edge.
- **New page:** it is inside the window at all three widths, and clicking it copies the SetupIntent id.

Not tested on the live site or on the team's own screens.

## For developers

`appliance-service-calls.html`:

- `table { min-width }` went from 1350px to 1000px.
- `.copy-ref-value` and the new `.cust-email` (the customer's email line) use `overflow-wrap: anywhere`.
