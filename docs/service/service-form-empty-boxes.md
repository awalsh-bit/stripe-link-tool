# Service request forms: an empty box is named, outlined and shown (12/11)

## What happened

On 12/11 a client told Jack on the phone he could not finish the appliance service request form. He had keyed everything in, and on **Save card on file** it said "please select an item in the list". He saw no red highlighting.

Andrew: "please read the transcript and see if this is a service request form error". Then: "yes, add the fixes".

## The cause

"Please select an item in the list" is the browser's own message for a required dropdown left on its blank first choice. On the appliance form (`applianceservice.html`) those dropdowns are **Appliance Type** and **Brand** for the first appliance.

- **Continue to secure card entry did not check either dropdown.** It checked contact details, the address and "Other" descriptions, then went on to the card step with one of them still empty.
- **The browser caught it only on Save card on file.** It showed a small grey bubble beside the empty dropdown for a few seconds, far up the page from the button, with no outline. A client looking at the card box would not see it.
- **An ice maker is listed as "Icemaker", as one word**, partway down the list. That makes it easy to leave the box empty.

This was reproduced on the old form: with Appliance Type empty, Continue went on toward the card step.

## What the forms do now

**Appliance form.** Continue to secure card entry and Save card on file both check every required box that is showing before anything else.

- The first empty one is outlined in red, with the reason under it ("Choose the appliance type.", "Choose the brand.", "Fill in the first name."). The same sentence appears by the button.
- The page scrolls to the box.
- Fixing the box clears the outline.
- Nothing is sent and no card is asked for until the box is filled.
- Boxes in a hidden part of the form, such as the second appliance when only one is chosen, are not checked.
- The browser's own bubble no longer appears: the form has `novalidate`.

**HVAC form** (`hvacservice.html`). It already checked each box itself with a clear message by the button. Now the same box is also outlined, with the message under it, and the page scrolls to it. This covers the signature box and the Yes/No choices as well.

**Code:**
- appliance form: `stopForMissing` / `missingFieldError` / `clearMissing`;
- HVAC form: `fail(...)` in `validationError`, then `pointToMissing` / `clearMissing`;
- both forms: the `.missing` and `.missing-note` styles.

## How it was checked

Chromium at desktop and phone size, with a made-up client and every server call answered by the test. 20 of 20 checks passed.

- **Old appliance form:** with Appliance Type empty, Continue went on (the bug).
- **New appliance form, desktop and phone:**
  - Continue stops;
  - "Choose the appliance type." appears under the box and by the button;
  - the box is outlined and on screen;
  - choosing Icemaker clears it, and Continue then goes on;
  - with Brand emptied later, Save card on file names the brand and sends nothing;
  - there are no page errors.
- **HVAC form, phone:**
  - an empty Age of Unit is outlined and named under the box;
  - a missing signature points at the signature box;
  - a missing contact choice outlines the choices;
  - there are no page errors.

## Not tested

Stripe's card box, which can't load here, and a real client's browser.
