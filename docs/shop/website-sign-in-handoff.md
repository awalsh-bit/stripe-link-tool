# Hand-off for wilsonappliance.com: the client signs in on the website

*For the website's build. Written 12/21 by Agility's side. Andrew: "the handoff needs to carry the client details instead of our checkout so we can keep the customer on wilsonappliance.com as long as possible. I'd prefer the sign-in for the client happened over there".*

**Status: built on Agility's side on 12/21, and live once Andrew has pushed it.** Sections 3 and 4 are as built. Ask Andrew whether the push has gone out before testing against them. Everything the website sends today keeps working unchanged.

Everything is on `https://shop.wilsonappliance.com`, with no key, callable from a browser on `wilsonappliance.com`, `www.wilsonappliance.com` and `wilsonappliancetestsite.netlify.app`.

## 1. What the client does

1. **On the website:** cart, ZIP, delivery or pickup, the day, and their details.
2. **On Agility:** one page. The order, "Signed in as Marge", the day, and the card. Nothing is charged: the card is saved and a Wilson consultant confirms the order and the total first.
3. **Back on the website** when they are done.

## 2. The details step on the website

**Guest checkout stays. Nobody is made to create an account, and no password is asked of a new client.**

The step opens with a phone number, under the heading Wilson's shop uses: **"Let's start with how to contact you"**.

| Agility says about the phone number | The website asks |
| --- | --- |
| Not known (`exists: false`) | The short form: first name, last name, how to reach them (Call, Text or Email), email, and the delivery address. This is the guest path. |
| Known, no password (`exists: true`, `hasPassword: false`) | Their last name. |
| Known, with a password (`hasPassword: true`) | Their password. Offer the client code as the other way in. |

A password is something a client may have added to their profile. It is never offered or required here for someone new.

## 3. The sign-in calls

All three are `POST` with a JSON body, and answer JSON.

### `POST /api/shop/partner/identify`

```json
{ "phone": "512-555-0100" }
→ { "exists": true, "hasPassword": false }
```

A phone number is ten digits, with or without punctuation or a leading 1. It answers yes or no and never a name.

### `POST /api/shop/partner/sign-in`

One of three bodies:

```json
{ "phone": "512-555-0100", "lastName": "Lindsey" }
{ "phone": "512-555-0100", "password": "…" }
{ "phone": "512-555-0100", "clientCode": "…" }
```

### `POST /api/shop/partner/register`

```json
{ "firstName": "Marge", "lastName": "Lindsey", "phone": "512-555-0100", "email": "",
  "preferredContact": "Text",
  "address": { "line1": "123 Main St", "line2": "", "city": "Dripping Springs", "state": "TX", "zip": "78620" } }
```

- `firstName`, `lastName` and `phone` are required.
- `preferredContact` is `"Call"`, `"Text"` or `"Email"`. With `"Email"`, `email` is required.
- `address` may be left blank for a client who will pick up. A started address needs `line1`, `city` and a five-digit `zip`, and the ZIP must be one Wilson delivers to. `state` is `"TX"` when left out.

### What sign-in and register answer

```json
{ "pass": "…", "expiresAt": "2026-12-21T23:45:00.000Z",
  "client": { "firstName": "Marge", "lastName": "Lindsey", "phone": "5125550100", "email": "",
              "preferredContact": "Text",
              "address": { "line1": "123 Main St", "line2": "", "city": "Dripping Springs", "state": "TX", "zip": "78620" } } }
```

- **`pass`** stands for the signed-in client. It works once and lasts 30 minutes. It goes in the handoff (section 4) and nowhere else.
- **`client`** is the client's saved details, so the cart can show them (Andrew, 12/21: "The website should get the full details"). It never carries a password, a client code, a card or an order.

### When the answer is not 200

Show `error` as Agility words it. It is written for the client.

| Status | Means | Also in the answer |
| --- | --- | --- |
| `400` | Something in the form is missing or wrong. | |
| `401` | The last name, password or client code does not match. | |
| `403` | A last name was sent for a profile that has a password. Ask for the password. | `hasPassword: true` |
| `409` | Register: Wilson already has this phone and last name. Go to sign-in. | `duplicate: true`, `hasPassword` |
| `429` | Too many tries from this address. About 20 an hour are allowed. | |

## 4. The handoff's new fields

