import crypto from "crypto";
import { getPostgresPool } from "./data-postgres.js";
// Same scrypt scheme the internal tools use for staff passwords.
import { hashPassword, verifyPassword } from "./users-postgres.js";

// ---------------------------------------------------------------------------
// Online clearance shop (shop.wilsonappliance.com).
//  - shop_shoppers: the sign-up wall that unlocks MAP-protected pricing.
//    A shopper row + opaque token is created after the ZIP gate; the token
//    authorizes price display and checkout for that browser.
//  - shop_orders: submitted web orders (card saved via SetupIntent, never
//    charged online). The sales team claims an order and finishes it as an
//    ePASS ticket; serialized units are web-locked on the Clearance Hit List
//    the moment the order lands (see clearance-postgres markWebLock).
//  - shop_inventory_snapshot: singleton holding the serial set from the
//    latest ePASS ExportModel upload; the storefront only lists clearance
//    units whose serial is still present.
// ---------------------------------------------------------------------------

const SHOP_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS shop_shoppers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token TEXT NOT NULL UNIQUE,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL,
  preferred_contact TEXT NOT NULL DEFAULT '',
  address_line1 TEXT NOT NULL,
  address_line2 TEXT NOT NULL DEFAULT '',
  address_city TEXT NOT NULL,
  address_state TEXT NOT NULL DEFAULT 'TX',
  address_zip TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE shop_shoppers ADD COLUMN IF NOT EXISTS client_code TEXT UNIQUE;
ALTER TABLE shop_shoppers ADD COLUMN IF NOT EXISTS password_hash TEXT NOT NULL DEFAULT '';
ALTER TABLE shop_shoppers ADD COLUMN IF NOT EXISTS stripe_customer_id TEXT NOT NULL DEFAULT '';
UPDATE shop_shoppers SET client_code = REPLACE(client_code, '-', '') WHERE client_code LIKE 'W-%';
CREATE INDEX IF NOT EXISTS shop_shoppers_stripe_idx ON shop_shoppers (stripe_customer_id);
-- Confirmed ePASS customer for the profile (Shopper Profiles page, 9/28).
ALTER TABLE shop_shoppers ADD COLUMN IF NOT EXISTS epass_customer_code TEXT NOT NULL DEFAULT '';
ALTER TABLE shop_shoppers ADD COLUMN IF NOT EXISTS epass_linked_by TEXT NOT NULL DEFAULT '';
ALTER TABLE shop_shoppers ADD COLUMN IF NOT EXISTS epass_linked_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS shop_shoppers_epass_idx ON shop_shoppers (epass_customer_code);

CREATE SEQUENCE IF NOT EXISTS shop_order_number_seq START 1001;

CREATE TABLE IF NOT EXISTS shop_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT NOT NULL UNIQUE,
  shopper_id UUID,
  customer JSONB NOT NULL,
  items JSONB NOT NULL,
  addons JSONB NOT NULL DEFAULT '[]',
  delivery JSONB NOT NULL DEFAULT '{}',
  totals JSONB NOT NULL DEFAULT '{}',
  lock_conflicts JSONB NOT NULL DEFAULT '[]',
  stripe_customer_id TEXT NOT NULL DEFAULT '',
  setup_intent_id TEXT NOT NULL DEFAULT '',
  card_summary JSONB NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'new',
  claimed_by_email TEXT NOT NULL DEFAULT '',
  claimed_by_name TEXT NOT NULL DEFAULT '',
  claimed_at TIMESTAMPTZ,
  epass_ticket TEXT NOT NULL DEFAULT '',
  completed_at TIMESTAMPTZ,
  canceled_at TIMESTAMPTZ,
  cancel_reason TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS shop_orders_status_idx ON shop_orders (status, created_at DESC);
-- Saved-card charges made against the order from Charge Saved Card (11/20):
-- [{ paymentIntentId, amount, salesOrder, at, byEmail, byName }].
ALTER TABLE shop_orders ADD COLUMN IF NOT EXISTS card_charges JSONB NOT NULL DEFAULT '[]';
-- Special-order lines taken with a card on file by the standalone checkout (11/30): models that are not in
-- stock, at the advertised price, [{ key, model, shown, brand, description, qty, price }]. They are not units:
-- nothing is held or locked for them, and the order is scheduled once they have arrived.
ALTER TABLE shop_orders ADD COLUMN IF NOT EXISTS special JSONB NOT NULL DEFAULT '[]';

