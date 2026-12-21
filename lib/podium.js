// ---------------------------------------------------------------------------
// Podium API v4 client with OAuth — the direct integration that replaces the
// Zapier bridge. One connection for the org: an exec clicks "Connect Podium"
// once (GET /api/podium/oauth/start), tokens live in Postgres, and access
// tokens auto-refresh (they expire every 10 hours; each refresh rotates the
// pair).
//
// Env:
//   PODIUM_CLIENT_ID / PODIUM_CLIENT_SECRET  from the developer portal app
//   PODIUM_API_BASE / PODIUM_OAUTH_BASE      test overrides (default
//                                            https://api.podium.com)
//   PODIUM_SCOPES                            optional: the permissions to ask
//                                            Podium for, in place of the list
//                                            below (space-separated)
//
// Permissions: see PODIUM_SCOPES below. Each one has to be ticked for the app
// at developer.podium.com AND asked for here, and Podium reconnected.
// ---------------------------------------------------------------------------

import crypto from "crypto";
import { getPostgresPool } from "./data-postgres.js";

const API_BASE = () => (process.env.PODIUM_API_BASE || "https://api.podium.com").replace(/\/$/, "");
const OAUTH_BASE = () => (process.env.PODIUM_OAUTH_BASE || process.env.PODIUM_API_BASE || "https://api.podium.com").replace(/\/$/, "");

