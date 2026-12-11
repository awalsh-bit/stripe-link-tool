# "We already have this request": the duplicate notice on the service forms (12/11)

## What Andrew asked

Andrew, on 12/11: "Clients still regularly submit duplicates. Can you find a way to alert the client based on similar information being submitted recently that this is likely a duplicate of a service request that is in process and to call or text 512-894-0907 or email service@wilsonappliance.com if they have any additional information to add?"

## What the client sees

On the appliance service form (`applianceservice.html`) and the HVAC service form (`hvacservice.html`), the duplicate check runs when the client presses the button to send. On the appliance form it runs before the card step. If the request looks like one already being worked on, nothing is sent, and a notice appears under the button:

> **We already have this request**
> A service request with these details reached us on December 11, and our team is already working on it. There is no need to send it again.
> To add anything, call or text 512-894-0907 or email service@wilsonappliance.com.
> [Got it] [This is a different request. Send it]

- **Got it** closes the notice and sends nothing. If the client presses send again with the same details, the notice comes back.
- **This is a different request. Send it** sends the request as usual. The notice does not come back for those details on that visit.
- The phone number and the email address are links: tapping them on a phone calls, or opens a new email.

## When a request counts as a likely duplicate

The rule is in `lib/service-duplicate-check.js`. An earlier request on the Service Request Queue counts when all of these are true:

- **It is still in process.** It is on the queue rather than archived, and its status is not Call Cancelled. Call Scheduled still counts.
- **It is recent.** It arrived in the last 30 days.
- **It is the same kind.** Appliance is checked against appliance, and HVAC against HVAC. HVAC quote requests never count.
- **It is about the same appliance.** Either:
  - the serial number is the same; or
  - the model number, or the kind of appliance (Dishwasher, Washer and so on), is the same, **and** it comes from the same person (same phone or same email) or the same address.

Two things to know about the matching:

- An address counts as the same when the house number, the first word of the street and the 5-digit ZIP match. "100 Oak Hollow Dr." and "100 OAK HOLLOW DRIVE" are the same place.
- A household that sends a dishwasher request and then a refrigerator request is not warned, because the same address alone is not enough. The two kinds of refrigerator on the form ("Free Standing" and "Built-in") count as different appliances.

## What it does not do

- **It never blocks a request.** If the check gets no answer within 6 seconds, or errors, the request goes ahead as before. The client can always choose to send it anyway.
- **It gives nothing away.** The client is told only that a request like theirs exists and the day it arrived. No name, address or appliance from the earlier request leaves the server.
- **It sends no text or email.** The notice appears on the page only.
- **It skips links the office sends.** A secure card link or prefill link the office sends for a request already on file has its request ID, and is never checked.

## For the office

Each time the notice is shown, the Activity Audit records **service_request_duplicate_warned**, with the ID of the earlier request. A client who chooses "This is a different request. Send it" files a normal request, so it still appears in the queue as a second card.

## Where the code is

- `lib/service-duplicate-check.js`: the rule (`findLikelyDuplicate`) and the date wording (`receivedOnText`, in Central time).
- `server.js`: `POST /api/service/duplicate-check`, just above `/api/service/submit-request`. It is in the public service paths list and is limited to 30 checks an hour from one address.
- `applianceservice.html` and `hvacservice.html`: `passesDuplicateCheck` and the `#dupNotice` box. The page sends only the phone, email, service address, and each unit's type, model and serial.

## How it was checked

All tests used made-up people and appliances.

- **The rule:** 20 cases, all passed. They covered:
  - the same person; the same address with a different phone; the same address with a different appliance;
  - a serial alone; a model with email only;
  - a cancelled request; a scheduled request; 29 days old against 31 days old;
  - HVAC against appliance; HVAC quotes;
  - a link for an existing request; the newest of two requests;
  - a short serial; empty input; and the date late in the evening, Central time.
- **The forms:** 20 browser checks, all passed, on a desktop and a phone-sized screen. They used a stand-in server with the same route code and a queue of made-up requests.
  - For a likely duplicate, the notice shows and nothing is sent. The audit holds only the earlier request's ID.
  - "Got it" hides the notice, and pressing send again brings it back.
  - "Different request" sends the request exactly once.
  - A different appliance at the same address goes straight through.
  - With no duplicate check on the server, requests still go through.
  - The old pages behave as before.
  - There were no page errors.

## Not tested

- The real server's start-up with this change. The route was tested in a stand-in, and `node --check` was run on the saved `server.js`.
- The live queue: how often real duplicates match this rule.
- The appliance form's card path. Stripe can't load here, so only the no-card path was run, for an appliance bought within 12 months. The check sits before the point where the two paths split, so both paths go through the same check.

## The "Possible duplicate" mark on the queue (added the same day)

Andrew, on 12/11: "Yes, add the possible duplicate mark".

When a new request arrives, the server runs the same rule against the queue. If a request about the same appliance is still in process, the new card is stamped `possibleDuplicateOf` (the earlier request's ID and when it arrived). The Service Request Queue then shows a yellow **Possible duplicate** badge under its status, with "Same appliance as the request received 12/11/26, 11:15 AM."

- This catches both ways a repeat gets through: a client who chose "This is a different request. Send it", and a client whose browser still had the old form, which never warned.
- It changes nothing else. The card is filed, texted and placed on the board exactly as before. If the stamp cannot be worked out, the request is still filed, with no mark.
- It applies only to brand-new requests. A request resent through a card link or prefill link is the same card, so it is not marked.
- The mark stays on the card. Deciding which card to keep, and cancelling the other, is still the office's call.

Code: the stamp is in the new-request branch of `/api/service/submit-request` in `server.js`. The badge is `renderPossibleDuplicate` in `appliance-service-calls.html`.

Checked with made-up rows, on desktop and phone, in the green and dark schemes: the marked card shows the badge and the note, the earlier card shows nothing, and there were no page errors. The stamp itself uses the rule tested above. The full submit route was not run here.
