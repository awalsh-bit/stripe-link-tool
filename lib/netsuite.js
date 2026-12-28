// ---------------------------------------------------------------------------
// The NetSuite link (Andrew 12/26/2026: "We need an Agility to NetSuite link.")
//
// Agility asks NetSuite questions (SuiteQL SELECT), and since 12/27/2026 it can
// change THREE things there and nothing else. Two are for prices (Andrew 12/27:
// "Yes build the step that sends it to NetSuite"): an item's prices, and a
// Purchase Rate Mapping row, the cost that goes with a price. Only Brand
// Pricing Strategy's send calls them (lib/brand-pricing-send.js), from an
// executive's click. The third is an item's Lifecycle Status and Replacement
// Model (Andrew 12/27: "I think we should do that via the Model Replacements
// page in Agility"), called only from that page's Send
// (lib/model-replacements-netsuite.js), from a person's click. All three are
// at the foot of this file. Nothing in this file can delete a NetSuite record
// or change any other field, and suiteql() refuses anything that is not a
// single SELECT. See docs/netsuite/agility-link.md.
//
// Sign-in is OAuth 2.0 client credentials (machine to machine): Agility signs
// a short request with a private key, NetSuite checks it against the
// certificate uploaded there and answers with a pass that lasts an hour.
// (NetSuite stops accepting new token-based integrations in 2027.1.)
//
// Settings, in Render's environment. Never in the repo, the chat or a log:
//   NETSUITE_ACCOUNT_ID        the account, 11349778
//   NETSUITE_CLIENT_ID         the Client ID of the "Agility" integration record
//   NETSUITE_CERTIFICATE_ID    the Certificate ID from OAuth 2.0 Client
//                              Credentials (M2M) Setup
//   NETSUITE_PRIVATE_KEY       the private key, as PEM text (line breaks kept,
//                              lost, written as \n, the BEGIN and END lines
//                              left off, or the whole thing in base64: all
//                              are read)
//   NETSUITE_PRIVATE_KEY_FILE  or a path to the key (a Render secret file)
//   NETSUITE_API_BASE          tests only: a local stand-in, never NetSuite
// ---------------------------------------------------------------------------
import crypto from "crypto";
import fs from "fs";

const TOKEN_PATH = "/services/rest/auth/oauth2/v1/token";
const SUITEQL_PATH = "/services/rest/query/v1/suiteql";
const RECORD_PATH = "/services/rest/record/v1";
const TIMEOUT_MS = 30000;

// What a person is told. `kind` says which of the few things went wrong; `detail` is NetSuite's own short reason.
export class NetSuiteError extends Error {
  constructor(kind, message, { status = 0, detail = "" } = {}) {
    super(message);
    this.name = "NetSuiteError"; this.kind = kind; this.status = status; this.detail = String(detail || "").slice(0, 240);
  }
}

const env = (name) => String(process.env[name] || "").trim();
// NetSuite writes a sandbox as 1234567_SB1 and its address as 1234567-sb1.
const accountHost = () => env("NETSUITE_ACCOUNT_ID").toLowerCase().replace(/_/g, "-");
const realBase = () => `https://${accountHost()}.suitetalk.api.netsuite.com`;
const base = () => (env("NETSUITE_API_BASE") || realBase()).replace(/\/$/, "");

