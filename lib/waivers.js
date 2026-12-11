// ---------------------------------------------------------------------------
// Waivers (Andrew 12/11): "we sometimes send clients and builders waivers from
// the leadership team to proceed with work that has risk. I'd like it in Install
// dept header and it should have a template builder. The tokenized form should
// be public and it should have them check an acknowledgement box which then
// exposes a required full name, signature box, and date with today's date
// prepopulated".
//
// His choices (12/11): anyone granted Waivers sends them, only executives write
// templates; the link is copied, or emailed by a staff click; the date is today
// and cannot be changed; the sender is emailed when it is signed; and signed
// waivers can be looked up and emailed to the client from the same page.
//
//   waiver_templates  a title and text, with blanks such as {name} filled in
//                     when a waiver is made from it
//   waivers           one per person asked to sign. The words are frozen when
//                     it is made, so a later template change never alters what
//                     someone was sent or signed.
//
// Nothing here sends anything on its own: server.js sends the emails, each
// after a staff click, except the note to the sender when a waiver is signed.
// See docs/dispatch/waivers.md.
// ---------------------------------------------------------------------------

import crypto from "node:crypto";
import zlib from "node:zlib";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { getPostgresPool } from "./data-postgres.js";

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS waiver_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS waivers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token TEXT NOT NULL UNIQUE,
  template_id UUID,
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  recipient_name TEXT NOT NULL DEFAULT '',
  recipient_email TEXT NOT NULL DEFAULT '',
  recipient_kind TEXT NOT NULL DEFAULT 'client',
  job_ref TEXT NOT NULL DEFAULT '',
  job_address TEXT NOT NULL DEFAULT '',
  created_by_email TEXT NOT NULL DEFAULT '',
  created_by_name TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'sent',
  signed_name TEXT NOT NULL DEFAULT '',
  signed_date DATE,
  signature TEXT NOT NULL DEFAULT '',
  signed_at TIMESTAMPTZ,
  signer_ip TEXT NOT NULL DEFAULT '',
  signer_user_agent TEXT NOT NULL DEFAULT '',
  voided_at TIMESTAMPTZ,
  voided_by TEXT NOT NULL DEFAULT '',
  sender_notified_at TIMESTAMPTZ,
  last_emailed_at TIMESTAMPTZ,
  last_emailed_to TEXT NOT NULL DEFAULT '',
  last_emailed_kind TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_waivers_created ON waivers (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_waivers_status ON waivers (status);
`;

let ensurePromise = null;
async function getReadyPool() {
  const pool = await getPostgresPool();
  if (!pool) throw new Error("DATABASE_URL is not configured.");
  if (!ensurePromise) ensurePromise = pool.query(SCHEMA_SQL).catch((err) => { ensurePromise = null; throw err; });
  await ensurePromise;
  return pool;
}

// ---- small helpers ---------------------------------------------------------

export const WAIVER_TZ = "America/Chicago";
export const MERGE_FIELDS = [
  { key: "name", label: "Name" },
  { key: "job", label: "Job / order" },
  { key: "address", label: "Job address" },
  { key: "details", label: "Details" },
  { key: "date", label: "Today's date" }
];

const clip = (v, n) => String(v == null ? "" : v).replace(/\r\n?/g, "\n").trim().slice(0, n);
const oneLine = (v, n) => clip(v, n).replace(/\s+/g, " ");

export class WaiverError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

export function cleanEmail(v) {
  const e = oneLine(v, 200).toLowerCase();
  return /^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$/.test(e) ? e : "";
}

/* "December 11, 2026" and the ISO day, in Austin's time. */
export function todayInAustin(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: WAIVER_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (t) => parts.find((p) => p.type === t)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}
export function longDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  if (!m) return "";
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12));
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" }).format(d);
}
export function stampText(ts) {
  const d = ts instanceof Date ? ts : new Date(ts);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", { timeZone: WAIVER_TZ, month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }).format(d) + " Central";
}

/* Fill {name}, {job}, {address}, {details}, {date}. An unknown {word} is left
   as typed so a template author sees it in the preview. */
export function fillTemplate(text, values, now = new Date()) {
  const v = { ...values, date: longDate(todayInAustin(now)) };
  return String(text || "").replace(/\{(name|job|address|details|date)\}/gi, (m, k) => {
    const val = String(v[k.toLowerCase()] || "").trim();
    return val || m;
  });
}

const kindOf = (v) => (String(v || "").toLowerCase() === "builder" ? "builder" : "client");

function mapTemplate(r) {
  return { id: r.id, title: r.title, body: r.body, active: r.active, updatedBy: r.updated_by, updatedAt: r.updated_at?.toISOString?.() || null };
}
function mapWaiver(r, { withSignature = false } = {}) {
  return {
    id: r.id,
    token: r.token,
    templateId: r.template_id,
    title: r.title,
    body: r.body,
    recipientName: r.recipient_name,
    recipientEmail: r.recipient_email,
    recipientKind: r.recipient_kind,
    jobRef: r.job_ref,
    jobAddress: r.job_address,
    createdByEmail: r.created_by_email,
    createdByName: r.created_by_name,
    createdAt: r.created_at?.toISOString?.() || null,
    status: r.status,
    signedName: r.signed_name,
    signedDate: r.signed_date ? (r.signed_date instanceof Date ? r.signed_date.toISOString().slice(0, 10) : String(r.signed_date).slice(0, 10)) : "",
    signedAt: r.signed_at?.toISOString?.() || null,
    signature: withSignature ? r.signature : undefined,
    signerIp: withSignature ? r.signer_ip : undefined,
    voidedAt: r.voided_at?.toISOString?.() || null,
    voidedBy: r.voided_by,
    lastEmailedAt: r.last_emailed_at?.toISOString?.() || null,
    lastEmailedTo: r.last_emailed_to,
    lastEmailedKind: r.last_emailed_kind
  };
}

// ---- templates -------------------------------------------------------------

export async function listTemplates({ includeRetired = false } = {}) {
  const pool = await getReadyPool();
  const { rows } = await pool.query(
    `SELECT * FROM waiver_templates ${includeRetired ? "" : "WHERE active"} ORDER BY active DESC, lower(title)`
  );
  return rows.map(mapTemplate);
}

export async function saveTemplate({ id, title, body, active, by }) {
  const t = oneLine(title, 140);
  const b = clip(body, 20000);
  if (!t) throw new WaiverError("Give the template a title.");
  if (b.length < 20) throw new WaiverError("Write the waiver text.");
  const pool = await getReadyPool();
  if (id) {
    const { rows } = await pool.query(
      `UPDATE waiver_templates SET title = $2, body = $3, active = COALESCE($4, active), updated_by = $5, updated_at = NOW()
       WHERE id = $1 RETURNING *`,
      [id, t, b, typeof active === "boolean" ? active : null, by || ""]
    );
    if (!rows[0]) throw new WaiverError("That template was not found.", 404);
    return mapTemplate(rows[0]);
  }
  const { rows } = await pool.query(
    `INSERT INTO waiver_templates (title, body, created_by, updated_by) VALUES ($1, $2, $3, $3) RETURNING *`,
    [t, b, by || ""]
  );
  return mapTemplate(rows[0]);
}

export async function setTemplateActive(id, active, by) {
  const pool = await getReadyPool();
  const { rows } = await pool.query(
    `UPDATE waiver_templates SET active = $2, updated_by = $3, updated_at = NOW() WHERE id = $1 RETURNING *`,
    [id, !!active, by || ""]
  );
  if (!rows[0]) throw new WaiverError("That template was not found.", 404);
  return mapTemplate(rows[0]);
}

// ---- waivers ---------------------------------------------------------------

export async function createWaiver({ templateId, recipientName, recipientEmail, recipientKind, jobRef, jobAddress, details, byEmail, byName, now = new Date() }) {
  const pool = await getReadyPool();
  const { rows: trows } = await pool.query(`SELECT * FROM waiver_templates WHERE id = $1 AND active`, [templateId || null]);
  const tpl = trows[0];
  if (!tpl) throw new WaiverError("Pick a waiver.");
  const name = oneLine(recipientName, 140);
  if (!name) throw new WaiverError("Enter who is signing.");
  const emailIn = oneLine(recipientEmail, 200);
  const email = cleanEmail(emailIn);
  if (emailIn && !email) throw new WaiverError("That email address doesn't look right.");
  const values = { name, job: oneLine(jobRef, 80), address: oneLine(jobAddress, 240), details: clip(details, 4000) };
  const title = fillTemplate(tpl.title, values, now);
  const body = fillTemplate(tpl.body, values, now);
  const token = crypto.randomBytes(24).toString("base64url");
  const { rows } = await pool.query(
    `INSERT INTO waivers (token, template_id, title, body, recipient_name, recipient_email, recipient_kind, job_ref, job_address, created_by_email, created_by_name)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
    [token, tpl.id, title, body, name, email, kindOf(recipientKind), values.job, values.address, byEmail || "", byName || ""]
  );
  return mapWaiver(rows[0]);
}