CREATE TABLE IF NOT EXISTS shop_inventory_snapshot (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  serials JSONB NOT NULL DEFAULT '[]',
  source_file TEXT NOT NULL DEFAULT '',
  uploaded_by TEXT NOT NULL DEFAULT '',
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE shop_inventory_snapshot ADD COLUMN IF NOT EXISTS serial_types JSONB NOT NULL DEFAULT '{}';
ALTER TABLE shop_inventory_snapshot ADD COLUMN IF NOT EXISTS serial_written JSONB NOT NULL DEFAULT '{}';
ALTER TABLE shop_inventory_snapshot ADD COLUMN IF NOT EXISTS serial_units JSONB NOT NULL DEFAULT '[]';

CREATE TABLE IF NOT EXISTS shop_map_prices (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  prices JSONB NOT NULL DEFAULT '{}',
  source_url TEXT NOT NULL DEFAULT '',
  source_note TEXT NOT NULL DEFAULT '',
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- The price without promotions, per model, where it is above the floor (11/18).
ALTER TABLE shop_map_prices ADD COLUMN IF NOT EXISTS regular JSONB NOT NULL DEFAULT '{}';

-- RetailDeck thumbnails by normalized model key (every row of the nightly
-- feed, ~100k), looked up per catalog build for just the models on the
-- listings. Replaces the hand-built data/shop-images.json (kept as fallback).
CREATE TABLE IF NOT EXISTS shop_model_images (
  model TEXT PRIMARY KEY,
  url TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS shop_model_images_meta (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  count INT NOT NULL DEFAULT 0,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- A photo of THE unit (Andrew 11/10): taken on a phone from the Express
-- Assortment Catalog page for an open-box / outlet serial. When one exists
-- the storefront card shows it instead of the catalog render, with an
-- "Actual product photo" chip. Keyed by normalized model + serial.
CREATE TABLE IF NOT EXISTS shop_unit_photos (
  model TEXT NOT NULL,
  serial TEXT NOT NULL,
  content_type TEXT NOT NULL DEFAULT 'image/jpeg',
  bytes BYTEA NOT NULL,
  taken_by TEXT NOT NULL DEFAULT '',
  taken_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (model, serial)
);

-- Pictures chosen by hand for a MODEL (Andrew 11/11): uploaded from the
-- Express Assortment Catalog page to replace the RetailDeck thumbnail on every
-- card of that model. A model can carry several; the lowest position is the
-- card picture and shoppers flip through the rest. kind 'actual' = our own
-- photo of the product (fills the frame, "Actual product photo" chip);
-- 'supplier' = a manufacturer asset (shown like any catalog picture, no
-- chip). A photo of one specific serial (shop_unit_photos) still leads on
-- that unit's card.
CREATE TABLE IF NOT EXISTS shop_model_photos (
  id BIGSERIAL PRIMARY KEY,
  model TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'supplier',
  content_type TEXT NOT NULL DEFAULT 'image/jpeg',
  bytes BYTEA NOT NULL,
  position INT NOT NULL DEFAULT 0,
  set_by TEXT NOT NULL DEFAULT '',
  set_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS shop_model_photos_model_idx ON shop_model_photos (model, position, id);

CREATE TABLE IF NOT EXISTS shop_express_settings (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  cutoff_hour INT NOT NULL DEFAULT 11,
  products JSONB NOT NULL DEFAULT '[]',
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- Days of the week the same-day install program runs (0 = Sunday ... 6 =
-- Saturday). Off days offer no same-day and no fast next-day slots.
ALTER TABLE shop_express_settings ADD COLUMN IF NOT EXISTS days JSONB NOT NULL DEFAULT '[1,2,3,4,5,6]';
-- Landing-page headline numbers (models in stock, featured models), written
-- after every catalog build so they survive a restart and are never computed
-- while a visitor waits (Andrew 11/9).
-- Website -> shop cart handoffs (Andrew 11/9): the website POSTs a shopping
-- list and gets a token; shop.html?cart=TOKEN fills the cart from it. The row
-- also records where the cart came from and the order it became, if any.
CREATE TABLE IF NOT EXISTS shop_handoffs (
  token TEXT PRIMARY KEY,
  items JSONB NOT NULL DEFAULT '[]',
  zip TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'website',
  ref TEXT NOT NULL DEFAULT '',
  ip TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  opened_at TIMESTAMPTZ,
  open_count INT NOT NULL DEFAULT 0,
  order_id TEXT,
  order_number TEXT NOT NULL DEFAULT '',
  converted_at TIMESTAMPTZ
);
-- order_id was an integer, and a shop order's id is not one: writing the order a cart became back onto its
-- handoff failed every time, so no handoff was ever marked as an order (found 11/30). Text holds it.
ALTER TABLE shop_handoffs ALTER COLUMN order_id TYPE TEXT USING order_id::text;
CREATE INDEX IF NOT EXISTS shop_handoffs_created_idx ON shop_handoffs (created_at);
-- What the website's cart has already settled (12/21): delivery or pickup and the day, where the checkout's
-- links go back to, a one-time sign-in pass (its scrambled form only) and what the signed-in client changed
-- on the website. The pass and the changes are taken off the row the moment the pass is used.
ALTER TABLE shop_handoffs ADD COLUMN IF NOT EXISTS extra JSONB NOT NULL DEFAULT '{}'::jsonb;
-- A pass stands for a client who signed in on wilsonappliance.com (12/21). It works once and for 30 minutes.
-- Only its SHA-256 is kept, so the table cannot be used to sign anyone in.
CREATE TABLE IF NOT EXISTS shop_partner_passes (
  pass_hash TEXT PRIMARY KEY,
  shopper_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS shop_home_stats (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  stats JSONB NOT NULL DEFAULT '{}',
  computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;

let ensurePromise = null;

async function getReadyPool() {
  const pool = await getPostgresPool();
  if (!pool) {
    throw new Error("DATABASE_URL is not configured.");
  }
  if (!ensurePromise) {
    ensurePromise = pool.query(SHOP_SCHEMA_SQL);
  }
  await ensurePromise;
  return pool;
}

// ---- Shoppers -------------------------------------------------------------

// Client codes skip the sign-up form on a return visit: the shopper reads
// their code off the confirmation screen and later restores the profile with
// code + phone number. Unambiguous alphabet (no 0/O/1/I/L) — easy to read
// back over the phone too.
const CLIENT_CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

function generateClientCode() {
  let code = "W";
  const bytes = crypto.randomBytes(5);
  for (let i = 0; i < 5; i++) {
    code += CLIENT_CODE_ALPHABET[bytes[i] % CLIENT_CODE_ALPHABET.length];
  }
  return code;
}

// Accepts any spelling a client reads back — "WDRP2K", "W-DRP2K", lowercase,
// with or without the W — and canonicalizes to the hyphen-less form.
export function normalizeClientCode(raw) {
  const cleaned = String(raw || "").toUpperCase().replace(/[^0-9A-Z]/g, "");
  const body = cleaned.startsWith("W") && cleaned.length === 6 ? cleaned.slice(1) : cleaned;
  return body.length === 5 ? "W" + body : null;
}

export function phoneDigits(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}

function mapShopper(row) {
  return {
    id: row.id,
    token: row.token,
    clientCode: row.client_code || null,
    hasPassword: Boolean(row.password_hash),
    stripeCustomerId: row.stripe_customer_id || "",
    epassCustomerCode: row.epass_customer_code || "",
    epassLinkedBy: row.epass_linked_by || "",
    epassLinkedAt: row.epass_linked_at?.toISOString?.() || null,
    firstName: row.first_name,
    lastName: row.last_name,
    email: row.email,
    phone: row.phone,
    preferredContact: row.preferred_contact,
    address: {
      line1: row.address_line1,
      line2: row.address_line2,
      city: row.address_city,
      state: row.address_state,
      zip: row.address_zip
    },
    createdAt: row.created_at?.toISOString?.() || null
  };
}

export async function createShopper({ firstName, lastName, email, phone, preferredContact, address }) {
  const pool = await getReadyPool();
  const token = crypto.randomBytes(24).toString("base64url");
  const params = [
    token,
    String(firstName || "").trim().slice(0, 80),
    String(lastName || "").trim().slice(0, 80),
    String(email || "").trim().toLowerCase().slice(0, 200),
    String(phone || "").trim().slice(0, 40),
    String(preferredContact || "").trim().slice(0, 30),
    String(address?.line1 || "").trim().slice(0, 200),
    String(address?.line2 || "").trim().slice(0, 200),
    String(address?.city || "").trim().slice(0, 100),
    String(address?.state || "TX").trim().slice(0, 30),
    String(address?.zip || "").trim().slice(0, 12)
  ];
  // Retry on the (astronomically rare) client-code collision.
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const result = await pool.query(
        `INSERT INTO shop_shoppers
           (token, first_name, last_name, email, phone, preferred_contact,
            address_line1, address_line2, address_city, address_state, address_zip, client_code)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         RETURNING *`,
        [...params, generateClientCode()]
      );
      return mapShopper(result.rows[0]);
    } catch (err) {
      if (err?.code === "23505" && String(err.constraint || "").includes("client_code")) continue;
      throw err;
    }
  }
  throw new Error("Couldn't generate a client code.");
}

// Return-visit lookup: client code + matching phone number restores the
// profile (and its pricing token) without retyping the form. The code is
// the shared secret; the phone must corroborate it.
export async function findShopperByCodeAndPhone({ clientCode, phone }) {
  const code = normalizeClientCode(clientCode);
  const digits = phoneDigits(phone);
  if (!code || digits.length < 7) return null;
  const pool = await getReadyPool();
  const result = await pool.query(`SELECT * FROM shop_shoppers WHERE client_code = $1`, [code]);
  const row = result.rows[0];
  if (!row) return null;
  if (phoneDigits(row.phone) !== digits) return null;
  pool.query(`UPDATE shop_shoppers SET last_seen_at = NOW() WHERE id = $1`, [row.id]).catch(() => {});
  return mapShopper(row);
}

// Recovery + duplicate guard: match an existing profile by phone digits
// (last 10) AND last name. Together those two facts already equal profile
// access here (they'd unlock the code, and code+phone restores the profile),
// so revealing the code to someone who has both grants nothing extra —
// the public route is still throttled per IP. Newest match wins.
// Step 1 of the simplified unlock flow: does ANY profile exist for this
// phone? Reveals only yes/no (no names), behind the same per-IP throttle
// as the other lookup routes.
export async function shopperExistsByPhone(phone) {
  return (await shopperAuthHintByPhone(phone)).exists;
}
// Does this number have a profile, and does that profile have a password?
// (Andrew 11/9: the sign-in step was asking for a last name and then
// refusing it — a profile with a password needs the password step instead.)
export async function shopperAuthHintByPhone(phone) {
  const digits = phoneDigits(phone);
  if (digits.length < 10) return { exists: false, hasPassword: false };
  const pool = await getReadyPool();
  const result = await pool.query(
    `SELECT (password_hash IS NOT NULL AND password_hash <> '') AS has_password FROM shop_shoppers
     WHERE RIGHT(regexp_replace(phone, '[^0-9]', '', 'g'), 10) = RIGHT($1, 10)
     LIMIT 1`,
    [digits]
  );
  if (!result.rows.length) return { exists: false, hasPassword: false };
  return { exists: true, hasPassword: Boolean(result.rows[0].has_password) };
}

export async function findShopperByPhoneAndLastName({ phone, lastName }) {
  const digits = phoneDigits(phone);
  const last = String(lastName || "").trim().toLowerCase();
  if (digits.length < 7 || !last) return null;
  const pool = await getReadyPool();
  const result = await pool.query(
    `SELECT * FROM shop_shoppers
     WHERE RIGHT(regexp_replace(phone, '[^0-9]', '', 'g'), 10) = RIGHT($1, 10)
       AND LOWER(TRIM(last_name)) = $2
     ORDER BY created_at DESC
     LIMIT 1`,
    [digits, last]
  );
  const row = result.rows[0];
  if (!row) return null;
  return mapShopper(await ensureClientCode(pool, row));
}

// Profiles created before the client-code column existed have none —
// assign one the next time the row is touched, so the code is always there.
async function ensureClientCode(pool, row) {
  if (row.client_code) return row;
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateClientCode();
    try {
      const result = await pool.query(
        `UPDATE shop_shoppers SET client_code = $2 WHERE id = $1 AND client_code IS NULL RETURNING *`,
        [row.id, code]
      );
      return result.rows[0] || row;
    } catch (err) {
      if (err?.code === "23505") continue;
      throw err;
    }
  }
  return row;
}

export async function getShopperByToken(token) {
  const raw = String(token || "").trim();
  if (!raw || raw.length > 64) return null;
  const pool = await getReadyPool();
  const result = await pool.query(`SELECT * FROM shop_shoppers WHERE token = $1`, [raw]);
  if (!result.rows[0]) return null;
  const row = await ensureClientCode(pool, result.rows[0]);
  pool.query(`UPDATE shop_shoppers SET last_seen_at = NOW() WHERE token = $1`, [raw]).catch(() => {});
  return mapShopper(row);
}

export async function getShopperById(id) {
  const pool = await getReadyPool();
  const result = await pool.query(`SELECT * FROM shop_shoppers WHERE id = $1`, [id]);
  if (!result.rows[0]) return null;
  return mapShopper(await ensureClientCode(pool, result.rows[0]));
}

// Staff-side search for the Shopper Profiles page: name, email, client
// code, or phone digits. Empty search → the 200 newest profiles (the page
// is a spreadsheet-style table, so a deep default list is useful there).
export async function searchShopShoppers(search) {
  const pool = await getReadyPool();
  const raw = String(search || "").trim();
  let result;
  if (!raw) {
    result = await pool.query(`SELECT * FROM shop_shoppers ORDER BY created_at DESC LIMIT 200`);
  } else {
    const like = "%" + raw.replace(/[%_]/g, "") + "%";
    const digits = phoneDigits(raw);
    result = await pool.query(
      `SELECT * FROM shop_shoppers
       WHERE (first_name || ' ' || last_name) ILIKE $1
          OR email ILIKE $1
          OR COALESCE(client_code, '') ILIKE $1
          OR ($2 <> '' AND regexp_replace(phone, '[^0-9]', '', 'g') LIKE '%' || $2 || '%')
       ORDER BY created_at DESC
       LIMIT 200`,
      [like, digits.length >= 4 ? digits : ""]
    );
  }
  const rows = [];
  for (const row of result.rows) rows.push(mapShopper(await ensureClientCode(pool, row)));
  return rows;
}

// Optional shopper password (guest checkout stays fine without one).
export async function setShopperPassword({ token, password }) {
  const raw = String(password || "");
  if (raw.length < 8) throw new Error("Passwords need at least 8 characters.");
  const shopper = await getShopperByToken(token);
  if (!shopper) return null;
  const pool = await getReadyPool();
  const passwordHash = await hashPassword(raw);
  await pool.query(`UPDATE shop_shoppers SET password_hash = $2 WHERE id = $1`, [shopper.id, passwordHash]);
  return { ...shopper, hasPassword: true };
}

// Staff reset: sets a fresh temporary password and returns it in plain
// text ONCE so the rep can read it to the client (who can change it in
// their profile afterwards).
export async function setShopperTempPassword({ id }) {
  const shopper = await getShopperById(id);
  if (!shopper) return null;
  let temp = "";
  const bytes = crypto.randomBytes(8);
  for (let i = 0; i < 8; i++) temp += CLIENT_CODE_ALPHABET[bytes[i] % CLIENT_CODE_ALPHABET.length];
  temp = temp.slice(0, 4).toLowerCase() + "-" + temp.slice(4);
  const pool = await getReadyPool();
  const passwordHash = await hashPassword(temp);
  await pool.query(`UPDATE shop_shoppers SET password_hash = $2 WHERE id = $1`, [id, passwordHash]);
  return { tempPassword: temp, shopper };
}

// Phone + password sign-in. Phones aren't unique (households, re-registers),
// so every password-bearing profile on that number gets a verify attempt,
// newest first.
export async function verifyShopperLogin({ phone, password }) {
  const digits = phoneDigits(phone);
  if (digits.length < 7 || !password) return null;
  const pool = await getReadyPool();
  const result = await pool.query(
    `SELECT * FROM shop_shoppers
     WHERE password_hash <> ''
       AND RIGHT(regexp_replace(phone, '[^0-9]', '', 'g'), 10) = $1
     ORDER BY created_at DESC
     LIMIT 10`,
    [digits]
  );
  for (const row of result.rows) {
    if (await verifyPassword(String(password), row.password_hash)) {
      pool.query(`UPDATE shop_shoppers SET last_seen_at = NOW() WHERE id = $1`, [row.id]).catch(() => {});
      return mapShopper(await ensureClientCode(pool, row));
    }
  }
  return null;
}

// Profile edits — from the storefront's account panel (by token) or the
// dashboard's shopper admin (by id). The routes validate field contents
// (including the delivery-ZIP gate) before calling these.
export async function updateShopperProfile({ token, ...fields }) {
  const shopper = await getShopperByToken(token);
  if (!shopper) return null;
  return updateShopperProfileById({ id: shopper.id, ...fields });
}

export async function updateShopperProfileById({ id, firstName, lastName, email, phone, preferredContact, address }) {
  const shopper = { id };
  const pool = await getReadyPool();
  const result = await pool.query(
    `UPDATE shop_shoppers SET
       first_name = $2, last_name = $3, email = $4, phone = $5, preferred_contact = $6,
       address_line1 = $7, address_line2 = $8, address_city = $9, address_state = $10, address_zip = $11
     WHERE id = $1
     RETURNING *`,
    [
      shopper.id,
      String(firstName || "").trim().slice(0, 80),
      String(lastName || "").trim().slice(0, 80),
      String(email || "").trim().toLowerCase().slice(0, 200),
      String(phone || "").trim().slice(0, 40),
      String(preferredContact || "").trim().slice(0, 30),
      String(address?.line1 || "").trim().slice(0, 200),
      String(address?.line2 || "").trim().slice(0, 200),
      String(address?.city || "").trim().slice(0, 100),
      String(address?.state || "TX").trim().slice(0, 30),
      String(address?.zip || "").trim().slice(0, 12)
    ]
  );
  return result.rows[0] ? mapShopper(result.rows[0]) : null;
}

export async function deleteShopper(id) {
  const pool = await getReadyPool();
  const result = await pool.query(`DELETE FROM shop_shoppers WHERE id = $1 RETURNING id`, [id]);
  return result.rowCount > 0;
}

export async function setShopperStripeCustomerId({ id, stripeCustomerId }) {
  const pool = await getReadyPool();
  await pool.query(
    `UPDATE shop_shoppers SET stripe_customer_id = $2 WHERE id = $1`,
    [id, String(stripeCustomerId || "").slice(0, 80)]
  );
}

// One pass of the Stripe-customer import. Takes a plain customer-shaped
// object ({id, name, email, phone, shipping, address, metadata}) and either:
//  - skips it (already linked / no usable contact info),
//  - links it to an existing shopper matched by phone digits or email, or
//  - creates a new shopper profile (client code included) carrying whatever
//    contact details Stripe has.
// Returns { outcome: "linked"|"created"|"already"|"skipped", shopperId? }.
export async function importStripeCustomerRecord(customer) {
  const stripeId = String(customer?.id || "").trim();
  if (!stripeId.startsWith("cus_")) return { outcome: "skipped", reason: "not a customer" };
  const pool = await getReadyPool();

  const already = await pool.query(`SELECT id FROM shop_shoppers WHERE stripe_customer_id = $1`, [stripeId]);
  if (already.rows[0]) return { outcome: "already", shopperId: already.rows[0].id };

  const name = String(customer?.name || customer?.shipping?.name || "").trim();
  const email = String(customer?.email || "").trim().toLowerCase();
  const phone = String(customer?.phone || customer?.shipping?.phone || "").trim();
  const digits = phoneDigits(phone);
  if (!email && digits.length < 7) return { outcome: "skipped", reason: "no contact info" };

  // Match an existing shopper by phone digits, then email.
  let match = null;
  if (digits.length >= 7) {
    const byPhone = await pool.query(
      `SELECT * FROM shop_shoppers
       WHERE RIGHT(regexp_replace(phone, '[^0-9]', '', 'g'), 10) = $1
       ORDER BY created_at ASC LIMIT 1`,
      [digits]
    );
    match = byPhone.rows[0] || null;
  }
  if (!match && email) {
    const byEmail = await pool.query(
      `SELECT * FROM shop_shoppers WHERE email = $1 ORDER BY created_at ASC LIMIT 1`,
      [email]
    );
    match = byEmail.rows[0] || null;
  }
  if (match) {
    if (!match.stripe_customer_id) {
      await pool.query(`UPDATE shop_shoppers SET stripe_customer_id = $2 WHERE id = $1`, [match.id, stripeId]);
      return { outcome: "linked", shopperId: match.id };
    }
    return { outcome: "already", shopperId: match.id };
  }

  // New profile from whatever Stripe knows.
  const addr = customer?.shipping?.address || customer?.address || {};
  const nameParts = name.split(/\s+/).filter(Boolean);
  const firstName = nameParts[0] || (email ? email.split("@")[0] : "Stripe");
  const lastName = nameParts.slice(1).join(" ") || (nameParts.length ? "" : "Customer");
  const shopper = await createShopper({
    firstName,
    lastName: lastName || "—",
    email,
    phone,
    preferredContact: email && digits.length < 7 ? "Email" : "Call",
    address: {
      line1: String(addr.line1 || "").trim(),
      line2: String(addr.line2 || "").trim(),
      city: String(addr.city || "").trim(),
      state: String(addr.state || "TX").trim(),
      zip: String(addr.postal_code || "").trim()
    }
  });
  await pool.query(`UPDATE shop_shoppers SET stripe_customer_id = $2 WHERE id = $1`, [shopper.id, stripeId]);
  return { outcome: "created", shopperId: shopper.id };
}

// ---- Orders ---------------------------------------------------------------

function mapOrder(row) {
  return {
    id: row.id,
    orderNumber: row.order_number,
    shopperId: row.shopper_id,
    customer: row.customer || {},
    items: row.items || [],
    addons: row.addons || [],
    special: Array.isArray(row.special) ? row.special : [],
    delivery: row.delivery || {},
    totals: row.totals || {},
    lockConflicts: row.lock_conflicts || [],
    stripeCustomerId: row.stripe_customer_id,
    setupIntentId: row.setup_intent_id,
    cardSummary: row.card_summary || {},
    cardCharges: Array.isArray(row.card_charges) ? row.card_charges : [],
    status: row.status,
    claimedByEmail: row.claimed_by_email,
    claimedByName: row.claimed_by_name,
    claimedAt: row.claimed_at?.toISOString?.() || null,
    epassTicket: row.epass_ticket,
    completedAt: row.completed_at?.toISOString?.() || null,
    canceledAt: row.canceled_at?.toISOString?.() || null,
    cancelReason: row.cancel_reason,
    createdAt: row.created_at?.toISOString?.() || null
  };
}

export async function createShopOrder({
  shopperId, customer, items, addons, delivery, totals,
  lockConflicts, stripeCustomerId, setupIntentId, cardSummary, special = []
}) {
  const pool = await getReadyPool();
  const seq = await pool.query(`SELECT nextval('shop_order_number_seq') AS n`);
  const orderNumber = `WEB-${seq.rows[0].n}`;
  const result = await pool.query(
    `INSERT INTO shop_orders
       (order_number, shopper_id, customer, items, addons, delivery, totals,
        lock_conflicts, stripe_customer_id, setup_intent_id, card_summary, special)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     RETURNING *`,
    [
      orderNumber,
      shopperId || null,
      JSON.stringify(customer || {}),
      JSON.stringify(items || []),
      JSON.stringify(addons || []),
      JSON.stringify(delivery || {}),
      JSON.stringify(totals || {}),
      JSON.stringify(lockConflicts || []),
      String(stripeCustomerId || ""),
      String(setupIntentId || ""),
      JSON.stringify(cardSummary || {}),
      JSON.stringify(Array.isArray(special) ? special : [])
    ]
  );
  return mapOrder(result.rows[0]);
}

export async function listShopOrders() {
  const pool = await getReadyPool();
  const result = await pool.query(`SELECT * FROM shop_orders ORDER BY created_at DESC LIMIT 500`);
  return result.rows.map(mapOrder);
}

export async function getShopOrder(id) {
  const pool = await getReadyPool();
  const result = await pool.query(`SELECT * FROM shop_orders WHERE id = $1`, [id]);
  return result.rows[0] ? mapOrder(result.rows[0]) : null;
}

// Claim is first-writer-wins so two salespeople can't both grab an order.
export async function claimShopOrder({ id, byEmail, byName }) {
  const pool = await getReadyPool();
  const result = await pool.query(
    `UPDATE shop_orders
     SET status = 'claimed', claimed_by_email = $2, claimed_by_name = $3, claimed_at = NOW()
     WHERE id = $1 AND status = 'new'
     RETURNING *`,
    [id, String(byEmail || "").toLowerCase(), String(byName || "")]
  );
  return result.rows[0] ? mapOrder(result.rows[0]) : null;
}

// Claimed too fast, phone rang — put it back in the pool. Only claimed
// orders unclaim; the route checks who's allowed.
export async function unclaimShopOrder({ id }) {
  const pool = await getReadyPool();
  const result = await pool.query(
    `UPDATE shop_orders
     SET status = 'new', claimed_by_email = '', claimed_by_name = '', claimed_at = NULL
     WHERE id = $1 AND status = 'claimed'
     RETURNING *`,
    [id]
  );
  return result.rows[0] ? mapOrder(result.rows[0]) : null;
}

export async function completeShopOrder({ id, epassTicket }) {
  const pool = await getReadyPool();
  const result = await pool.query(
    `UPDATE shop_orders
     SET status = 'completed', epass_ticket = $2, completed_at = NOW()
     WHERE id = $1 AND status IN ('new', 'claimed')
     RETURNING *`,
    [id, String(epassTicket || "").trim().slice(0, 60)]
  );
  return result.rows[0] ? mapOrder(result.rows[0]) : null;
}

export async function cancelShopOrder({ id, reason }) {
  const pool = await getReadyPool();
  const result = await pool.query(
    `UPDATE shop_orders
     SET status = 'canceled', cancel_reason = $2, canceled_at = NOW()
     WHERE id = $1 AND status IN ('new', 'claimed')
     RETURNING *`,
    [id, String(reason || "").trim().slice(0, 300)]
  );
  return result.rows[0] ? mapOrder(result.rows[0]) : null;
}

export async function updateShopOrderLockConflicts({ id, lockConflicts }) {
  const pool = await getReadyPool();
  await pool.query(
    `UPDATE shop_orders SET lock_conflicts = $2 WHERE id = $1`,
    [id, JSON.stringify(lockConflicts || [])]
  );
}

// The order a saved card came from (the charge page's manual lookup).
export async function getShopOrderBySetupIntent(setupIntentId) {
  const seti = String(setupIntentId || "").trim();
  if (!/^seti_[A-Za-z0-9_]+$/.test(seti)) return null;
  const pool = await getReadyPool();
  const result = await pool.query(`SELECT * FROM shop_orders WHERE setup_intent_id = $1 ORDER BY created_at DESC LIMIT 1`, [seti]);
  return result.rows[0] ? mapOrder(result.rows[0]) : null;
}

// A saved-card charge against the order (11/20). Once per PaymentIntent, so
// a re-sent charge (Stripe answers it from the idempotency key) isn't listed
// twice. Returns the order, or null when it was already recorded.
export async function recordShopOrderCharge({ id, charge }) {
  const c = charge || {};
  const row = {
    paymentIntentId: String(c.paymentIntentId || ""),
    amount: Math.round(Number(c.amount || 0) * 100) / 100,
    salesOrder: String(c.salesOrder || "").slice(0, 60),
    at: String(c.at || new Date().toISOString()),
    byEmail: String(c.byEmail || "").toLowerCase(),
    byName: String(c.byName || "")
  };
  if (!row.paymentIntentId) return null;
  const pool = await getReadyPool();
  const result = await pool.query(
    `UPDATE shop_orders SET card_charges = card_charges || $2::jsonb
     WHERE id = $1 AND NOT (card_charges @> $3::jsonb)
     RETURNING *`,
    [id, JSON.stringify([row]), JSON.stringify([{ paymentIntentId: row.paymentIntentId }])]
  );
  return result.rows[0] ? mapOrder(result.rows[0]) : null;
}

export async function updateShopOrderCardSummary({ id, cardSummary }) {
  const pool = await getReadyPool();
  await pool.query(
    `UPDATE shop_orders SET card_summary = $2 WHERE id = $1`,
    [id, JSON.stringify(cardSummary || {})]
  );
}

// ---- Inventory snapshot ---------------------------------------------------

// Snapshot entries are keyed "MODELKEY|SERIAL" (normalized model or SKU +
// serial) because ePASS accessory pseudo-serials like "00001" repeat across
// models — serial alone would cross-match unrelated products.
//  - `types`: { key: "ALL"|"OPEN"|"DISPLAY"|... } from the Serial Type column
//  - `written`: { key: "S00063335" } from the Written To column — units
//    already written to a sales order must never sell on the site.
// Older exports without those columns still refresh availability.

// Every serial→ticket pairing the snapshots have EVER seen, kept forever.
// The inventory export only shows units still in stock — once a unit is
// delivered/invoiced its row disappears, which is exactly when an installer
// is standing in front of it filing a damage report. This history is what
// the install-damage lookup reads, so "what was on this order" survives the
// unit leaving inventory.
const SERIAL_HISTORY_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS shop_serial_written_history (
  invoice_base TEXT NOT NULL,
  model TEXT NOT NULL DEFAULT '',
  serial TEXT NOT NULL,
  brand TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  prod TEXT NOT NULL DEFAULT '',
  last_seen TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (invoice_base, model, serial)
);
`;

async function recordSerialWrittenHistory(pool, cleanUnits) {
  const rows = [];
  const seen = new Set();
  for (const u of cleanUnits) {
    const base = String(u.writtenTo || "").trim().toUpperCase().replace(/-\d+$/, "");
    if (!base) continue;
    const model = String(u.model || u.sku || "").trim();
    const key = `${base}|${model}|${u.serial}`;
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({ base, model, serial: u.serial, brand: u.brand || "", description: u.description || "", prod: u.prod || "" });
  }
  if (!rows.length) return 0;
  await pool.query(SERIAL_HISTORY_SCHEMA_SQL);
  await pool.query(
    `INSERT INTO shop_serial_written_history (invoice_base, model, serial, brand, description, prod, last_seen)
     SELECT x.base, x.model, x.serial, x.brand, x.description, x.prod, NOW()
       FROM jsonb_to_recordset($1::jsonb) AS x(base TEXT, model TEXT, serial TEXT, brand TEXT, description TEXT, prod TEXT)
     ON CONFLICT (invoice_base, model, serial) DO UPDATE SET
       brand = EXCLUDED.brand,
       description = EXCLUDED.description,
       prod = EXCLUDED.prod,
       last_seen = NOW()`,
    [JSON.stringify(rows)]
  );
  return rows.length;
}

// Model → brand map, accumulated from every inventory snapshot (the serial
// export carries Brand + Description per model; the commission report the
// Brand Sales report is built on does not). Once a model has EVER passed
// through inventory, the report can attribute it.
const MODEL_BRAND_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS model_brand_map (
  model TEXT PRIMARY KEY,
  brand TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  prod TEXT NOT NULL DEFAULT '',
  last_seen TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- Where a row came from: 'snapshot' (accumulated from the inventory feed)
-- or 'netsuite' (the item-catalog import — authoritative; snapshot rows
-- never overwrite it).
ALTER TABLE model_brand_map ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'snapshot';
-- NetSuite merchandising hierarchy (Merch Category / Class / Subclass on the
-- item export, e.g. "15 Kitchen Appliances" / "120 Dishwasher" /
-- "1330 Built-in Dishwasher") - the Express Assortment catalog filters on it.
ALTER TABLE model_brand_map ADD COLUMN IF NOT EXISTS merch_category TEXT NOT NULL DEFAULT '';
ALTER TABLE model_brand_map ADD COLUMN IF NOT EXISTS merch_class TEXT NOT NULL DEFAULT '';
ALTER TABLE model_brand_map ADD COLUMN IF NOT EXISTS merch_subclass TEXT NOT NULL DEFAULT '';
-- NetSuite's primary supplier / preferred vendor for the item (Andrew 10/7):
-- the supplier shown beside a brand on the Quote Follow-Up brand filter.
ALTER TABLE model_brand_map ADD COLUMN IF NOT EXISTS vendor TEXT NOT NULL DEFAULT '';
-- NetSuite's discontinued / inactive flag when the item export carries one:
-- '' (export had no such column), 'yes', 'no'. A 'yes' lifts MAP on the shop.
ALTER TABLE model_brand_map ADD COLUMN IF NOT EXISTS discontinued TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS model_brand_catalog_meta (
  id INTEGER PRIMARY KEY,
  filename TEXT NOT NULL DEFAULT '',
  uploaded_by TEXT NOT NULL DEFAULT '',
  uploaded_at TIMESTAMPTZ,
  row_count INTEGER NOT NULL DEFAULT 0
);
`;

async function recordModelBrands(pool, cleanUnits) {
  const byModel = new Map();
  for (const u of cleanUnits) {
    const model = String(u.model || u.sku || "").trim().toUpperCase();
    const brand = String(u.brand || "").trim();
    if (!model || !brand) continue;
    if (!byModel.has(model)) byModel.set(model, { model, brand, description: u.description || "", prod: u.prod || "" });
  }
  if (!byModel.size) return 0;
  await pool.query(MODEL_BRAND_SCHEMA_SQL);
  await pool.query(
    `INSERT INTO model_brand_map (model, brand, description, prod, last_seen, source)
     SELECT x.model, x.brand, x.description, x.prod, NOW(), 'snapshot'
       FROM jsonb_to_recordset($1::jsonb) AS x(model TEXT, brand TEXT, description TEXT, prod TEXT)
     ON CONFLICT (model) DO UPDATE SET
       brand = EXCLUDED.brand,
       description = EXCLUDED.description,
       prod = EXCLUDED.prod,
       last_seen = NOW()
     WHERE model_brand_map.source <> 'netsuite'`,
    [JSON.stringify([...byModel.values()])]
  );
  return byModel.size;
}

// NetSuite item-catalog import (epass-uploads.html): the authoritative
// model→brand source. Rows: [{ model, brand, description, prod? }].
// Overwrites snapshot-derived rows; a blank prod keeps whatever's stored.
export async function importModelBrandCatalog({ rows, filename = "", byEmail = "" }) {
  const byModel = new Map();
  for (const r of Array.isArray(rows) ? rows : []) {
    const model = String(r?.model || "").trim().toUpperCase().slice(0, 80);
    const brand = String(r?.brand || "").trim().slice(0, 60);
    if (!model || !brand || byModel.has(model)) continue;
    byModel.set(model, {
      model, brand,
      description: String(r?.description || "").trim().slice(0, 160),
      prod: String(r?.prod || "").trim().slice(0, 30),
      merch_category: String(r?.merchCategory || "").trim().slice(0, 80),
      merch_class: String(r?.merchClass || "").trim().slice(0, 80),
      merch_subclass: String(r?.merchSubclass || "").trim().slice(0, 80),
      vendor: String(r?.vendor || "").trim().slice(0, 80),
      discontinued: r?.discontinued === "yes" ? "yes" : r?.discontinued === "no" ? "no" : ""
    });
  }
  if (!byModel.size) return { imported: 0, added: 0, updated: 0 };
  const pool = await getReadyPool();
  await pool.query(MODEL_BRAND_SCHEMA_SQL);
  const batch = [...byModel.values()];
  let added = 0;
  for (let i = 0; i < batch.length; i += 2000) {
    const result = await pool.query(
      `INSERT INTO model_brand_map (model, brand, description, prod, merch_category, merch_class, merch_subclass, vendor, discontinued, last_seen, source)
       SELECT x.model, x.brand, x.description, x.prod, x.merch_category, x.merch_class, x.merch_subclass, x.vendor, x.discontinued, NOW(), 'netsuite'
         FROM jsonb_to_recordset($1::jsonb) AS x(model TEXT, brand TEXT, description TEXT, prod TEXT, merch_category TEXT, merch_class TEXT, merch_subclass TEXT, vendor TEXT, discontinued TEXT)
       ON CONFLICT (model) DO UPDATE SET
         brand = EXCLUDED.brand,
         vendor = CASE WHEN EXCLUDED.vendor <> '' THEN EXCLUDED.vendor ELSE model_brand_map.vendor END,
         discontinued = CASE WHEN EXCLUDED.discontinued <> '' THEN EXCLUDED.discontinued ELSE model_brand_map.discontinued END,
         description = CASE WHEN EXCLUDED.description <> '' THEN EXCLUDED.description ELSE model_brand_map.description END,
         prod = CASE WHEN EXCLUDED.prod <> '' THEN EXCLUDED.prod ELSE model_brand_map.prod END,
         merch_category = CASE WHEN EXCLUDED.merch_category <> '' THEN EXCLUDED.merch_category ELSE model_brand_map.merch_category END,
         merch_class = CASE WHEN EXCLUDED.merch_class <> '' THEN EXCLUDED.merch_class ELSE model_brand_map.merch_class END,
         merch_subclass = CASE WHEN EXCLUDED.merch_subclass <> '' THEN EXCLUDED.merch_subclass ELSE model_brand_map.merch_subclass END,
         last_seen = NOW(),
         source = 'netsuite'
       RETURNING (xmax = 0) AS inserted`,
      [JSON.stringify(batch.slice(i, i + 2000))]
    );
    added += result.rows.filter((r) => r.inserted).length;
  }
  await pool.query(
    `INSERT INTO model_brand_catalog_meta (id, filename, uploaded_by, uploaded_at, row_count)
     VALUES (1, $1, $2, NOW(), $3)
     ON CONFLICT (id) DO UPDATE SET filename = $1, uploaded_by = $2, uploaded_at = NOW(), row_count = $3`,
    [String(filename).slice(0, 200), String(byEmail).toLowerCase(), byModel.size]
  );
  return { imported: byModel.size, added, updated: byModel.size - added };
}

// For the Upload Center status card: how big the map is and where it's from.
export async function getModelBrandStats() {
  const pool = await getReadyPool();
  try {
    const [counts, meta] = await Promise.all([
      pool.query(`SELECT source, COUNT(*)::int AS n FROM model_brand_map GROUP BY source`),
      pool.query(`SELECT * FROM model_brand_catalog_meta WHERE id = 1`)
    ]);
    const bySource = {};
    for (const row of counts.rows) bySource[row.source || "snapshot"] = row.n;
    const m = meta.rows[0];
    return {
      total: counts.rows.reduce((s, r) => s + r.n, 0),
      netsuite: bySource.netsuite || 0,
      snapshot: bySource.snapshot || 0,
      lastImport: m ? { filename: m.filename, uploadedBy: m.uploaded_by, uploadedAt: m.uploaded_at?.toISOString?.() || null, rowCount: m.row_count } : null
    };
  } catch {
    return { total: 0, netsuite: 0, snapshot: 0, lastImport: null };
  }
}

// { MODEL: { brand, description, prod, source, merchCategory, merchClass, merchSubclass } } — the whole accumulated map.
export async function getModelBrandMap() {
  const pool = await getReadyPool();
  try {
    let result;
    try { result = await pool.query(`SELECT model, brand, description, prod, source, merch_category, merch_class, merch_subclass, discontinued, vendor FROM model_brand_map`); }
    catch {
      try { result = await pool.query(`SELECT model, brand, description, prod, source, merch_category, merch_class, merch_subclass FROM model_brand_map`); }
      catch { result = await pool.query(`SELECT model, brand, description, prod, source FROM model_brand_map`); } // columns arrive with the next import
    }
    const map = {};
    for (const row of result.rows) {
      map[row.model] = { brand: row.brand, description: row.description, prod: row.prod, source: row.source || "snapshot", merchCategory: row.merch_category || "", merchClass: row.merch_class || "", merchSubclass: row.merch_subclass || "", discontinued: row.discontinued === "yes", discontinuedKnown: row.discontinued === "yes" || row.discontinued === "no", vendor: row.vendor || "" };
    }
    return map;
  } catch {
    return {}; // the table appears with the first snapshot save
  }
}

// Units ever written to a sales order (base-invoice keyed), newest first.
export async function listWrittenUnitsForInvoice(invoiceBase) {
  const base = String(invoiceBase || "").trim().toUpperCase().replace(/-\d+$/, "");
  if (!base) return [];
  const pool = await getReadyPool();
  try {
    const result = await pool.query(
      `SELECT * FROM shop_serial_written_history WHERE invoice_base = $1 ORDER BY last_seen DESC, serial ASC LIMIT 12`,
      [base]
    );
    return result.rows.map((r) => ({
      model: r.model || "", serial: r.serial || "", brand: r.brand || "",
      description: r.description || "", prod: r.prod || ""
    }));
  } catch {
    return []; // the table appears with the first snapshot save
  }
}

export async function saveShopInventorySnapshot({ serials, types, written, units, sourceFile, uploadedBy }) {
  const pool = await getReadyPool();
  const clean = [...new Set((serials || [])
    .map((s) => String(s || "").trim().toUpperCase())
    .filter((s) => s && s.length <= 120))];
  const cleanTypes = {};
  for (const [rawKey, rawType] of Object.entries(types || {})) {
    const key = String(rawKey || "").trim().toUpperCase();
    const type = String(rawType || "").trim().toUpperCase().slice(0, 20);
    if (key && key.length <= 120 && type) cleanTypes[key] = type;
  }
  const cleanWritten = {};
  for (const [rawKey, rawOrder] of Object.entries(written || {})) {
    const key = String(rawKey || "").trim().toUpperCase();
    const order = String(rawOrder || "").trim().slice(0, 40);
    if (key && key.length <= 120 && order) cleanWritten[key] = order;
  }
  // Per-unit detail rows for the Aging Inventory report (serial, model,
  // received date, written-to ticket, cost). Bounded and sanitized.
  const cleanUnits = (Array.isArray(units) ? units : []).slice(0, 30000).map((u) => ({
    serial: String(u?.serial || "").trim().toUpperCase().slice(0, 60),
    model: String(u?.model || "").trim().slice(0, 80),
    sku: String(u?.sku || "").trim().slice(0, 80),
    brand: String(u?.brand || "").trim().slice(0, 60),
    description: String(u?.description || "").trim().slice(0, 160),
    prod: String(u?.prod || "").trim().slice(0, 30),
    serialType: String(u?.serialType || "").trim().toUpperCase().slice(0, 20),
    writtenTo: String(u?.writtenTo || "").trim().slice(0, 40),
    reserved: String(u?.reserved || "").trim().slice(0, 12),
    reservedDate: /^\d{4}-\d{2}-\d{2}/.test(String(u?.reservedDate || "")) ? String(u.reservedDate).slice(0, 10) : "", // ePASS DateReserved — informational, never a hold on its own (10/27)
    epassAvailable: typeof u?.epassAvailable === "boolean" ? u.epassAvailable : null, // ePASS Serial.Available bit (null when the feed has no column)
    orderedFor: String(u?.orderedFor || "").trim().slice(0, 40), // ordered for an invoice that is no longer open (released)
    received: /^\d{4}-\d{2}-\d{2}/.test(String(u?.received || "")) ? String(u.received).slice(0, 10) : "",
    cost: Number.isFinite(Number(u?.cost)) ? Math.round(Number(u.cost) * 100) / 100 : 0,
    list: Number.isFinite(Number(u?.list)) ? Math.round(Number(u.list) * 100) / 100 : 0,
    listCode: String(u?.listCode || "").trim().slice(0, 30),
    map: Number.isFinite(Number(u?.map)) ? Math.round(Number(u.map) * 100) / 100 : 0,
    mapCode: String(u?.mapCode || "").trim().slice(0, 30),
    l1: Number.isFinite(Number(u?.l1)) ? Math.round(Number(u.l1) * 100) / 100 : 0,
    // Clearance Hit List inputs (10/13: these were being dropped here, so the
    // list never saw ePASS's unique sell price): per-serial prices, where the
    // unit sits, and the Model master's discontinued flags.
    uniquePrice: Number.isFinite(Number(u?.uniquePrice)) ? Math.round(Number(u.uniquePrice) * 100) / 100 : 0,
    tagPrice: Number.isFinite(Number(u?.tagPrice)) ? Math.round(Number(u.tagPrice) * 100) / 100 : 0,
    location: String(u?.location || "").trim().slice(0, 20),
    bin: String(u?.bin || "").trim().slice(0, 30),
    discontinued: Boolean(u?.discontinued)
  })).filter((u) => u.serial);

  await pool.query(
    `INSERT INTO shop_inventory_snapshot (id, serials, serial_types, serial_written, serial_units, source_file, uploaded_by, uploaded_at)
     VALUES (1, $1, $2, $3, $4, $5, $6, NOW())
     ON CONFLICT (id) DO UPDATE SET
       serials = EXCLUDED.serials,
       serial_types = EXCLUDED.serial_types,
       serial_written = EXCLUDED.serial_written,
       serial_units = EXCLUDED.serial_units,
       source_file = EXCLUDED.source_file,
       uploaded_by = EXCLUDED.uploaded_by,
       uploaded_at = NOW()`,
    [JSON.stringify(clean), JSON.stringify(cleanTypes), JSON.stringify(cleanWritten), JSON.stringify(cleanUnits), String(sourceFile || "").slice(0, 200), String(uploadedBy || "").toLowerCase()]
  );
  // Best-effort: the permanent serial→ticket history rides along with every
  // snapshot save; a hiccup here never blocks the availability refresh.
  let historyCount = 0;
  try {
    historyCount = await recordSerialWrittenHistory(pool, cleanUnits);
  } catch (err) {
    console.error("Serial written-history record failed:", err.message);
  }
  let brandCount = 0;
  try {
    brandCount = await recordModelBrands(pool, cleanUnits);
  } catch (err) {
    console.error("Model-brand map record failed:", err.message);
  }
  return { count: clean.length, typedCount: Object.keys(cleanTypes).length, writtenCount: Object.keys(cleanWritten).length, unitDetailCount: cleanUnits.length, historyCount, brandCount };
}

export async function getShopInventorySnapshot() {
  const pool = await getReadyPool();
  const result = await pool.query(`SELECT * FROM shop_inventory_snapshot WHERE id = 1`);
  if (!result.rows[0]) return null;
  const row = result.rows[0];
  return {
    serials: row.serials || [],
    serialTypes: row.serial_types || {},
    serialWritten: row.serial_written || {},
    serialUnits: row.serial_units || [],
    sourceFile: row.source_file,
    uploadedBy: row.uploaded_by,
    uploadedAt: row.uploaded_at?.toISOString?.() || null
  };
}

// ---------------------------------------------------------------------------
// MAP / UMRP floor prices — singleton like the inventory snapshot. Refreshed
// overnight from the published price spreadsheet (SHOP_MAP_PRICE_URL) and
// fully replaced on each fetch. Keys are normalized model keys
// (uppercase, alphanumerics only); values are the floor price in dollars.
// A clearance unit only shows a public (no-profile) price when its brand +
// category is whitelisted in data/shop-map-policy.json AND its price is at
// or above this floor — no floor entry means it stays behind the gate.
// ---------------------------------------------------------------------------

export async function saveShopMapPrices({ prices, regular, sourceUrl, sourceNote }) {
  const pool = await getReadyPool();
  const tidy = (table) => {
    const out = {};
    for (const [model, value] of Object.entries(table || {})) {
      const key = String(model || "").toUpperCase().replace(/[^0-9A-Z]/g, "");
      const price = Number(value);
      if (key && key.length <= 60 && Number.isFinite(price) && price > 0) out[key] = Math.round(price * 100) / 100;
    }
    return out;
  };
  const clean = tidy(prices);
  // `regular` (11/18): the price without promotions, kept only where it is
  // above the floor saved beside it. Replaced whole with every fetch, like
  // the floors; a feed that carries none clears it.
  const cleanRegular = tidy(regular);
  for (const key of Object.keys(cleanRegular)) if (!(cleanRegular[key] > (clean[key] || Infinity) + 0.005)) delete cleanRegular[key];
  await pool.query(
    `INSERT INTO shop_map_prices (id, prices, regular, source_url, source_note, fetched_at)
     VALUES (1, $1, $2, $3, $4, NOW())
     ON CONFLICT (id) DO UPDATE SET
       prices = EXCLUDED.prices,
       regular = EXCLUDED.regular,
       source_url = EXCLUDED.source_url,
       source_note = EXCLUDED.source_note,
       fetched_at = NOW()`,
    [JSON.stringify(clean), JSON.stringify(cleanRegular), String(sourceUrl || "").slice(0, 500), String(sourceNote || "").slice(0, 500)]
  );
  return { count: Object.keys(clean).length, regularCount: Object.keys(cleanRegular).length };
}

// ---- Express install program settings (managed on the Online Shop Orders
// page — no env vars, no deploys). Until first saved, the defaults apply:
// 11 AM cutoff, washers + dryers + freestanding refrigerators.
export const SHOP_EXPRESS_DEFAULTS = {
  cutoffHour: 11,
  days: [1, 2, 3, 4, 5, 6],
  products: ["Lau|WASHF", "Lau|WASHT", "Lau|DRELE", "Lau|DRGAS", "Ref|REFRE", "Ref|RESXS", "Ref|RETOP"]
};
const cleanDays = (days) => [...new Set((Array.isArray(days) ? days : []).map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort();

const HANDOFF_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export async function createShopHandoff({ items, zip = "", source = "website", ref = "", ip = "", extra = {} }) {
  const pool = await getReadyPool();
  const token = crypto.randomBytes(18).toString("base64url");
  const expiresAt = new Date(Date.now() + HANDOFF_TTL_MS);
  await pool.query(
    `INSERT INTO shop_handoffs (token, items, zip, source, ref, ip, expires_at, extra) VALUES ($1, $2::jsonb, $3, $4, $5, $6, $7, $8::jsonb)`,
    [token, JSON.stringify(items || []), String(zip || "").slice(0, 10), String(source || "website").slice(0, 40), String(ref || "").slice(0, 120), String(ip || "").slice(0, 64), expiresAt, JSON.stringify(extra && typeof extra === "object" ? extra : {})]
  );
  // Housekeeping: tokens older than 90 days are of no use to anyone.
  pool.query(`DELETE FROM shop_handoffs WHERE created_at < NOW() - INTERVAL '90 days'`).catch(() => {});
  return { token, expiresAt: expiresAt.toISOString() };
}
export async function getShopHandoff(token, { markOpened = false } = {}) {
  const t = String(token || "").trim();
  if (!t || t.length > 80) return null;
  const pool = await getReadyPool();
  const { rows } = await pool.query(
    markOpened
      ? `UPDATE shop_handoffs SET opened_at = COALESCE(opened_at, NOW()), open_count = open_count + 1 WHERE token = $1 AND expires_at > NOW() RETURNING *`
      : `SELECT * FROM shop_handoffs WHERE token = $1 AND expires_at > NOW()`,
    [t]
  );
  const r = rows[0];
  if (!r) return null;
  return { token: r.token, items: Array.isArray(r.items) ? r.items : [], zip: r.zip || "", source: r.source || "", ref: r.ref || "", createdAt: r.created_at?.toISOString?.() || null, expiresAt: r.expires_at?.toISOString?.() || null, orderNumber: r.order_number || "", extra: r.extra && typeof r.extra === "object" ? r.extra : {} };
}
// The checkout's cart as it now stands, written back to the handoff the client came in on (Andrew 12/22: "the
// updated services and connectors would be visible (handed back to the main site as the latest cart)"). The
// website reads it when the client goes back (GET /api/shop/handoff/:token/cart). A line keeps what the website
// first sent about its model (brand, description and so on); the quantity, the add-ons and whether it is there at
// all are the checkout's. `extra.back` says when, and the delivery choice at that moment. Never after the cart
// has become an order, and never on a link that has expired. Says whether anything was written.
export async function saveShopHandoffCart(token, { items, fulfillment = null } = {}) {
  const t = String(token || "").trim();
  if (!t || t.length > 80 || !Array.isArray(items)) return false;
  const pool = await getReadyPool();
  const row = (await pool.query(`SELECT items FROM shop_handoffs WHERE token = $1 AND expires_at > NOW() AND order_number = ''`, [t])).rows[0];
  if (!row) return false;
  const keyOf = (l) => `${String(l?.model || "").trim().toUpperCase()}|${l?.outlet ? "outlet" : ""}`;
  const known = new Map((Array.isArray(row.items) ? row.items : []).map((l) => [keyOf(l), l]));
  const next = items.slice(0, 20).filter((l) => l && String(l.model || "").trim()).map((l) => {
    const { addons: _a, qty: _q, outlet: _o, ...about } = known.get(keyOf(l)) || {};
    const addons = (Array.isArray(l.addons) ? l.addons : []).filter((a) => a && a.id).map((a) => ({ id: String(a.id).slice(0, 160), qty: Math.max(1, Math.min(99, Number(a.qty) || 1)) }));
    return { ...about, model: String(l.model).trim().slice(0, 80), qty: Math.max(1, Math.min(10, Number(l.qty) || 1)), ...(addons.length ? { addons } : {}), ...(l.outlet ? { outlet: true } : {}) };
  });
  const day = String(fulfillment?.date || "").trim().slice(0, 12);
  const back = { at: new Date().toISOString(), ...(fulfillment ? { method: fulfillment.method === "pickup" ? "pickup" : "delivery", date: /^\d{4}-\d{2}-\d{2}$/.test(day) || day === "later" ? day : "" } : {}) };
  const r = await pool.query(`UPDATE shop_handoffs SET items = $2::jsonb, extra = COALESCE(extra, '{}'::jsonb) || jsonb_build_object('back', $3::jsonb) WHERE token = $1 AND expires_at > NOW() AND order_number = ''`,
    [t, JSON.stringify(next), JSON.stringify(back)]);
  return r.rowCount > 0;
}
// Once the pass on a handoff has been used (or found spent), it and the client's changes come off the row.
export async function clearShopHandoffSignIn(token) {
  const pool = await getReadyPool();
  await pool.query(`UPDATE shop_handoffs SET extra = extra - 'passHash' - 'client' WHERE token = $1`, [String(token || "")]);
}

// ---- the one-time pass for a client who signed in on wilsonappliance.com (12/21) ----
const PARTNER_PASS_TTL_MS = 30 * 60 * 1000;
export const hashPartnerPass = (pass) => { const p = String(pass || "").trim(); return p && p.length <= 100 ? crypto.createHash("sha256").update(p).digest("hex") : ""; };
export async function createPartnerPass(shopperId) {
  const pool = await getReadyPool();
  const pass = crypto.randomBytes(24).toString("base64url");
  const expiresAt = new Date(Date.now() + PARTNER_PASS_TTL_MS);
  await pool.query(`INSERT INTO shop_partner_passes (pass_hash, shopper_id, expires_at) VALUES ($1, $2, $3)`, [hashPartnerPass(pass), shopperId, expiresAt]);
  pool.query(`DELETE FROM shop_partner_passes WHERE expires_at < NOW() - INTERVAL '1 day'`).catch(() => {});
  return { pass, expiresAt: expiresAt.toISOString() };
}
// Is this pass (by its scrambled form) still good? Used when a handoff is made, to decide whether to keep it.
export async function partnerPassUsable(passHash) {
  if (!passHash) return false;
  const pool = await getReadyPool();
  return (await pool.query(`SELECT 1 FROM shop_partner_passes WHERE pass_hash = $1 AND used_at IS NULL AND expires_at > NOW()`, [passHash])).rows.length > 0;
}
// Uses the pass up and gives back whose it was, or "" when it is unknown, spent or too old. One statement, so two
// requests at the same moment cannot both win.
export async function redeemPartnerPass(passHash) {
  if (!passHash) return "";
  const pool = await getReadyPool();
  const { rows } = await pool.query(`UPDATE shop_partner_passes SET used_at = NOW() WHERE pass_hash = $1 AND used_at IS NULL AND expires_at > NOW() RETURNING shopper_id`, [passHash]);
  return rows[0]?.shopper_id || "";
}
export async function markShopHandoffConverted(token, { orderId, orderNumber }) {
  const pool = await getReadyPool();
  await pool.query(`UPDATE shop_handoffs SET order_id = $2, order_number = $3, converted_at = NOW() WHERE token = $1`, [String(token || ""), orderId || null, String(orderNumber || "")]);
}

export async function saveShopHomeStats(stats) {
  const pool = await getReadyPool();
  await pool.query(
    `INSERT INTO shop_home_stats (id, stats, computed_at) VALUES (1, $1::jsonb, NOW())
     ON CONFLICT (id) DO UPDATE SET stats = EXCLUDED.stats, computed_at = NOW()`,
    [JSON.stringify(stats || {})]
  );
}
export async function getShopHomeStats() {
  const pool = await getReadyPool();
  const { rows } = await pool.query(`SELECT stats, computed_at FROM shop_home_stats WHERE id = 1`);
  if (!rows[0]) return null;
  return { ...(rows[0].stats || {}), computedAt: rows[0].computed_at?.toISOString?.() || null };
}

export async function getShopExpressSettings() {
  const pool = await getReadyPool();
  const result = await pool.query(`SELECT * FROM shop_express_settings WHERE id = 1`);
  const row = result.rows[0];
  if (!row) return { ...SHOP_EXPRESS_DEFAULTS, saved: false, updatedBy: "", updatedAt: null };
  return {
    cutoffHour: Number.isFinite(Number(row.cutoff_hour)) ? Number(row.cutoff_hour) : SHOP_EXPRESS_DEFAULTS.cutoffHour,
    days: Array.isArray(row.days) ? cleanDays(row.days) : [...SHOP_EXPRESS_DEFAULTS.days],
    products: Array.isArray(row.products) ? row.products.map(String) : [],
    saved: true,
    updatedBy: row.updated_by || "",
    updatedAt: row.updated_at?.toISOString?.() || null
  };
}

export async function saveShopExpressSettings({ cutoffHour, products, days, byEmail = "" }) {
  const pool = await getReadyPool();
  const hour = Math.min(23, Math.max(1, Math.round(Number(cutoffHour) || SHOP_EXPRESS_DEFAULTS.cutoffHour)));
  const dayList = days === undefined ? null : cleanDays(days);
  const clean = [...new Set((Array.isArray(products) ? products : [])
    .map((p) => String(p || "").trim().slice(0, 40))
    .filter((p) => /^[\w &-]+\|[\w &-]+$/.test(p)))].slice(0, 100);
  await pool.query(
    `INSERT INTO shop_express_settings (id, cutoff_hour, products, days, updated_by, updated_at)
     VALUES (1, $1, $2::jsonb, COALESCE($4::jsonb, '[1,2,3,4,5,6]'::jsonb), $3, NOW())
     ON CONFLICT (id) DO UPDATE SET
       cutoff_hour = EXCLUDED.cutoff_hour,
       products = EXCLUDED.products,
       days = COALESCE($4::jsonb, shop_express_settings.days),
       updated_by = EXCLUDED.updated_by,
       updated_at = NOW()`,
    [hour, JSON.stringify(clean), String(byEmail || "").trim().toLowerCase().slice(0, 200), dayList == null ? null : JSON.stringify(dayList)]
  );
  return getShopExpressSettings();
}

// Full replace of the thumbnail table from one feed parse (array inserts,
// 2,000 keys per statement, one transaction — an empty parse changes nothing).
export async function saveShopModelImages(images) {
  const pool = await getReadyPool();
  const keys = [], urls = [];
  for (const [model, url] of Object.entries(images || {})) {
    const key = String(model || "").toUpperCase().replace(/[^0-9A-Z]/g, "");
    const u = String(url || "").trim();
    if (key && key.length <= 60 && /^https?:\/\//i.test(u)) { keys.push(key); urls.push(u.slice(0, 500)); }
  }
  if (!keys.length) return { count: 0, skipped: "no thumbnails in this parse" };
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`DELETE FROM shop_model_images`);
    for (let i = 0; i < keys.length; i += 2000) {
      await client.query(
        `INSERT INTO shop_model_images (model, url, updated_at)
         SELECT k, u, NOW() FROM unnest($1::text[], $2::text[]) AS t(k, u)
         ON CONFLICT (model) DO UPDATE SET url = EXCLUDED.url, updated_at = NOW()`,
        [keys.slice(i, i + 2000), urls.slice(i, i + 2000)]
      );
    }
    await client.query(`INSERT INTO shop_model_images_meta (id, count, fetched_at) VALUES (1, $1, NOW()) ON CONFLICT (id) DO UPDATE SET count = EXCLUDED.count, fetched_at = NOW()`, [keys.length]);
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
  return { count: keys.length };
}

// Thumbnails for a list of normalized model keys → { KEY: url }.
export async function getShopModelImages(models) {
  const keys = [...new Set((models || []).map((m) => String(m || "").toUpperCase().replace(/[^0-9A-Z]/g, "")).filter(Boolean))];
  if (!keys.length) return {};
  const pool = await getReadyPool();
  const r = await pool.query(`SELECT model, url FROM shop_model_images WHERE model = ANY($1::text[])`, [keys]);
  return Object.fromEntries(r.rows.map((x) => [x.model, x.url]));
}

// ---- Unit photos (open-box / outlet serials) ----
const unitKey = (model) => String(model || "").toUpperCase().replace(/[^0-9A-Z]/g, "");
const unitSerial = (serial) => String(serial || "").trim().toUpperCase().slice(0, 60);
export async function saveShopUnitPhoto({ model, serial, contentType, bytes, byEmail = "" }) {
  const pool = await getReadyPool();
  const key = unitKey(model), sn = unitSerial(serial);
  if (!key || !sn) throw new Error("A model and serial are required.");
  if (!bytes || !bytes.length) throw new Error("No image received.");
  if (bytes.length > 8 * 1024 * 1024) throw new Error("Image is larger than 8 MB.");
  const ct = /^image\/(jpeg|png|webp)$/.test(String(contentType || "")) ? String(contentType) : "image/jpeg";
  await pool.query(
    `INSERT INTO shop_unit_photos (model, serial, content_type, bytes, taken_by, taken_at) VALUES ($1,$2,$3,$4,$5,NOW())
     ON CONFLICT (model, serial) DO UPDATE SET content_type = EXCLUDED.content_type, bytes = EXCLUDED.bytes, taken_by = EXCLUDED.taken_by, taken_at = NOW()`,
    [key, sn, ct, bytes, String(byEmail || "").slice(0, 120)]);
  return { model: key, serial: sn, contentType: ct, bytes: bytes.length };
}
export async function getShopUnitPhoto(model, serial) {
  const pool = await getReadyPool();
  const r = await pool.query(`SELECT content_type, bytes, taken_at FROM shop_unit_photos WHERE model = $1 AND serial = $2`, [unitKey(model), unitSerial(serial)]);
  return r.rows[0] ? { contentType: r.rows[0].content_type, bytes: r.rows[0].bytes, takenAt: r.rows[0].taken_at } : null;
}
export async function deleteShopUnitPhoto(model, serial) {
  const pool = await getReadyPool();
  const r = await pool.query(`DELETE FROM shop_unit_photos WHERE model = $1 AND serial = $2`, [unitKey(model), unitSerial(serial)]);
  return r.rowCount > 0;
}
// { "MODELKEY|SERIAL": { takenAt, takenBy } } — no bytes, for the catalog build.
export async function listShopUnitPhotos() {
  const pool = await getReadyPool();
  const r = await pool.query(`SELECT model, serial, taken_by, taken_at FROM shop_unit_photos`).catch(() => ({ rows: [] }));
  return Object.fromEntries(r.rows.map((x) => [`${x.model}|${x.serial}`, { takenAt: x.taken_at?.toISOString?.() || "", takenBy: x.taken_by || "" }]));
}

// ---- Model photos (hand-picked pictures for every card of a model) ----
export const MODEL_PHOTO_KINDS = ["actual", "supplier"];
export const MODEL_PHOTO_MAX = 12; // per model
const photoKind = (kind) => (String(kind || "").toLowerCase() === "actual" ? "actual" : "supplier");
const photoId = (id) => { const n = Number(id); if (!Number.isInteger(n) || n <= 0) throw new Error("Unknown picture."); return n; };
// Adds one picture after the model's existing ones.
export async function addShopModelPhoto({ model, kind, contentType, bytes, byEmail = "" }) {
  const pool = await getReadyPool();
  const key = unitKey(model);
  if (!key) throw new Error("A model is required.");
  if (!bytes || !bytes.length) throw new Error("No image received.");
  if (bytes.length > 8 * 1024 * 1024) throw new Error("Image is larger than 8 MB.");
  const ct = /^image\/(jpeg|png|webp)$/.test(String(contentType || "")) ? String(contentType) : "image/jpeg";
  const k = photoKind(kind);
  const have = await pool.query(`SELECT COUNT(*)::int AS n, COALESCE(MAX(position), 0) AS top FROM shop_model_photos WHERE model = $1`, [key]);
  if (have.rows[0].n >= MODEL_PHOTO_MAX) throw new Error(`A model can carry up to ${MODEL_PHOTO_MAX} pictures — remove one first.`);
  const r = await pool.query(
    `INSERT INTO shop_model_photos (model, kind, content_type, bytes, position, set_by) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
    [key, k, ct, bytes, have.rows[0].top + 1, String(byEmail || "").slice(0, 120)]);
  return { id: Number(r.rows[0].id), model: key, kind: k, contentType: ct, bytes: bytes.length };
}
// Relabel a saved picture (actual <-> supplier) without a new upload.
export async function setShopModelPhotoKind(id, kind, byEmail = "") {
  const pool = await getReadyPool();
  const k = photoKind(kind);
  const r = await pool.query(`UPDATE shop_model_photos SET kind = $2, set_by = $3 WHERE id = $1 RETURNING model`, [photoId(id), k, String(byEmail || "").slice(0, 120)]);
  if (!r.rowCount) throw new Error("That picture is no longer there.");
  return { id: Number(id), model: r.rows[0].model, kind: k };
}
// Move a picture to the front: it becomes the card picture.
export async function makeShopModelPhotoFirst(id) {
  const pool = await getReadyPool();
  const r = await pool.query(
    `UPDATE shop_model_photos p SET position = (SELECT COALESCE(MIN(position), 0) - 1 FROM shop_model_photos q WHERE q.model = p.model) WHERE p.id = $1 RETURNING model`, [photoId(id)]);
  if (!r.rowCount) throw new Error("That picture is no longer there.");
  return { id: Number(id), model: r.rows[0].model };
}
export async function getShopModelPhoto(id) {
  const pool = await getReadyPool();
  const n = Number(id); if (!Number.isInteger(n) || n <= 0) return null;
  const r = await pool.query(`SELECT kind, content_type, bytes, set_at FROM shop_model_photos WHERE id = $1`, [n]);
  return r.rows[0] ? { kind: r.rows[0].kind, contentType: r.rows[0].content_type, bytes: r.rows[0].bytes, setAt: r.rows[0].set_at } : null;
}
export async function deleteShopModelPhoto(id) {
  const pool = await getReadyPool();
  const r = await pool.query(`DELETE FROM shop_model_photos WHERE id = $1 RETURNING model`, [photoId(id)]);
  return r.rowCount ? { id: Number(id), model: r.rows[0].model } : null;
}
// { MODELKEY: [ { id, kind, setAt, setBy }, … ] } in display order (first =
// the card picture) — no bytes, for the catalog build.
export async function listShopModelPhotos() {
  const pool = await getReadyPool();
  const r = await pool.query(`SELECT id, model, kind, set_by, set_at FROM shop_model_photos ORDER BY model, position, id`).catch(() => ({ rows: [] }));
  const out = {};
  for (const x of r.rows) (out[x.model] ||= []).push({ id: Number(x.id), kind: photoKind(x.kind), setAt: x.set_at?.toISOString?.() || "", setBy: x.set_by || "" });
  return out;
}

// NetSuite's Primary Finish per model (netsuite_items, filled by the item
// catalog upload) → { MODELKEY: "Panel Ready" | "Stainless Steel" | … }. Used
// to pick the panel / no-panel install for built-ins (11/10). Empty when the
// table isn't there yet.
export async function getNetsuiteFinishMap() {
  const pool = await getReadyPool();
  try {
    const r = await pool.query(`SELECT model_key, finish FROM netsuite_items WHERE finish <> ''`);
    return Object.fromEntries(r.rows.map((x) => [x.model_key, x.finish]));
  } catch { return {}; }
}

// Nominal dimensions per model (netsuite_items, from the item export's
// Nominal Width / Height / Depth / Capacity / ADA columns — Items761, 11/12)
// → { MODELKEY: { width, height, depth, capacity, ada } }, only the fields a
// model has. Empty until an export that carries them has been uploaded (and
// before the columns exist).
export async function getNetsuiteSpecsMap() {
  const pool = await getReadyPool();
  try {
    const r = await pool.query(`SELECT model_key, nominal_width, nominal_height, nominal_depth, nominal_capacity, ada FROM netsuite_items WHERE nominal_width <> '' OR nominal_height <> '' OR nominal_depth <> '' OR nominal_capacity <> '' OR ada <> ''`);
    const out = {};
    for (const x of r.rows) {
      const s = {};
      if (x.nominal_width) s.width = x.nominal_width;
      if (x.nominal_height) s.height = x.nominal_height;
      if (x.nominal_depth) s.depth = x.nominal_depth;
      if (x.nominal_capacity) s.capacity = x.nominal_capacity;
      if (x.ada) s.ada = x.ada;
      out[x.model_key] = s;
    }
    return out;
  } catch { return {}; }
}

// NetSuite items whose Display Name is not their item number — the same rule
// Inventory Lookup uses (Andrew 10/28): Miele items are the material number
// (10116800) with the model the floor and the website know (HBFP 27-1) as
// the display name. → [{ key, item, name, nameKey }]; empty until the item
// catalog has been uploaded.
export async function getNetsuiteDisplayNames() {
  const pool = await getReadyPool();
  const norm = (v) => String(v || "").toUpperCase().replace(/[^0-9A-Z]/g, "");
  try {
    const r = await pool.query(`SELECT model_key, model_number, display_name FROM netsuite_items WHERE display_name IS NOT NULL AND display_name <> ''`);
    const out = [];
    for (const row of r.rows) {
      const item = String(row.model_number || "").trim(), name = String(row.display_name || "").trim();
      const key = norm(row.model_key || item), nameKey = norm(name);
      if (!key || !nameKey || nameKey === key || nameKey === norm(item)) continue;
      out.push({ key, item: item || String(row.model_key || ""), name, nameKey });
    }
    return out;
  } catch { return []; }
}

export async function getShopModelImagesMeta() {
  const pool = await getReadyPool();
  const r = await pool.query(`SELECT count, fetched_at FROM shop_model_images_meta WHERE id = 1`);
  return r.rows[0] ? { count: r.rows[0].count, fetchedAt: r.rows[0].fetched_at?.toISOString?.() || null } : { count: 0, fetchedAt: null };
}

export async function getShopMapPrices() {
  const pool = await getReadyPool();
  const result = await pool.query(`SELECT * FROM shop_map_prices WHERE id = 1`);
  if (!result.rows[0]) return null;
  const row = result.rows[0];
  return {
    prices: row.prices || {},
    regular: row.regular || {},
    sourceUrl: row.source_url,
    sourceNote: row.source_note,
    fetchedAt: row.fetched_at?.toISOString?.() || null,
    count: Object.keys(row.prices || {}).length
  };
}

// MAP / UMRP floors for a handful of models (the website's stock lookup,
// Andrew 11/12) without pulling the whole ~108k-entry table into memory on
// every call: Postgres looks the keys up inside the stored JSON. Keys are
// normalized the same way they were saved. Returns { floors: { KEY: price },
// fetchedAt }.
export async function getShopMapFloorsFor(models) {
  const keys = [...new Set((Array.isArray(models) ? models : []).map((m) => String(m || "").toUpperCase().replace(/[^0-9A-Z]/g, "")).filter(Boolean))].slice(0, 200);
  if (!keys.length) return { floors: {}, fetchedAt: null };
  const pool = await getReadyPool();
  // The table is one big stored JSON value. Looking keys up on it directly
  // makes Postgres unpack the whole value once PER KEY (50 models ≈ 80 ms);
  // unpacking it once into a materialized row first makes it ≈ 4 ms.
  const result = await pool.query(
    `WITH j AS MATERIALIZED (SELECT prices || '{}'::jsonb AS prices, fetched_at FROM shop_map_prices WHERE id = 1)
     SELECT k AS key, j.prices ->> k AS price, j.fetched_at
       FROM j, unnest($1::text[]) AS k`,
    [keys]
  );
  const floors = {};
  for (const row of result.rows) { const n = Number(row.price); if (row.price != null && Number.isFinite(n) && n > 0) floors[row.key] = Math.round(n * 100) / 100; }
  return { floors, fetchedAt: result.rows[0]?.fetched_at?.toISOString?.() || null };
}

// ---------------------------------------------------------------------------
// Express Assortment — per-MODEL settings for the in-stock listings that come
// from the ePASS feed snapshot (Andrew 9/24: "post everything in stock").
//   price        — sell price override; null = the model's ePASS list price
//   show_single  — list the model even when only ONE unit is in stock (off by
//                  default: one washer is not one built-in refrigerator)
//   hidden       — keep the model off the store regardless of stock
// Keyed on the normalized model (uppercase alphanumerics).
// ---------------------------------------------------------------------------
const MODEL_SETTINGS_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS shop_model_settings (
  model TEXT PRIMARY KEY,
  price NUMERIC(12,2),
  show_single BOOLEAN NOT NULL DEFAULT FALSE,
  hidden BOOLEAN NOT NULL DEFAULT FALSE,
  note TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- Eye-catcher chip on the storefront card (Andrew 10/3: "One of a Kind",
-- "92% Off"), and a switch to drop the automatic In Stock / Low Stock chip.
ALTER TABLE shop_model_settings ADD COLUMN IF NOT EXISTS badge TEXT NOT NULL DEFAULT '';
ALTER TABLE shop_model_settings ADD COLUMN IF NOT EXISTS badge_style TEXT NOT NULL DEFAULT 'red';
ALTER TABLE shop_model_settings ADD COLUMN IF NOT EXISTS hide_stock_badge BOOLEAN NOT NULL DEFAULT FALSE;
-- Andrew 10/12: a discontinued model is no longer subject to MAP, so its
-- price may show on the card right away. Set by hand here; the catalog also
-- treats ePASS's Obsolete / BeingDiscontinued and NetSuite's discontinued
-- flag as exempt.
ALTER TABLE shop_model_settings ADD COLUMN IF NOT EXISTS map_exempt BOOLEAN NOT NULL DEFAULT FALSE;
`;
export const SHOP_BADGE_STYLES = ["red", "amber", "green", "blue", "purple", "black"];
let modelSettingsEnsured = null;
async function modelSettingsPool() {
  const pool = await getReadyPool();
  if (!modelSettingsEnsured) modelSettingsEnsured = pool.query(MODEL_SETTINGS_SCHEMA_SQL).catch((e) => { modelSettingsEnsured = null; throw e; });
  await modelSettingsEnsured;
  return pool;
}
const normModelKey = (v) => String(v || "").toUpperCase().replace(/[^0-9A-Z]/g, "");

// { MODELKEY: { price, showSingle, hidden, note, updatedBy, updatedAt } }
export async function listShopModelSettings() {
  const pool = await modelSettingsPool();
  const result = await pool.query(`SELECT * FROM shop_model_settings`);
  const map = {};
  for (const r of result.rows) {
    map[r.model] = { price: r.price == null ? null : Number(r.price), showSingle: !!r.show_single, hidden: !!r.hidden, note: r.note || "", badge: r.badge || "", badgeStyle: r.badge_style || "red", hideStockBadge: !!r.hide_stock_badge, mapExempt: !!r.map_exempt, updatedBy: r.updated_by || "", updatedAt: r.updated_at?.toISOString?.() || null };
  }
  return map;
}

export async function saveShopModelSetting({ model, price = null, showSingle = false, hidden = false, note = "", badge = "", badgeStyle = "red", hideStockBadge = false, mapExempt = false, byEmail = "" }) {
  const key = normModelKey(model);
  if (!key) throw new Error("A model is required.");
  const pool = await modelSettingsPool();
  const p = price == null || price === "" ? null : Math.round(Number(price) * 100) / 100;
  if (p != null && (!Number.isFinite(p) || p < 0 || p > 1000000)) throw new Error("Enter a valid price.");
  const chip = String(badge || "").trim().replace(/\s+/g, " ").slice(0, 24);
  const style = SHOP_BADGE_STYLES.includes(String(badgeStyle || "").toLowerCase()) ? String(badgeStyle).toLowerCase() : "red";
  // Nothing set → drop the row so the model follows the defaults again.
  if (p == null && !showSingle && !hidden && !String(note || "").trim() && !chip && !hideStockBadge && !mapExempt) {
    await pool.query(`DELETE FROM shop_model_settings WHERE model = $1`, [key]);
    return null;
  }
  const result = await pool.query(
    `INSERT INTO shop_model_settings (model, price, show_single, hidden, note, badge, badge_style, hide_stock_badge, map_exempt, updated_by, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())
     ON CONFLICT (model) DO UPDATE SET price = EXCLUDED.price, show_single = EXCLUDED.show_single, hidden = EXCLUDED.hidden, note = EXCLUDED.note,
       badge = EXCLUDED.badge, badge_style = EXCLUDED.badge_style, hide_stock_badge = EXCLUDED.hide_stock_badge, map_exempt = EXCLUDED.map_exempt, updated_by = EXCLUDED.updated_by, updated_at = NOW()
     RETURNING *`,
    [key, p, !!showSingle, !!hidden, String(note || "").slice(0, 200), chip, style, !!hideStockBadge, !!mapExempt, String(byEmail || "").slice(0, 120)]
  );
  const r = result.rows[0];
  return { model: r.model, price: r.price == null ? null : Number(r.price), showSingle: !!r.show_single, hidden: !!r.hidden, note: r.note || "", badge: r.badge || "", badgeStyle: r.badge_style || "red", hideStockBadge: !!r.hide_stock_badge, mapExempt: !!r.map_exempt };
}

// ---------------------------------------------------------------------------
// Delivery ZIPs the online shop serves (Andrew 9/24) — was the
// SHOP_ALLOWED_ZIPS env var; now edited on Shop Orders. Seeded ONCE from that
// list (so emptying the table later isn't undone by a restart).
// ---------------------------------------------------------------------------
const ZIP_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS shop_allowed_zips (
  zip TEXT PRIMARY KEY,
  label TEXT NOT NULL DEFAULT '',
  added_by TEXT NOT NULL DEFAULT '',
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS shop_allowed_zips_meta (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  seeded_at TIMESTAMPTZ
);
`;
let zipSchemaDone = null;
async function zipPool() {
  const pool = await getReadyPool();
  if (!zipSchemaDone) zipSchemaDone = pool.query(ZIP_SCHEMA_SQL).catch((e) => { zipSchemaDone = null; throw e; });
  await zipSchemaDone;
  return pool;
}
const cleanZip = (z) => { const m = String(z || "").trim().match(/^(\d{5})/); return m ? m[1] : ""; };

export async function seedShopAllowedZips(zips = []) {
  const pool = await zipPool();
  const meta = (await pool.query(`SELECT seeded_at FROM shop_allowed_zips_meta WHERE id = 1`)).rows[0];
  if (meta?.seeded_at) return false;
  for (const z of zips.map(cleanZip).filter(Boolean)) {
    await pool.query(`INSERT INTO shop_allowed_zips (zip, added_by) VALUES ($1, 'initial list (SHOP_ALLOWED_ZIPS)') ON CONFLICT (zip) DO NOTHING`, [z]);
  }
  await pool.query(`INSERT INTO shop_allowed_zips_meta (id, seeded_at) VALUES (1, NOW()) ON CONFLICT (id) DO UPDATE SET seeded_at = NOW()`);
  return true;
}
export async function listShopAllowedZips() {
  const pool = await zipPool();
  const rows = (await pool.query(`SELECT zip, label, added_by, added_at FROM shop_allowed_zips ORDER BY zip`)).rows;
  return rows.map((r) => ({ zip: r.zip, label: r.label || "", addedBy: r.added_by || "", addedAt: r.added_at?.toISOString?.() || null }));
}
// "78620, 78737 78746" or an array → the ZIPs actually added.
export async function addShopAllowedZips({ zips, label = "", by = "" }) {
  const list = (Array.isArray(zips) ? zips : String(zips || "").split(/[\s,;]+/)).map((z) => String(z || "").trim()).filter(Boolean);
  const bad = list.filter((z) => !/^\d{5}$/.test(z));
  if (bad.length) throw new Error(`Not 5-digit ZIPs: ${bad.slice(0, 5).join(", ")}`);
  if (!list.length) throw new Error("Enter at least one 5-digit ZIP.");
  const pool = await zipPool();
  const added = [];
  for (const z of [...new Set(list)]) {
    const r = await pool.query(`INSERT INTO shop_allowed_zips (zip, label, added_by) VALUES ($1, $2, $3) ON CONFLICT (zip) DO NOTHING RETURNING zip`,
      [z, String(label || "").trim().slice(0, 60), String(by || "").slice(0, 120)]);
    if (r.rows[0]) added.push(z); // already on the list → left exactly as it was
  }
  return added;
}
// Brands never sold online (the makers don't allow e-commerce). Seeded once
// from the code default; edited on Shop Orders. Entries are ePASS brand
// codes or brand names; matching happens in server.js (shopBrandBlocker).
//
// 12/9 (Andrew): the list became a grid by brand with steps, because Gaggenau
// and the Sub-Zero Group lines are approved for clearly labeled open-box sales
// online. Each row now says how much of the brand the website shows:
//   none      Show nothing                        (what every row meant before)
//   open_box  Show only open box
//   map       Any price in cart, MAP on landing   (how a brand with no row is treated)
//   any       Any price on landing
// and whether the brand is left out of promo codes (no_promo). The table keeps
// its name; a row is no longer always a block. docs/shop/brand-grid.md.
export const SHOP_BRAND_STEPS = ["none", "open_box", "map", "any"];
export const SHOP_BRAND_STEP_DEFAULT = "map";
const BLOCKED_BRAND_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS shop_blocked_brands (
  key TEXT PRIMARY KEY,
  entry TEXT NOT NULL DEFAULT '',
  label TEXT NOT NULL DEFAULT '',
  added_by TEXT NOT NULL DEFAULT '',
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS shop_blocked_brands_meta (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  seeded_at TIMESTAMPTZ
);
ALTER TABLE shop_blocked_brands ADD COLUMN IF NOT EXISTS step TEXT NOT NULL DEFAULT 'none';
ALTER TABLE shop_blocked_brands ADD COLUMN IF NOT EXISTS no_promo BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE shop_blocked_brands ADD COLUMN IF NOT EXISTS updated_by TEXT NOT NULL DEFAULT '';
ALTER TABLE shop_blocked_brands ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ;
ALTER TABLE shop_blocked_brands_meta ADD COLUMN IF NOT EXISTS steps_at TIMESTAMPTZ;
`;
let brandSchemaDone = null;
async function blockedBrandPool() {
  const pool = await getReadyPool();
  if (!brandSchemaDone) brandSchemaDone = pool.query(BLOCKED_BRAND_SCHEMA_SQL).catch((e) => { brandSchemaDone = null; throw e; });
  await brandSchemaDone;
  return pool;
}
export const brandEntryKey = (v) => String(v || "").toUpperCase().replace(/[^0-9A-Z]/g, "");
export async function seedShopBlockedBrands(entries = [], label = "") {
  const pool = await blockedBrandPool();
  const meta = (await pool.query(`SELECT seeded_at FROM shop_blocked_brands_meta WHERE id = 1`)).rows[0];
  if (meta?.seeded_at) return false;
  for (const e of entries) {
    const k = brandEntryKey(e); if (!k) continue;
    await pool.query(`INSERT INTO shop_blocked_brands (key, entry, label, added_by) VALUES ($1, $2, $3, 'initial list') ON CONFLICT (key) DO NOTHING`, [k, String(e).trim().slice(0, 40), String(label || "").slice(0, 60)]);
  }
  await pool.query(`INSERT INTO shop_blocked_brands_meta (id, seeded_at) VALUES (1, NOW()) ON CONFLICT (id) DO UPDATE SET seeded_at = NOW()`);
  return true;
}
export async function listShopBlockedBrands() {
  const pool = await blockedBrandPool();
  const rows = (await pool.query(`SELECT key, entry, label, added_by, added_at, step, no_promo, updated_by, updated_at FROM shop_blocked_brands ORDER BY entry`)).rows;
  return rows.map((r) => ({ key: r.key, entry: r.entry, label: r.label || "", addedBy: r.added_by || "", addedAt: r.added_at?.toISOString?.() || null,
    // a step this code does not know is read as the strictest one: a row never shows more than it was set to
    step: SHOP_BRAND_STEPS.includes(r.step) ? r.step : "none", noPromo: r.no_promo === true, updatedBy: r.updated_by || "", updatedAt: r.updated_at?.toISOString?.() || null }));
}
// The one-time carry-over (12/9): the rows that were on the list when the steps arrived all meant "show nothing".
// Andrew chose to start Sub-Zero, Wolf, Cove and Gaggenau on "show only open box"; `keys` are those rows. Every
// other row stays on "show nothing". Runs once for a database, however many servers start together.
export async function startShopBrandSteps(keys = [], step = "open_box") {
  if (!SHOP_BRAND_STEPS.includes(step)) throw new Error("Unknown step.");
  const pool = await blockedBrandPool();
  const first = await pool.query(`UPDATE shop_blocked_brands_meta SET steps_at = NOW() WHERE id = 1 AND steps_at IS NULL RETURNING id`);
  if (!first.rowCount) return [];
  const list = [...new Set((Array.isArray(keys) ? keys : []).map(brandEntryKey).filter(Boolean))];
  if (!list.length) return [];
  const r = await pool.query(`UPDATE shop_blocked_brands SET step = $2, updated_by = 'carried over 12/9', updated_at = NOW() WHERE key = ANY($1) AND step = 'none' RETURNING entry`, [list, step]);
  return r.rows.map((x) => x.entry);
}
// Set a brand's step and promo switch. `entry` is the name the row is kept under; `alsoKeys` are rows already on
// file for the same brand under another name or its ePASS code, which are set the same so they cannot disagree.
export async function setShopBrandRule({ entry, alsoKeys = [], step, noPromo, by = "" }) {
  const name = String(entry || "").trim().slice(0, 40), k = brandEntryKey(name);
  if (k.length < 2) throw new Error("Enter a brand name or ePASS brand code.");
  if (!SHOP_BRAND_STEPS.includes(step)) throw new Error("Pick one of the steps.");
  const who = String(by || "").slice(0, 120), off = noPromo === true;
  const pool = await blockedBrandPool();
  await pool.query(
    `INSERT INTO shop_blocked_brands (key, entry, label, added_by, step, no_promo, updated_by, updated_at) VALUES ($1, $2, '', $3, $4, $5, $3, NOW())
     ON CONFLICT (key) DO UPDATE SET step = EXCLUDED.step, no_promo = EXCLUDED.no_promo, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
    [k, name, who, step, off]);
  const others = [...new Set((Array.isArray(alsoKeys) ? alsoKeys : []).map(brandEntryKey).filter((x) => x && x !== k))];
  if (others.length) await pool.query(`UPDATE shop_blocked_brands SET step = $2, no_promo = $3, updated_by = $4, updated_at = NOW() WHERE key = ANY($1)`, [others, step, off, who]);
  return true;
}
// "SZ, Sub-Zero, WOLF" or an array -> the entries actually added.
export async function addShopBlockedBrands({ entries, label = "", by = "" }) {
  const list = (Array.isArray(entries) ? entries : String(entries || "").split(/[,;\n]+/)).map((e) => String(e || "").trim()).filter(Boolean);
  if (!list.length) throw new Error("Enter a brand name or ePASS brand code.");
  const bad = list.filter((e) => brandEntryKey(e).length < 2);
  if (bad.length) throw new Error(`Too short to match a brand: ${bad.slice(0, 5).join(", ")}`);
  const pool = await blockedBrandPool();
  const added = [];
  for (const e of list) {
    const r = await pool.query(`INSERT INTO shop_blocked_brands (key, entry, label, added_by) VALUES ($1, $2, $3, $4) ON CONFLICT (key) DO NOTHING RETURNING entry`,
      [brandEntryKey(e), e.slice(0, 40), String(label || "").trim().slice(0, 60), String(by || "").slice(0, 120)]);
    if (r.rows[0]) added.push(e);
  }
  return added;
}
export async function setShopBlockedBrandLabel({ entry, label = "" }) {
  const k = brandEntryKey(entry);
  if (!k) throw new Error("Nothing to update.");
  const pool = await blockedBrandPool();
  const r = await pool.query(`UPDATE shop_blocked_brands SET label = $2 WHERE key = $1 RETURNING entry`, [k, String(label || "").trim().slice(0, 60)]);
  if (!r.rows[0]) throw new Error("That brand isn't on the list.");
  return true;
}
export async function removeShopBlockedBrand(entry) {
  const k = brandEntryKey(entry);
  if (!k) throw new Error("Nothing to remove.");
  const pool = await blockedBrandPool();
  return (await pool.query(`DELETE FROM shop_blocked_brands WHERE key = $1`, [k])).rowCount > 0;
}

// ---------------------------------------------------------------------------
// Brands whose ePASS L1 price counts as MAP (Andrew 11/18, Sharp). The shop
// advertises a price only when it knows the model's advertised-price floor;
// ePASS carries only L1 for some brands, so every card of theirs read "Price
// in cart". For a brand on this list, a model with no RETAIL / brand MAP level
// in ePASS takes its L1 as the floor. Set on the Express Assortment Catalog.
// One row per brand, keyed like the blocked list (letters and digits, upper).
// ---------------------------------------------------------------------------
const L1_MAP_BRAND_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS shop_l1_map_brands (
  key TEXT PRIMARY KEY,
  brand TEXT NOT NULL DEFAULT '',
  added_by TEXT NOT NULL DEFAULT '',
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;
let l1MapBrandSchemaDone = null;
async function l1MapBrandPool() {
  const pool = await getReadyPool();
  if (!l1MapBrandSchemaDone) l1MapBrandSchemaDone = pool.query(L1_MAP_BRAND_SCHEMA_SQL).catch((e) => { l1MapBrandSchemaDone = null; throw e; });
  await l1MapBrandSchemaDone;
  return pool;
}
export async function listShopL1MapBrands() {
  const pool = await l1MapBrandPool();
  const rows = (await pool.query(`SELECT key, brand, added_by, added_at FROM shop_l1_map_brands ORDER BY brand`)).rows;
  return rows.map((r) => ({ key: r.key, brand: r.brand, addedBy: r.added_by || "", addedAt: r.added_at?.toISOString?.() || null }));
}
// -> true when the brand was added, false when it was already on the list.
export async function addShopL1MapBrand({ brand, by = "" }) {
  const name = String(brand || "").trim().replace(/\s+/g, " ").slice(0, 40);
  if (brandEntryKey(name).length < 2) throw new Error("Pick a brand.");
  const pool = await l1MapBrandPool();
  const r = await pool.query(`INSERT INTO shop_l1_map_brands (key, brand, added_by) VALUES ($1, $2, $3) ON CONFLICT (key) DO NOTHING RETURNING key`,
    [brandEntryKey(name), name, String(by || "").slice(0, 120)]);
  return r.rowCount > 0;
}
export async function removeShopL1MapBrand(brand) {
  const k = brandEntryKey(brand);
  if (!k) throw new Error("Nothing to remove.");
  const pool = await l1MapBrandPool();
  return (await pool.query(`DELETE FROM shop_l1_map_brands WHERE key = $1`, [k])).rowCount > 0;
}

export async function setShopAllowedZipLabel({ zip, label = "", by = "" }) {
  const z = cleanZip(zip);
  if (!z) throw new Error("Not a 5-digit ZIP.");
  const pool = await zipPool();
  const r = await pool.query(`UPDATE shop_allowed_zips SET label = $2 WHERE zip = $1 RETURNING zip`, [z, String(label || "").trim().slice(0, 60)]);
  if (!r.rows[0]) throw new Error(`${z} isn't on the list.`);
  return true;
}
export async function removeShopAllowedZip(zip) {
  const z = cleanZip(zip);
  if (!z) throw new Error("Not a 5-digit ZIP.");
  const pool = await zipPool();
  return (await pool.query(`DELETE FROM shop_allowed_zips WHERE zip = $1`, [z])).rowCount > 0;
}
