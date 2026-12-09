# The card step on the shop and the checkout: dropped connections (12/4), card boxes that do not load (12/7)

This is the shop's side of what was found on the service request form the same day
(`docs/service/card-on-file.md`). Both the Express shop (`shop.html`) and the standalone checkout
(`checkout.html`) save a card with Stripe and then send the order to Agility. Nothing is charged online.

## What was wrong

Placing an order is two steps: Stripe saves the card, then the page sends the order. If the second step got no
answer (the phone lost its connection for a moment, or the server was restarting after a push), then:

| | Express shop | Standalone checkout |
| --- | --- | --- |
| What the shopper was shown | The browser's own words: "Load failed" on an iPhone, "Failed to fetch" in Chrome | "We couldn't reach Wilson just now..." |
| Pressing Place order again | Stripe refused: it will not save the same card entry twice | The same |
| If the order had in fact been filed | She was never told. Back in her cart, her own items read as taken by someone else | The cart link, reopened in the same tab, showed the cart again. With another unit in stock a **second order** was taken for it |
| If the order had not been filed | No way to finish: the same cart got the same finished card entry back for a day | The same |

The server had one more gap behind this: the same order request sent twice was priced as a new order. With the
unit already held by the first order it answered "claimed by another buyer"; for a special-order cart, which
holds no unit, it filed a second order.

All of it was reproduced on a local copy with a stand-in for Stripe before anything was changed.

## What happens now

**The pages (both):**

- **Ask again by themselves.** Opening the card step and sending the order are safe to repeat, so when a request
  gets no answer the page asks again, up to four times over about ten seconds. The button reads "Trying again…".
  A request that hangs is given up on after 30 seconds and asked again. A host's error page during a restart, or
  a Wi-Fi sign-in page answering in our place, counts as no answer.
- **Plain words when it still fails.** Before the card is saved: "We couldn't reach Wilson just now. Your
  connection may have dropped for a moment. Nothing in your cart was lost. Please check your signal and try
  again." After it is saved: "Your card is saved. It was not declined. We couldn't send your order because the
  connection dropped. Please check your signal and press Place order again."
- **Never ask Stripe to save the same card twice.** Once Stripe has confirmed the card entry, a second press only
  sends the order. If Stripe's answer never reached the phone, the page asks Stripe whether the card is saved and
  carries on if it is. A real decline is shown at once in Stripe's own words.
- **The card step reopened** (Edit my order, closing the cart, a reload of the tab): where the card is already
  saved there is no card form, only "Your card was saved a moment ago and is securely on file, so there is
  nothing to enter again", the authorisation box, and Place order.
- **The page reopened after the order was filed unseen:** the page asks the server whether that order arrived.
  The shop shows the thank-you with the order number and clears the cart. The checkout says the cart has already
  been sent, with its number.
- **A later visit in a new tab** gets a fresh card entry, never the finished one.

**The server:**

- **One card entry files one order.** A repeat of the same order request is answered with the order already
  filed, with the same number and totals. Requests for the same card entry take turns, so a repeat that arrives
  while the first is still being filed waits and then finds it. A canceled order does not answer for its card
  entry.
- **A cart link that has become an order says so** even when the page still holds its lines.
- **Each attempt gets its own card entry** at Stripe (the page counts an attempt from the first time the card
  step opens until an order is placed).

## When the card boxes do not load (12/7)

The card number, date and code boxes are Stripe's, loaded into the page after the card step opens. Until they
finish they are grey shapes that take no typing. On a weak signal, or with something on the shopper's device
blocking Stripe, they can stay that way, and both pages said nothing. A service client met exactly this on the
service request form on 12/7 (`docs/service/card-on-file.md`); the shop and the checkout had the same gap.

Both pages now listen to Stripe:

- **Not ready after twelve seconds:** a note appears right above the boxes saying what is probably wrong (signal,
  or something blocking the card service) and that nothing in the cart was lost, with **Try again**. The boxes
  are left alone, and the note goes away by itself if they do finish.
- **Stripe reports that they could not load:** the dead boxes are taken away, Place order waits, and the note says
  so, with **Try again** and the phone number (512-894-0907).
- **Try again** asks for the same card entry, never a second one. On the checkout the tick in the authorization
  box is kept.

The timer never blocks or removes a working card box. If Stripe never reported "ready", the worst that happens
is the note above boxes that work.

The server also cuts the cart's item list to the 500 characters Stripe will take before copying it onto the card
entry as a label (about eighteen units fill that). Before, a cart that large would have been refused at the card
step with Stripe's own message. The order itself keeps every line.

## For the office

Nothing changes in Online Shop Orders. An order that a shopper's phone never saw confirmed is an ordinary order:
it arrives once, and the shopper is shown its number the next time her page reaches the server.

If a shopper says she could not finish: look for her order first. If there is none, look her up in Stripe. A
saved card with no order means her order never arrived; she can place it again, and will not be stuck.

## For developers

