# Podium: what Agility is allowed to do, and reconnecting

*Written 12/20. Andrew, on Text Automations with an empty template list: "it looks like it can't connect to reading the templates". After connecting Podium again: "I did that, granted access, and I have read campaigns, refreshed page, nothing".*

## What was wrong

A permission reaches Agility's Podium connection only when **both** of these are true:

1. It is ticked for the Agility app at developer.podium.com (OAuth → Scopes).
2. Agility asks for it when an executive connects Podium.

Podium leaves out anything that is only one of the two, and says nothing. **Read templates** was ticked at Podium, but Agility had never asked for it. So Podium refused the template list, and connecting again changed nothing, because Agility asked for the same six permissions as before.

Two things made it hard to see:

- **Text Automations showed an empty list and no reason.** The refusal only went to the server log (`Automation template list failed`).
- **Every automated text looks its template up first.** With the list refused, no switched-on automation could send. When this began is not known from the code; the log will show the first refusal.

## The second cause: how the list was asked for

Andrew, 12/20, after pushing the change below, ticking Read users and Read phones and reconnecting: "I reconnected and Agility is getting 400 no answer". The page read *Podium did not answer (400)*.

A 400 is Podium answering and turning the request down, so the permission was no longer the problem. Agility had always asked for the list with `?limit=100`. Podium's docs give this list two parameters, `types` and `locationUid`, and no `limit`.

- **Agility now asks in the plain form**, with nothing added. If Podium turns that down it asks again naming the location, and last in the old form. Only a turned-down request moves on to the next form; a refusal or an outage is reported as it is. (Changed again the same afternoon: see the third cause.)
- **A template's words are read from wherever Podium puts them**: `text` as before, or item by item (`templateItems`), which is how Podium's docs describe a template.
- **A turned-down request is no longer called "did not answer".** The page says *Podium turned down Agility's request for templates (400). This needs a fix in Agility.* and adds what Podium wrote back, so the cause can be read off the screen.

Whether the first empty list was the permission or this cannot be told from the code. Both are fixed.

## The third cause: one template out of many

Andrew, 12/20, after pushing the second change, with the list showing a single template: "It looks like there's only one feedback template, and we have a lot more templates than that in podium". His screenshot of Podium's own template list shows SO1 request, Service Request, SO5, 48- Hour Quote Follow-up, Payment Request: Stripe and more.

The plain request worked and Podium answered it with one template. Podium's docs give a template an access level, *organization* or *location*, and let the list be asked for by location. The likely reading: asked plainly, Podium hands over only what belongs to the whole organization, and the rest belong to the location. **This is not confirmed.** The check below is how to find out.

- **The list is now put together** from the plain answer and the answer for each location Podium has (up to ten), each template once, in A to Z order. A way of asking that Podium turns down is skipped as long as another is answered. A refusal or an outage is still reported as it is. The old `?limit=100` form is tried only when every other way was turned down.
- **A further page** of a location's templates is asked for with the location kept beside the cursor, then with the cursor alone if Podium turns that down.
- **`/api/podium/call-check` now starts with templates.** For each way of asking (plain, each location, every type, the old form) it says how many templates Podium sent, how many have a name and words, how many of each type and access level, and the names of the fields. Then one line on fill-in fields (below). Counts and field names only: no template's name or words.

### Fill-in fields: Podium's own are not filled by Agility

Andrew's templates are written with Podium's fields: `:contact_first_name:`, `:contact:`, `:location:`. Podium's inbox fills those when a person sends the template. Podium's send endpoint does not ("you must fill in the variables yourself"), and Agility fills only its own: `{{first_name}}`, `{{name}}`, `{{reference}}`, `{{appliance}}` (`docs/service/request-received-text.md`).

**So a template written with Podium's fields, picked for an automated text, would reach the client with `:contact_first_name:` showing.** Nothing in this change alters that. Until Agility fills Podium's fields, pick a template for an automation only if it uses the `{{ }}` fields, and use **Send test** first. The check's fill-in line names the fields the templates use, which is what building it needs. Not built: it was not asked for, and which fields exist is not yet known.

## What changed

**Agility now asks Podium for:**

| Permission | Podium's tick box | What Agility uses it for |
| --- | --- | --- |
| `read_messages`, `write_messages` | Read messages, Write messages | Texts, conversations, notes, assigning |
| `read_locations` | Read locations | The location a text goes out from |
| `read_users` | Read users | Finding the Podium user a conversation is assigned to |
| `read_contacts` | Read contacts | The contact-profile link; a new client's name |
| `read_templates` | Read templates | The template list, and so every automated text |
| `read_phones` | Read phones | The call log and voicemail (below) |
| `read_call_content` | Read call content | What was said on a call (below) |

`write_reviews` was asked for since September and never used. It is no longer asked for.

**Text Automations now says why** when there is nothing to pick, for example: *Podium would not let Agility read templates. Turn on "Read templates" for the Agility app at developer.podium.com, then reconnect Podium.* It has a **Reconnect Podium** link, which opens Podium's connect page in its own tab. Coming back to the Text Automations tab reads the list again.

## To add or change a permission

1. Tick it at developer.podium.com → Agility → OAuth → Scopes. **Do not press Regenerate Client Secret**: a new secret breaks the connection until it is also changed in Render.
2. Make sure Agility asks for it: the list is `DEFAULT_PODIUM_SCOPES` in `lib/podium.js`. Setting `PODIUM_SCOPES` in Render replaces that list without a code change.
3. On Text Automations, **Reconnect Podium** and approve.