```
POST /api/shop/handoff
{ "view": "checkout",
  "items": [ … as today, with addons and outlet … ],
  "zip": "78620", "source": "website", "ref": "cart-8f2a",
  "fulfillment": { "method": "delivery", "date": "2026-12-23" },
  "pass": "…",
  "client": { "preferredContact": "Email", "email": "marge@example.com", "address": { … } },
  "returnUrl": "https://www.wilsonappliance.com/cart/" }
```

| Field | What it does |
| --- | --- |
| `fulfillment.method` | `"delivery"` or `"pickup"`. Today the page always opens on Delivery. |
| `fulfillment.date` | A day `GET /api/shop/availability?zip=` offered, as `YYYY-MM-DD`. `"later"` where pickup offers "we'll be in touch". `""` where no day is picked: an order with a special-order line, or a ZIP in the wider delivery area. |
| `pass` | Opens the checkout signed in as that client. |
| `client` | Only what the signed-in client changed on the website: the address, the email, how to reach them. Agility saves it to their profile. It is ignored without a good `pass`. |
| `returnUrl` | The address of the website's cart. The checkout's "Keep shopping" and "Back to" links go there. **After an order is placed the link goes there with `placed=1` added**, which is the website's signal to empty its cart. It is used only when it is `https` and on one of the website's three addresses, and ignored otherwise. |

The answer is as today: `token`, `url`, `checkoutUrl`, `expiresAt`, `items`. Send the client to `url` as an ordinary page navigation.

## 5. What Agility's page does with it

- Uses the pass up, signs that browser in, and shows the order, the day and the card.
- **Agility still decides every price, fee, tax and day.** If a unit sold, a price moved, or the day is no longer on offer, the page shows the order as it now stands and asks, as it does today.
- **A link opened a second time signs nobody in.** It shows the cart and asks for the client's details the way the page does today. The same after 30 minutes.
- A handoff with no `pass` works exactly as it does today.

## 6. What the website has to hold to

These are Wilson's conditions for moving sign-in onto the website.

1. **Send the last name, password or client code straight to Agility and keep none of them.** Not in storage, not in a log, not in a URL.
2. **Keep `client` and `pass` in the page's memory for that visit only.** Not in a cookie or in storage that outlasts the tab.
3. **No marketing or tracking script may read the sign-in boxes or the client's details.** That covers the Meta pixel's advanced matching, Google's enhanced conversions, session recorders and chat widgets on the pages that hold this step. Agility's shop runs its own tags with advanced matching off and no personal data in them.
4. **Never put a client's details, or the pass, in an address.**
5. **Show a returning client only what Agility sent back.**
6. **Show Agility's error words as they are**, and do not work around a `429` by asking again.

## 7. Pickup and installation (12/21)

**Wilson's team does not come out on a pickup, so a pickup order cannot include installation.**

- Agility takes an installation off any order that is a pickup, whoever sent it, and the checkout page tells the client: "Our team doesn't come out for a pickup order, so it can't include installation. We've taken Washer - Standard Install off your order. Choose delivery to have us install."
- Parts and accessories stay.
- The website's cart should do the same: when the client picks pickup, take installation off with the same message, and do not offer installation while pickup is chosen.

## 8. What was already there, and still works unchanged

- `POST /api/shop/handoff` with `view`, `items` (with `addons` and `outlet`), `zip`, `source`, `ref`. A handoff with none of the new fields opens exactly as it did.
- `GET /api/shop/delivery-area?zip=` (since 12/21) and `GET /api/shop/availability?zip=`.
- Without a pass, the checkout page asks for the client's details itself.
- The rest is in `website-integration.md`.

## 9. Who builds what

| Agility | The website |
| --- | --- |
| The three sign-in calls and the pass (built) | The details step in the cart, under "Let's start with how to contact you" |
| The handoff's `fulfillment`, `pass`, `client` and `returnUrl` (built) | Delivery or pickup and the day in the cart, from `/api/shop/availability` |
| The checkout page opening signed in, on the chosen day (built) | Sending them in the handoff |
| The return links, with `placed=1` after an order (built) | Emptying the cart on `?placed=1`, and keeping it until then |
| Pickup taking installation off, with the message (built) | The same in the cart |

**To test together, on the test site:** a new client as a guest; a returning client by last name; one with a password; a wrong last name; a pickup with no address; a ZIP Wilson does not deliver to; the link opened twice; the link opened after 30 minutes; an order placed and the cart emptied on return.
