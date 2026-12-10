// ---------------------------------------------------------------------------
// ACH Verify Hold email (12/10). When a customer pays a payment link from a
// bank account that Stripe could not confirm instantly, Stripe sends a small
// test deposit and the payment waits until the customer confirms it. The
// salesperson who made the link gets one email with what to tell the
// customer and the customer's own verification link.
//
// One email per payment, ever: the row in ach_verify_notices is claimed
// before sending (two servers run side by side during a deploy, and Stripe
// re-delivers webhooks). A failed send gives the claim back so the next Sync
// can try again. Goes to staff only; nothing here contacts a customer.
// See docs/sales/ach-verify-hold-email.md.
// ---------------------------------------------------------------------------

import { getPostgresPool } from "./data-postgres.js";

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS ach_verify_notices (
  payment_intent_id TEXT PRIMARY KEY,
  link_id TEXT NOT NULL DEFAULT '',
  recipient TEXT NOT NULL DEFAULT '',
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;

let ensurePromise = null;
async function getReadyPool() {
  const pool = await getPostgresPool();
  if (!pool) throw new Error("DATABASE_URL is not configured.");
  if (!ensurePromise) {
    ensurePromise = pool.query(SCHEMA_SQL).catch((err) => {
      ensurePromise = null;
      throw err;
    });
  }
  await ensurePromise;
  return pool;
}

// The microdeposit step Stripe is waiting on, or null when the payment is not
// waiting on one.
export function achVerifyDetails(paymentIntent) {
  if (paymentIntent?.status !== "requires_action") return null;
  const next = paymentIntent?.next_action;
  if (next?.type !== "verify_with_microdeposits") return null;
  const v = next.verify_with_microdeposits || {};
  return {
    microdepositType: v.microdeposit_type === "amounts" ? "amounts" : "descriptor_code",
    arrivalDate: Number(v.arrival_date) > 0 ? new Date(Number(v.arrival_date) * 1000) : null,
    verificationUrl: String(v.hosted_verification_url || "")
  };
}

// True when this payment's email is now ours to send; false when it was
// already sent (or is being sent by the other server).
export async function claimAchVerifyNotice({ paymentIntentId, linkId, recipient }) {
  const pool = await getReadyPool();
  const result = await pool.query(
    `INSERT INTO ach_verify_notices (payment_intent_id, link_id, recipient)
     VALUES ($1, $2, $3)
     ON CONFLICT (payment_intent_id) DO NOTHING
     RETURNING payment_intent_id`,
    [String(paymentIntentId), String(linkId || ""), String(recipient || "")]
  );
  return result.rowCount === 1;
}

export async function releaseAchVerifyNotice(paymentIntentId) {
  const pool = await getReadyPool();
  await pool.query("DELETE FROM ach_verify_notices WHERE payment_intent_id = $1", [String(paymentIntentId)]);
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[c]);
}

function formatDay(date) {
  if (!date) return "";
  return date.toLocaleDateString("en-US", { timeZone: "America/Chicago", weekday: "long", month: "long", day: "numeric" });
}

export function buildAchVerifyEmail(record, details) {
  const firstName = String(record.creatorName || "").trim().split(/\s+/)[0] || "there";
  const customer = String(record.customerName || "").trim() || "Your customer";
  const order = String(record.salesOrder || "").trim();
  const amount = Number(record.requestedAmount || 0) > 0
    ? `$${Number(record.requestedAmount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : "";
  const arrives = formatDay(details.arrivalDate);
  const isCode = details.microdepositType !== "amounts";

  const subject = `Bank verification needed: ${[order, customer].filter(Boolean).join(" - ")}`;

  const intro = `${customer} chose to pay${amount ? ` ${amount}` : ""}${order ? ` for ${order}` : ""} from their bank account. The account couldn't be confirmed right away, so nothing is collected until they confirm a small test deposit.`;

  const deposit = isCode
    ? `Watch your bank account for a 1-cent deposit${arrives ? ` around ${arrives}` : " in the next 1 to 2 business days"}. Its description starts with a 6-character code beginning with SM.`
    : `Watch your bank account for two small deposits${arrives ? ` around ${arrives}` : " in the next 1 to 2 business days"}, each under $1, labelled ACCTVERIFY.`;
  const email = "Look for an email from Wilson AC & Appliance sent through Stripe (the address ends in @stripe.com). Check spam or junk, or search for \"Stripe\".";
  const enter = isCode
    ? "Open the link in that email and type in the code from the deposit, starting with SM."
    : "Open the link in that email and type in the two amounts in cents.";
  const done = "That's it. The payment then goes through on its own in about 4 business days.";

  const linkLine = details.verificationUrl
    ? "If they can't find the email, text them their verification link instead:"
    : "";
  const deadline = "It has to be done within about 10 days. After that, or after too many wrong tries, the payment is cancelled and they'll need a new link or a card.";

  const steps = [deposit, email, enter, done];

  const text = [
    `Hi ${firstName},`,
    "",
    intro,
    "",
    "What to tell them:",
    ...steps.map((s, i) => `${i + 1}. ${s}`),
    "",
    ...(linkLine ? [linkLine, details.verificationUrl, ""] : []),
    deadline,
    "",
    "Wilson AC & Appliance Payments"
  ].join("\n");

  const html = `
    <div style="font-family: Arial, sans-serif; color: #111827; line-height: 1.6; max-width: 600px;">
      <p>Hi ${esc(firstName)},</p>
      <p>${esc(intro)}</p>
      <p style="margin-bottom: 4px;"><strong>What to tell them:</strong></p>
      <ol style="margin-top: 0;">
        ${steps.map((s) => `<li>${esc(s)}</li>`).join("\n        ")}
      </ol>
      ${linkLine ? `<p>${esc(linkLine)}<br><a href="${esc(details.verificationUrl)}">${esc(details.verificationUrl)}</a></p>` : ""}
      <p>${esc(deadline)}</p>
      <p>Wilson AC &amp; Appliance Payments</p>
    </div>
  `;

  return { subject, text, html };
}