## To do on 12/20

- **Tick Read users and Read phones at Podium.** In Andrew's screenshots of the list, nine boxes were ticked and those two were not. Without Read users, Agility cannot find the Podium user to assign a conversation to.
- Push, then **Reconnect Podium**.

## Phone calls: finding out what Podium will hand over

Andrew, 12/20: "based on the Podium developer docs, can you review transcripts?", then, with a screenshot of the portal: "theres a permission for read call content?"

Podium's published docs describe a call log and voicemail under `read_phones`: who, when, how long, and a voicemail's transcript. They say nothing about recordings, transcripts or summaries of a call, and nothing at all about **Read call content**, which is in the portal but not in the docs' list of permissions.

So Agility has a read-only check, for executives: open **`/api/podium/call-check`** while signed in.

- It reads the three newest calls and asks Podium for each one's details, its voicemail, and five guesses at where call content might be (transcript, transcription, recording, summary, content).
- Since the afternoon of 12/20 it first asks for the template list each way (the third cause, above).
- **It answers with the names of the fields Podium sends and how each read was answered. It never returns a phone number, a name, a word that was said, a template's name or words, a link or an id**, and it keeps nothing. It is safe to paste into a chat.
- Each use is written to the audit log (`podium_call_check`).

What it shows decides whether reviewing calls can be built. **Result: not run yet.**

Text conversations are a separate matter and already possible: the connection has `read_messages`, which covers every message in a conversation. Agility has never read message text; it only finds, reopens, assigns and notes conversations.

## Tested

Against a made-up stand-in for Podium and a local Postgres. No real call, number, template or word was used, and nothing was sent.

- **The permissions** (4 checks): the list asked for; the connect link otherwise unchanged; `PODIUM_SCOPES` replacing it.
- **The words for a failed read** (5): refused, connection not accepted, connection not renewed, not connected, Podium down.
- **The template list** (4): with Podium answering, the same list the old code reads; a refusal becomes the sentence for the page, with none of Podium's own error text.
- **The call check** (12): refused call log; readable log with content refused; content open, showing the shape of a transcript and summary; 22 reads, every one a GET; and a search of the answer for every made-up number, name, word, link and id, finding none.
- **In a browser** (62): the page as it was when Podium answers, plus the Reconnect link; the reason shown for each kind of failure; the saved template's name kept; coming back to the tab reading the list again, without throwing away a choice being made; not connected; all four colour schemes at desktop and phone width; the check refused for anyone who is not an executive.

The two changed routes were run as they are written in `server.js`, on a stand-in server.

The second change, the same way:

- **Asking for templates** (20 checks): a Podium that turns down `?limit=100` gave the old code a 400 and gives the new code its templates in one request; one that insists on the location is asked a second time and the working form remembered; one that accepts either gives exactly the list the old code reads; all forms turned down reports the first refusal with Podium's words; a refusal or an outage is one request, reported as it is; words kept item by item; a second page; the ten-minute keep.
- The earlier 26 code checks and the browser checks (64 now) were run again on the new code.

The third change, the same way:

- **Putting the list together** (31 checks, replacing the 20 above, which tested the order of requests this change alters): a Podium that gives one template when asked plainly gave the midday code one, "Feedback", and gives the new code all five, each once, A to Z; the requests are the locations, the plain ask and one per location, all GETs; review invites stay out; the locations unreadable, and the location Agility texts from stands in; each Podium from the second round (turns down `limit`, insists on a location, accepts anything, turns down everything, refuses, connection not accepted, down, words item by item, two pages, no templates) still comes out right; a location's second page asked for with the location kept; the ten-minute keep; a template found by name and filled in as before.
- **The check** (in the 31): the counts for each way of asking; the fill-in line; a time ("8:30 to 5:00") not taken for a field; the answer searched for every made-up template name, word, location, number and id, finding none; every request a GET; with the call log refused, the template part still answers.
- The first round's 26 code checks and the browser checks (66 now, with the one-template Podium added) were run again on the new code. On the page the only difference is the order of the templates.

## Not tested

- **Why real Podium answered 400.** That it is the `limit` parameter is read from Podium's docs, not confirmed. If the list is still empty after this push, the page now shows what Podium wrote back.
- **Why real Podium answered with one template.** That the others belong to the location is a reading of Podium's docs. If the list is still short after the third change, the templates may be saved under one person rather than the location, or be of a type Agility does not ask for; `/api/podium/call-check` shows the counts either way.
- **A template sent with Podium's own fill-in fields.** Not changed and not tested.
- **Real Podium.** It cannot be reached from where this was built. In particular, whether Podium knows the permission by the name `read_call_content` is read off the portal's label, not confirmed. If the connect page ever refuses over a name, set `PODIUM_SCOPES` in Render to the list without it.
- The full server.

## Where the code is

- `lib/podium.js`: `DEFAULT_PODIUM_SCOPES`, `PODIUM_SCOPES`, `podiumProblem`, `podiumSaid`, `listMessageTemplates` (`templateLocations`, `templatePages`, `templateText`, `templateTitle`), `podiumTemplateCheck`, `fieldNames`, `CALL_PARTS`, `podiumCallCheck`.
- `server.js`: `GET /api/podium/automations` returns `templateProblem`; `GET /api/podium/call-check` is new. Both executives only.
- `message-automations.html`: `#taProblem`, `#taReconnect`.
