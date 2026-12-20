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

- **Agility now asks in the plain form**, with nothing added. If Podium turns that down it asks again naming the location, and last in the old form. Only a turned-down request moves on to the next form; a refusal or an outage is reported as it is. The form that worked is remembered.
- **A template's words are read from wherever Podium puts them**: `text` as before, or item by item (`templateItems`), which is how Podium's docs describe a template.
- **A turned-down request is no longer called "did not answer".** The page says *Podium turned down Agility's request for templates (400). This needs a fix in Agility.* and adds what Podium wrote back, so the cause can be read off the screen.

Whether the first empty list was the permission or this cannot be told from the code. Both are fixed.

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
- **It answers with the names of the fields Podium sends and how each read was answered. It never returns a phone number, a name, a word that was said, a link or an id**, and it keeps nothing. It is safe to paste into a chat.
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

## Not tested

- **Why real Podium answered 400.** That it is the `limit` parameter is read from Podium's docs, not confirmed. If the list is still empty after this push, the page now shows what Podium wrote back.
- **Real Podium.** It cannot be reached from where this was built. In particular, whether Podium knows the permission by the name `read_call_content` is read off the portal's label, not confirmed. If the connect page ever refuses over a name, set `PODIUM_SCOPES` in Render to the list without it.
- The full server.

## Where the code is

- `lib/podium.js`: `DEFAULT_PODIUM_SCOPES`, `PODIUM_SCOPES`, `podiumProblem`, `podiumSaid`, `listMessageTemplates` (`templateForms`, `templateText`), `fieldNames`, `CALL_PARTS`, `podiumCallCheck`.
- `server.js`: `GET /api/podium/automations` returns `templateProblem`; `GET /api/podium/call-check` is new. Both executives only.
- `message-automations.html`: `#taProblem`, `#taReconnect`.