export async function listWaivers({ search = "", status = "", limit = 100 } = {}) {
  const pool = await getReadyPool();
  const where = [], args = [];
  const st = String(status || "");
  if (["sent", "signed", "voided"].includes(st)) { args.push(st); where.push(`status = $${args.length}`); }
  const q = oneLine(search, 80).toLowerCase();
  if (q) {
    args.push(`%${q.replace(/[%_\\]/g, (c) => "\\" + c)}%`);
    const p = `$${args.length}`;
    where.push(`(lower(recipient_name) LIKE ${p} OR lower(recipient_email) LIKE ${p} OR lower(job_ref) LIKE ${p} OR lower(job_address) LIKE ${p} OR lower(title) LIKE ${p} OR lower(signed_name) LIKE ${p})`);
  }
  args.push(Math.max(1, Math.min(500, Number(limit) || 100)));
  const { rows } = await pool.query(
    `SELECT * FROM waivers ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY created_at DESC LIMIT $${args.length}`,
    args
  );
  return rows.map((r) => mapWaiver(r));
}

export async function getWaiver(id, { withSignature = false } = {}) {
  if (!/^[0-9a-f-]{36}$/i.test(String(id || ""))) return null;
  const pool = await getReadyPool();
  const { rows } = await pool.query(`SELECT * FROM waivers WHERE id = $1`, [id]);
  return rows[0] ? mapWaiver(rows[0], { withSignature }) : null;
}

