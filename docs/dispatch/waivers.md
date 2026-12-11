# Waivers (12/11)

## What Andrew asked

Andrew, on 12/11: "Can we get a waiver form function? we sometimes send clients and builders waivers from the leadership team to proceed with work that has risk. I'd like it in Install dept header and it should have a template builder. The tokenized form should be public and it should have them check an acknowledgement box which then exposes a required full name, signature box, and date with today's date prepopulated".

His answers to four questions, the same day:

- **Who sends.** Anyone granted the Waivers page can send a waiver from a template. Only executives can create or change templates.
- **How the link is delivered.** Copy the link, or have Agility email it. An email goes out only after a staff click.
- **The date** is today's date and cannot be changed.
- **After signing:**
  - the sender is emailed when the waiver is signed;
  - there is a lookup of finished waivers on the same page;
  - an **Email** button sends the signed copy to the client, after a confirm box where the "to" address can be edited.

## Where it is

**Waivers** (`waivers.html`) is a tab in the Install Dispatch header, beside Capacity Engine and Install Route Board. It is also in the menu under Installation. It is granted per person on User Admin, and sits in the Installation group.

The public page is `waiver.html?t=<link code>`, on the service host, the same host as the service request forms.

## The Waivers page

**Send a waiver**
1. Pick the waiver (template) and choose Client or Builder.
2. Fill in who is signing, their email (optional), the job or order number, and the job address. The **Details** box appears when the template has a place for details: what the risk is, in this job's words.
3. **What they'll sign** shows the finished text as it will be sent. Blanks not yet filled show in yellow.
4. **Make waiver link** makes the waiver and its link. Then:
   - **Copy link** puts the link on the clipboard, to paste into a Podium text or an email.
   - **Email it** opens a confirm box with the email address filled in. It can be changed before **Send**.

**Waivers**: every waiver, newest first.
- **Find** searches by name, email, job, address or waiver title. **Status** filters by Waiting, Signed or Withdrawn.
- A waiting waiver has these buttons:
  - **Copy link**;
  - **Email**;
  - **Withdraw**, which needs two taps. A withdrawn link tells the person the waiver was withdrawn, with the phone number.
- A signed waiver has two buttons:
  - **View** opens the signed copy as a PDF.
  - **Email copy** opens the confirm box, with the client's email filled in and changeable, and sends the signed PDF as an attachment.
- Waivers the person sends from Agility reply to the staff member who clicked Send.

**Waiver templates** appears for executives only.
- **New template** and **Edit** open a title, the text, and a preview with a made-up name and address.
- The buttons above the text put a blank where the cursor is:
  - `{name}` is who is signing;
  - `{job}` is the job or order;
  - `{address}` is the job address;
  - `{details}` is the details box;
  - `{date}` is the date the waiver is made.
- **Retire** (two taps) takes a template out of the Send list, and **Restore** brings it back.
- A waiver already sent never changes when its template does. The words are frozen when the waiver is made.

No template comes with Agility. Waiver wording is leadership's to write.

## The page the client or builder opens

1. Wilson's name, address and phone, then the waiver's title, who it is prepared for, and the job number and address, then the text.
2. One box: **"I have read this waiver, I understand it, and I agree to it."**
3. Checking it shows:
   - **Full name** (required: first and last);
   - **Signature** (required: draw with a finger or mouse; **Clear** starts again);
   - **Date**: today's date in Central time, filled in and locked.
4. **Sign waiver** stays off until the box is checked, a full name is entered and there is a signature. Unchecking the box hides the fields again.
5. After signing, they see "Thank you". Opening the link again shows "Signed by … on …" and no form.

## What Agility keeps, and what it sends

- **The waiver record.** It holds:
  - the frozen title and text, and who it was for (name, email, client or builder, job, address);
  - who made it and when;
  - once signed: the typed name, the date, the signature picture, the exact time, the signer's IP address and their browser.
