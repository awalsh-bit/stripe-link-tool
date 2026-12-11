/*
 * Service request duplicate check (Andrew, 12/11): "Clients still regularly
 * submit duplicates. Can you find a way to alert the client based on similar
 * information being submitted recently that this is likely a duplicate of a
 * service request that is in process".
 *
 * The public forms ask /api/service/duplicate-check before sending. A request
 * is a likely duplicate of one already on the Service Request Queue when that
 * one is:
 *   - still in process: on the queue (not archived) and not Call Cancelled;
 *   - recent: received in the last DUPLICATE_WINDOW_DAYS days;
 *   - the same kind: appliance with appliance, HVAC with HVAC (HVAC quotes
 *     are sales leads and never count);
 * and it is about the same appliance:
 *   - the same serial number, or
 *   - the same model number or the same kind of appliance, from the same
 *     person (phone or email) or at the same address.
 * A household sending a dishwasher and then a refrigerator is two requests,
 * so the same address alone is not enough.
 *
 * The answer the client gets says only that a request like it exists and the
 * day it arrived. Nothing else from the earlier request leaves the server.
 */

export const DUPLICATE_WINDOW_DAYS = 30;

const phone10 = (v) => {
  const d = String(v || "").replace(/\D/g, "");
  return d.length >= 10 ? d.slice(-10) : "";
};
const emailKey = (v) => {
  const e = String(v || "").trim().toLowerCase();
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) ? e : "";
};
const word = (v) => String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "");

/* House number, first word of the street, and the 5-digit ZIP:
   "1200 Oak Hollow Dr." and "1200 OAK HOLLOW DRIVE" are the same place. */
export function addressKey(addr) {
  const a = addr && typeof addr === "object" ? addr : {};
  const parts = String(a.line1 || "").toUpperCase().replace(/[^A-Z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  const zip = String(a.zip || "").replace(/\D/g, "").slice(0, 5);
  if (parts.length < 2 || !/^\d/.test(parts[0]) || zip.length !== 5) return "";
  return `${parts[0]}|${parts[1]}|${zip}`;
}

const kindOf = (requestType) => {
  const t = String(requestType || "appliance");
  if (t === "hvac-quote") return "";
  return t === "hvac" ? "hvac" : "appliance";
};

function unitKeys(units) {
  const list = Array.isArray(units) ? units : [];
  const serials = new Set(), models = new Set(), types = new Set();
  list.forEach((u) => {
    if (!u || typeof u !== "object") return;
    const s = word(u.serial), m = word(u.model);
    const t = word(String(u.applianceType || u.type || u.systemType || "").replace(/^Other\s*-\s*/i, ""));
    if (s.length >= 4) serials.add(s);
    if (m.length >= 4) models.add(m);
    if (t && t !== "OTHER") types.add(t);
  });
  return { serials, models, types };
}
const overlaps = (a, b) => { for (const x of a) if (b.has(x)) return true; return false; };

function contactKeys(r) {
  const phones = new Set(), emails = new Set();
  const add = (p, e) => { const pk = phone10(p); if (pk) phones.add(pk); const ek = emailKey(e); if (ek) emails.add(ek); };
  add(r.customerPhone, r.customerEmail);
  return { phones, emails };
}

/* The earlier request this one most likely repeats, newest first, or null. */
export function findLikelyDuplicate(cards, request, { now = Date.now(), days = DUPLICATE_WINDOW_DAYS } = {}) {
  const req = request && typeof request === "object" ? request : {};
  const kind = kindOf(req.requestType);
  if (!kind) return null;
  const skipId = String(req.existingServiceCardId || "");
  const units = unitKeys(req.units);
  const contact = contactKeys(req);
  const place = addressKey(req.serviceAddress);
  const since = now - days * 24 * 60 * 60 * 1000;

  const candidates = (Array.isArray(cards) ? cards : [])
    .filter((c) => c && typeof c === "object" && c.id !== skipId)
    .filter((c) => (c.queueStatus || "Call Status Pending") !== "Call Cancelled")
    .filter((c) => kindOf(c.requestType) === kind)
    .filter((c) => { const t = Date.parse(c.createdAt || ""); return Number.isFinite(t) && t >= since && t <= now + 60000; })
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  for (const c of candidates) {
    const theirs = unitKeys(c.units);
    if (overlaps(units.serials, theirs.serials)) return c;
    const sameUnit = overlaps(units.models, theirs.models) || overlaps(units.types, theirs.types);
    if (!sameUnit) continue;
    const them = contactKeys(c);
    const samePerson = overlaps(contact.phones, them.phones) || overlaps(contact.emails, them.emails);
    const samePlace = place && place === addressKey(c.serviceAddress);
    if (samePerson || samePlace) return c;
  }
  return null;
}

/* "December 11", in Austin's time. */
export function receivedOnText(iso) {
  const t = Date.parse(iso || "");
  if (!Number.isFinite(t)) return "";
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", month: "long", day: "numeric" }).format(new Date(t));
  } catch (e) {
    return "";
  }
}
