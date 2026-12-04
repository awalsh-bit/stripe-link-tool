# Saving a card on the service request form, and what "Load failed" was (12/4)

## What happened

On 12/4 the office texted a client the link to add a card to her request
(`service.wilsonappliance.com/applianceservice.html?prefill=...`). She entered the card and the page answered
**"Load failed"**. She read that as her card being declined.

"Load failed" is not Stripe's wording and it is not in Agility anywhere. It is what Safari on an iPhone, iPad or
Mac says when a page asks for something and gets no answer at all: the connection dropped for a moment, the phone
put the page to sleep, or the server was restarting. Chrome says "Failed to fetch" for the same thing. Our page
printed the browser's own words to the client.

Which request went unanswered for her cannot be told from the code. Stripe and the Render log can tell (see
"If a client says the card step failed").

## Why it mattered more than a bad message

Saving a card takes six requests, in this order:

| # | Request | To |
| --- | --- | --- |
| 1 | Load the request the link was sent for | Agility |
| 2 | Ask for the Stripe key | Agility |
| 3 | Open a card entry (Stripe calls it a SetupIntent) | Agility, which asks Stripe |
| 4 | **Save the card** | Stripe, straight from the phone |
| 5 | Send the request, naming the card entry | Agility |
| 6 | Put the saved card on the queue row | Agility, which asks Stripe |

If 5 or 6 got no answer, the card was **already saved at Stripe**, but:

- the client was shown the browser's error and nothing else;
- the queue row was never told, so it stayed in "Awaiting SetupIntent" with no card. Nothing but the client's own
  phone reports a saved card to Agility;
- pressing Save again asked Stripe to save the same card entry a second time, which Stripe refuses once it has
  succeeded, so she got a second error;
- opening the link again did not help. Agility gave Stripe a key made only from the client's details, and for a
  day Stripe answers the same key with the same card entry, finished or not.

The last point had a second effect that has nothing to do with connections: a client who had saved a card, and
was sent the link again the same day for a **different** card, was handed the finished card entry and could not
save one.

All of this was reproduced on a local copy with a stand-in for Stripe.

## What the page does now (`applianceservice.html`)

- **Asks again by itself.** Requests 1, 2, 3, 5 and 6 are safe to repeat, so when one gets no answer the page asks
  again, up to three or four times over about ten seconds, showing "Your connection dropped for a moment. Trying
  again...". A request that hangs is given up on after 30 seconds and asked again. The host's own error page (a
  restart in progress) or a Wi-Fi sign-in page answering in our place counts as no answer.
- **Plain words when it still fails.** "We couldn't reach Wilson just now. Your connection may have dropped for a
  moment. Nothing you entered was lost. Please check your signal and try again." The browser's wording is never
  shown.
- **Once the card is saved, it says so.** If only the sending is left: "Your card is saved. It was not declined.
  We couldn't send the rest of your request because the connection dropped. Please check your signal and try
  again." The button changes to **Finish sending my request**, and pressing it sends the request without asking
  Stripe to save the card twice.
- **It asks Stripe when in doubt.** If Stripe's answer never reached the phone, or Stripe says the card entry is
  already confirmed, the page asks Stripe for the card entry's status and carries on if it is saved. A real
  decline is shown at once in Stripe's own words.
- **A reloaded tab picks up where it was.** Continue finds the card already saved and finishes the request without
  asking for the card again; the confirmation says so.
- **The message is brought into view** when it would land off the top of a phone's screen.
- One request is **not** repeated on its own: a brand-new request with no card (bought within 12 months). The
  server cannot tell a repeat of that one from a second request, so the client is told in plain words and decides.

## What the server does now (`server.js`, `/api/service/setup-intent`)

The page counts one **attempt**: from opening the form until the request is sent or the form is started over
(kept for the browser tab, so a reload is the same attempt). The server puts the attempt into the key it gives
Stripe. Within an attempt a repeated request still gets the same card entry back, which is what stops
duplicates. A later visit, or a link sent again for a different card, gets a new card entry. Nothing extra is
stored at Stripe. An old copy of the page still open on a phone sends no attempt and behaves as it did.

## If a client says the card step failed

1. Look the client up in Stripe. If Stripe shows the card was saved, the card went through and only Agility was
   not told. Copy the SetupIntent ID (it starts with `seti_`).
2. In Agility open **Charge A Saved Card**, paste the ID into **SetupIntent ID** and look it up. That attaches the
   card to the request the link was sent for and puts the request back in the queue as "Call Status Pending".
   The client does not have to do anything again.
3. If Stripe shows nothing saved, ask the client to open the link again. With this change that always starts a
   fresh card entry.

## Checked (local copy of the real `server.js`, a made-up queue, a stand-in for Stripe; no real card anywhere)

- The page and server as they were: the ordinary path works; each failure above reproduced.
- The changed page and server, 49 checks: the ordinary path makes the same five requests to Agility in the same
  order; a momentary drop on request 5 or 6 (no answer, answer lost after the server acted, the host's error page)
  finishes with nothing for the client to do and one queue row; a long outage ends in the "card is saved" notice
  and one press finishes it; a reloaded tab finishes with the saved card; a new tab gets a fresh card entry; a
  second card the same day is saved and is the one on the queue row; a real decline, Stripe unreachable, Stripe's
  script not loading, and the status look-up failing or never answering all behave; the hand-off to the
  scheduling step still happens when self-scheduling is on.
- An old copy of the page against the changed server: unchanged behaviour.
- On the public host name every request above is answered without a sign-in or a redirect.
- Step 2 of "If a client says the card step failed" attaches the card to the same queue row.

## Not checked

- Real Stripe. The stand-in follows Stripe's documentation: a repeated key gets the first answer back for at least
  a day, and a card entry that has succeeded is not confirmed again. Every new step falls back to the old
  behaviour if Stripe answers differently. **Save one real card through a link after this is live.**
- Safari itself. The tests run in Chromium, whose wording for the same failure is "Failed to fetch".
- What happened to the 12/4 client. That is in Stripe and in the Render log around the time she wrote.

## Still open

- **Nothing but the client's phone tells Agility a card was saved.** Stripe can notify the server directly
  (`setup_intent.succeeded`), which would close the gap for good. It is not added here because the queue is one
  file that is read and rewritten whole with nothing to stop two writers at once, and a notice from Stripe would
  arrive in the same second as the phone's own requests.
- `hvacservice.html`, `schedule.html` and `card-confirm.html` also print the browser's words when a request gets
  no answer. They take no card.

Closed since (12/4, later the same day):

- **Every push to Render stopped the server at once**, cutting off a request in flight. The server now finishes
  the requests it has before it stops. See `docs/server-stopping.md`.
- **The online shop and the standalone checkout** had the same weakness after the card is saved. Fixed the same
  way, with one more piece the shop needed: one card entry files one order. See `docs/shop/card-step.md`.