- **Pages.** `askServer()` in `shop.html`, `ask()`/`post(path, body, tries)` in `checkout.html`: one request,
  asked again only on no answer. `cardAttempt` (`sessionStorage`, `wilsonShopCardAttempt` /
  `wilsonCheckoutCardAttempt`) is sent to `/api/shop/setup-intent` as `attemptId` and renewed when an order is
  placed. `savedFor` is the card entry Stripe has confirmed. `cardAlreadySaved()` asks Stripe.js
  (`retrieveSetupIntent`), with an 8 second limit; any doubt reads as no, and the page behaves as it did before.
  The pending card entry (`wilsonShopPendingOrder` / `wilsonCheckoutPendingOrder`) is set once the card is
  saved and cleared when the server answers; `checkPendingOrder()` / `checkPending()` use it when the page opens
  and before the card step opens again.
- **`POST /api/shop/setup-intent`** takes `attemptId` (folded into the Stripe idempotency key, not stored at
  Stripe) and answers `repeatSafe: true`. The pages ask for the order more than once only when they have seen
  it, so a new page that reaches an older server during a deploy asks once, as before.
- **`POST /api/shop/submit-order`**: `shopOrderTurn(setupIntentId)` (one at a time per card entry, in this
  process) and `shopFiledOrderAnswer(setupIntentId, shopper)` (the filed order as the first answer gave it:
  `{ success, orderNumber, totals, quoteReference, alreadyFiled: true }`). The totals are rebuilt from the stored
  order with only the shopper's keys (`SHOPPER_TOTALS_KEYS`, and the promo's code, description, kind and value):
  the ePASS misc code and the per-line split stay with the office.
- **`POST /api/shop/order-placed { token, setupIntentId }`** → `{ placed: false }` or
  `{ placed: true, orderNumber, totals, quoteReference }`. Public on the shop host. It answers only for the
  shopper whose token matches the order; anyone else gets `{ placed: false }`.
- **`POST /api/shop/checkout`** answers `placed` for a converted handoff whether or not `lines` were sent.
- An old copy of either page still open on a phone sends no `attemptId` and asks once; it gets the old behaviour
  from Stripe (the same cart, the same card entry for a day) and the new one from the server (one order per card
  entry).

## Checked (local copy of the real `server.js`, made-up stock and shoppers, a stand-in for Stripe; no real card anywhere)

- The server, 29 checks: attempts; one order for a repeated request, for three at the same moment, for a
  special-order cart and for an old page; the repeat's totals equal the first answer's, with none of the
  office-only promo details; the look-up answers only the order's own shopper; a reopened cart link is placed
  with or without lines; a canceled order is not reported as placed.
- The Express shop, 31 checks, and the standalone checkout, 29 checks, in a browser: the ordinary path makes the
  same requests as before; a momentary drop (never arrived, arrived with the answer lost, the host's error page)
  ends with the order placed and one order on file; a long outage ends in the "card is saved" notice and one
  press finishes it; a reload shows the filed order, or carries on with the saved card; Edit my order and back; a
  new tab later; a real decline; Stripe's script getting no answer; a drop while the card step opens. One
  purchase event per order throughout. On a phone the notice is on the screen and nothing runs off the side.
- The suites that were already there, against the changed files: checkout 80 and 57, order records 49 and 41,
  outlet 34 and 32, closeouts 34 and 28, and the service request card step 49. All pass.

- 12/7, card boxes that are slow, late, never load, or fail to load, on both pages (38 checks, phone and desk
  sizes): nothing is said while they load normally; the note appears at twelve seconds and goes when they load;
  a failure removes the boxes and holds Place order; Try again reuses the one card entry and the order goes
  through once; closing the cart or going back to edit the order while they load leaves nothing behind. The
  12/4 checks still pass (29 server, 31 shop, 29 checkout).

## Not checked

- Real Stripe. The stand-in follows Stripe's documentation: a repeated key gets the first answer back, and a card
  entry that has succeeded is not confirmed again. Every new step falls back to the old behaviour if Stripe
  answers differently. **Place one real order on each page after this is live.**
- Safari itself. The tests run in Chromium.
- Stripe's real card boxes. They cannot be loaded here, so "ready" and "could not load" are taken from Stripe's
  documentation of the Payment Element (`ready`, `loaderror`). **When placing the real order above, confirm no
  note appears over the card boxes.**
- Two servers at once. One order per card entry is kept in order within one running server, and by the look-up of
  the filed order. Render runs one; for the moment of a deploy when two overlap, a repeat only follows a request
  that got no answer, and the stopping server now answers what it has in flight (`docs/server-stopping.md`).
- The older measurement walk (`gtm`) stops at its product page in today's test shop, with or without this change
  (the model it uses is no longer in stock there). The purchase event is covered by the new tests instead.

## Still open

- In the first six seconds after every start, the wider delivery area (the ZIP list with a fee per ZIP) is not
  loaded yet, so a shopper in the wider area who reaches the new server in that window is answered as if her
  ZIP were not on the list. Seen while testing; not changed here.
- A shopper who comes back in a different tab after her order was filed unseen has an empty cart and sees the
  unit as unavailable. Her order is in, and the consultant's call is what tells her.
