# Recalls, and "sent despite the duplicate notice" (12/29)

Read beside `duplicate-request-notice.md` (the rule as built 12/11) and `duplicate-unknown-serial.md` (the fix earlier on 12/29).

## What Andrew asked

Andrew, 12/29/2026, 3:20 PM: "You should build for a call for the same serial within 90 days asks the user to confirm this is an appliance we've worked on recently and then flags the dispatch user generating the ticket that it is a [recall]. Same client at different address is strange. I don't see a need to build this. And yes, it should notify the dispatcher if the client submitted despite the duplicate warning, but I think it should be limited now."

So: recalls were built, the "sent anyway" note was built, and nothing was changed for the same client at a different address.

## What a recall is

A new appliance request is a possible recall when an earlier appliance request:

- has the **same real serial number** (a serial typed as "Unknown" is never compared);
- was marked **Call Scheduled** by the office, so someone has been or is due out;
- arrived in the **last 90 days**. The queue holds 30 days, so the archive is read as well.

HVAC requests are never recalls.

## What the client sees

On the appliance form, when the request would be a possible recall, nothing is sent yet and a question appears under the button:

> **Have we been out for this appliance recently?**
> We have a service request for an appliance with this serial number from December 18. If a Wilson technician has already been out for it, we will treat this as a return visit.
> [Yes, this is a return visit] [No, not yet]

- **Yes** sends the request, marked as a confirmed recall.
- **No** carries on as before. If the earlier request is still on the queue, the client then sees "We already have this request", as they would have. Otherwise the request is sent.
- The question is asked once for those details. It gives away nothing but the date of the earlier request.
- A link the office sends for a request already on file is never asked.

## What dispatch sees on the queue card

- **Recall** (red): "The client confirmed we have been out for this appliance. Same serial as the request received 12/18/26, 2:51 PM, ticket SV00990001." The earlier ticket number is there so the new ticket can be written as a recall of it. A confirmed recall is not also shown as a possible duplicate.
- **Possible recall** (yellow): the same words, ending "The client was not asked." (a form that was already open before this went live) or "The client says we have not been out for it."
- **Possible duplicate**, as before, now ending "The client saw the duplicate notice and sent it anyway." when that is what happened. This is on the appliance form and the HVAC form.

## What did not change

- The duplicate rule, and what a form opened before today is told.
- A request with no recall and no "sent anyway" is filed with exactly the marks it had before.
- The same client at a different address: still treated as it was.

## Where the code is

- `lib/service-duplicate-check.js`: `findRecall`, `duplicateCheckAnswer` (what the form is told), `newCardMarks` (what a new card is filed with).
- `server.js`: `POST /api/service/duplicate-check` and the new-card branch of `/api/service/submit-request` call those two. The audit gains `service_request_recall_asked`.
- `applianceservice.html`: `showRecallQuestion`, `recallAnswer`, and the lines in `passesDuplicateCheck` and `getPayload`.
- `hvacservice.html`: one line, the "sent anyway" flag.
- `appliance-service-calls.html`: `renderPossibleDuplicate`.

## How it was checked (12/29, local, made-up households)

- The rule and the marks: 40 checks. Same serial across phones and addresses; 89 days against 91; every status of the earlier request; six placeholder serials; HVAC; the archive; what the form is told; 3,000 random queues where the duplicate answer equals the old file's every time; each combination of the client's answers.
- The form's lines in a real browser: 23 checks, on a cut-down page holding the form's duplicate-check lines as they were and as changed by the same list of edits, against the real library. Yes, No, No then "Got it", No then sent anyway, a plain duplicate, a form opened before today, a serial typed as Unknown, an office link, and no answer from the check. Where nothing should differ, the request sent is word for word the old lines'.
- The queue card's words: 11 checks on the function itself.

**Not tested:** the whole appliance form and the whole queue page in a browser (only their changed lines were run), the HVAC form's one line, the changed lines of `server.js` in the real server, the real archive's cards, and the live queue.
