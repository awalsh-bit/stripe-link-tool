# Agility dev notes

Standing rules for anyone changing Agility, a person or an AI session. Read this before writing anything that shows on a screen. It is short on purpose.

## 1. Limit explanatory text

*Andrew, 12/9, on the What's new popup reading "11 changes to the pages you can open": "take out this text about 'pages you can open' that sounds weird. Can you add a dev note to limit explanatory text and run a human user test against things that would sound strange to a line-level agility user?"*

Say what the thing is or what to do, then stop.

- Nothing on a screen about how Agility works inside: who can open what, where the data comes from, when it refreshes, what it does not do.
- A heading gets no line under it unless the person cannot act without one.
- A button or a label is a word or two.
- After an action, one sentence saying what happened. A second only if there is something they must do.
- A version note is one short sentence, two at most, about 140 characters.
- If something needs explaining, it goes in `docs/`, not on the screen.

Words someone on the line does not use:

| Not this | Instead |
| --- | --- |
| pages you can open, your pages, access, permission, granted | Nothing. Show them what is theirs and leave it there. |
| feed, pull, sync, snapshot | "from ePASS", with a time if they need one |
| trigger, rule | What it does: "a confirmation text" |
| went live, deployed, pushed | "new", or the date |
| writes to, reads from | "changes", "comes from" |
| session, record, endpoint, database | Leave it out |

## 2. The line-level read-through

Before a change is handed to Andrew, every new or changed word on screen is read the way someone on the line would meet it: a driver, a warehouse lead, a salesperson on the floor, someone at the service desk. They did not ask for the change, they do not know how Agility is built, and they are in the middle of something else.

1. Open the real screen in a browser, signed in as someone who is not an executive, at phone size as well as desktop. Do not judge it from the code.
2. Read each piece of text once, at speaking pace, and ask:
   - Would they say it this way to a co-worker?
   - Does it tell them what changed or what to do next?
   - Is it about their work, or about Agility?
   - Does it still make sense with half the words gone? Then take them out.
3. Whatever fails is cut or reworded before the hand-over.
4. The hand-over says what was read, as whom, and what changed because of it.

This is one reader standing in for another. It does not replace Andrew, or someone on the team, looking at the screen.

## Where else this is written down

- `lib/version-notes-list.js`: the rules for a version note, at the top of the file.
- `docs/company/version-notes.md`: the popup.