// What Agility asks Podium for when an executive connects it. A permission
// reaches the connection only if it is BOTH ticked for the app on its OAuth
// page at developer.podium.com AND asked for here; Podium quietly leaves out
// anything that is only one of the two. After either changes, Podium must be
// reconnected (Text Automations -> Reconnect Podium) for it to take effect.
//   read_messages write_messages  texts, conversations, notes, assigning
//   read_locations                the location a text goes out from
//   read_users                    finding the Podium user a conversation is assigned to
//   read_contacts                 (9/19) the contact-profile link, a new client's name
//   read_templates                (12/20) the template list on Text Automations, which every
//                                 automated text looks its words up in. Andrew 12/20: the list
//                                 was empty; Read templates was ticked at Podium, never asked for here.
//   read_phones                   (12/20) the call log and voicemail
//   read_call_content             (12/20) what was said on a call. Podium's published docs do not
//                                 describe this one; the name is read off the portal's "Read call
//                                 content". If Podium ever refuses the connect page over a name
//                                 here, set PODIUM_SCOPES in Render to the list without it.
// write_reviews was asked for from September and never used; it is no longer asked for.
export const DEFAULT_PODIUM_SCOPES = "read_messages write_messages read_users read_locations read_contacts read_templates read_phones read_call_content";
export const PODIUM_SCOPES = String(process.env.PODIUM_SCOPES || "").trim().replace(/[\s,]+/g, " ") || DEFAULT_PODIUM_SCOPES;

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS podium_oauth (
  id INTEGER PRIMARY KEY,
  access_token TEXT NOT NULL DEFAULT '',
  refresh_token TEXT NOT NULL DEFAULT '',
  expires_at TIMESTAMPTZ,
  location_uid TEXT NOT NULL DEFAULT '',
  connected_by TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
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

export function podiumOAuthConfigured() {
  return Boolean(process.env.PODIUM_CLIENT_ID && process.env.PODIUM_CLIENT_SECRET);
}

export async function getPodiumConnection() {
  const pool = await getReadyPool();
  const result = await pool.query(`SELECT * FROM podium_oauth WHERE id = 1`);
  const row = result.rows[0];
  if (!row || !row.refresh_token) return null;
  return {
    locationUid: row.location_uid || "",
    connectedBy: row.connected_by || "",
    expiresAt: row.expires_at?.toISOString?.() || null,
    updatedAt: row.updated_at?.toISOString?.() || null
  };
}

export async function podiumConnected() {
  return Boolean(await getPodiumConnection());
}

export async function disconnectPodium() {
  const pool = await getReadyPool();
  await pool.query(`DELETE FROM podium_oauth WHERE id = 1`);
}

// OAuth state: HMAC-signed timestamp so the callback can't be forged. No
// server-side storage needed; valid for 15 minutes.
export function makeOAuthState(secret) {
  const ts = String(Date.now());
  const sig = crypto.createHmac("sha256", String(secret)).update(ts).digest("base64url");
  return `${ts}.${sig}`;
}
export function verifyOAuthState(state, secret) {
  const [ts, sig] = String(state || "").split(".");
  if (!ts || !sig) return false;
  const expected = crypto.createHmac("sha256", String(secret)).update(ts).digest("base64url");
  try {
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return false;
  } catch { return false; }
  return Date.now() - Number(ts) < 15 * 60 * 1000;
}

export function getAuthorizeUrl(redirectUri, state) {
  const params = new URLSearchParams({
    client_id: process.env.PODIUM_CLIENT_ID || "",
    redirect_uri: redirectUri,
    response_type: "code",
    scope: PODIUM_SCOPES,
    state
  });
  return `${OAUTH_BASE()}/oauth/authorize?${params}`;
}

async function tokenRequest(body) {
  const res = await fetch(`${OAUTH_BASE()}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: process.env.PODIUM_CLIENT_ID,
      client_secret: process.env.PODIUM_CLIENT_SECRET,
      ...body
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new Error(`Podium token request failed (${res.status}): ${JSON.stringify(data).slice(0, 200)}`);
  }
  return data;
}

async function storeTokens(pool, data, extra = {}) {
  const expiresAt = new Date(Date.now() + (Number(data.expires_in) || 36000) * 1000 - 5 * 60 * 1000);
  await pool.query(
    `INSERT INTO podium_oauth (id, access_token, refresh_token, expires_at, location_uid, connected_by, updated_at)
     VALUES (1, $1, $2, $3, COALESCE($4, ''), COALESCE($5, ''), NOW())
     ON CONFLICT (id) DO UPDATE SET
       access_token = EXCLUDED.access_token,
       refresh_token = EXCLUDED.refresh_token,
       expires_at = EXCLUDED.expires_at,
       location_uid = CASE WHEN EXCLUDED.location_uid <> '' THEN EXCLUDED.location_uid ELSE podium_oauth.location_uid END,
       connected_by = CASE WHEN EXCLUDED.connected_by <> '' THEN EXCLUDED.connected_by ELSE podium_oauth.connected_by END,
       updated_at = NOW()`,
    [data.access_token, data.refresh_token || "", expiresAt, extra.locationUid || "", extra.connectedBy || ""]
  );
}

export async function exchangeOAuthCode(code, redirectUri, connectedBy = "") {
  const pool = await getReadyPool();
  const data = await tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirectUri });
  await storeTokens(pool, data, { connectedBy });
  // Learn the location once so every send can default to it.
  try {
    const locations = await podiumFetch("/v4/locations");
    const first = locations?.data?.[0];
    if (first?.uid) {
      await pool.query(`UPDATE podium_oauth SET location_uid = $1 WHERE id = 1`, [String(first.uid)]);
    }
  } catch (err) {
    console.error("Podium location lookup failed (will retry on demand):", err.message);
  }
  return getPodiumConnection();
}

let refreshInFlight = null;
export async function getPodiumAccessToken() {
  const pool = await getReadyPool();
  const result = await pool.query(`SELECT * FROM podium_oauth WHERE id = 1`);
  const row = result.rows[0];
  if (!row || !row.refresh_token) return null;
  if (row.expires_at && new Date(row.expires_at) > new Date()) return row.access_token;
  // Refresh (rotates the pair). Coalesce concurrent callers onto one request.
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const data = await tokenRequest({ grant_type: "refresh_token", refresh_token: row.refresh_token });
        await storeTokens(pool, data);
        return data.access_token;
      } finally {
        refreshInFlight = null;
      }
    })();
  }
  return refreshInFlight;
}

export async function podiumFetch(path, { method = "GET", body = null } = {}) {
  const token = await getPodiumAccessToken();
  if (!token) throw new Error("Podium is not connected.");
  const res = await fetch(API_BASE() + path, {
    method,
    headers: { "Authorization": `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* keep raw */ }
  if (!res.ok) {
    const err = new Error(`Podium ${method} ${path} → ${res.status}: ${(text || "").slice(0, 200)}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

// Why a read from Podium failed, in words for an executive on Text Automations
// (the only people who see it). `what` is the thing being read ("templates"),
// `permission` the name Podium's developer page gives its tick box.
export function podiumProblem(err, what = "that", permission = "") {
  const status = Number(err?.status) || 0, message = String(err?.message || "");
  if (/not connected/i.test(message)) return "Podium is not connected.";
  if (/token request failed/i.test(message)) return "Podium did not renew Agility's connection. Reconnect Podium.";
  if (status === 401) return "Podium did not accept Agility's connection. Reconnect Podium.";
  if (status === 403) return `Podium would not let Agility read ${what}. Turn on "${permission || "Read " + what}" for the Agility app at developer.podium.com, then reconnect Podium.`;
  // Podium answered and turned the request down (12/20: a 400 was shown as "did not answer"). Nobody on
  // the page can fix that, so it says so, with Podium's own words so the cause can be read off the screen.
  if (status >= 400 && status < 500) {
    const said = podiumSaid(err);
    return `Podium turned down Agility's request for ${what} (${status}). This needs a fix in Agility.${said ? ` Podium said: "${said}"` : ""}`;
  }
  return `Podium did not answer${status ? ` (${status})` : ""}. Try again in a minute.`;
}
// What Podium wrote back when it turned a request down, cut short: podiumFetch keeps it after "-> status:".
export function podiumSaid(err) {
  const m = /→ \d{3}: ([\s\S]*)$/.exec(String(err?.message || ""));
  if (!m) return "";
  let said = m[1];
  // Podium usually answers in JSON: its message is the part worth reading.
  try { const j = JSON.parse(said); said = [j?.message, j?.error_description, j?.error, j?.code].find((x) => typeof x === "string" && x) || said; } catch { /* not JSON: as written */ }
  return String(said).replace(/[\u0000-\u001f"\\]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 160);
}

export async function getDefaultLocationUid() {
  const pool = await getReadyPool();
  const row = (await pool.query(`SELECT location_uid FROM podium_oauth WHERE id = 1`)).rows[0];
  if (row?.location_uid) return row.location_uid;
  const locations = await podiumFetch("/v4/locations");
  const uid = locations?.data?.[0]?.uid ? String(locations.data[0].uid) : "";
  if (uid) await pool.query(`UPDATE podium_oauth SET location_uid = $1 WHERE id = 1`, [uid]);
  return uid;
}

const last10 = (phone) => String(phone || "").replace(/\D/g, "").slice(-10);

// Podium's inbox auto-closes a conversation when an outbound reply goes
// through the API, and attributes the close to the connection owner. Andrew's
// standing rule (2026-08-27): no Agility→Podium activity may leave a
// conversation closed — so every send and note is followed by a best-effort
// reopen. A failure here never breaks the send/note itself.
export async function reopenConversation(conversationUid, fetcher = podiumFetch) {
  return fetcher(`/v4/conversations/${encodeURIComponent(conversationUid)}`, {
    method: "PUT",
    body: { closed: false }
  });
}

// The reopen has to be PATIENT (2026-09-02 — payment-link and receipt texts
// were still ending up closed): Podium applies the auto-close asynchronously
// after it accepts the outbound message, so a single immediate reopen can
// run BEFORE the close lands and lose the race — and a brand-new contact's
// conversation may not be listable at all for a few seconds. So: check the
// conversation's closed flag and reopen it at 0s, 4s, 15s and 45s, stopping
// as soon as a check after a reopen finds it open. Fire-and-forget; the
// caller's send has already succeeded.
const REOPEN_DELAYS_MS = String(process.env.PODIUM_REOPEN_DELAYS_MS || "0,4000,15000,45000")
  .split(",").map((n) => Math.max(0, Number(n) || 0));

export function scheduleReopenAfterSend({ phone = "", conversationUid = "", fetcher = podiumFetch, label = "send" }) {
  let uid = String(conversationUid || "");
  let attempt = 0;
  let reopened = false;
  const run = async () => {
    try {
      if (!uid && phone) {
        const convo = await findConversationByPhone(phone, fetcher);
        uid = convo?.uid || "";
      }
      if (uid) {
        const current = await fetcher(`/v4/conversations/${encodeURIComponent(uid)}`);
        const closed = current?.data?.closed;
        if (closed === false && reopened) return; // verified open after our reopen — done
        if (closed !== false) {
          await reopenConversation(uid, fetcher);
          reopened = true;
        }
      }
    } catch (err) {
      console.error(`Podium reopen-after-${label} attempt ${attempt + 1} skipped:`, err.message);
    }
    attempt++;
    if (attempt < REOPEN_DELAYS_MS.length) {
      const t = setTimeout(run, REOPEN_DELAYS_MS[attempt]);
      if (typeof t.unref === "function") t.unref();
    }
  };
  const first = setTimeout(run, REOPEN_DELAYS_MS[0] || 0);
  if (typeof first.unref === "function") first.unref();
}

// Send a real customer-facing text from the showroom number.
// Three optional extras, from Podium's Send a message reference as it reads on 12/7 (docs.podium.com/reference/
// messagesend-1). A caller that passes none of them sends exactly what it always sent.
//   contactName  names the contact. Podium renames an existing contact with it, so pass it only for a number
//                Podium does not know yet (see newContactName below).
//   senderName   "The name that will be credited with sending the message", shown under it in the Podium app.
//   openInbox    setOpenInbox: a conversation this message creates lands in the open inbox, not closed.
// If Podium refuses a message that carries extras (400 or 422), it is sent once more without them: a client's
// text must not be lost to an optional label.
export async function podiumSendMessage({ phone, body, contactName = "", senderName = "", openInbox = false }) {
  const locationUid = await getDefaultLocationUid();
  if (!locationUid) throw new Error("No Podium location on the connection.");
  const plain = { channel: { type: "phone", identifier: last10(phone) }, body: String(body).slice(0, 1200), locationUid };
  const extras = {
    ...(String(contactName || "").trim() ? { contactName: String(contactName).trim().slice(0, 120) } : {}),
    ...(String(senderName || "").trim() ? { senderName: String(senderName).trim().slice(0, 120) } : {}),
    ...(openInbox ? { setOpenInbox: true } : {})
  };
  let result;
  try {
    result = await podiumFetch("/v4/messages", { method: "POST", body: { ...plain, ...extras } });
  } catch (err) {
    if (!Object.keys(extras).length || ![400, 422].includes(err.status)) throw err;
    console.error("Podium refused a message with its optional fields; sending it without them:", err.message);
    result = await podiumFetch("/v4/messages", { method: "POST", body: plain });
  }
  // Undo the auto-close the outbound message triggers (see above). The
  // message response names its conversation when Podium includes it;
  // otherwise the guard finds it by phone.
  scheduleReopenAfterSend({
    phone,
    conversationUid: result?.data?.conversationUid || result?.data?.conversation?.uid || "",
    label: "send"
  });
  return result;
}

// Most-recent conversation for a phone number (scans up to 5 pages of 100).
export async function findConversationByPhone(phone, fetcher = podiumFetch) {
  const target = last10(phone);
  if (target.length !== 10) return null;
  let cursor = "", best = null;
  for (let page = 0; page < 5; page++) {
    const query = cursor ? `?limit=100&cursor=${encodeURIComponent(cursor)}` : "?limit=100";
    const data = await fetcher(`/v4/conversations${query}`);
    for (const convo of data?.data || []) {
      if (last10(convo?.channel?.identifier) !== target) continue;
      const when = convo.lastItemAt || convo.updatedAt || "";
      if (!best || when > best.when) best = { uid: String(convo.uid), contactName: convo.contactName || "", when };
    }
    cursor = data?.pagination?.endCursor || data?.metadata?.nextCursor || "";
    if (!cursor || !(data?.data || []).length) break;
  }
  return best;
}

// "Transition to Podium Conversation" (Andrew, 2026-09-17). Podium publishes
// no deep link, but its own CRM contact list opens a thread by handing the
// inbox an E.164 phone number — captured from a real click on a contact:
//   https://app.podium.com/inbox?assignedUser=all&locationUid=…&phoneNumber=%2B15125635219
// and Podium resolves it to /inbox/<its numeric id>. What does NOT work on an
// inbound link (all tried 2026-09-17): searchFilter/searchTerm (ignored),
// _sid=conversationUid_<uid> (tracking, not a selector), and /inbox/<id>
// (opens that one thread — the API never returns the numeric id anyway).
// On a phone with the Podium app installed the app claims the link;
// otherwise it's the web inbox. PODIUM_INBOX_URL overrides the base.
export function podiumInboxBaseUrl() {
  return String(process.env.PODIUM_INBOX_URL || "https://app.podium.com/inbox").trim().replace(/[?#].*$/, "").replace(/\/+$/, "");
}
export function buildInboxSearchUrl(phone, locationUid = "") {
  const digits = String(phone || "").replace(/\D/g, "").slice(-10);
  const params = new URLSearchParams({ assignedUser: "all" });
  if (locationUid) params.set("locationUid", String(locationUid));
  params.set("phoneNumber", `+1${digits}`);
  return `${podiumInboxBaseUrl()}?${params.toString()}`;
}
// 2026-09-19, after Andrew tested every inbox variant: the inbox routes ONLY
// on Podium's internal numeric thread id, which the API never returns —
// /inbox/<conversationUid>, ?conversationUid=, and the CRM's own params
// minus the number all fall back to the last-open thread. What Podium does
// expose is the CONTACT profile, keyed by a uid the Contacts API returns:
//   https://app.podium.com/contacts?contactUid=<uid>&locationUid=<loc>
// (captured from clicking a name in the CRM). The thread is one tap from
// there, so that is the link the button opens when the contact exists.
export function buildContactUrl(contactUid, locationUid = "") {
  const params = new URLSearchParams({ contactUid: String(contactUid) });
  if (locationUid) params.set("locationUid", String(locationUid));
  return `${podiumInboxBaseUrl().replace(/\/inbox$/, "")}/contacts?${params.toString()}`;
}
// 2026-12-07: Podium's reference now publishes the link the button needed in
// September. On "List conversations" (docs.podium.com/reference/conversationindex-1):
//   "Use the conversation UID to open a conversation in the inbox with the
//    following URL: https://app.podium.com/inbox/redirect-messages/<CONVERSATION_UID>"
// The uid is the one the API returns (not the inbox's own numeric id), so the
// button can now open the thread itself whenever the conversation is found.
export function buildConversationUrl(conversationUid) {
  return `${podiumInboxBaseUrl()}/redirect-messages/${encodeURIComponent(String(conversationUid))}`;
}
// GET /v4/contacts/{identifier} takes a phone number in E.164 form (needs
// the read_contacts scope). null when Podium has no contact for the number.
export async function findContactByPhone(phone, fetcher = podiumFetch) {
  const digits = last10(phone);
  if (digits.length !== 10) return null;
  try {
    const data = await fetcher(`/v4/contacts/${encodeURIComponent(`+1${digits}`)}`);
    const c = data?.data || data;
    if (!c || typeof c !== "object") return null;
    const uid = String(c.uid || c.contactUid || "");
    // The contact's conversation, when the answer carries it (the contact object lists its conversations by
    // uid). With more than one, the one on this phone number; otherwise the first.
    const convos = Array.isArray(c.conversations) ? c.conversations.filter((x) => x && x.uid) : [];
    const onThisPhone = convos.find((x) => last10(x?.channel?.identifier) === digits) || convos[0];
    return uid ? { uid, name: c.name || "", conversationUid: String(c.conversationUid || onThisPhone?.uid || "") } : null;
  } catch (err) {
    if (err.status === 404) return null;
    throw err;
  }
}
// Phone → the best link Podium allows (12/7), in this order:
//   1. the conversation itself, when its uid can be found: from the contact
//      look-up, else from the conversation list (so it works even when the
//      connection may not read contacts);
//   2. the contact profile, when the number is a contact with no conversation
//      to be found (the thread is one tap from there);
//   3. the inbox with the number handed along.
// `kind` tells the button which it got. `contactUrl` rides along with a
// conversation link so the profile is still to hand.
export async function findConversationInboxLink(phone) {
  const locationUid = await getDefaultLocationUid().catch(() => "");
  const inboxUrl = buildInboxSearchUrl(phone, locationUid);
  let contact = null, lookupError = null;
  try {
    contact = await findContactByPhone(phone);
  } catch (err) {
    // 403 = the connection predates the read_contacts scope: say so once in
    // the log and carry on with what the conversation list can find.
    lookupError = err;
    if (err.status === 403) console.warn("Podium contact lookup needs the read_contacts scope — reconnect Podium in Text Automations.");
  }
  let conversationUid = contact?.conversationUid || "", contactName = contact?.name || "";
  if (!conversationUid) {
    try {
      const convo = await findConversationByPhone(phone);
      if (convo) { conversationUid = convo.uid; contactName = contactName || convo.contactName || ""; }
    } catch (err) {
      console.error("Podium conversation lookup failed:", err.message);
      if (!contact && !lookupError) lookupError = err;
    }
  }
  const contactUrl = contact ? buildContactUrl(contact.uid, locationUid) : "";
  if (conversationUid) return { url: buildConversationUrl(conversationUid), kind: "conversation", found: true, conversationUid, contactUid: contact?.uid || "", contactName, contactUrl };
  if (contact) return { url: contactUrl, kind: "contact", found: true, contactUid: contact.uid, contactName: contact.name, conversationUid: "" };
  if (lookupError) return { url: inboxUrl, kind: "inbox", found: null, lookupError: lookupError.message, needsReconnect: lookupError.status === 403 };
  return { url: inboxUrl, kind: "inbox", found: false };
}

export async function addConversationNote(conversationUid, body, senderName) {
  const result = await podiumFetch(`/v4/conversations/${encodeURIComponent(conversationUid)}/notes`, {
    method: "POST",
    body: { body: String(body).slice(0, 2000), senderName: String(senderName || "Wilson Agility").slice(0, 120) }
  });
  // Notes are silent record-keeping — never let one leave the thread looking
  // "handled and closed" (see reopenConversation above). Same patient guard.
  scheduleReopenAfterSend({ conversationUid, label: "note" });
  return result;
}

export async function findPodiumUserByEmail(email) {
  const target = String(email || "").trim().toLowerCase();
  if (!target) return null;
  let cursor = "";
  for (let page = 0; page < 3; page++) {
    const query = cursor ? `?limit=100&cursor=${encodeURIComponent(cursor)}` : "?limit=100&includeAgents=false";
    const data = await podiumFetch(`/v4/users${query}`);
    const hit = (data?.data || []).find((u) => String(u.email || "").toLowerCase() === target);
    if (hit) return { uid: String(hit.uid), email: hit.email };
    cursor = data?.pagination?.endCursor || data?.metadata?.nextCursor || "";
    if (!cursor || !(data?.data || []).length) break;
  }
  return null;
}

// Assign (and reopen — assignment doesn't surface on a closed conversation).
export async function assignConversation(conversationUid, userUid, byName, { reopen = true } = {}) {
  return podiumFetch(`/v4/conversations/${encodeURIComponent(conversationUid)}`, {
    method: "PUT",
    body: {
      assignedUserUid: userUid,
      assignedByName: String(byName || "Wilson Agility").slice(0, 120),
      conversationAssigneeUids: [userUid],
      ...(reopen ? { closed: false } : {})
    }
  });
}

// ---- message templates -----------------------------------------------------
// Templates are authored in Podium (Inbox → Templates) and fetched here.
// IMPORTANT Podium quirk: the send endpoint does NOT expand variables, so we
// render the template text ourselves before sending. Tokens look like
// {{First Name}} / {{amount}} — matched case-insensitively with spaces and
// underscores treated the same; unmatched tokens are stripped.

let templateCache = { at: 0, list: [] };

// How the list is asked for. Three rounds on 12/20:
//   1. Agility had always asked with ?limit=100. Podium's docs give this list two parameters, `types` and
//      `locationUid`, and no `limit`, and Podium turned the old form down ("Agility is getting 400").
//   2. Asked plainly, Podium answered with one template of the many there are (Andrew: "It looks like
//      there's only one feedback template, and we have a lot more templates than that in podium").
//      A template belongs to the organization or to a location (accessLevel).
// So the list is the plain answer AND the answer for each location this connection can see, put together,
// each template once, A to Z. A way of asking that Podium turns down (400, 422) is skipped while another
// was answered; a refusal or an outage is reported as it is. The old form is tried only when every other
// way was turned down.
const TEMPLATE_PAGES = 5;
async function templateLocations(fetcher = podiumFetch) {
  const uids = [];
  try {
    for (const l of (await fetcher("/v4/locations"))?.data || []) { const uid = String(l?.uid || ""); if (uid && !uids.includes(uid)) uids.push(uid); }
  } catch { /* fall back to the one Agility texts from */ }
  if (!uids.length) { try { const d = await getDefaultLocationUid(); if (d) uids.push(String(d)); } catch { /* none known */ } }
  return uids.slice(0, 10);
}
// A template's words. They have been in `text`; Podium's docs also describe them item by item in templateItems.
const templateText = (t) => t.text || t.body || (Array.isArray(t.templateItems) ? t.templateItems.map((i) => i?.body || "").filter(Boolean).join("\n") : "") || "";
// A template's name: its own title, or its first item's when it has none of its own.
const templateTitle = (t) => t.title || t.name || (Array.isArray(t.templateItems) ? (t.templateItems.find((i) => i?.title)?.title || "") : "") || "";

// Every page of one way of asking. A further page is asked for the same way plus the cursor, then with the
// cursor alone if Podium turns that down, and given up quietly if it turns that down too.
async function templatePages(query, fetcher = podiumFetch) {
  const first = await fetcher(`/v4/templates${query}`);
  const rows = [...(first?.data || [])];
  let cursor = first?.pagination?.endCursor || first?.metadata?.nextCursor || "";
  for (let page = 1; page < TEMPLATE_PAGES && cursor && rows.length; page++) {
    const alone = `?cursor=${encodeURIComponent(cursor)}`;
    let more = null;
    try { more = await fetcher(`/v4/templates${query ? `${query}&${alone.slice(1)}` : alone}`); }
    catch (err) {
      if (!query || ![400, 422].includes(err.status)) break;
      try { more = await fetcher(`/v4/templates${alone}`); } catch { break; }
    }
    if (!(more?.data || []).length) break;
    rows.push(...more.data);
    const next = more?.pagination?.endCursor || more?.metadata?.nextCursor || "";
    if (!next || next === cursor) break;
    cursor = next;
  }
  return rows;
}

export async function listMessageTemplates({ force = false } = {}) {
  if (!force && templateCache.list.length && Date.now() - templateCache.at < 10 * 60 * 1000) {
    return templateCache.list;
  }
  const locations = await templateLocations();
  const out = [], seen = new Set();
  const add = (rows) => {
    for (const t of rows) {
      if (!t || typeof t !== "object") continue;
      const uid = String(t.uid || "");
      if (uid && seen.has(uid)) continue;
      if (uid) seen.add(uid);
      out.push({ uid, title: templateTitle(t), text: templateText(t), type: t.type || "" });
    }
  };
  let answered = 0, turnedDown = null;
  for (const ask of ["", ...locations.map((uid) => `?locationUid=${encodeURIComponent(uid)}`)]) {
    try { add(await templatePages(ask)); answered += 1; }
    catch (err) { if (![400, 422].includes(err.status)) throw err; turnedDown ||= err; }
  }
  if (!answered) {
    try { add(await templatePages("?limit=100")); }
    catch (err) { throw [400, 422].includes(err.status) ? (turnedDown || err) : err; }
  }
  out.sort((x, y) => x.title.localeCompare(y.title, "en", { sensitivity: "base" }));
  templateCache = { at: Date.now(), list: out };
  return out;
}

// What Podium answers to each way of asking for templates (12/20): how many, how many have a name and
// words, of which kinds, and the names of the fields - counts and names only, like the call check below,
// which carries it. Kept because Podium and its docs disagreed twice in one day about this list.
export async function podiumTemplateCheck({ fetcher = podiumFetch } = {}) {
  const locations = await templateLocations(fetcher);
  const asks = [
    { ask: "plain", query: "" },
    ...locations.map((uid, i) => ({ ask: `location ${i + 1} of ${locations.length}`, query: `?locationUid=${encodeURIComponent(uid)}` })),
    { ask: "every type", query: "?types[]=custom&types[]=review_invite&types[]=review_invite_backup" },
    { ask: "the old form (limit)", query: "?limit=100" }
  ];
  // How many of each kind. Only a plain lower-case word is counted under its own name.
  const tally = (rows, key) => rows.reduce((acc, r) => { const v = r?.[key] == null || r[key] === "" ? "(none)" : String(r[key]); const k = v === "(none)" || /^[a-z_]{1,30}$/.test(v) ? v : "other"; acc[k] = (acc[k] || 0) + 1; return acc; }, {});
  const forms = [], every = new Map();
  for (const a of asks) {
    try {
      const data = await fetcher(`/v4/templates${a.query}`);
      const rows = (Array.isArray(data?.data) ? data.data : []).filter((r) => r && typeof r === "object");
      rows.forEach((r, i) => every.set(String(r.uid || `${a.ask} ${i}`), r));
      forms.push({
        ask: a.ask, status: 200, count: rows.length, withName: rows.filter((r) => templateTitle(r)).length, withWords: rows.filter((r) => templateText(r)).length,
        types: tally(rows, "type"), accessLevels: tally(rows, "accessLevel"), morePages: Boolean(data?.pagination?.endCursor || data?.metadata?.nextCursor),
        fields: fieldNames(rows), around: fieldNames(data).filter((f) => !/^data($|\.|\[)/.test(f))
      });
    } catch (err) { forms.push({ ask: a.ask, status: Number(err?.status) || 0, count: 0 }); }
  }
  // Which fill-in fields the words use. Agility fills its own {{like_this}} when it sends; Podium's own
  // :like_this: are filled by Podium's inbox and by nothing else. The names of the fields, never the words.
  const fillIns = { agility: { templates: 0, names: new Set() }, podium: { templates: 0, names: new Set() } };
  for (const r of every.values()) {
    const words = templateText(r);
    const curly = [...words.matchAll(/\{\{\s*([A-Za-z][A-Za-z0-9_ .]{0,39}?)\s*\}\}/g)].map((m) => m[1].toLowerCase().replace(/[\s_]+/g, "_"));
    const colon = [...words.matchAll(/(?<![A-Za-z0-9:]):([a-z][a-z0-9_]{1,39}):(?![A-Za-z0-9:])/g)].map((m) => m[1]);
    if (curly.length) fillIns.agility.templates += 1;
    if (colon.length) fillIns.podium.templates += 1;
    curly.forEach((n) => fillIns.agility.names.add(n)); colon.forEach((n) => fillIns.podium.names.add(n));
  }
  for (const k of Object.keys(fillIns)) fillIns[k].names = [...fillIns[k].names].filter((n) => /^[a-z][a-z0-9_.]{0,39}$/.test(n)).sort().slice(0, 20);
  return { locations: locations.length, different: every.size, forms, fillIns };
}

export async function findTemplateByTitle(title) {
  const target = String(title || "").trim().toLowerCase();
  if (!target) return null;
  const templates = await listMessageTemplates();
  return templates.find((t) => t.title.trim().toLowerCase() === target) || null;
}

export function renderTemplateText(text, vars = {}) {
  const normalized = {};
  for (const [key, value] of Object.entries(vars)) {
    normalized[String(key).toLowerCase().replace(/[\s_]+/g, "_")] = String(value ?? "");
  }
  return String(text || "")
    .replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (m, token) => {
      const key = String(token).toLowerCase().replace(/[\s_]+/g, "_");
      return key in normalized ? normalized[key] : "";
    })
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

// Send a prebuilt Podium template to a phone number, with variables filled
// server-side. Falls back to fallbackBody when the template doesn't exist
// (so a renamed template degrades gracefully instead of going silent).
export async function sendPodiumTemplateText({ phone, templateTitle, vars = {}, fallbackBody = "", contactName = "", senderName = "", openInbox = false }) {
  const template = await findTemplateByTitle(templateTitle);
  const body = template ? renderTemplateText(template.text, vars) : String(fallbackBody || "").trim();
  if (!body) return { ok: false, error: template ? "template_rendered_empty" : "template_not_found" };
  await podiumSendMessage({ phone, body, contactName, senderName, openInbox });
  return { ok: true, usedTemplate: template ? template.title : null };
}

// The name to give Podium with a text, or "" when Podium already has a contact for the number (it would be
// renamed) or the look-up could not be made. A new client's thread then shows a name instead of a bare number.
export async function newContactName(phone, name) {
  const wanted = String(name || "").trim();
  if (!wanted) return "";
  try { return (await findContactByPhone(phone)) ? "" : wanted; } catch { return ""; }
}

// The composite used when a lead is claimed: drop a context note into the
// customer's thread as the claimer, then route the conversation to them.
export async function noteAndAssign({ phone, note, senderName, assigneeEmail }) {
  const convo = await findConversationByPhone(phone);
  if (!convo) return { ok: false, error: "no_conversation_found" };
  await addConversationNote(convo.uid, note, senderName);
  let assignment = null;
  if (assigneeEmail) {
    const user = await findPodiumUserByEmail(assigneeEmail);
    if (user) {
      await assignConversation(convo.uid, user.uid, senderName);
      assignment = { userUid: user.uid, email: user.email };
    } else {
      assignment = { error: "user_not_found" };
    }
  }
  return { ok: true, conversationUid: convo.uid, contactName: convo.contactName, assignment };
}

// ---- phone calls: what this connection can read (12/20) --------------------
// Andrew, 12/20, asking whether calls can be reviewed: Podium's portal has a
// "Read call content" permission its published docs never mention, so the
// only way to learn what it opens is to ask Podium with it. This is that
// question, read-only. It answers with the NAMES of the fields Podium sends
// and how each read was answered - never a phone number, a name, a word that
// was said, or a link to a recording. Nothing is kept.

// A plain field name. A key that is anything else could be data (a number, an address) and is left out.
const FIELD_NAME = /^[A-Za-z_][A-Za-z0-9_]{0,39}$/;
// The names of the fields in what Podium sent, as dotted paths ("voicemail.transcript"), and nothing they hold.
export function fieldNames(value, { depth = 4 } = {}) {
  const out = new Set();
  const walk = (v, path, d) => {
    if (Array.isArray(v)) { for (const x of v.slice(0, 20)) walk(x, path ? `${path}[]` : "", d); return; }
    if (!v || typeof v !== "object" || d <= 0) return;
    for (const [k, x] of Object.entries(v)) {
      if (!FIELD_NAME.test(k)) continue;
      const p = path ? `${path}.${k}` : k;
      out.add(p); walk(x, p, d - 1);
    }
  };
  walk(value, "", depth);
  return [...out].sort();
}

// What is asked for on each call. The first two are in Podium's docs; the rest are tries at where
// "call content" might be, since the docs do not say. A wrong guess answers 404 and costs nothing.
export const CALL_PARTS = [
  { part: "", name: "call", documented: true },
  { part: "voicemail", name: "voicemail", documented: true },
  { part: "transcript", name: "transcript", documented: false },
  { part: "transcription", name: "transcription", documented: false },
  { part: "recording", name: "recording", documented: false },
  { part: "summary", name: "summary", documented: false },
  { part: "content", name: "content", documented: false }
];
const ANSWER_WORDS = { 200: "readable", 400: "turned down", 401: "connection not accepted", 403: "refused", 404: "not there", 422: "turned down" };
const answerWord = (status) => ANSWER_WORDS[status] || (Number(status) ? `answered ${status}` : "no answer");

export async function podiumCallCheck({ fetcher = podiumFetch, calls = 3 } = {}) {
  const n = Math.max(1, Math.min(5, Number(calls) || 3));
  const out = { calls: { ok: false, status: 0, problem: "", count: 0, withVoicemail: 0, fields: [] }, parts: [], summary: [], templates: null };
  // Templates first (12/20): the same question, for the list Text Automations picks from.
  try {
    out.templates = await podiumTemplateCheck({ fetcher });
    for (const f of out.templates.forms) out.summary.push(`Templates, asked ${f.ask}: ${f.status === 200 ? `${f.count} (${f.withName} with a name, ${f.withWords} with words)${f.morePages ? ", and more pages" : ""}` : answerWord(f.status)}.`);
    const fi = out.templates.fillIns, named = (x) => `${x.templates}${x.names.length ? ` (${x.names.join(", ")})` : ""}`;
    out.summary.push(`Templates in all: ${out.templates.different}. Fill-in fields in their words: {{like_this}} in ${named(fi.agility)}, :like_this: in ${named(fi.podium)}.`);
  } catch { out.summary.push("Templates: could not be checked."); }
  let list;
  try { list = await fetcher(`/v4/calls?limit=${n}&order=desc`); }
  catch (err) {
    out.calls.status = Number(err?.status) || 0;
    out.calls.problem = podiumProblem(err, "phone calls", "Read phones");
    out.summary.push(`Call log: ${out.calls.problem}`);
    return out;
  }
  const rows = (Array.isArray(list?.data) ? list.data : Array.isArray(list) ? list : []).filter((r) => r && typeof r === "object");
  out.calls = { ok: true, status: 200, problem: "", count: rows.length, withVoicemail: rows.filter((r) => r.hasVoicemail === true).length, fields: fieldNames(rows) };
  out.summary.push(`Call log: readable. Looked at the ${rows.length} newest call${rows.length === 1 ? "" : "s"}, ${out.calls.withVoicemail} with a voicemail.`);
  const uids = rows.map((r) => String(r.uid || "")).filter((u) => /^[0-9A-Za-z-]{8,64}$/.test(u)).slice(0, n);
  for (const p of CALL_PARTS) {
    const answers = {}, fields = new Set();
    for (const uid of uids) {
      try {
        const data = await fetcher(`/v4/calls/${encodeURIComponent(uid)}${p.part ? `/${p.part}` : ""}`);
        answers[200] = (answers[200] || 0) + 1;
        for (const f of fieldNames(data)) fields.add(f);
      } catch (err) {
        const status = Number(err?.status) || 0;
        answers[status] = (answers[status] || 0) + 1;
      }
    }
    out.parts.push({ part: p.name, documented: p.documented, answers, fields: [...fields].sort() });
    out.summary.push(`${p.name}${p.documented ? "" : " (a guess at where it is)"}: ${Object.entries(answers).map(([status, count]) => `${count} ${answerWord(Number(status))}`).join(", ") || "no calls to ask about"}.`);
  }
  return out;
}
