# The confirmation text when a service request form is completed

*Added 12/7. Andrew: "I'd like to test text customers getting a confirmation text via Podium on successful completion of the form." He chose to test it on his own numbers first, and for the HVAC form to have its own trigger.*

## What it does

When a client who chose **Text** as their contact method completes a service request form, Agility sends them one text through Podium, from the showroom number, in the words of a Podium template. Replies land in the Podium inbox like any other text.

It is two triggers on **Text Automations**, each with its own template and its own switch, both off until an executive turns them on:

- **Appliance service request received** (the appliance service request form)
- **HVAC service request received** (the HVAC service request form)

## When a text goes out

All of these have to be true:

- the client chose Text;
- the phone box holds exactly one ten-digit number. A box with two numbers or a note in it is not guessed at, and the office sees the box as typed on the request;
- the trigger for that form is enabled, with a template chosen;
- while the trigger's **Only text these numbers** box has numbers in it, the client's phone is one of them;
- Podium is connected;
- that request has not been texted before.

**One text per request, ever.** A second press, a repeat after a dropped connection, and a card added later through a card link all file the same request again; none of them sends a second text.

It goes to the phone in the form's main contact fields: the person who filled in the form and chose Text.

The form is never held up. The client's confirmation page appears as before, and the text follows a moment later. If the text cannot be sent, the request is still in the queue and the client still sees her confirmation.

A request the office enters on a client's behalf through the same form, with Text chosen, gets the text too. Agility cannot tell who was at the keyboard.

## Because the form is public

Anyone can fill in the form, so what is typed there must not turn into a text from Wilson's number that says something else.

- **A typed name or appliance cannot arrive as a link.** A name is cut down to letters, spaces, apostrophes and hyphens; the appliance to those plus digits, brackets and "&". Dots, slashes and colons do not survive, so "evil.example/win" arrives as "evil example win". The name given to Podium for a new contact is cleaned the same way. The request in the queue keeps what was typed.
- **One phone gets at most three of these texts in a day**, and Agility sends at most forty in an hour in all. Past either limit the request is still filed, the text is skipped, and the Activity Audit says it was held back. The count is kept in memory, so a restart starts it again.

## Trying it before any client gets it

1. In Podium, make the template (Inbox → Templates). Wording to start from is below.
2. Open **Text Automations** in Agility. If it says Podium isn't connected, connect it first.
3. On **Appliance service request received**: pick the template, type your own cell into **Only text these numbers**, tick **Enabled**. The line under the box should read "As it stands: texts only 512-…. Clients get nothing." Press **Save**. The trigger shows **TESTING**.
4. Fill out the real service request form with that cell and Text as the contact method. The text should arrive within a few seconds, and the thread should be open in the Podium inbox.
5. Clients who complete the form meanwhile get nothing.

**Send test** (beside "Your cell for a test") is the quicker look at the wording: it sends the template with sample values to the number typed there, without a form.

## Going live

Empty the **Only text these numbers** box and press **Save**. The line under the box turns red before you save ("As it stands: texts every client this trigger applies to"), Save confirms it, and the trigger shows **ON**. To stop, untick Enabled and save.

A page left open from before this change cannot widen a test by accident: a save that does not mention the numbers leaves them as they are.

## The words

Templates are written in Podium. Agility fills these in when it sends:

| In the template | Becomes |
| --- | --- |
| `{{first_name}}` | Marge |
| `{{name}}` | Marge Lindsey |
| `{{reference}}` | SR-1796660529273, the same reference her confirmation page shows |
| `{{appliance}}` | Sub-Zero Refrigerator (Built-in). Two appliances are joined with "and". Appliance form only. |

Wording to start from, in the form's own voice:

> Hi {{first_name}}, this is Wilson AC & Appliance. We received your service request for your {{appliance}} and will follow up with the next available date for a technician visit. Questions? Call 512-894-0907.

> Hi {{first_name}}, this is Wilson AC & Appliance. We received your HVAC service request and will follow up with the next available date for a technician visit. Questions? Call 512-894-0907.

Two things to keep in mind when writing it:

- Where self-scheduling is switched on, some clients go straight on to pick their own day. "We will follow up with the next available date" reads oddly to them. Wording that fits both ("We received your service request.") avoids that.
- After changing a template's words in Podium, open Text Automations once. Agility keeps Podium's templates for ten minutes, and opening that page reads them afresh.

