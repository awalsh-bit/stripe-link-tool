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
 * 12/29: only a real serial or model number counts. Clients who cannot find
 * the number type "Unknown", "N/A", "not sure" or the box's own example, and
 * until today that word was compared like a serial: every request with
 * "Unknown" matched every other one, whoever sent it. A serial or model now
 * has to contain a digit and must not be a run like 0000 or 12345678.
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

/* A serial or model number as typed, or "" when it is not one: no digit in it
   ("Unknown", "N/A", "see photo"), too short, one digit repeated (0000), or
   digits counting up or down (1234, 12345678: the example in the form's box). */
const RUN = "01234567890123456789", RUN_DOWN = "98765432109876543210";
export function realCode(v, min = 4) {
  const w = word(v);
  if (w.length < min || !/\d/.test(w)) return "";
  if (/^(\d)\1+$/.test(w)) return "";
  if (/^\d+$/.test(w) && (RUN.includes(w) || RUN_DOWN.includes(w))) return "";
  return w;
}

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
    const s = realCode(u.serial, 5), m = realCode(u.model, 4);
    const t = word(String(u.applianceType || u.type || u.systemType || "").replace(/^Other\s*-\s*/i, ""));
    if (s) serials.add(s);
    if (m) models.add(m);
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

/* A recall (Andrew 12/29: "a call for the same serial within 90 days asks the user to confirm this is an appliance
   we've worked on recently and then flags the dispatch user generating the ticket that it is a [recall]").
   The earlier request this one may be a return visit for: an appliance request with the same real serial number
   that the office marked Call Scheduled, received in the last RECALL_WINDOW_DAYS days. The queue holds 30 days, so
   the archive's cards are handed in too. Newest first, or null. A serial typed as "Unknown" is never compared. */
export const RECALL_WINDOW_DAYS = 90;
export function findRecall(cards, request, { now = Date.now(), days = RECALL_WINDOW_DAYS } = {}) {
  const req = request && typeof request === "object" ? request : {};
  if (kindOf(req.requestType) !== "appliance") return null;
  const serials = unitKeys(req.units).serials;
  if (!serials.size) return null;
  const skipId = String(req.existingServiceCardId || ""), since = now - days * 24 * 60 * 60 * 1000;
  const seen = new Set();
  return (Array.isArray(cards) ? cards : [])
    .filter((c) => c && typeof c === "object" && c.id && c.id !== skipId && !seen.has(c.id) && seen.add(c.id))
    .filter((c) => c.queueStatus === "Call Scheduled" && kindOf(c.requestType) === "appliance")
    .filter((c) => { const t = Date.parse(c.createdAt || ""); return Number.isFinite(t) && t >= since && t <= now + 60000; })
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .find((c) => overlaps(serials, unitKeys(c.units).serials)) || null;
}

/* What the form is told before it sends. likelyDuplicate and receivedOn are exactly as before, so a form opened
   before 12/29 behaves as it did. recall and recallOn are new: the form asks the client about a return visit first.
   audit lists what to write down (the earlier request's ID only). */
export function duplicateCheckAnswer(cards, archived, request, { now = Date.now() } = {}) {
  const live = Array.isArray(cards) ? cards : [], old = Array.isArray(archived) ? archived : [];
  const dup = findLikelyDuplicate(live, request, { now }), recall = findRecall([...live, ...old], request, { now });
  const body = dup ? { likelyDuplicate: true, receivedOn: receivedOnText(dup.createdAt) } : { likelyDuplicate: false };
  const audit = [];
  if (dup) audit.push({ action: "service_request_duplicate_warned", serviceCardId: dup.id || "" });
  if (recall) { body.recall = true; body.recallOn = receivedOnText(recall.createdAt); audit.push({ action: "service_request_recall_asked", serviceCardId: recall.id || "" }); }
  return { body, audit };
}

/* The marks a brand-new card is filed with, for the person writing the ticket:
     recall                     { id, createdAt, erpOrderNumber, confirmed }  the earlier request with the same serial.
                                confirmed is true when the client said we have been out, false when they said we
                                have not, null when they were not asked (a form opened before 12/29).
     possibleDuplicateOf        as before. Left off when the client confirmed a recall of that same request: a
                                return visit is not a repeat of the request.
     duplicateNoticeOverridden  true when the client was shown "We already have this request" and sent it anyway.
   Only the earlier request's ID, date and ticket number are kept. */
export function newCardMarks(cards, archived, request, { now = Date.now() } = {}) {
  const req = request && typeof request === "object" ? request : {};
  const live = Array.isArray(cards) ? cards : [], old = Array.isArray(archived) ? archived : [];
  const dup = findLikelyDuplicate(live, req, { now }), earlier = findRecall([...live, ...old], req, { now });
  const marks = {};
  if (earlier) {
    marks.recall = { id: earlier.id, createdAt: earlier.createdAt || "", erpOrderNumber: String(earlier.erpOrderNumber || "").replace(/[^A-Za-z0-9 #-]/g, "").trim().slice(0, 30),
      confirmed: req.recallAnswer === "yes" ? true : req.recallAnswer === "no" ? false : null };
  }
  if (dup && !(marks.recall && marks.recall.confirmed === true && marks.recall.id === dup.id)) {
    marks.possibleDuplicateOf = { id: dup.id, createdAt: dup.createdAt || "" };
    if (req.sentDespiteDuplicateNotice === true) marks.duplicateNoticeOverridden = true;
  }
  return marks;
}

/* The queue's "Possible duplicate" marks, checked again by today's rule (12/29). A card keeps its mark only while
   the earlier request it points to is still on the queue and still counts as the same appliance. Marks stamped
   before 12/29 on nothing more than "Unknown" drop away, and so does one whose earlier request was cancelled.
   Nothing is written: the cards handed in are not changed, and a card that loses its mark is a copy. */
export function withTrueDuplicateMarks(cards) {
  const list = Array.isArray(cards) ? cards : [];
  const byId = new Map(list.filter((c) => c && c.id).map((c) => [c.id, c]));
  return list.map((c) => {
    const mark = c && c.possibleDuplicateOf;
    if (!mark || !mark.id) return c;
    const earlier = byId.get(mark.id), at = Date.parse(c.createdAt || "");
    let holds = false;
    try { holds = Boolean(earlier) && earlier.id !== c.id && Number.isFinite(at) && findLikelyDuplicate([earlier], { ...c, existingServiceCardId: "" }, { now: at }) === earlier; } catch (e) { holds = false; }
    if (holds) return c;
    const { possibleDuplicateOf, ...rest } = c;
    return rest;
  });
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
