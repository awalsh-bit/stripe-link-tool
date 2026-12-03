// ---------------------------------------------------------------------------
// Route board (12/2): the dispatcher's view of the work, after the capacity
// calendar. Pure functions, no database.
//
// A LANE is a named crew. A LANE-DAY is that crew on one date: its people and
// its truck for the day (lib/capacity-engine.js works those out) and its
// ROUTE, an ordered list of stops. A STOP is the tickets at one address on one
// date in one lane.
//
// What ePASS gives the board is a ticket's DATE and its STATUS, and nothing
// else (Andrew 12/2: "the only ePASS thing we need for the bridge ... is for
// the ticket to be matched to the correct date, status D4 and D2R ... all
// aspects of routing like the stop order, timing, delivery confirmations, etc
// live in Agility"). Which crew a ticket is on, in which truck and in what
// order is kept here and is never keyed into ePASS.
//
//   - A ticket is on the board when ePASS has it dated and D4 or D2R (what
//     the DispatchTrack export carries today), or when Dispatch put it there.
//   - It arrives on its ePASS date with no crew. Dispatch drags it onto one.
//   - Dragged to another day, it is a PLAN: it shows on that day until the
//     date is keyed into ePASS.
//   - ePASS's date always wins. When the date changes in ePASS to anything but
//     what Dispatch planned, the ticket goes to that date with no crew.
//
// A route's clock follows the dispatch model the calibration was built on:
// leave at the crew's start; every stop costs a fixed part plus the drive from
// the stop before (straight line times the road factor, at the driving
// speed), then its time on site; then the drive home. Nothing here calls a
// map, and nothing is a promise of an arrival time.
// ---------------------------------------------------------------------------
import { DEFAULT_POLICY, HOLDING_STATUSES, orderWork, onsiteMinutes, transitionFor, straightMiles, stopAddressKey, toMin, clockText, addDays } from "./capacity-engine.js";

// The dock. Settings' store coordinates win when they have been entered.
export const STORE = { lat: 30.1897, lng: -98.0329 };
const r1 = (n) => Math.round(n * 10) / 10;
const num = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
const upper = (v) => String(v || "").trim().toUpperCase();
const coordOk = (lat, lng) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) > 0.5 && Math.abs(lng) > 0.5 && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
export const originOf = (policy = DEFAULT_POLICY) => { const t = policy.transition || {}; return coordOk(Number(t.originLat), Number(t.originLng)) ? { lat: Number(t.originLat), lng: Number(t.originLng) } : { ...STORE }; };

// ---- ePASS job statuses --------------------------------------------------------
// The two a routed ticket carries in ePASS. D4 says every unit has a serial
// reserved; D2R says it was routed before its product arrived.
// They are the same two that hold time in Capacity (lib/capacity-engine.js HOLDING_STATUSES): one list.
export const BOARD_STATUSES = HOLDING_STATUSES;
// Never a truck's work whatever its date: customer pickups and quotes. Not even listed as left off.
export const neverRouted = (status) => /^(CPU|QUOTE)/.test(upper(status));
export const RESERVED_STATUS = "D4", WAITING_STATUS = "D2R", DONE_STATUS = "D7", CANCELLED_STATUS = "D8";
// ePASS's own names for them (its Job Status table, read 12/2).
export const JOB_STATUS_NAMES = { D1: "Waiting to order", D1T: "Tract project, do not order", D2: "Procurement", D2R: "Routed before product arrival", D2T: "Tract project, unscheduled", D3: "Serials reserved, unassigned", "D3-PRE": "Pre-schedule partial install",
  D4: "Models reserved, date confirmed", D4T: "Tract project, scheduled", D5: "Delivery (estimated)", D6: "Delivery confirmed", D7: "Job complete", D8: "Job cancelled", "D-RESEARCH": "Order issue" };