export async function getWaiverByToken(token, { withSignature = false } = {}) {
  const t = String(token || "");
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(t)) return null;
  const pool = await getReadyPool();
  const { rows } = await pool.query(`SELECT * FROM waivers WHERE token = $1`, [t]);
  return rows[0] ? mapWaiver(rows[0], { withSignature }) : null;
}

/* What the public page may show: the words, who it is for, and, once signed,
   the name and date. Never the sender, the email address or the token. */
export function publicWaiverView(w) {
  if (!w) return null;
  return {
    title: w.title,
    body: w.body,
    recipientName: w.recipientName,
    jobRef: w.jobRef,
    jobAddress: w.jobAddress,
    status: w.status,
    today: todayInAustin(),
    signedName: w.status === "signed" ? w.signedName : "",
    signedDate: w.status === "signed" ? w.signedDate : ""
  };
}

const SIG_MAX = 400 * 1024;
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
/* A signature is a picture the public sends us, and the PDF maker can hang
   on a damaged PNG. So it is opened here in full, the way a viewer would:
   every chunk's checksum, a sensible size, and image data that unpacks to
   exactly the size the header promises. Anything else is refused at signing,
   and left out of a PDF. Returns true or false; never throws. */
export function isSoundPng(bytes) {
  try {
    if (!Buffer.isBuffer(bytes) || bytes.length < 60 || bytes.length > SIG_MAX) return false;
    if (bytes.readUInt32BE(0) !== 0x89504e47 || bytes.readUInt32BE(4) !== 0x0d0a1a0a) return false;
    let p = 8, ihdr = null, sawEnd = false;
    const idat = [];
    while (p + 12 <= bytes.length) {
      const len = bytes.readUInt32BE(p), type = bytes.toString("latin1", p + 4, p + 8);
      if (len > bytes.length - p - 12) return false;
      const body = bytes.subarray(p + 8, p + 8 + len);
      if (crc32(bytes.subarray(p + 4, p + 8 + len)) !== bytes.readUInt32BE(p + 8 + len)) return false;
      if (type === "IHDR") ihdr = body;
      else if (type === "IDAT") idat.push(body);
      else if (type === "IEND") { sawEnd = true; break; }
      p += 12 + len;
    }
    if (!ihdr || ihdr.length !== 13 || !idat.length || !sawEnd) return false;
    const w = ihdr.readUInt32BE(0), h = ihdr.readUInt32BE(4), depth = ihdr[8], color = ihdr[9];
    if (!w || !h || w > 4000 || h > 2000 || depth !== 8 || ihdr[12] !== 0) return false;   // no interlace
    const channels = { 0: 1, 2: 3, 4: 2, 6: 4 }[color];
    if (!channels) return false;
    const expected = h * (w * channels + 1);
    const raw = zlib.inflateSync(Buffer.concat(idat), { maxOutputLength: expected + 1 });
    return raw.length === expected;
  } catch (e) {
    return false;
  }
}
export function checkSignature(dataUrl) {
  const s = String(dataUrl || "");
  if (!s.startsWith("data:image/png;base64,")) throw new WaiverError("Sign in the box.");
  if (s.length > SIG_MAX * 1.4) throw new WaiverError("That signature is too large. Clear it and sign again.");
  if (!isSoundPng(Buffer.from(s.slice(22), "base64"))) throw new WaiverError("Sign in the box.");
  return s;
}

