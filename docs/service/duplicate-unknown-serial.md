# "Possible duplicate" on unrelated requests: "Unknown" was matched as a serial number (12/29)

This adds to `duplicate-request-notice.md`, which describes the duplicate rule as it was built on 12/11. That file was not edited: read this one beside it.

## What Andrew reported

Andrew, 12/29/2026, 1:21 PM: "need to troubleshoot this as we've had some false alerts for duplicates". 1:27 PM, with two more queue cards: "something weird here".

## What was wrong

The three cards were from three different households in two towns, about a microwave, a refrigerator and a cooktop. Each was marked as the same appliance as the one before it. On each, the serial number had been typed as "Unknown".

The rule compared any serial of four or more characters, and a matching serial alone is enough to count as the same appliance. So every request with "Unknown" matched every other one from the last 30 days, whoever sent it.

## It reached the public form too

The form's notice uses the same rule. Since 12/11, anyone who typed "Unknown" was told "We already have this request" whenever someone else had done the same within 30 days. "Got it" on that notice sends nothing, so some requests may never have been sent.

The Activity Audit's **service_request_duplicate_warned** entries show how often the notice was shown. They cannot tell which of those were wrong.

## The fix

`realCode` in `lib/service-duplicate-check.js`. A serial or model number is compared only when it:

- contains a digit;
- is long enough (five characters for a serial, four for a model);
- is not one digit repeated (0000), and not digits counting up or down (1234, 12345678). 12345678 is the example shown in the form's serial box.

That drops "Unknown", "N/A", "none", "not sure", "see photo" and the like. Nothing else about the rule changed: the same person with the same kind of appliance is still caught, as is a real serial on its own.

## The marks already on the queue

They are checked again each time the queue is read (`withTrueDuplicateMarks`, used by `GET /api/service-cards`). A card keeps its mark only while the earlier request is still on the queue and still counts as the same appliance by today's rule.

- The false marks disappear without any card being rewritten.
- A mark also goes once the earlier request is cancelled.
- Nothing is saved by this: the stored cards are as they were.

## Where the code is

- `lib/service-duplicate-check.js`: `realCode`, its use in `unitKeys`, and `withTrueDuplicateMarks`.
- `server.js`: the import, and one line in `GET /api/service-cards`.
- `lib/version-notes-list.js`: `service-duplicate-unknown`.

## How it was checked (12/29, local, made-up households and appliances)

105 checks, all passing, with the old file beside the new one:

- The three-strangers case matches under the old file and not under the new.
- 44 things that are not a serial number, and 11 that are.
- Strangers who typed the same word are never matched, whatever the word; the same household with the same kind of appliance still is.
- Every case from 12/11 gives the same answer from the old file and the new.
- 6,000 random pairs: the new rule never finds a match the old one did not, and every match it no longer finds involved a placeholder.
- The queue's marks: false ones dropped, a true one kept exactly as it was, the cards handed in untouched.

**Not tested:** the changed line of `server.js` in the real server (it parses), the form's notice in a browser (it calls the same rule), and the live queue.

## Still open (offered 12/29, not built)

- A finished call (Call Scheduled) still counts as "in process" for 30 days, so a follow-up after a visit is marked.
- The same person with the same kind of appliance at a different address still counts.
- The card does not say when the client saw the notice and sent the request anyway.