// The setting as it was pasted, with a base64 wrapping undone and written-out \n turned into line breaks.
function unwrapped(raw) {
  let s = String(raw || "").trim();
  if (s && !s.includes("-----")) {
    const decoded = Buffer.from(s.replace(/\s+/g, ""), "base64").toString("utf8");
    if (decoded.includes("-----BEGIN")) s = decoded;
  }
  return s.replace(/\\r/g, "").replace(/\\n/g, "\n");
}
const MARKER = /-----(?:BEGIN|END) [A-Z0-9 ]+-----/g;
// The key as clean PEM, however the setting was pasted. "" when there is none or it cannot be read as PEM.
// A key pasted without its BEGIN line, its END line or both is still the key (Andrew's first paste, 12/26).
export function readPem(raw) {
  const s = unwrapped(raw);
  if (!s) return "";
  const whole = /-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/.exec(s);
  let label, inside;
  if (whole) { label = whole[1]; inside = whole[2]; }
  else {
    label = (/-----BEGIN ([A-Z0-9 ]+)-----/.exec(s) || /-----END ([A-Z0-9 ]+)-----/.exec(s) || [])[1] || "PRIVATE KEY";
    inside = s.replace(MARKER, "");
    if (/[^A-Za-z0-9+/=\s"']/.test(inside) || inside.replace(/[^A-Za-z0-9+/=]/g, "").length < 100) return ""; // a name, a path, a word: not a key
  }
  if (/ENCRYPTED/.test(label) || /Proc-Type|DEK-Info/.test(inside)) return `-----BEGIN ${label}-----\n-----END ${label}-----\n`; // password-protected: said plainly below
  const body = inside.replace(/[^A-Za-z0-9+/=]/g, "");
  if (!body) return "";
  return `-----BEGIN ${label}-----\n${body.match(/.{1,64}/g).join("\n")}\n-----END ${label}-----\n`;
}
// Why a key cannot be read, in words that give nothing of it away.
export function keyProblem(raw) {
  const s = unwrapped(raw);
  const begin = /-----BEGIN ([A-Z0-9 ]+)-----/.exec(s);
  if (begin && /CERTIFICATE/.test(begin[1])) return "It is the certificate, the public half. Use the key file here.";
  if (begin && /PUBLIC KEY/.test(begin[1])) return "It is a public key. Use the private key file here.";
  if (begin && !s.includes(`-----END ${begin[1]}-----`)) return `Only part of it arrived (${s.length} characters): the END line is missing. Paste the whole text of the key file.`;
  if (!begin && (/[^A-Za-z0-9+/=\s"']/.test(s.replace(MARKER, "")) || s.length < 100)) return `It is not the key's text (${s.length} characters). Paste the whole text of the key file, not its name.`;
  return `Its text is damaged or part of it is missing (${s.length} characters). Paste the whole text of the key file again.`;
}
function keyText() {
  if (env("NETSUITE_PRIVATE_KEY")) return process.env.NETSUITE_PRIVATE_KEY;
  const file = env("NETSUITE_PRIVATE_KEY_FILE");
  if (file) { try { return fs.readFileSync(file, "utf8"); } catch { return ""; } }
  return "";
}

// Which settings are in place. Names only: a value is never returned from here.
export function netsuiteSettings() {
  const missing = [];
  if (!env("NETSUITE_ACCOUNT_ID")) missing.push("NETSUITE_ACCOUNT_ID");
  if (!env("NETSUITE_CLIENT_ID")) missing.push("NETSUITE_CLIENT_ID");
  if (!env("NETSUITE_CERTIFICATE_ID")) missing.push("NETSUITE_CERTIFICATE_ID");
  if (!String(keyText() || "").trim()) missing.push(!env("NETSUITE_PRIVATE_KEY") && env("NETSUITE_PRIVATE_KEY_FILE") ? "NETSUITE_PRIVATE_KEY_FILE (no file at that path)" : "NETSUITE_PRIVATE_KEY");
  return { configured: missing.length === 0, missing, account: env("NETSUITE_ACCOUNT_ID"), standIn: Boolean(env("NETSUITE_API_BASE")) };
}
export const netsuiteConfigured = () => netsuiteSettings().configured;

let keyCache = { text: null, signer: null };
function signer() {
  const text = keyText();
  if (keyCache.text === text && keyCache.signer) return keyCache.signer;
  const pem = readPem(text);
  if (!pem) throw new NetSuiteError("sign_in", `The NetSuite private key cannot be read. ${keyProblem(text)}`);
  if (/ENCRYPTED/.test(pem) || pem.split("\n").length <= 3) throw new NetSuiteError("sign_in", "The NetSuite private key is protected by a password. Make the key pair again without one.");
  // With its BEGIN line left off there is no telling which of the three kinds of key file it was: try each.
  const kinds = /-----BEGIN/.test(unwrapped(text)) ? [pem] : [pem, ...["RSA PRIVATE KEY", "EC PRIVATE KEY"].map((l) => pem.replace(/-----(BEGIN|END) [A-Z0-9 ]+-----/g, `-----$1 ${l}-----`))];
  let key = null;
  for (const kind of kinds) { try { key = crypto.createPrivateKey(kind); break; } catch { /* try the next kind */ } }
  if (!key) throw new NetSuiteError("sign_in", `The NetSuite private key cannot be read. ${keyProblem(text)}`);
  const type = key.asymmetricKeyType;
  let made;
  if (type === "rsa" || type === "rsa-pss") {
    made = { alg: "PS256", sign: (data) => crypto.sign("sha256", data, { key, padding: crypto.constants.RSA_PKCS1_PSS_PADDING, saltLength: 32 }) };
  } else if (type === "ec") {
    const pick = { prime256v1: ["ES256", "sha256"], secp384r1: ["ES384", "sha384"], secp521r1: ["ES512", "sha512"] }[key.asymmetricKeyDetails?.namedCurve];
    if (!pick) throw new NetSuiteError("sign_in", "The NetSuite private key is a kind NetSuite does not accept.");
    made = { alg: pick[0], sign: (data) => crypto.sign(pick[1], data, { key, dsaEncoding: "ieee-p1363" }) };
  } else {
    throw new NetSuiteError("sign_in", "The NetSuite private key is a kind NetSuite does not accept.");
  }
  keyCache = { text, signer: made };
  return made;
}

// The signed request NetSuite trades for a pass. Good for five minutes; NetSuite allows under sixty.
function signedRequest() {
  const { alg, sign } = signer();
  const part = (obj) => Buffer.from(JSON.stringify(obj)).toString("base64url");
  const iat = Math.floor(Date.now() / 1000) - 5; // a few seconds back, in case the two clocks differ
  const head = part({ typ: "JWT", alg, kid: env("NETSUITE_CERTIFICATE_ID") });
  const body = part({ iss: env("NETSUITE_CLIENT_ID"), scope: ["rest_webservices"], aud: realBaseOrStandIn() + TOKEN_PATH, iat, exp: iat + 300, jti: crypto.randomUUID() });
  return `${head}.${body}.${sign(Buffer.from(`${head}.${body}`)).toString("base64url")}`;
}
const realBaseOrStandIn = () => (env("NETSUITE_API_BASE") ? base() : realBase());

async function send(url, options) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...options, signal: ctrl.signal });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
    return { status: res.status, ok: res.ok, data, text, location: res.headers.get("location") || "" };
  } catch {
    throw new NetSuiteError("unreachable", "NetSuite did not answer. Try again in a minute.");
  } finally { clearTimeout(timer); }
}
// NetSuite's own short reason, with nothing of ours in it.
const reason = (r) => String(r.data?.["o:errorDetails"]?.[0]?.detail || r.data?.error_description || r.data?.error || r.data?.title || "").replace(/\s+/g, " ").trim();
// When NetSuite's reason is a missing permission, which one, in words Andrew can act on. null when it is not that.
// (12/26, the first live check: the role had no SuiteAnalytics Workbook permission, and NetSuite answers that with
// a 400 "Invalid search query ... Your current role does not have permission to perform this action".)
// needs: for a change, what the role has to have for it ("Items at Edit"). Left out, it is a question that was refused.
export function refusal(detail, needs = "") {
  const d = String(detail || ""), lead = needs ? "NetSuite did not allow the change." : "NetSuite refused the question.";
  if (!needs && /current role does not have permission to perform this action/i.test(d)) return "NetSuite refused the question. The Agility Link role needs the SuiteAnalytics Workbook permission (on the role's Permissions > Reports subtab).";
  const named = /You need (?:a higher level of )?(?:the )?'([^']+)' permission/i.exec(d);
  if (named) return `${lead} The Agility Link role needs the '${named[1]}' permission${needs ? " at Edit" : ""}.`;
  const record = /Record '([A-Za-z0-9_]+)' was not found/i.exec(d);
  if (record && !needs) return `NetSuite refused the question. The Agility Link role cannot read '${record[1]}'.`;
  if (/INSUFFICIENT_PERMISSION|permission violation|does not have permission|higher permission/i.test(d)) return needs ? `${lead} The Agility Link role needs ${needs}.` : "NetSuite refused the question. The Agility Link role may be missing a permission.";
  return null;
}