export const statusName = (code) => JOB_STATUS_NAMES[upper(code)] || "";
export const routable = (status) => BOARD_STATUSES.includes(upper(status));

// ---- where a ticket sits -----------------------------------------------------
//   order  { epassDate, jobStatus }                         what ePASS says ("" = no date)
//   row    { day, crewId, epassDay, redated } | null        what Dispatch put on the board
// pending: Dispatch has it on a day ePASS does not show yet.
export function placement(order, row) {
  const epassDay = order.epassDate || "";
  if (!row) return { day: epassDay, crewId: "", pending: false, epassDay, redated: null };
  return { day: row.day, crewId: row.crewId || "", pending: row.day !== epassDay, epassDay, redated: row.redated || null };
}
// On the board: dated D4 or D2R in ePASS, or put on a crew or a day by Dispatch.
export function onBoard(order, row) {
  const at = placement(order, row);
  return Boolean(at.day) && (routable(order.jobStatus) || Boolean(row && (row.crewId || at.pending)));
}
// What each pull does to what Dispatch has placed. ePASS's date always wins.
//   rows   [{ ticket, day, crewId, epassDay, redated }]     epassDay: the ePASS date when Dispatch last placed it
//   open   Map ticket -> { epassDate }                       every open order in the pull
// -> [{ ticket, act: "clear", reason: "gone" | "passed" | "undated" | "nothing" }
//     { ticket, act: "confirm" }            ePASS now shows the planned day: the plan is done, the crew stays
//     { ticket, act: "redate", to }]        ePASS moved it somewhere else: it goes there, with no crew
export function reconcile(rows = [], open = new Map(), today = "") {
  const out = [];
  for (const r of rows) {
    const o = open.get(r.ticket);
    if (!o) { out.push({ ticket: r.ticket, act: "clear", reason: "gone" }); continue; }
    const e = o.epassDate || "";
    if (e === r.day) {
      if ((r.epassDay || "") !== e) out.push({ ticket: r.ticket, act: "confirm" });
      // a row with no crew says nothing, unless it is still telling Dispatch the ticket was re-dated
      else if (!r.crewId && (!r.redated || (today && r.day < today))) out.push({ ticket: r.ticket, act: "clear", reason: "nothing" });
      continue;
    }
    // ePASS has not moved since Dispatch placed it: a plan still waiting to be keyed
    if (e === (r.epassDay || "")) { if (today && r.day < today) out.push({ ticket: r.ticket, act: "clear", reason: "passed" }); continue; }
    if (!e) out.push({ ticket: r.ticket, act: "clear", reason: "undated" });
    else out.push({ ticket: r.ticket, act: "redate", to: e });
  }
  return out;
}
// What is left to key into ePASS for a ticket Dispatch has placed: its date, its status, or both.
export function changeFor(order, row) {
  const at = placement(order, row), out = [], st = upper(order.jobStatus);
  if (!row) return out;
  if (at.pending) out.push("date");
  if ((at.pending || row.crewId) && !routable(st) && st !== DONE_STATUS && st !== CANCELLED_STATUS) out.push("status");
  return out;
}

