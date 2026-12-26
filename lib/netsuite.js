// ---------------------------------------------------------------------------
// The NetSuite link (Andrew 12/26/2026: "We need an Agility to NetSuite link.")
//
// READ-ONLY. Agility asks NetSuite questions (SuiteQL SELECT) and does nothing
// else. Nothing in this file can create, change or delete a NetSuite record,
// and suiteql() refuses anything that is not a single SELECT. The NetSuite
// role it signs in with is View-only as well. See docs/netsuite/agility-link.md.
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
//                              lost, written as \n, or the whole thing in
//                              base64: all are read)
//   NETSUITE_PRIVATE_KEY_FILE  or a path to the key (a Render secret file)
//   NETSUITE_API_BASE          tests only: a local stand-in, never NetSuite
// ---------------------------------------------------------------------------
import crypto from "crypto";
import fs from "fs";

const TOKEN_PATH = "/services/rest/auth/oauth2/v1/token";
const SUITEQL_PATH = "/services/rest/query/v1/suiteql";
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

// The key as clean PEM, however the setting was pasted. "" when there is none or it cannot be read as PEM.
export function readPem(raw) {
  let s = String(raw || "").trim();
  if (!s) return "";
  if (!s.includes("-----BEGIN")) {
    const decoded = Buffer.from(s.replace(/\s+/g, ""), "base64").toString("utf8");
    if (decoded.includes("-----BEGIN")) s = decoded;
  }
  const m = /-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/.exec(s.replace(/\\r/g, "").replace(/\\n/g, "\n"));
  if (!m) return "";
  if (/ENCRYPTED/.test(m[1]) || /Proc-Type|DEK-Info/.test(m[2])) return `-----BEGIN ${m[1]}-----\n-----END ${m[1]}-----\n`; // password-protected: said plainly below
  const body = m[2].replace(/[^A-Za-z0-9+/=]/g, "");
  if (!body) return "";
  return `-----BEGIN ${m[1]}-----\n${body.match(/.{1,64}/g).join("\n")}\n-----END ${m[1]}-----\n`;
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
  if (!String(keyText() || "").trim()) missing.push("NETSUITE_PRIVATE_KEY");
  return { configured: missing.length === 0, missing, account: env("NETSUITE_ACCOUNT_ID"), standIn: Boolean(env("NETSUITE_API_BASE")) };
}
export const netsuiteConfigured = () => netsuiteSettings().configured;

let keyCache = { text: null, signer: null };
function signer() {
  const text = keyText();
  if (keyCache.text === text && keyCache.signer) return keyCache.signer;
  const pem = readPem(text);
  if (!pem) throw new NetSuiteError("sign_in", "NETSUITE_PRIVATE_KEY is not a private key Agility can read.");
  if (/ENCRYPTED/.test(pem) || pem.split("\n").length <= 3) throw new NetSuiteError("sign_in", "The NetSuite private key is protected by a password. Make the key pair again without one.");
  let key;
  try { key = crypto.createPrivateKey(pem); }
  catch { throw new NetSuiteError("sign_in", "NETSUITE_PRIVATE_KEY is not a private key Agility can read."); }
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
    return { status: res.status, ok: res.ok, data, text };
  } catch {
    throw new NetSuiteError("unreachable", "NetSuite did not answer. Try again in a minute.");
  } finally { clearTimeout(timer); }
}
// NetSuite's own short reason, with nothing of ours in it.
const reason = (r) => String(r.data?.["o:errorDetails"]?.[0]?.detail || r.data?.error_description || r.data?.error || r.data?.title || "").replace(/\s+/g, " ").trim();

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
    if (r.status === 401 || r.status === 403) throw new NetSuiteError("refused", "NetSuite refused the question. The Agility Link role may be missing a permission.", { status: r.status, detail: reason(r) });
    throw new NetSuiteError("bad_answer", "NetSuite could not answer that question.", { status: r.status, detail: reason(r) });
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
  return { configured: settings.configured, missing: settings.missing, account: settings.account, readOnly: true, lastCheck };
}

// Tests only: forget the pass, the key and the last check.
export function netsuiteForget() { pass = { token: "", until: 0 }; passWait = null; keyCache = { text: null, signer: null }; lastCheck = null; }