let pass = { token: "", until: 0 };
let passWait = null;
async function getPass() {
  if (pass.token && Date.now() < pass.until) return pass.token;
  if (passWait) return passWait; // many questions at once share one sign-in
  passWait = (async () => {
    const settings = netsuiteSettings();
    if (!settings.configured) throw new NetSuiteError("not_configured", "The NetSuite link is not set up yet.");
    const form = new URLSearchParams({ grant_type: "client_credentials", client_assertion_type: "urn:ietf:params:oauth:client-assertion-type:jwt-bearer", client_assertion: signedRequest() });
    const r = await send(base() + TOKEN_PATH, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: form.toString() });
    if (!r.ok || !r.data?.access_token) {
      if (r.status === 429) throw new NetSuiteError("busy", "NetSuite is busy. Try again in a minute.", { status: 429 });
      throw new NetSuiteError("sign_in", "NetSuite did not accept Agility's sign-in. Check the Client ID, the Certificate ID and the private key.", { status: r.status, detail: reason(r) });
    }
    const seconds = Number(r.data.expires_in) > 0 ? Number(r.data.expires_in) : 3600;
    pass = { token: String(r.data.access_token), until: Date.now() + Math.max(5, seconds - 60) * 1000 }; // renewed a minute early
    return pass.token;
  })();
  try { return await passWait; } finally { passWait = null; }
}