/* One signature per waiver: the UPDATE only matches a waiver still waiting,
   so a second press, a second tab or a voided link changes nothing. */
export async function signWaiver({ token, acknowledged, name, signature, ip, userAgent, now = new Date() }) {
  if (acknowledged !== true) throw new WaiverError("Check the box to acknowledge the waiver.");
  const signedName = oneLine(name, 140);
  if (signedName.length < 3 || !/\s/.test(signedName)) throw new WaiverError("Enter your full name.");
  const sig = checkSignature(signature);
  const w = await getWaiverByToken(token);
  if (!w) throw new WaiverError("This link is not valid.", 404);
  if (w.status === "voided") throw new WaiverError("This waiver has been withdrawn. Call 512-894-0907 with any questions.", 409);
  if (w.status === "signed") throw new WaiverError("This waiver has already been signed.", 409);
  const pool = await getReadyPool();
  const { rows } = await pool.query(
    `UPDATE waivers SET status = 'signed', signed_name = $2, signed_date = $3::date, signature = $4, signed_at = $5,
       signer_ip = $6, signer_user_agent = $7
     WHERE token = $1 AND status = 'sent' RETURNING *`,
    [w.token, signedName, todayInAustin(now), sig, now, oneLine(ip, 80), oneLine(userAgent, 400)]
  );
  if (!rows[0]) throw new WaiverError("This waiver has already been signed.", 409);
  return mapWaiver(rows[0]);
}

export async function voidWaiver(id, by) {
  const pool = await getReadyPool();
  const { rows } = await pool.query(
    `UPDATE waivers SET status = 'voided', voided_at = NOW(), voided_by = $2 WHERE id = $1 AND status = 'sent' RETURNING *`,
    [id, by || ""]
  );
  if (!rows[0]) throw new WaiverError("Only a waiver that is still waiting can be withdrawn.", 409);
  return mapWaiver(rows[0]);
}

/* Claim the "tell the sender" note once, so two servers during a deploy
   never send it twice. A failed send gives the claim back. */