If the chosen template is renamed or removed in Podium, Text Automations marks it "(missing in Podium!)" and the client is sent the form's own confirmation words instead of nothing: "Wilson AC & Appliance: thank you, Marge. Your service request has been received and we will follow up with the next available date for a technician visit. Questions? Call 512-894-0907."

## In Podium

- The thread is left **open in the inbox**, as every text Agility sends is (standing rule, 8/27). So each confirmation is an open conversation for the service team: the place the follow-up with the date happens.
- Under the message Podium shows it was sent by **Wilson Agility (automatic)**.
- A client Podium has never seen is given the name from the form, so the thread is not a bare number. A contact the team already has keeps the name the team gave it.

## What is kept

- `service_request_text_sent` in the Activity Audit for each text: the request, the trigger, the template, and whether it was a test.
- `service_request_text_failed` when Podium refused it or could not be reached, with the reason. The server log has it too.
- One row per texted request in `podium_text_claims`, which is what makes it one text per request.
- Saving a trigger is `text_automation_updated`, with how many test numbers it has (not the numbers).

Nothing is written to the service queue for the text, and the client's phone number is not added anywhere it was not already.

## What Podium's reference says now (read 12/7)

Send a message (`POST /v4/messages`) takes `body`, `channel` and `locationUid`, as Agility has always sent, plus three optional fields this change uses for the new triggers only:

- `setOpenInbox`: "new conversations will be created in a 'closed' state by default. This will override that setting going to 'open' inbox."
- `contactName`: "If a contact already exists for the channel then their name will be updated", which is why Agility passes it only for a number Podium does not know.
- `senderName`: "The name that will be credited with sending the message."

The texts Agility already sent (on the way, payment received, the rest) are sent exactly as before, without these. If `setOpenInbox` proves itself on this one, it could replace the reopen that follows every send; that is a separate change.

The send endpoint still does not fill in template variables ("you must fill in the variables yourself before sending"), so Agility does.

Podium also documents a transactional opt-out, "the same state a contact reaches by replying STOP". What the send endpoint answers for such a contact is not stated. Agility treats any refusal as a failed text: logged, nothing retried.

## For developers

- **`server.js`:** two entries in `TEXT_AUTOMATION_TRIGGERS` with `testList: true`; `sendRequestReceivedText(row, req)` just under the registry, with `textSafeName`, `textSafeWords` and `requestTextAllowed` beside it; called, not awaited, at the three places `/api/service/submit-request` answers (new request, the same request again, a request re-filed by its id). `/api/podium/automations` carries `testList` and `testPhones`; a trigger without `testList` ignores numbers sent to it.
- **`lib/podium-automations-postgres.js`:** `test_phones` on `podium_automations`; `cleanTestPhones`; `resolveAutomation(triggerKey)` (template and test list, or null when off); `claimPodiumTextOnce(kind, ref)` / `releasePodiumTextClaim` on the new `podium_text_claims` table. The claim is released when the send fails, so a later filing of the same request can still send.
- **`lib/podium.js`:** `podiumSendMessage` and `sendPodiumTemplateText` take optional `contactName`, `senderName`, `openInbox`; a 400 or 422 for a message that carried them is sent once more without them. `newContactName(phone, name)` returns the name only when Podium has no contact for the number.
- **`message-automations.html`:** the box, the TESTING pill and the "As it stands" line, drawn only for triggers with `testList`.
- Adding another form's confirmation is one registry entry and a branch in `sendRequestReceivedText`.

## Tested

Local copy of the real `server.js`, a made-up queue, and a stand-in for Podium that records what it is asked to send and sends nothing (12/7). 54 checks of the server side, 27 of the name cleaning and the limits, and 31 in a browser, including the real form filled out at phone size: off means off; a test reaches only the listed phones; the template's fill-ins; one text per request through the card step and a card link; who does not get it (Phone Call, Email, two numbers in the box, a short number); the HVAC trigger apart from the appliance one; going live and off again; Podium slow, down, refusing the optional fields, refusing the contact look-up, not connected; a missing template; a name and an appliance typed as web addresses; four requests in a row from one phone; the existing triggers sending exactly what they sent. The service form's own checks (54 and 49) still pass.

## Not tested

- **Real Podium.** No text has gone to a real phone. The stand-in follows Podium's reference and what Agility's own notes record of its behaviour. Step 4 above is the real test.
- Whether `setOpenInbox`, `contactName` and `senderName` behave on Wilson's account as the reference describes. If Podium refuses them the text still goes without them, and the reopen that follows every send still runs.
- A client who has replied STOP.
- The HVAC form in a browser (the copy of the repo used for testing does not have that page). Its requests were filed the way that form files them.
