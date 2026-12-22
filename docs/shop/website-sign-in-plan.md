# Plan: the client signs in on wilsonappliance.com, and the handoff carries the rest

*Written 12/21 as the plan. **Agility's side was built the same evening** (Andrew: "we need to build it now"): what was built, tested and not tested is in `checkout.md`, under "Opened from the website with choices already made". The website's clean copy is `website-sign-in-handoff.md`. This file is the record of what was decided and when.*

Andrew, 12/21: "yes, the handoff needs to carry the client details instead of our checkout so we can keep the customer on wilsonappliance.com as long as possible. I'd prefer the sign-in for the client happened over there".

The website's note the same day asked for the handoff to take the customer's name, phone, email and address, and `fulfillment: { method, date }`, so the checkout page "would then show the order and the saved info, and ask only for the Stripe card".

## Where it stands today

- The website's cart holds the items, the add-ons, delivery or pickup, and the ZIP. `POST /api/shop/handoff` takes the items, the add-ons and the ZIP, and nothing else.
- Agility's checkout then asks three things: delivery or pickup and the day; the client's details; the card.
- The client's details are a phone number first. A number Wilson knows is asked for the last name, or the password when the profile has one, or the client code. A new number gets a short form. These are five calls on the shop host: `identify`, `signin`, `login`, `lookup`, `register`. Each is limited per address.
- A handoff link lasts seven days, opens any number of times, and holds nothing personal.

## What would change for the client

1. On the website: cart, ZIP, delivery or pickup, the day, and **their details**. A returning client answers the same question they answer today. A new client fills in the same short form.
2. On Agility: one page with the order, "Signed in as Marge", the delivery day, and the card. Nothing is charged, as now.

## The shape proposed

**The client's details never travel in the handoff.** The website sends what the client typed straight to Agility, and Agility answers with a one-time pass. The handoff carries the pass.

### Sign-in calls for the website (new, not built)

On `https://shop.wilsonappliance.com`, allowed from the website's own addresses only, each limited per address the way today's calls are.

| Call | Sends | Answers |
| --- | --- | --- |
| `POST /api/shop/partner/identify` | `{ phone }` | `{ exists, hasPassword }`. No name. |
| `POST /api/shop/partner/sign-in` | `{ phone, lastName }`, or `{ phone, password }`, or `{ phone, clientCode }` | `{ pass, expiresAt, client: { firstName, lastName, phone, email, preferredContact, address } }` |
| `POST /api/shop/partner/register` | `{ firstName, lastName, phone, email, preferredContact, address }` | The same answer. A phone and last name Wilson already has is turned back to sign-in, as now. |

- A profile with a password is not opened by a last name. That rule is from the 10/24 audit and stays.
- **`pass`** is random, works once, and lasts 30 minutes. Agility keeps only a scrambled copy of it.
- `client` is the saved details, so the website's cart can show them (Andrew's decision, below). It never includes the password, the client code, or anything about a card or a past order.

### The handoff (changed, not built)

```
POST /api/shop/handoff
{ "view": "checkout",
  "items": [ … as now, with addons and outlet … ],
  "zip": "78620",
  "fulfillment": { "method": "delivery", "date": "2026-12-23" },
  "pass": "…",
  "client": { "address": { … }, "email": "…", "preferredContact": "Text" } }
```

- `fulfillment.method` is `delivery` or `pickup`. `date` is one of the days `GET /api/shop/availability?zip=` offered, or left out where no day is picked (a special order, the wider delivery area).
- When the checkout opens the link, the pass is used up and that browser is signed in on the shop host, the same way it is after signing in there today. The page shows the order and goes to the card.
- If the day is no longer on offer, or the order changed (a unit sold, a price moved), the page says so and asks, as it does now. The website never decides a price, a fee or a day.
- **Opening the link again** shows the cart without the client: a spent pass signs nobody in. So a link that is forwarded or found later exposes nothing.
- `client` is only for what the signed-in client changed on the website (address, email, how to reach them). It is ignored without a good pass, and it is saved to the profile, not kept in the handoff.
- A handoff with no pass works exactly as today.

