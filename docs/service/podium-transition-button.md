# The Transition to Podium Conversation button

*First built 9/17. Changed 12/7, after Andrew asked: "I'm wondering about the transition button now. Does read contact allow you to find the uuid?"*

## What it does now

Any page that shows a client's phone can carry the button. A tap opens Podium in a new tab, and Agility picks the best place Podium allows, in this order:

1. **The client's conversation itself**, when Agility can find it. The button says "Opening Marge Lindsey's conversation in Podium".
2. **The contact's profile**, when the number is a Podium contact but no conversation can be found. The conversation is one tap from there. This is where every tap landed before 12/7.
3. **The inbox, searched for the number**, when Podium has never seen the number, or cannot be reached.

## What changed, and why it could not be done in September

In September the inbox would only open a thread by Podium's own internal number, which the API never gives out. Every variant of an inbox link built from what the API does give out was tried, and each one fell back to whatever thread was last open. The contact profile was the nearest thing that worked.

Podium's reference now publishes the missing link. On "List conversations":

> Use the conversation UID to open a conversation in the inbox with the following URL: `https://app.podium.com/inbox/redirect-messages/<CONVERSATION_UID>`

The conversation UID is the id the API returns, so Agility can build that link.

## Finding the conversation

To the question: yes. Two of the permissions the connection already has are enough, and nothing needs reconnecting.

- **Read contacts** looks a contact up by phone number and returns the contact's id. That is what the profile link has used since 9/19. If Podium's answer also lists the contact's conversations, Agility takes the conversation from there, with no second question to Podium.
- **Read messages** lists conversations. When the contact answer does not name a conversation, Agility finds the client's most recent one in that list by phone number. This also means the button reaches the conversation even on a connection that may not read contacts.

With two conversations on one number, it opens the one last active.

## Not tested

- **The link itself, in the real Podium.** It is taken from Podium's reference; nobody here has seen it open a thread on Wilson's account. One tap on a client who has a conversation settles it. If it lands anywhere but that conversation, the change is one line to undo and the profile link is still built alongside (`contactUrl`).
- **On a phone with the Podium app.** The app claims Podium links; whether it follows this one to the thread is not known.
- Whether Podium's contact answer lists conversations. The reference does not show the answer's shape. Agility works either way.

## For developers

- **`lib/podium.js`:** `buildConversationUrl(uid)`; `findContactByPhone` also returns the contact's conversation uid when the answer carries one; `findConversationInboxLink(phone)` returns `kind: "conversation" | "contact" | "inbox"` with `url`, and `contactUrl` beside a conversation link. `PODIUM_INBOX_URL` still overrides the base.
- **`internal-shell.js`:** `openPodiumConversation` says which of the three it opened.
- **`server.js`:** unchanged. `/api/podium/conversation-link` passes the link through.

## Tested

A stand-in for Podium, the real server and shell (12/7), 19 checks: each case above; the contact answer with and without its conversations; a connection that may not read contacts; Podium not answering; a short number; signed out; and the button pressed in a browser, reading the address the new tab asks for (the tab is not allowed to load it) and what the button says.