// ---- product ------------------------------------------------------------------
// The product lines of one order and how many units of each are reserved to it.
//   lines  [{ model, productCode, description, qty, reserved, po }]   reserved: ePASS's own count on the line
//   have   { serials: Map MODEL -> n     serial numbers on the invoice
//            onHand:  Map MODEL -> n     units in stock promised to the invoice
//            pos:     [{ po, model, eta, open }] }   purchase-order lines not received yet that are tied to it
//   ctx    the capacity engine's (classify and the line rules decide what is a product)
// -> [{ model, qty, reserved, missing, pos: [{ po, eta, open }] }]
export function productState(lines = [], have = {}, ctx = {}) {
  const rules = (ctx.config || {}).line_rules || [], by = new Map();
  for (const l of lines) {
    const qty = num(l.qty, 1), model = String(l.model || "").trim();
    if (!(qty > 0) || !model) continue;
    const cls = ctx.classify ? ctx.classify({ model, description: l.description || "", qty, amount: 1, productCode: upper(l.productCode) }, rules).cls : "PRODUCT";
    if (cls !== "PRODUCT") continue;
    const k = upper(model), e = by.get(k) || { model, qty: 0, line: 0, po: new Set() };
    e.qty += qty; e.line += Math.max(0, num(l.reserved)); if (l.po) e.po.add(upper(l.po));
    by.set(k, e);
  }
  return [...by.entries()].map(([k, e]) => {
    const reserved = Math.min(e.qty, Math.max(e.line, num(have.serials?.get(k)), num(have.onHand?.get(k))));
    const pos = (have.pos || []).filter((p) => upper(p.model) === k).map((p) => ({ po: p.po || "", eta: p.eta || "", open: num(p.open) })).sort((a, b) => (a.eta || "9").localeCompare(b.eta || "9") || a.po.localeCompare(b.po));
    return { model: e.model, qty: e.qty, reserved, missing: Math.max(0, e.qty - reserved), pos };
  });
}

