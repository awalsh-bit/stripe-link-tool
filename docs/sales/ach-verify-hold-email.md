# ACH Verify Hold: email to the salesperson

*Added 12/10. Andrew: "We are having a few of these Verify Hold when Stripe issues microdeposits for ACH payments. Can you set up an email to the salesperson with handling instructions to coach their customers through where the email from Stripe … and what the steps the customer needs to do? customers seem helpless these days"*

## What it does

When a customer pays a payment link from a bank account that Stripe can't confirm instantly, Stripe sends a small test deposit, and the row on Payment Links shows **ACH — Verify Hold**. Nothing is collected until the customer confirms that deposit.

At that moment, the person who made the link gets one email:

- **Subject:** "Bank verification needed: <sales order> - <customer>"
- Who the customer is, the amount and the order.
- **What to tell them,** in four steps written so they can be read to the customer:
  1. When the deposit should arrive (Stripe's expected date) and what it looks like. It is either one 1-cent deposit whose description starts with a code beginning with SM, or two deposits under $1 labelled ACCTVERIFY. Stripe decides which one; the email matches the one Stripe chose.
  2. Look for an email from Wilson AC & Appliance sent through Stripe (the address ends in @stripe.com), including spam.
  3. Open its link and type in the code or the two amounts.
  4. The payment then goes through on its own in about 4 business days.
- **The customer's own verification link,** to text them if they can't find Stripe's email. This is Stripe's verification page, not the payment link.
- The limit: about 10 days, or too many wrong tries, and the payment is cancelled.

It goes to staff only. Nothing new is sent to a customer.

## When it is sent

- When Stripe tells Agility the checkout finished and the bank payment is waiting on verification (the `checkout.session.completed` webhook).
- When someone presses the refresh button (Sync from Stripe) on a row that is waiting on verification and has had no email yet. **Rows already on Verify Hold before this went live get their email the first time someone refreshes them.**

Once per payment, ever. A second webhook, another refresh, or the two servers that run side by side during a deploy do not send it again.

Not sent when:

- the bank account was confirmed instantly (the row goes straight to ACH Pending);
- the link has no salesperson email saved;
- email is not set up on the server.

If the email can't be sent, nothing is recorded, the error is in the server log, and the next refresh tries again.

## The help text on Payment Links (12/10)

Andrew: "fix the helper text so that it matches the Stripe documentation."

The link-status help (the ? beside Status on `dashboard.html`) said Stripe always "sent two micro-deposits" and that texting the payment link again finishes verification. Neither is right: Stripe sends either one 1-cent deposit with an SM code or two deposits labelled ACCTVERIFY, and the payment link starts a new payment rather than finishing the old one. The Verify Hold entry now says what Stripe sends and when, that Stripe emails the customer the link, about the email to the salesperson, and the 10-day limit. The Text link entry now says to text the verification link from the email instead. Read on a phone and a desktop as an office user, in all four schemes.

## Where the facts come from

Stripe's ACH documentation (checked 12/10): with microdeposits, the deposits take 1 to 2 business days; Stripe emails the customer a link when they are expected; verification fails after 10 days or after too many wrong tries (`checkout.session.async_payment_failed`). By default Stripe sends customer emails from a stripe.com address under the business name set in Stripe. If Wilson ever sets up its own sending domain in Stripe (Settings > Customer emails), step 2's wording needs to change.

## Where the code is

- `lib/ach-verify-notice.js`: `achVerifyDetails` (reads `next_action.verify_with_microdeposits` from the payment intent: type, expected date, verification link), `buildAchVerifyEmail`, and the `ach_verify_notices` table (one row per payment intent, claimed before sending, released if the send fails).
- `server.js`: `maybeSendAchVerifyEmail(record, paymentIntent)`, next to `applyAchPendingState`. Called in the checkout webhook and in `/api/payment-links/:id/sync-from-stripe`, right after the row is put on ACH pending. It never throws. Sends through Resend with `RESEND_API_KEY` and `RESEND_FROM_EMAIL`, at `RESEND_API_BASE` when set (as event email does).

## Tested (12/10, local only, made-up data)

A local server and Postgres, with stand-ins for Stripe and the email service. Six made-up links:

- Webhook, code-type deposit: one email to the right salesperson. The same webhook again, then a refresh: no second email.
- Instant verification (processing): no email.
- No salesperson email: no email, nothing recorded.
- Email service down: no email, nothing recorded; a later refresh sent it once.
- A row already on Verify Hold, amounts-type deposit: the first refresh sent it with the ACCTVERIFY wording; a second refresh sent nothing.
- Three copies of the same webhook at once: one email.
- A user without Payment Links is refused the refresh, as before.

The same requests run against the code before this change gave identical rows and identical answers; the only difference is the emails.

## Not tested

- Real Stripe, real email delivery, and the live start on Render.
- How the email looks in Outlook or Gmail (only its text and HTML were checked).
- Whether Wilson's Stripe account sends customer emails from its own domain instead of stripe.com.