- **The date is set by the server** on the day of signing, in Central time. A date sent from the page is ignored.
- **One signature per waiver.** A second signature, or a signature on a withdrawn waiver, is refused.
- **The signature picture is checked in full before it is accepted.** The PDF maker can hang on a damaged picture, and the page is public, so a damaged picture is refused.
- **The note to the sender** is the one email nobody clicks. It goes to the staff member who made the waiver, once, when it is signed, with a link to it in Agility. Nothing goes to the client on signing.
- **Every action goes in the Activity Audit:**
  - `waiver_template_saved`, `waiver_template_retired` and `waiver_template_restored`;
  - `waiver_created`;
  - `waiver_emailed`, with the address and whether it was the link or the signed copy;
  - `waiver_withdrawn`;
  - `waiver_signed`.
- **What the public page is given.** It gets the words, who the waiver is for, the job, and once signed the name and date. It never gets the email address, the sender, or anything about another waiver.

## Code

- `lib/waivers.js`: holds
  - the tables (`waiver_templates`, `waivers`), the blanks and the frozen text;
  - signing, withdrawing and the lookup;
  - the PNG check;
  - the signed PDF (pdf-lib) and the three emails.
- `server.js`: the routes, just above the customer photo upload.
  - Staff routes: `/api/waiver-templates…` and `/api/waivers…`, all on the Waivers grant. Template changes also need an executive.
  - Public routes: `/api/waiver/view` and `/api/waiver/sign`, under the public prefix `/api/waiver/`.
  - `/waiver.html` is in the service host's public pages, and `/waivers.html` is in the pages and labels lists and the Installation group.
- `waivers.html` and `waiver.html`.
- `internal-shell.js`: the Waivers tab in the Install Dispatch tabs and the menu entry under Installation.

## How it was checked

All tests were local, with made-up people. Emails went to a local stand-in for the email service.

The privacy check in the build workspace will not let a command open `server.js`, because it holds staff email addresses. So the routes ran in a stand-in server, from a copy of the route code. After saving, that copy was compared, character for character, with the route code in the saved `server.js` on Andrew's computer.

- **Requests: 47 of 47 passed.** They were made as an executive, a sender, a user without the page and the public.
  - Templates: only an executive can write, edit or retire one, and a sender sees templates but cannot edit them.
  - Making a waiver: it needs a name, a bad email is refused, the blanks are filled and frozen, and a later template edit does not change it.
  - The public view leaves out the email, the sender and the link code, and refuses an unknown link.
  - Emailing the link goes to the edited address, with reply-to set to the sender.
  - Signing:
    - it refuses a missing box, a one-word name, no signature, a non-PNG signature and a damaged PNG;
    - it records today's date, ignoring a date sent from the page;
    - a second signature is refused;
    - the sender gets one note, and nothing goes to the client.
  - The signed PDF opens. Email copy attaches it.
  - Lookup and the status filter work.
  - A withdrawn waiver cannot be signed or emailed, and a signed waiver cannot be withdrawn.
  - A retired template is hidden from senders and cannot be used.
  - Every action is in the Activity Audit.
- **Browser: 40 of 40 passed.** The page was checked as an executive, as a sender, and as the public on a phone with a finger-drawn signature.
  - The executive writes a template using the blank buttons, sees the preview, makes a waiver for a builder, and emails the link to an edited address.
  - The public page:
    - the fields stay hidden until the box is checked;
    - the date is today and locked;
    - Sign turns on only with a full name and a signature, and unchecking the box hides the fields again;
    - after signing, opening the link again shows it signed;
    - the sender is emailed.
  - As a sender, in all four colour schemes on desktop and phone:
    - there are no templates;
    - lookup finds the signed waiver;
    - Email copy sends the PDF;
    - View opens it;
    - there are no page errors.
- **The signed PDF was looked at as a picture:** the header, the text, the signature, the name, the date and the time signed.

## Not tested

- The real server starting up with this change.
- A real email through Resend.
- An iPhone and an Android phone. Signing on a phone was simulated in Chromium.