// ---- stops -------------------------------------------------------------------
// A window off the ePASS dispatch time: AM, PM or none.
export const windowOf = (v) => { const s = upper(v); return /^AM\b|^A$|MORNING/.test(s) ? "AM" : /^PM\b|^P$|AFTERNOON/.test(s) ? "PM" : ""; };
// The key a house is remembered by: its street line and ZIP (no unit).
export const houseKey = (address1, zip) => stopAddressKey(address1, "", zip);
// Tickets -> stops, by day, lane and address.
//   tickets  [{ order, lines, misc, place, product }]   order as the capacity engine reads it, plus { window };
//                                                        place from placement(); product from productState()
//   ctx      the capacity engine's (orderWork's ctx plus zipMiles)
// -> Map "day|crewId" -> [stop]     crewId "" = on no crew yet
export function buildLaneStops(tickets = [], ctx = {}) {
  const policy = ctx.policy || DEFAULT_POLICY;
  const byKey = new Map();
  for (const t of tickets) {
    const o = t.order, at = t.place;
    if (!at || !at.day) continue;
    const w = orderWork(o, t.lines || [], t.misc || [], ctx);
    if (!w.isWork) continue;
    const key = `${at.day}|${at.crewId}|${stopAddressKey(o.address1, o.address2, o.zip) || "ORDER " + o.code}`;
    let s = byKey.get(key);
    if (!s) { s = { key, day: at.day, crewId: at.crewId, house: houseKey(o.address1, o.zip), tickets: [], customer: o.customer || "", address: [o.address1, o.address2].filter(Boolean).join(" "), city: o.city || "", zip: String(o.zip || "").slice(0, 5), lat: null, lng: null,
      units: 0, standards: 0, deliveryBase: 0, itemMinutes: 0, points: 0, pointsEst: 0, noSize: 0, products: 0, timed: { netsuite: 0, standard: 0, none: 0 }, skills: new Set(), noSkill: new Set(), services: [], boxes: [], product: [], window: "" }; byKey.set(key, s); }
    const st = upper(o.jobStatus);
    s.tickets.push({ code: o.code, type: o.type || "", jobStatus: st, statusName: statusName(st), salesperson: o.salesperson || "", pending: at.pending, epassDay: at.epassDay, redated: at.redated || null });
    if (s.lat == null && coordOk(Number(o.lat), Number(o.lng))) { s.lat = Number(o.lat); s.lng = Number(o.lng); }
    s.units += w.units; s.standards += w.standardsMinutes; s.deliveryBase = Math.max(s.deliveryBase, w.deliveryBase); s.itemMinutes += w.itemMinutes; s.products += w.products;
    s.points += w.points; s.pointsEst += w.pointsEst; s.noSize += w.noSize;
    for (const k of Object.keys(s.timed)) s.timed[k] += w.timed[k];
    w.skills.forEach((x) => s.skills.add(x)); w.noSkill.forEach((x) => s.noSkill.add(x));
    s.services.push(...w.services.map((x) => ({ ...x, ticket: o.code })));
    s.boxes.push(...w.boxes.map((x) => ({ ...x, ticket: o.code })));
    s.product.push(...(t.product || []).map((x) => ({ ...x, ticket: o.code, status: st })));
    if (!s.window) s.window = windowOf(o.window);
  }
  const out = new Map();
  for (const s of byKey.values()) {
    const skills = [...s.skills];
    if (!skills.length && policy.defaultSkillset) skills.push(policy.defaultSkillset);
    const standardsMinutes = s.standards + s.deliveryBase;
    const onsite = onsiteMinutes({ itemMinutes: s.itemMinutes, netsuiteLines: s.timed.netsuite, units: s.units, standardsMinutes }, policy);
    const travel = transitionFor({ lat: s.lat, lng: s.lng, zipMiles: ctx.zipMiles ? ctx.zipMiles(s.zip) : null }, policy);
    const has = (code) => s.tickets.some((t) => t.jobStatus === code);
    const short = (code) => s.product.filter((p) => p.status === code).reduce((a, p) => a + p.missing, 0);
    const toCome = s.product.filter((p) => p.status === WAITING_STATUS && p.missing > 0);
    const stop = { key: s.key, day: s.day, crewId: s.crewId, house: s.house, tickets: s.tickets, customer: s.customer, address: s.address, city: s.city, zip: s.zip, lat: s.lat, lng: s.lng,
      onsite: onsite.minutes, onsiteFrom: onsite.from, timed: s.timed, allowance: travel.minutes, allowanceMiles: travel.miles,
      points: r1(s.points), pointsEst: r1(s.pointsEst), noSize: s.noSize, products: s.products, skills, noSkill: [...s.noSkill], services: s.services, boxes: s.boxes, product: s.product, window: s.window,
      pending: s.tickets.some((t) => t.pending), notInEpass: s.tickets.every((t) => !t.epassDay), redated: s.tickets.find((t) => t.redated)?.redated || null,
      // D2R: routed before its product arrived. Yellow until ePASS says D4.
      waiting: has(WAITING_STATUS), toCome: short(WAITING_STATUS),
      // every waiting unit is reserved now: the ticket is ready to be made D4 in ePASS
      ready: has(WAITING_STATUS) && short(WAITING_STATUS) === 0 && s.product.some((p) => p.status === WAITING_STATUS),
      // a purchase order tied to the order is due after its day (or on it)
      etaLate: toCome.some((p) => p.pos.some((x) => x.eta && x.eta >= s.day)),
      // D4 says every unit has a serial; these do not
      unreserved: short(RESERVED_STATUS),
      done: s.tickets.length > 0 && s.tickets.every((t) => t.jobStatus === DONE_STATUS), cancelled: has(CANCELLED_STATUS),
      offStatus: s.tickets.filter((t) => !routable(t.jobStatus) && t.jobStatus !== DONE_STATUS && t.jobStatus !== CANCELLED_STATUS).map((t) => t.jobStatus) };
    const k = `${s.day}|${s.crewId}`;
    if (!out.has(k)) out.set(k, []);
    out.get(k).push(stop);
  }
  return out;
}