export async function claimSenderNotice(id) {
  const pool = await getReadyPool();
  const { rowCount } = await pool.query(`UPDATE waivers SET sender_notified_at = NOW() WHERE id = $1 AND sender_notified_at IS NULL`, [id]);
  return rowCount === 1;
}
export async function releaseSenderNotice(id) {
  const pool = await getReadyPool();
  await pool.query(`UPDATE waivers SET sender_notified_at = NULL WHERE id = $1`, [id]);
}
export async function markEmailed(id, to, kind) {
  const pool = await getReadyPool();
  await pool.query(`UPDATE waivers SET last_emailed_at = NOW(), last_emailed_to = $2, last_emailed_kind = $3 WHERE id = $1`, [id, to, kind]);
}

// ---- the signed copy (PDF) --------------------------------------------------

/* Standard PDF fonts carry Western European letters only. Anything else (an
   emoji in a name, a curly symbol) becomes "?" rather than stopping the PDF. */
function pdfSafe(text) {
  return String(text || "")
    .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/…/g, "...")
    .replace(/[^\x09\x0A\x0D\x20-\x7E -ÿ]/g, "?");
}

export async function buildWaiverPdf(w) {
  const doc = await PDFDocument.create();
  doc.setTitle(pdfSafe(`${w.title} - signed`));
  doc.setAuthor("Wilson AC & Appliance");
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = 612, H = 792, M = 54, maxW = W - 2 * M;
  let page = doc.addPage([W, H]);
  let y = H - M;
  const ink = rgb(0.12, 0.16, 0.22), muted = rgb(0.42, 0.45, 0.5), green = rgb(0.13, 0.41, 0.17);
  const newPage = () => { page = doc.addPage([W, H]); y = H - M; };
  const need = (h) => { if (y - h < M) newPage(); };
  const wrap = (text, f, size) => {
    const out = [];
    for (const para of pdfSafe(text).split("\n")) {
      if (!para.trim()) { out.push(""); continue; }
      let line = "";
      for (const word of para.split(/\s+/)) {
        const tryLine = line ? line + " " + word : word;
        if (f.widthOfTextAtSize(tryLine, size) <= maxW) { line = tryLine; continue; }
        if (line) out.push(line);
        line = word;
        while (f.widthOfTextAtSize(line, size) > maxW) {      // one very long word
          let cut = line.length - 1;
          while (cut > 1 && f.widthOfTextAtSize(line.slice(0, cut), size) > maxW) cut--;
          out.push(line.slice(0, cut)); line = line.slice(cut);
        }
      }
      out.push(line);
    }
    return out;
  };
  const write = (text, { f = font, size = 11, color = ink, gap = 4 } = {}) => {
    for (const line of wrap(text, f, size)) {
      need(size + gap);
      if (line) page.drawText(line, { x: M, y: y - size, size, font: f, color });
      y -= size + gap;
    }
  };

  write("Wilson AC & Appliance", { f: bold, size: 15, color: green, gap: 2 });
  write("4205 E Hwy 290, Dripping Springs, TX 78620  |  512-894-0907  |  wilsonappliance.com", { size: 9, color: muted, gap: 14 });
  write(w.title, { f: bold, size: 16, gap: 8 });
  const forLine = [w.recipientName && `Prepared for ${w.recipientName}`, w.jobRef && `Job ${w.jobRef}`, w.jobAddress].filter(Boolean).join("  |  ");
  if (forLine) write(forLine, { size: 10, color: muted, gap: 14 });
  write(w.body, { size: 11, gap: 5 });

  y -= 14;
  need(190);
  page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.8, color: rgb(0.8, 0.83, 0.87) });
  y -= 18;
  write("Acknowledged and agreed", { f: bold, size: 12, gap: 10 });
  if (w.status === "signed") {
    const sigBytes = w.signature ? Buffer.from(String(w.signature).slice(22), "base64") : null;
    if (sigBytes && isSoundPng(sigBytes)) {
      try {
        const png = await doc.embedPng(sigBytes);
        const scale = Math.min(260 / png.width, 80 / png.height, 1);
        const sw = png.width * scale, sh = png.height * scale;
        need(sh + 8);
        page.drawImage(png, { x: M, y: y - sh, width: sw, height: sh });
        y -= sh + 6;
      } catch (e) { /* a damaged image never stops the copy */ }
    }
    page.drawLine({ start: { x: M, y }, end: { x: M + 280, y }, thickness: 0.6, color: muted });
    y -= 14;
    write(`Full name: ${w.signedName}`, { size: 11 });
    write(`Date: ${longDate(w.signedDate)}`, { size: 11, gap: 10 });
    write(`Signed electronically on ${stampText(w.signedAt)}.`, { size: 8.5, color: muted, gap: 3 });
  } else {
    write(w.status === "voided" ? "This waiver was withdrawn and not signed." : "Not signed yet.", { size: 11, color: muted });
  }
  return Buffer.from(await doc.save());
}

