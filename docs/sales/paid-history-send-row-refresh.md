# Paid History: the Text / Email row no longer closes by itself

*Fixed 12/14. Andrew, with a screenshot of Shaun's Paid History: the "Text receipt for … to:" row was "collapsing the text field".*

## What was wrong

The payments dashboard (`dashboard.html`) reloads both tables every minute so new payments show up. The reload redraws every row, so an open **Text** or **Email** row under a payment disappeared. Whatever was typed in it disappeared too. Someone typing a phone number at the wrong moment saw the field close on them.

## What it does now

While a Text, Email or Text link row is open, the minute reload waits. It runs again on the first minute after the row is closed: by **Cancel**, by sending, or by opening a different one.

## Checked

Made-up data on a local stand-in, with the browser clock moved forward a minute:

- **Old page:** the open Text row with a typed number was gone after the reload.
- **New page:** the row and the number were still there.
- **After Cancel:** the reload ran again on the next minute.

Not tested on the live site.

## For developers

`dashboard.html`: the `setInterval` that calls `refreshDashboardData({ silent: true })` returns early while `.receipt-send-row` exists.
