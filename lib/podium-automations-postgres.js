// ---------------------------------------------------------------------------
// Text automations — which Podium template (if any) each Agility trigger
// sends, managed from message-automations.html instead of one Render env var
// per template. A trigger fires only when a row exists, is enabled, and
// names a template; the legacy PODIUM_TEMPLATE_* env vars act as fallback
// when no row exists (so nothing already configured breaks).
// ---------------------------------------------------------------------------

import { getPostgresPool } from "./data-postgres.js";

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS podium_automations (
  trigger_key TEXT PRIMARY KEY,
  template_title TEXT NOT NULL DEFAULT '',
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS podium_payment_notes (
  link_id TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS podium_payment_texts (
  link_id TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- "Only text these numbers" (12/7): while a trigger has numbers here, it texts only those phones. Ten-digit
-- numbers, comma separated. Empty = everyone the trigger applies to.
ALTER TABLE podium_automations ADD COLUMN IF NOT EXISTS test_phones TEXT NOT NULL DEFAULT '';
-- One text per thing, ever, for triggers that fire on a record (12/7: one confirmation per service request).
CREATE TABLE IF NOT EXISTS podium_text_claims (
  kind TEXT NOT NULL,
  ref TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (kind, ref)
);
`;

let ensurePromise = null;
async function getReadyPool() {
  const pool = await getPostgresPool();
  if (!pool) throw new Error("DATABASE_URL is not configured.");
  if (!ensurePromise) ensurePromise = pool.query(SCHEMA_SQL);
  await ensurePromise;
  return pool;
}

// The numbers in an "Only text these numbers" box: ten digits each (a leading 1 is dropped), no repeats, ten at
// most. `bad` is what was typed that is not a phone number, for the page to say so.
export function cleanTestPhones(value) {
  const parts = Array.isArray(value) ? value : String(value ?? "").split(/[,;\n]+/);
  const phones = [], bad = [];
  for (const part of parts) {
    const typed = String(part ?? "").trim();
    if (!typed) continue;
    const digits = typed.replace(/\D/g, "");
    const ten = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
    if (ten.length !== 10) { bad.push(typed.slice(0, 40)); continue; }
    if (!phones.includes(ten)) phones.push(ten);
  }
  return { phones: phones.slice(0, 10), bad };
}

function mapRow(row) {
  return {
    triggerKey: row.trigger_key,
    templateTitle: row.template_title || "",
    enabled: row.enabled === true,
    testPhones: cleanTestPhones(row.test_phones).phones,
    updatedBy: row.updated_by || "",
    updatedAt: row.updated_at?.toISOString?.() || null
  };
}

export async function listPodiumAutomations() {
  const pool = await getReadyPool();
  const result = await pool.query(`SELECT * FROM podium_automations ORDER BY trigger_key`);
  return result.rows.map(mapRow);
}

// testPhones: leave it out to keep the trigger's list as it is (the triggers that have no list never send one).
export async function upsertPodiumAutomation({ triggerKey, templateTitle = "", enabled = false, byEmail = "", testPhones }) {
  const pool = await getReadyPool();
  const list = testPhones === undefined ? null : cleanTestPhones(testPhones).phones.join(",");
  const result = await pool.query(
    `INSERT INTO podium_automations (trigger_key, template_title, enabled, updated_by, updated_at, test_phones)
     VALUES ($1, $2, $3, $4, NOW(), COALESCE($5, ''))
     ON CONFLICT (trigger_key) DO UPDATE SET
       template_title = EXCLUDED.template_title,
       enabled = EXCLUDED.enabled,
       updated_by = EXCLUDED.updated_by,
       updated_at = NOW(),
       test_phones = COALESCE($5, podium_automations.test_phones)
     RETURNING *`,
    [String(triggerKey).slice(0, 60), String(templateTitle).slice(0, 200), enabled === true, String(byEmail).trim().toLowerCase(), list]
  );
  cache = { at: 0, rows: [] };
  return mapRow(result.rows[0]);
}

// Small cache so webhook paths don't hit the table on every event.
let cache = { at: 0, rows: [] };
export async function resolveAutomationTemplate(triggerKey, envFallbackTitle = "") {
  if (Date.now() - cache.at > 60 * 1000) {
    try {
      cache = { at: Date.now(), rows: await listPodiumAutomations() };
    } catch {
      cache = { at: Date.now(), rows: cache.rows };
    }
  }
  const row = cache.rows.find((r) => r.triggerKey === triggerKey);
  if (row) return row.enabled && row.templateTitle ? row.templateTitle : null;
  return String(envFallbackTitle || "").trim() || null;
}

// The same look-up for a trigger that has a test list: the template to send and who may get it, or null when
// the trigger is off or has no template. testPhones empty = everyone.
export async function resolveAutomation(triggerKey) {
  const templateTitle = await resolveAutomationTemplate(triggerKey, "");
  if (!templateTitle) return null;
  const row = cache.rows.find((r) => r.triggerKey === triggerKey);
  return { templateTitle, testPhones: row?.testPhones || [] };
}

// One text per record, ever (12/7): the first caller for (kind, ref) gets true and sends; a repeat of the same
// request, a second press, or a card added later by link gets false and sends nothing. `release` undoes the
// claim when the send itself failed, so a later completion of the same request can still send.
export async function claimPodiumTextOnce(kind, ref) {
  const pool = await getReadyPool();
  const result = await pool.query(
    `INSERT INTO podium_text_claims (kind, ref) VALUES ($1, $2) ON CONFLICT (kind, ref) DO NOTHING RETURNING ref`,
    [String(kind || "").slice(0, 60), String(ref || "").slice(0, 120)]
  );
  return result.rows.length > 0;
}
export async function releasePodiumTextClaim(kind, ref) {
  const pool = await getReadyPool();
  await pool.query(`DELETE FROM podium_text_claims WHERE kind = $1 AND ref = $2`, [String(kind || "").slice(0, 60), String(ref || "").slice(0, 120)]).catch(() => {});
}

// One Podium internal payment note per link record, ever — survives webhook
// re-deliveries and manual Sync clicks. Returns true only for the first
// caller; everyone else sees the existing row and skips.
// Same idea for the customer-facing "payment received" TEXT (audit 10/25):
// Stripe delivers checkout.session.completed and payment_intent.succeeded
// within milliseconds of each other, and the old in-memory flag could let
// both send. First claimant texts; everyone else skips. `release` undoes
// the claim when the send itself fails so a retry can still go out.
export async function claimPodiumPaymentTextOnce(linkId) {
  const pool = await getReadyPool();
  const result = await pool.query(
    `INSERT INTO podium_payment_texts (link_id) VALUES ($1)
     ON CONFLICT (link_id) DO NOTHING RETURNING link_id`,
    [String(linkId || "").slice(0, 100)]
  );
  return result.rows.length > 0;
}
export async function releasePodiumPaymentTextClaim(linkId) {
  const pool = await getReadyPool();
  await pool.query(`DELETE FROM podium_payment_texts WHERE link_id = $1`, [String(linkId || "").slice(0, 100)]).catch(() => {});
}

export async function claimPodiumPaymentNoteOnce(linkId) {
  const pool = await getReadyPool();
  const result = await pool.query(
    `INSERT INTO podium_payment_notes (link_id) VALUES ($1)
     ON CONFLICT (link_id) DO NOTHING RETURNING link_id`,
    [String(linkId || "").slice(0, 100)]
  );
  return result.rows.length > 0;
}