// ---- email words -------------------------------------------------------------

const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const wrapHtml = (inner) =>
  `<div style="font-family: Arial, sans-serif; color: #111827; line-height: 1.6; max-width: 560px;">${inner}` +
  `<p style="margin: 22px 0 0; color: #6b7280; font-size: 13px;">Wilson AC &amp; Appliance &middot; 512-894-0907 &middot; wilsonappliance.com</p></div>`;
const button = (label, url) =>
  `<p style="margin: 20px 0;"><a href="${esc(url)}" style="background: #21692c; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 8px; font-weight: bold; display: inline-block;">${esc(label)}</a></p>`;
const firstName = (n) => String(n || "").trim().split(/\s+/)[0] || "";

/* To the client or builder, after a staff click: the link to review and sign. */
export function linkEmail(w, url) {
  const hello = firstName(w.recipientName) ? `Hello ${firstName(w.recipientName)},` : "Hello,";
  const subject = `For your signature: ${w.title}`;
  const lines = [
    hello,
    `Before we proceed, please review and sign this waiver${w.jobRef ? ` for job ${w.jobRef}` : ""}. It takes a minute and works on a phone.`,
    "If you have any questions, call us at 512-894-0907 or reply to this email."
  ];
  const text = `${lines[0]}\n\n${lines[1]}\n\nReview and sign: ${url}\n\n${lines[2]}\n\nWilson AC & Appliance`;
  const html = wrapHtml(`<p>${esc(lines[0])}</p><p>${esc(lines[1])}</p>${button("Review and sign", url)}<p>${esc(lines[2])}</p>`);
  return { subject, text, html };
}

/* To the client or builder, after a staff click: their signed copy, attached. */
export function signedCopyEmail(w) {
  const hello = firstName(w.signedName || w.recipientName) ? `Hello ${firstName(w.signedName || w.recipientName)},` : "Hello,";
  const subject = `Your signed copy: ${w.title}`;
  const body = `Attached is your signed copy of "${w.title}", signed ${longDate(w.signedDate)}. Please keep it for your records.`;
  const close = "If you have any questions, call us at 512-894-0907 or reply to this email.";
  return {
    subject,
    text: `${hello}\n\n${body}\n\n${close}\n\nWilson AC & Appliance`,
    html: wrapHtml(`<p>${esc(hello)}</p><p>${esc(body)}</p><p>${esc(close)}</p>`)
  };
}

/* To the staff member who made it, when it is signed. */
export function signedNoticeEmail(w, pageUrl) {
  const subject = `Signed: ${w.title} - ${w.signedName}`;
  const line = `${w.signedName} signed "${w.title}"${w.jobRef ? ` for job ${w.jobRef}` : ""} on ${stampText(w.signedAt)}.`;
  return {
    subject,
    text: `${line}\n\nOpen it in Agility: ${pageUrl}`,
    html: wrapHtml(`<p>${esc(line)}</p>${button("Open in Agility", pageUrl)}`)
  };
}

export function pdfFileName(w) {
  const base = `${w.title} ${w.signedName || w.recipientName}`.replace(/[^A-Za-z0-9 ._-]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "Waiver";
  return `${base} signed.pdf`;
}