// One question at a time: NetSuite limits how many it will take at once.
let line = Promise.resolve();
const inLine = (fn) => { const p = line.then(fn, fn); line = p.catch(() => {}); return p; };

async function ask(path, body) {
  for (let attempt = 0; ; attempt += 1) {
    const token = await getPass();
    const r = await send(base() + path, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Prefer: "transient" }, body: JSON.stringify(body) });
    if (r.ok) return r.data || {};
    if (r.status === 401 && attempt === 0) { pass = { token: "", until: 0 }; continue; } // the pass ran out early: sign in once more
    if (r.status === 429) throw new NetSuiteError("busy", "NetSuite is busy. Try again in a minute.", { status: 429 });
    const why = reason(r), refused = refusal(why);
    if (refused || r.status === 401 || r.status === 403) throw new NetSuiteError("refused", refused || "NetSuite refused the question. The Agility Link role may be missing a permission.", { status: r.status, detail: why });
    throw new NetSuiteError("bad_answer", "NetSuite could not answer that question.", { status: r.status, detail: why });
  }
}

// Ask NetSuite one SELECT and get every row back (up to maxRows). Rows are plain objects keyed by column name.
export async function suiteql(query, { pageSize = 1000, maxRows = 20000 } = {}) {
  const q = String(query || "").trim();
  if (!/^select\s/i.test(q) || q.includes(";")) throw new NetSuiteError("not_a_question", "Only a single SELECT can be sent to NetSuite.");
  const size = Math.max(1, Math.min(1000, Math.floor(pageSize) || 1000));
  return inLine(async () => {
    const rows = [];
    for (let offset = 0; ; offset += size) {
      const data = await ask(`${SUITEQL_PATH}?limit=${size}&offset=${offset}`, { q });
      const items = Array.isArray(data.items) ? data.items : [];
      for (const item of items) { const { links, ...row } = item; rows.push(row); }
      if (!data.hasMore || !items.length || rows.length >= maxRows) break;
    }
    return rows.slice(0, maxRows);
  });
}