// ---- stop order --------------------------------------------------------------
// Dispatch's own order when there is one (tickets in the order they were
// dragged into); otherwise morning windows first and afternoon windows last,
// and inside each the nearest stop next, starting from where the truck is.
// ePASS holds no stop order, so none is read from it.
//   seq  [ticket code]   the order Dispatch set for this lane-day, or null
export function orderStops(stops = [], { seq = null, origin = STORE } = {}) {
  const pos = new Map((seq || []).map((code, i) => [upper(code), i]));
  const at = (s) => { let best = Infinity; for (const t of s.tickets) { const i = pos.get(t.code); if (i != null && i < best) best = i; } return best; };
  const fixed = stops.filter((s) => at(s) !== Infinity).sort((a, b) => at(a) - at(b));
  const rest = stops.filter((s) => at(s) === Infinity);
  let cur = [...fixed].reverse().find((s) => s.lat != null) || null;
  cur = cur ? { lat: cur.lat, lng: cur.lng } : { ...origin };
  const nearest = (list) => {
    const out = [], left = [...list];
    while (left.length) {
      let bi = 0, bd = Infinity;
      left.forEach((s, i) => { const d = s.lat != null ? straightMiles(cur.lat, cur.lng, s.lat, s.lng) : 50 + num(s.allowanceMiles); if (d < bd - 1e-9 || (Math.abs(d - bd) <= 1e-9 && s.key < left[bi].key)) { bd = d; bi = i; } });
      const s = left.splice(bi, 1)[0]; out.push(s);
      if (s.lat != null) cur = { lat: s.lat, lng: s.lng };
    }
    return out;
  };
  const am = nearest(rest.filter((s) => s.window === "AM")), mid = nearest(rest.filter((s) => !s.window)), pm = nearest(rest.filter((s) => s.window === "PM"));
  return { stops: [...fixed, ...am, ...mid, ...pm], manual: fixed.length > 0 };
}

// ---- the clock ---------------------------------------------------------------
// -> { legs: [{ key, arrive, drive, miles }], back, drive, onsite, miles }   all in minutes after midnight / minutes
// A stop with no coordinates takes its allowance from the store instead of a
// drive from the stop before, and the truck is taken to stay where it was.
export function routeClock(ordered = [], { start = null, origin = STORE, policy = DEFAULT_POLICY } = {}) {
  const t = policy.transition;
  const from = start == null ? toMin(policy.routeStart) : start;
  let cur = { ...origin }, clock = from, drive = 0, onsite = 0, miles = 0, awayNoCoord = 0;
  const legs = [];
  for (const s of ordered) {
    let d, mi;
    if (s.lat != null) { mi = straightMiles(cur.lat, cur.lng, s.lat, s.lng) * t.roadFactor; d = t.fixedMinutes + (mi / t.mph) * 60; cur = { lat: s.lat, lng: s.lng }; awayNoCoord = 0; }
    else { d = num(s.allowance); mi = num(s.allowanceMiles); awayNoCoord = Math.max(0, d - t.fixedMinutes); }
    clock += d; drive += d; miles += mi;
    legs.push({ key: s.key, arrive: Math.round(clock), drive: Math.round(d), miles: r1(mi) });
    clock += num(s.onsite); onsite += num(s.onsite);
  }
  if (ordered.length) {
    const homeMiles = straightMiles(cur.lat, cur.lng, origin.lat, origin.lng) * t.roadFactor;
    const home = awayNoCoord || (homeMiles / t.mph) * 60;
    clock += home; drive += home; miles += awayNoCoord ? 0 : homeMiles;
  }
  return { legs, start: from, back: Math.round(clock), drive: Math.round(drive), onsite: Math.round(onsite), miles: r1(miles) };
}