### What the website has to hold to

- Send the last name, password or client code straight to Agility and keep none of them.
- Keep marketing and tracking scripts from reading those boxes. On the shop host, the Meta pixel and Google tag run with advanced matching off and no personal data. The pages that ask for a client's details on the website need the same.
- Never show a returning client anything Agility did not send back.

## Guest checkout stays (Andrew, 12/21)

"it needs to allow for guest checkout using the let's start with language too. I hope that didn't get forgotten"

It is in the shape above and is written out here so it cannot be lost. **Nobody is made to create an account.**

- The first thing asked is a phone number, under the shop's own heading: **"Let's start with how to contact you"** (`shop.html`). The website's step uses the same words.
- A number Wilson does not know goes straight to the short form: name, how to reach them, and the delivery address. No password is asked for or offered as a condition. That is `partner/register`, and it is the guest path.
- A number Wilson knows is asked the one question it is asked today.
- A password stays what it is now: something a client may add to their profile later, never a step in the way of an order.

## From the website's note of 12/21, 5:15 PM

To fold into the build:

- **Names the website will send**, which its note says match the checkout page's own: `customer: { firstName, lastName, phone, email, preferredContact, address: { line1, line2, city, state, zip } }` and `fulfillment: { method: "delivery" | "pickup", date: "YYYY-MM-DD" | "later" | "" }`. Check `preferredContact`'s values against `validateShopperFields` before building: the quote request takes "Text", "Email" and "Phone Call".
- **`returnUrl`**, the website's addition: where the checkout's "Keep shopping" and "Back to" links go, so the test site returns to the test site. **Take it only when it is https and on one of the website's own addresses** (`SHOP_PARTNER_ORIGINS`). Anything else is ignored and the link stays as it is. A link that sends a client wherever a stranger asks is not acceptable.
- **The delivery-or-pickup choice does not carry today.** The checkout always opens on Delivery. `fulfillment.method` fixes that.
- **After an order is placed** (the website's note of 5:18 PM): the checkout's "Back to wilsonappliance.com" button should go to the website's cart with `?placed=1` on the end (`https://www.wilsonappliance.com/cart/?placed=1` once the new site is live), which is what tells the website to empty its cart. Until then the items stay in the website's cart after an order. Build it from `returnUrl`, under the same rule: the website's own addresses only. Today www.wilsonappliance.com is still the old site, so a fixed link there would be wrong.
- The website reported its cart showing $89.95 delivery for 78620 on the test site. Whether that is the fee set for that ZIP has not been checked.

## Rules this keeps

- No card handling outside Stripe's own fields. The card stays on Agility's checkout until Andrew decides otherwise.
- Nothing is charged at checkout.
- No new automated contact with a client.
- A phone number alone never opens a profile.

## Decided (Andrew, 12/21)

**What the website is told about a returning client after they sign in: the full saved details.** Asked whether the website should get the first name and ZIP only or the client's full saved details, Andrew: "The website should get the full details".

So after a good sign-in the website receives the client's name, phone, email, preferred contact and delivery address, and its cart can show "Deliver to 123 Main St". What follows from that:

- Those details sit in the website's page, within reach of every script that page runs. The rule under *What the website has to hold to* carries more weight for it: no marketing or tracking script may read the sign-in boxes or the client's details.
- They are sent only after the client has answered the sign-in question, and only to the website's own addresses.
- A client who changes their address or contact details on the website sends the new ones with the handoff, and Agility saves them to the profile when the checkout opens, as editing them on Agility's page does today.

## To build, once settled

1. The three sign-in calls and the pass (a new table, one-time use, 30 minutes).
2. The handoff: `fulfillment` and `pass`.
3. The checkout page: open signed in, the delivery choice and day already made, straight to the card.
4. The website's side of `docs/shop/website-integration.md`.
5. Tests: each call refused and limited as today's are; a pass used twice; a pass after 30 minutes; a link opened a second time; a day no longer on offer; a password profile and a last name; the Express shop and a handoff with no pass unchanged.