// The link's state for the NetSuite Link page. With check, one small question is asked now and the answer kept.
let lastCheck = null;
export async function netsuiteStatus({ check = false } = {}) {
  const settings = netsuiteSettings();
  if (check && settings.configured) {
    const started = Date.now();
    try {
      const rows = await suiteql("SELECT COUNT(*) AS n FROM item");
      lastCheck = { at: new Date().toISOString(), ok: true, ms: Date.now() - started, items: Number(rows[0]?.n) || 0 };
    } catch (err) {
      const known = err instanceof NetSuiteError;
      lastCheck = { at: new Date().toISOString(), ok: false, ms: Date.now() - started, kind: known ? err.kind : "error", message: known ? err.message : "The check could not be run.", detail: known ? err.detail : "" };
    }
  }
  return { configured: settings.configured, missing: settings.missing, account: settings.account, readOnly: false, lastCheck }; // readOnly was true until 12/27
}

// ---------------------------------------------------------------------------
// THE ONLY CHANGES AGILITY CAN MAKE IN NETSUITE (12/27/2026). Three calls, each
// to one fixed place, each refusing anything that is not exactly its own kind
// of change before a word is sent. There is no call that deletes.
// ---------------------------------------------------------------------------
const PRICED = new Set(["inventoryItem", "serializedInventoryItem"]); // the two kinds of item the catalogue is made of
const COST_ROWS = "customrecord_ns_prm"; // Purchase Rate Mapping: one row per item per price level
const number = (v) => /^[1-9]\d{0,11}$/.test(String(v ?? ""));
const amount = (v) => typeof v === "number" && Number.isFinite(v) && v > 0 && v < 10000000 && Math.abs(v * 100 - Math.round(v * 100)) < 1e-6; // dollars and whole cents
const wont = (what) => new NetSuiteError("not_a_change", `Agility will not send that to NetSuite: ${what}.`);

