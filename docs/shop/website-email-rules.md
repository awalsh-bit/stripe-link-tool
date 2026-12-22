# Email and wilsonappliance.com: the rules, and what Agility sends

*For the website's build. Written 12/21. Andrew: "Can you build a resend document so wilsonappliance.com can tie to the email rules?"*

Wilson's email goes out through Resend, and **Agility is the only thing that talks to Resend.** The website sends no email of its own. When something on the website should lead to an email, the website calls Agility and Agility decides who is emailed, from whom, and in what words.

## The rules

1. **The website never holds the Resend key**, or any other of Wilson's keys. The key lives in Agility's hosting and nowhere else: not in the site's code, its build settings, or a chat.
2. **The website sends no email itself**, through Resend or any other service, in Wilson's name.
3. **No automated email or text goes to a client unless Wilson has switched it on.** A message to a client comes from a person at Wilson, or from a switch an executive turned on in Agility. Anything new of that kind is built switched off.
4. **The website confirms on the screen.** After an order or a quote request, the client sees the confirmation on the page. The website must not promise an email that Agility does not send (see the table).
5. **The phone number shown to clients is always 512-894-0907.**
6. **A test never emails a real person.** Use made-up names and addresses on the test site, and never a real client's.
7. **A client's email address goes to Agility and nowhere else.** Not to a mailing list, a tracking script or an analytics event.

## What Agility sends today when the website does something

| The website does this | Wilson's team gets | The client gets |
| --- | --- | --- |
| A quote request (`POST /api/shop/quote-request`) | A flag on every sales consultant's dashboard, and an email to each: "Website quote request" with the client's name, the items, the reason and the delivery choice. Replying to that email writes to the client, when they gave an email address. The first consultant to claim it owns it. | **Nothing automated.** The consultant who claims it makes the contact. |
| An order placed on the checkout | A flag on the consultants' dashboards, and an email to each: "New Web Order", with the order number and a link to the order. Nothing else is in the email. | **Nothing automated.** A consultant confirms the order and the final total with the client before the card is charged. |
| A quote request sent with an order (special-order lines) | The quote request above, naming the order. | Nothing automated. |
| A handoff, a stock lookup, a ZIP check, a sign-in | Nothing. | Nothing. |

So the words the website shows after each should be true to that:

- **After a quote request:** a thank-you on the page, the reference Agility returned, and that a Wilson consultant will be in touch by the client's preferred contact method, usually within one business day.
- **After an order** the client is on Agility's page, which says the card is on file and not charged, and that a consultant will confirm the order.
- **Do not write "check your email" or "a confirmation has been sent".** None is sent.

## If Wilson wants the client emailed

It would be built in Agility, as a switch an executive turns on, and off until then. It is **not built**. The website's part would be nothing more than what it already does: the client's email address is in the quote request and in their profile.

Asked for on 12/21 by the website and not decided: a copy to the client for orders and for quote requests.

## If the website needs a new kind of message sent

A contact form, a showroom appointment, a newsletter sign-up: each needs its own call on Agility, so the same rules hold. Ask for the call. Do not wire the form to an email service.

## Where an email comes from

Agility's emails come from Wilson's own sending addresses, set in Agility's hosting. The website does not need them and must not send as them.
