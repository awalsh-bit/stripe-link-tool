// Sales agreements for a supplier's order file, kept for the Ordering Report's Export box.
//
// Andrew 12/30/2026, 3:13 PM, with the Sales Agreement drop-down from GE's CustomerNet: "Can you build a drop down
// for me to choose the sales agreement number?" GE's order import has a column for it (written-models.html, the
// "GE CustomerNet" template).
//
// The list is typed in on the Ordering Report by the people who place orders, and it lives in the database
// (order_sales_agreements). No agreement number is written in this repo, in its docs or in its tests: the tests use
// made-up ones. An agreement is a name and a number. One of them can be the one the drop-down starts on.
// The audit records a name, never a number.
//
//   GET  /api/written-models/sales-agreements           { agreements: [{ id, name, number, usual }] }  A to Z
//   POST /api/written-models/sales-agreements           { name, number, usual }  add; a number already listed is changed
//   POST /api/written-models/sales-agreements/remove    { id }
import { getPostgresPool } from "./data-postgres.js";

const SUPPLIER = "ge";   // one supplier's file has the column today; the table can hold another's
const say = (message) => Object.assign(new Error(message), { plain: true });
const clean = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
// A number as CustomerNet shows it: letters and digits, with a dash allowed. Spaces around it are dropped.
export function agreementNumber(v) {
  const n = String(v == null ? "" : v).replace(/\s+/g, "").toUpperCase();
  return /^[A-Z0-9][A-Z0-9-]{2,19}$/.test(n) ? n : "";
}

let ready = null;
async function db() {
  const pool = await getPostgresPool();
  if (!pool) throw new Error("DATABASE_URL is not configured.");
  if (!ready) ready = pool.query(`CREATE TABLE IF NOT EXISTS order_sales_agreements (id SERIAL PRIMARY KEY, supplier TEXT NOT NULL DEFAULT 'ge', name TEXT NOT NULL, number TEXT NOT NULL,
      usual BOOLEAN NOT NULL DEFAULT FALSE, set_by TEXT NOT NULL DEFAULT '', set_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), UNIQUE (supplier, number))`)
    .catch((err) => { ready = null; throw err; });
  await ready;
  return pool;
}

export async function listSalesAgreements(supplier = SUPPLIER) {
  const pool = await db();
  const rows = (await pool.query(`SELECT id, name, number, usual FROM order_sales_agreements WHERE supplier = $1`, [supplier])).rows;
  return rows.map((r) => ({ id: r.id, name: r.name, number: r.number, usual: r.usual === true })).sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }) || a.number.localeCompare(b.number));
}

// Adds an agreement, or changes the one that already has this number. Ticking "start on this one" unticks the rest.
export async function saveSalesAgreement({ name, number, usual = false, by = "", supplier = SUPPLIER } = {}) {
  const label = clean(name, 80), num = agreementNumber(number), first = usual === true;
  if (!label) throw say("Give the sales agreement a name.");
  if (!num) throw say("A sales agreement number is 3 to 20 letters and digits.");
  const pool = await db(), client = await pool.connect();
  try {
    await client.query("BEGIN");
    if (first) await client.query(`UPDATE order_sales_agreements SET usual = FALSE WHERE supplier = $1 AND usual`, [supplier]);
    const row = (await client.query(`INSERT INTO order_sales_agreements (supplier, name, number, usual, set_by) VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (supplier, number) DO UPDATE SET name = EXCLUDED.name, usual = EXCLUDED.usual, set_by = EXCLUDED.set_by, set_at = NOW()
      RETURNING id, name, number, usual`, [supplier, label, num, first, clean(by, 120)])).rows[0];
    await client.query("COMMIT");
    return { id: row.id, name: row.name, number: row.number, usual: row.usual === true };
  } catch (err) { await client.query("ROLLBACK").catch(() => {}); throw err; }
  finally { client.release(); }
}

export async function removeSalesAgreement(id, supplier = SUPPLIER) {
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) throw say("Pick a sales agreement to remove.");
  const pool = await db();
  const row = (await pool.query(`DELETE FROM order_sales_agreements WHERE id = $1 AND supplier = $2 RETURNING name`, [n, supplier])).rows[0];
  if (!row) throw say("That sales agreement is no longer on the list.");
  return { name: row.name };
}

export function addSalesAgreementRoutes(app, { gate, audit = () => {}, by = () => "" } = {}) {
  const failed = (res, err, words) => { if (err?.plain) return res.status(400).json({ error: err.message }); console.error(words, err?.message || err); return res.status(500).json({ error: words }); };
  const tell = (req, action, detail) => { try { Promise.resolve(audit(req, action, detail)).catch(() => {}); } catch { /* the audit never stops a save */ } };
  app.get("/api/written-models/sales-agreements", gate, async (req, res) => {
    try { res.setHeader("Cache-Control", "no-store"); return res.json({ agreements: await listSalesAgreements() }); }
    catch (err) { return failed(res, err, "Unable to read the sales agreements."); }
  });
  app.post("/api/written-models/sales-agreements", gate, async (req, res) => {
    try {
      const saved = await saveSalesAgreement({ name: req.body?.name, number: req.body?.number, usual: req.body?.usual === true, by: by(req) });
      tell(req, "order_sales_agreement_saved", { name: saved.name, startsOn: saved.usual });
      return res.json({ ok: true, saved, agreements: await listSalesAgreements() });
    } catch (err) { return failed(res, err, "Unable to save the sales agreement."); }
  });
  app.post("/api/written-models/sales-agreements/remove", gate, async (req, res) => {
    try {
      const gone = await removeSalesAgreement(req.body?.id);
      tell(req, "order_sales_agreement_removed", { name: gone.name });
      return res.json({ ok: true, removed: gone, agreements: await listSalesAgreements() });
    } catch (err) { return failed(res, err, "Unable to remove the sales agreement."); }
  });
}