// One change. NetSuite's yes is a 204 with nothing in it. It is never sent twice from here: a change that got no
// answer may or may not have been made, and what to do then is the caller's to decide.
async function change(method, path, body, needs) {
  for (let attempt = 0; ; attempt += 1) {
    const token = await getPass();
    const r = await send(base() + path, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (r.ok) return { location: r.location };
    if (r.status === 401 && attempt === 0) { pass = { token: "", until: 0 }; continue; } // turned away at the door, so nothing was changed: sign in once more
    if (r.status === 429) throw new NetSuiteError("busy", "NetSuite is busy. Try again in a minute.", { status: 429 });
    const why = reason(r), refused = refusal(why, needs);
    if (refused || r.status === 401 || r.status === 403) throw new NetSuiteError("refused", refused || `NetSuite did not allow the change. The Agility Link role needs ${needs}.`, { status: r.status, detail: why });
    throw new NetSuiteError("turned_down", "NetSuite did not take that change.", { status: r.status, detail: why });
  }
}

// An item's price at one or more price levels. Its other levels, and everything else on the item, stay as they
// are: NetSuite lays the lines sent over the item's price list, level by level (its help: "Updating a Sublist",
// "Working with the Pricing Sublist on Item Records"). Currency 1 (US Dollar), the first quantity column.
//   type    inventoryItem or serializedInventoryItem     id    the item's NetSuite number
//   prices  [{ level: the price level's number, price: dollars and cents, above zero }]
export async function netsuiteSetItemPrices({ type, id, prices } = {}) {
  if (!PRICED.has(type)) throw wont("a kind of item Agility does not change");
  if (!number(id)) throw wont("an item with no NetSuite number");
  if (!Array.isArray(prices) || !prices.length || prices.length > 60) throw wont("no price, or too many");
  if (new Set(prices.map((p) => String(p?.level))).size !== prices.length) throw wont("two prices for one level");
  for (const p of prices) if (!number(p?.level) || !amount(p?.price)) throw wont("a price that is not an amount above zero at a price level");
  const items = prices.map((p) => ({ currencyPage: { id: "1" }, priceLevel: { id: String(p.level) }, quantity: { value: 0 }, price: Math.round(p.price * 100) / 100 }));
  await inLine(() => change("PATCH", `${RECORD_PATH}/${type}/${id}`, { price: { items } }, "Items at Edit"));
}

// A cost row: the PO rate for one item at one price level (Purchase Rate Mapping). With row, that row's rate is
// changed and nothing else on it. Without, a row is made for the item and level, carrying an external id of
// Agility's own so that NetSuite itself refuses a second one for the same pair. Answers { row, made }.
export async function netsuiteSetCostRow({ row = "", item, level, rate } = {}) {
  if (!amount(rate)) throw wont("a cost that is not an amount above zero");
  const needs = "Custom Record Entries at Edit";
  if (row) {
    if (!number(row)) throw wont("a cost row with no number");
    await inLine(() => change("PATCH", `${RECORD_PATH}/${COST_ROWS}/${row}`, { custrecord_prm_porate: Math.round(rate * 100) / 100 }, needs));
    return { row: String(row), made: false };
  }
  if (!number(item) || !number(level)) throw wont("a cost row with no item or no price level");
  const out = await inLine(() => change("POST", `${RECORD_PATH}/${COST_ROWS}`, { externalId: `agility-${item}-${level}`, custrecord_prm_item: { id: String(item) }, custrecord_prm_pricelevel: { id: String(level) }, custrecord_prm_porate: Math.round(rate * 100) / 100, custrecord_prm_currency: { id: "1" } }, needs));
  return { row: (/\/(\d+)\/?$/.exec(out.location) || [])[1] || "", made: true };
}

// An item's Lifecycle Status and its Replacement Model: those two fields and nothing else on the item (Andrew
// 12/27/2026: "I've added a Replacement Model free form text field in NetSuite"). Model Replacements calls it for a
// retired model, from a person's click.
//   type         inventoryItem or serializedInventoryItem     id    the item's NetSuite number
//   status       the number of a value on NetSuite's Lifecycle Status list
//   replacement  the model that took its place, as text: letters and digits with the few marks a model number uses
const LIFECYCLE_STATUS = "custitem34", REPLACEMENT_MODEL = "custitemwaca_replacement_model"; // the two item fields, by NetSuite's own ids
const MODEL_TEXT = /^[A-Za-z0-9][A-Za-z0-9 ._\/+#&()-]{0,79}$/;
export async function netsuiteSetItemLifecycle({ type, id, status, replacement } = {}) {
  if (!PRICED.has(type)) throw wont("a kind of item Agility does not change");
  if (!number(id)) throw wont("an item with no NetSuite number");
  if (!/^[1-9]\d{0,3}$/.test(String(status ?? ""))) throw wont("a Lifecycle Status that is not a number on NetSuite's list");
  if (typeof replacement !== "string" || !MODEL_TEXT.test(replacement)) throw wont("a replacement that is not a model number");
  await inLine(() => change("PATCH", `${RECORD_PATH}/${type}/${id}`, { [LIFECYCLE_STATUS]: { id: String(status) }, [REPLACEMENT_MODEL]: replacement }, "Items at Edit"));
}

// Tests only: forget the pass, the key and the last check.
export function netsuiteForget() { pass = { token: "", until: 0 }; passWait = null; keyCache = { text: null, signer: null }; lastCheck = null; }