// ---- one lane-day ------------------------------------------------------------
//   crew    the capacity engine's crewDay() result with .truck / .space from assignTrucks(), or null (not running)
//   stops   this lane-day's stops (any order)
//   seq     Dispatch's stop order, or null
//   names   (skillsetId) => name
//   today   so that product still to come is called out the day before it is due on a truck
// -> { stops (ordered, each with n / arrive / drive / miles / lacks), back, late, limit, issues: [{ level, text }], ... }
export function laneDay({ crew = null, stops = [], seq = null, policy = DEFAULT_POLICY, names = (id) => id, spaceOn = false, today = "" } = {}) {
  const origin = originOf(policy);
  const ordered = orderStops(stops, { seq, origin });
  const runs = Boolean(crew && crew.runs), counted = runs && !crew.short;
  const clock = routeClock(ordered.stops, { start: counted ? crew.start : null, origin, policy });
  const limit = counted && crew.end != null ? crew.end : toMin(policy.routeEnd);
  const late = ordered.stops.length > 0 && clock.back > limit;
  const have = new Set(counted ? crew.skills : []);
  const legOf = new Map(clock.legs.map((l) => [l.key, l]));
  const list = ordered.stops.map((s, i) => { const l = legOf.get(s.key); return { ...s, n: i + 1, arrive: l.arrive, drive: l.drive, miles: l.miles, lacks: counted ? s.skills.filter((id) => !have.has(id)) : [] }; });
  const points = r1(list.reduce((a, s) => a + s.points, 0));
  const truck = crew?.truck || null, space = truck && truck.usable ? num(crew.space) : 0;
  const issues = [];
  const say = (level, text) => issues.push({ level, text });
  const who = (rows) => { const n = rows.map((s) => s.customer.split(",")[0] || s.tickets[0].code); return `${n.slice(0, 3).join(", ")}${n.length > 3 ? ` and ${n.length - 3} more` : ""}`; };
  if (list.length && !crew) say("crit", "This crew does not run this day");
  else if (list.length && crew.off) say("crit", "Switched off for this day");
  if (crew && runs) {
    const out = (crew.members || []).filter((m) => !m.in);
    if (crew.short) say(list.length ? "crit" : "warn", `${(crew.members || []).filter((m) => m.in).length} of the ${crew.need} people it needs`);
    if (out.length) say("warn", `${out.map((m) => `${m.name} (${m.why})`).join(", ")} ${out.length === 1 ? "is" : "are"} out`);
  }
  const lacking = new Map();
  for (const s of list) for (const id of s.lacks) { if (!lacking.has(id)) lacking.set(id, []); lacking.get(id).push(s); }
  for (const [id, rows] of lacking) say("crit", `Crew lacks ${names(id)} (${who(rows)})`);
  if (points > 0 && crew && runs && spaceOn) {
    if (!truck) say("crit", "No truck");
    else if (!truck.usable) say("crit", `${truck.name} ${truck.why || "is not counted"}`);
    else if (points > space + 1e-6) say("crit", `Over the truck by ${r1(points - space)} pts (${points} of ${space})`);
  }
  // product: a D4 that is not all reserved, and a D2R whose product will not be here in time
  const unreserved = list.filter((s) => s.unreserved > 0), etaLate = list.filter((s) => s.etaLate);
  const soon = today ? addDays(today, 1) : "";
  const due = list.filter((s) => s.toCome > 0 && !s.etaLate && soon && s.day <= soon);
  if (unreserved.length) say("crit", `D4 without every serial reserved (${who(unreserved)})`);
  if (etaLate.length) say("crit", `Product due after the delivery date (${who(etaLate)})`);
  if (due.length) say("crit", `Still waiting on product (${who(due)})`);
  const cancelled = list.filter((s) => s.cancelled), off = list.filter((s) => s.offStatus.length);
  if (cancelled.length) say("crit", `Cancelled in ePASS (${who(cancelled)})`);
  if (off.length) say("warn", `Not D4 or D2R in ePASS (${who(off)})`);
  if (late) say("warn", `Back about ${clockText(clock.back)}, past ${clockText(limit)}`);
  return { stops: list, manual: ordered.manual, start: clock.start, back: list.length ? clock.back : null, limit, late, drive: clock.drive, onsite: clock.onsite, miles: clock.miles, points, space, spaceLeft: truck && truck.usable ? r1(space - points) : null,
    waiting: list.filter((s) => s.waiting).length, issues, worst: issues.some((x) => x.level === "crit") ? "crit" : issues.length ? "warn" : "" };
}
