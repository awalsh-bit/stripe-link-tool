// ---------------------------------------------------------------------------
// Capacity engine: the math (Andrew 12/2, from Agility_Scheduling_Codex_
// Handoff_v0_4 section 5 and Will's capacity-calibration-2026-11-11; the
// truck layer and NetSuite time the same day: "time, crew skillset, and
// vehicle are the parameters").
//
// Pure functions, no database. Given who is working, which crews they are
// in, which truck each crew has and what is booked, it says how much more
// each day can take: in minutes of crew time and in Points of truck space,
// overall and for each skillset.
//
//   person      a schedule day from Work Schedules, less approved Time Off
//   crew        named people for a date; its day is the hours they ALL work,
//               inside the route window, less the break and the buffer. That
//               is route time, not person-hours: three people on a 90-minute
//               job use 90 minutes of the crew's day.
//   truck       its own thing, given to a crew (standing, or for one date).
//               Its size is in Points; a crew with no truck can only take
//               work that has nothing to carry.
//   Points      the size of an item's box. 1 point = 1% of a 53-foot trailer
//               (about 38 cubic feet). From the item record; estimated until
//               the item has one.
//   stop        booked work at one address on one date: on-site minutes plus
//               a stop-change allowance (a fixed part and the drive), and the
//               Points of everything going there. Two orders at one address
//               are one stop.
//   skillsets   separate qualifications, not a ladder. A crew holds what its
//               people hold between them; a stop needs every skillset its
//               service lines call for.
//
// Time on site is the sum of NetSuite's minutes on each item on the order
// (a product line and a service line alike); a line NetSuite has no time for
// uses Agility's standard minutes. The September to November calibration
// curve is still here as a choice. It works from ePASS's own figure on each
// service code, called "units" in this file so that Points only ever means
// the size of a box.
//
// One crew's minutes are never counted twice because it holds several
// skillsets. Each day is solved as a flow: booked minutes are poured into
// the crews able to take them, and "room left for skillset X" is how much
// more X-work would still fit after that, letting other work move to other
// crews. Truck space is solved the same way, beside it, in Points. Both
// treat what they pour as divisible, so each is a ceiling on what fits, not
// a route or a load plan. Drive time is an allowance until routes exist;
// nothing here calls a map.
// ---------------------------------------------------------------------------

export const WEEK = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const CLOCK = /^([01]\d|2[0-3]):([0-5]\d)$/;
export const toMin = (t) => { const m = CLOCK.exec(String(t || "").trim()); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
export const toClock = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(Math.round(m) % 60).padStart(2, "0")}`;
export const clockText = (m) => { const h = Math.floor(m / 60), mm = Math.round(m) % 60; return `${h % 12 || 12}:${String(mm).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
export const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || "")) && !Number.isNaN(Date.parse(s + "T00:00:00Z")) && new Date(s + "T00:00:00Z").toISOString().slice(0, 10) === s;
export const weekdayOf = (iso) => WEEK[(new Date(iso + "T00:00:00Z").getUTCDay() + 6) % 7];
export const addDays = (iso, n) => new Date(Date.parse(iso + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
export function eachDay(from, to) { const out = []; for (let d = from; d <= to && out.length < 400; d = addDays(d, 1)) out.push(d); return out; }
// ePASS dates arrive as 2026-12-04 00:00:00 or 12/4/2026.
export function isoDay(v) {
  const s = String(v == null ? "" : v).trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s); if (m) return isDay(m[0]) ? m[0] : "";
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);
  const out = m ? `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}` : "";
  return isDay(out) ? out : "";
}
const r1 = (n) => Math.round(n * 10) / 10;
const num = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };

// ---- the policy: every number is a setting, these are where it starts ------
// The curve and the stop-change numbers are Will's ten-week calibration
// (9/1-11/11): 1-6 units 40 + 10 a unit, 7+ units 105 + 8 a unit; 35 minutes
// fixed per stop change plus road miles at 40 mph, road = straight line x 1.3;
// dock out 8:30, back by 5:00.
// The Points by product type are rough carton sizes at 38 cubic feet a point,
// used only for an item that has neither Points nor all three dimensions on
// its record. They are a starting guess, there to be changed.
export const DEFAULT_TYPE_POINTS = Object.freeze({
  RE: 1.5, REBI: 1.8, REUC: 0.4, REDRA: 0.4, RA: 0.7, RAPRO: 1.2, RADF: 0.9, CT: 0.2, OV: 0.6, MW: 0.2, DW: 0.4, WASH: 0.7, DR: 0.7, WD: 0.7, WDCOM: 0.8,
  VH: 0.3, IMUC: 0.4, CM: 0.3, GR: 0.7, ACC: 0, TRIMK: 0.1, PANEL: 0.2, PED: 0.3, GROUT: 0, default: 0.4
});
// The ePASS job statuses that hold time on a route and a truck (Andrew 12/2: "the only tickets that we are
// telling clients are holding time on routes/trucks are D2R and D4. everything else should be left out of the
// capacity engine"). D4: models reserved, date confirmed. D2R: routed before product arrival. A rule, not a setting.
export const HOLDING_STATUSES = Object.freeze(["D4", "D2R"]);
export const holdsTime = (status) => HOLDING_STATUSES.includes(String(status || "").trim().toUpperCase());
export const DEFAULT_POLICY = Object.freeze({
  departments: ["R", "S"],              // ePASS invoice types whose scheduled orders use the trucks
  routeStart: "08:30", routeEnd: "17:00",
  breakMinutes: 30, bufferMinutes: 15, minCrew: 2,
  onsite: { method: "netsuite", stopBase: 0, base: 40, perUnit: 10, breakUnits: 6, bigBase: 105, bigPerUnit: 8 },
  transition: { fixedMinutes: 35, mph: 40, roadFactor: 1.3, defaultMiles: 16, originLat: null, originLng: null, zipMilesAreRoad: false },
  // 1 point = 1% of a 53-foot trailer; at 3,800 cubic feet that is 38 cubic feet
  truck: { cubicFeetPerPoint: 38, boxAllowancePct: 20, loadsPerDay: 1, tightPoints: 5, typePoints: DEFAULT_TYPE_POINTS },
  tightMinutes: 90, horizonDays: 45,
  defaultSkillset: "",                  // a delivery with no service line on it needs this skillset ("" = none)
  unitsColumn: ""                       // the ePASS misc-charge column the curve reads ("" = find it: Points, DispatchUnits, DispatchPoints)
});
export const ONSITE_METHODS = {
  netsuite: "NetSuite's minutes on each item; Agility's standard minutes for a line NetSuite has no time for",
  curve: "The September to November calibration curve, from ePASS's own figure on each service code",
  standards: "Agility's standard minutes only",
  larger: "Whichever of those is largest"
};

// Clean a policy. strict = it is being saved: a bad value is an error with a
// sentence; otherwise a bad value falls back to the default.
export function normalizePolicy(input, { strict = false } = {}) {
  const src = input && typeof input === "object" ? input : {};
  const D = DEFAULT_POLICY, out = {};
  const bad = (msg, fallback) => { if (strict) throw new Error(msg); return fallback; };
  const n = (v, def, min, max, label) => { if (v == null || v === "") return def; const x = Number(v); return Number.isFinite(x) && x >= min && x <= max ? x : bad(`${label} must be between ${min} and ${max}.`, def); };
  const list = (v, def) => (Array.isArray(v) ? v : typeof v === "string" ? v.split(/[\s,]+/) : def).map((x) => String(x || "").trim().toUpperCase()).filter(Boolean).slice(0, 30);
  out.departments = list(src.departments, D.departments); if (!out.departments.length) out.departments = bad("Name at least one invoice type.", [...D.departments]);
  out.routeStart = toMin(src.routeStart) != null ? String(src.routeStart).trim() : src.routeStart ? bad("Route start must be a time.", D.routeStart) : D.routeStart;
  out.routeEnd = toMin(src.routeEnd) != null ? String(src.routeEnd).trim() : src.routeEnd ? bad("Back-by must be a time.", D.routeEnd) : D.routeEnd;
  if (toMin(out.routeEnd) <= toMin(out.routeStart)) { if (strict) throw new Error("Back-by has to be after the route start."); out.routeStart = D.routeStart; out.routeEnd = D.routeEnd; }
  out.breakMinutes = Math.round(n(src.breakMinutes, D.breakMinutes, 0, 120, "Break"));
  out.bufferMinutes = Math.round(n(src.bufferMinutes, D.bufferMinutes, 0, 180, "Buffer"));
  out.minCrew = Math.round(n(src.minCrew, D.minCrew, 1, 6, "Smallest crew"));
  const o = src.onsite && typeof src.onsite === "object" ? src.onsite : {};
  // Settings saved before 12/2 called the curve "points" and had it as the starting choice. Time now starts from
  // NetSuite's minutes, so that old value is read as the new starting choice; the curve is chosen under its own name.
  const method = o.method === "points" ? D.onsite.method : o.method;
  out.onsite = {
    method: Object.keys(ONSITE_METHODS).includes(method) ? method : D.onsite.method,
    stopBase: Math.round(n(o.stopBase, D.onsite.stopBase, 0, 240, "Minutes added to every stop")),
    base: n(o.base, D.onsite.base, 0, 600, "Curve: minutes before any units"), perUnit: n(o.perUnit ?? o.perPoint, D.onsite.perUnit, 0, 120, "Curve: minutes a unit"),
    breakUnits: n(o.breakUnits ?? o.breakPoint, D.onsite.breakUnits, 1, 60, "Curve: where big jobs start"),
    bigBase: n(o.bigBase, D.onsite.bigBase, 0, 900, "Curve: big-job base"), bigPerUnit: n(o.bigPerUnit ?? o.bigPerPoint, D.onsite.bigPerUnit, 0, 120, "Curve: big-job minutes a unit")
  };
  const t = src.transition && typeof src.transition === "object" ? src.transition : {};
  const coord = (v, min, max, label) => { if (v == null || v === "") return null; const x = Number(v); return Number.isFinite(x) && x >= min && x <= max && x !== 0 ? x : bad(`${label} is not a coordinate.`, null); };
  out.transition = {
    fixedMinutes: n(t.fixedMinutes, D.transition.fixedMinutes, 0, 180, "Stop change"), mph: n(t.mph, D.transition.mph, 5, 80, "Speed"),
    roadFactor: n(t.roadFactor, D.transition.roadFactor, 1, 3, "Road factor"), defaultMiles: n(t.defaultMiles, D.transition.defaultMiles, 0, 200, "Miles when the address is unknown"),
    originLat: coord(t.originLat, -90, 90, "Store latitude"), originLng: coord(t.originLng, -180, 180, "Store longitude"),
    // the delivery-area list's miles: straight-line unless this says they are already road miles
    zipMilesAreRoad: t.zipMilesAreRoad === true || t.zipMilesAreRoad === "true"
  };
  if ((out.transition.originLat == null) !== (out.transition.originLng == null)) { if (strict) throw new Error("Enter both the store's latitude and longitude, or neither."); out.transition.originLat = out.transition.originLng = null; }
  const k = src.truck && typeof src.truck === "object" ? src.truck : {};
  let types = null;
  if (k.typePoints && typeof k.typePoints === "object" && !Array.isArray(k.typePoints)) {
    types = {};
    for (const [rawKey, v] of Object.entries(k.typePoints).slice(0, 80)) {
      const key = String(rawKey).trim().toLowerCase() === "default" ? "default" : String(rawKey).trim().toUpperCase();
      const x = Number(v);
      if (!(key === "default" || /^[A-Z0-9-]{1,12}$/.test(key))) { bad(`${rawKey} is not a product type code.`, null); continue; }
      if (v === "" || v == null || !Number.isFinite(x) || x < 0 || x > 100) { bad(`Points for ${key} must be between 0 and 100.`, null); continue; }
      types[key] = Math.round(x * 100) / 100;
    }
  }
  out.truck = {
    cubicFeetPerPoint: n(k.cubicFeetPerPoint, D.truck.cubicFeetPerPoint, 10, 100, "Cubic feet in a point"),
    boxAllowancePct: n(k.boxAllowancePct, D.truck.boxAllowancePct, 0, 100, "Box allowance"),
    loadsPerDay: n(k.loadsPerDay, D.truck.loadsPerDay, 1, 4, "Loads a day"),
    tightPoints: n(k.tightPoints, D.truck.tightPoints, 0, 100, "Tight truck space"),
    typePoints: types || { ...D.truck.typePoints }
  };
  out.tightMinutes = Math.round(n(src.tightMinutes, D.tightMinutes, 0, 600, "Tight"));
  out.horizonDays = Math.round(n(src.horizonDays, D.horizonDays, 7, 180, "Days ahead"));
  out.defaultSkillset = String(src.defaultSkillset || "").slice(0, 40);
  out.unitsColumn = String(src.unitsColumn ?? src.pointsColumn ?? "").trim().slice(0, 60);
  return out;
}

// ---- one person on one date -------------------------------------------------
// state    { schedule, source } from Work Schedules (org-chart scheduleStateFor)
// timeOff  approved requests that cover the date: { startDate, endDate, startTime, endTime }
// -> { works, start, end (minutes past midnight), why, note, assumed }
export function personDay(state, date, timeOff = [], policy = DEFAULT_POLICY) {
  const schedule = state?.schedule || {}, wd = weekdayOf(date), d = schedule[wd];
  let start, end, assumed = false, note = "";
  // a whole day of approved time off is time off whatever the schedule says of that day
  const partOfDay = (t) => t.startDate === t.endDate && toMin(t.startTime) != null && toMin(t.endTime) != null && toMin(t.endTime) > toMin(t.startTime);
  if ((timeOff || []).some((t) => !partOfDay(t))) return { works: false, why: "time off" };
  if (!d) {
    // someone with a schedule has a day that isn't on it; someone with no schedule at all is assumed on route hours, weekdays
    if ((state?.source || "none") !== "none" || WEEK.some((k) => schedule[k])) return { works: false, why: "not scheduled" };
    if (wd === "sat" || wd === "sun") return { works: false, why: "no schedule on file" };
    start = toMin(policy.routeStart); end = toMin(policy.routeEnd); assumed = true; note = "no schedule on file, route hours assumed";
  } else if (d.off) return { works: false, why: "day off" };
  else {
    start = toMin(d.start); end = toMin(d.end);
    if (start == null || end == null || end <= start) return { works: false, why: "not scheduled" };
  }
  for (const t of timeOff || []) {
    const s = toMin(t.startTime), e = toMin(t.endTime);
    // part of the day: whichever piece of the day is left and longer
    const before = Math.min(end, s) - start, after = end - Math.max(start, e);
    if (before <= 0 && after <= 0) return { works: false, why: "time off" };
    if (before >= after) end = Math.min(end, s); else start = Math.max(start, e);
    note = `out ${clockText(s)} to ${clockText(e)}`;
  }
  return { works: true, start, end, why: "", note, assumed };
}

// ---- one crew on one date ---------------------------------------------------
// crew     { id, name, members: [code], days: [weekday], start, end, minPeople }
// override { off, members, start, end, note } for this date, or null
// people   Map code -> { name, skills: [id], canDrive, day: personDay() }
// taken    Set of codes already counted in an earlier crew today (a person is in one crew a day)
// Someone Dispatch names on a crew for one date counts even when their usual
// schedule has them off that day (a Saturday catch-up): Dispatch knows who is
// coming in. Approved time off still takes them out.
const OFF_SCHEDULE = new Set(["day off", "not scheduled", "no schedule on file"]);
export function crewDay(crew, override, date, people, policy = DEFAULT_POLICY, taken = new Set()) {
  const wd = weekdayOf(date);
  const standing = (crew.days || []).includes(wd);
  if (!override && !standing) return null;
  const base = { id: crew.id, name: crew.name, changed: Boolean(override), note: override?.note || "" };
  if (override?.off) return { ...base, runs: false, off: true, short: false, members: [], skills: [], budget: 0, gross: 0, warnings: [] };
  const named = Boolean(override?.members && override.members.length);
  const codes = [...new Set((named ? override.members : crew.members) || [])];
  const members = codes.map((code) => {
    const p = people.get(code);
    if (!p) return { code, name: code, in: false, why: "not on the roster" };
    if (taken.has(code)) return { code, name: p.name, in: false, why: "already on another crew today" };
    if (!p.day.works && named && OFF_SCHEDULE.has(p.day.why)) return { code, name: p.name, in: true, why: "", note: "outside their usual schedule", extra: true, start: null, end: null, canDrive: p.canDrive !== false, skills: p.skills || [] };
    return p.day.works ? { code, name: p.name, in: true, why: "", note: p.day.note || "", start: p.day.start, end: p.day.end, canDrive: p.canDrive !== false, skills: p.skills || [] } : { code, name: p.name, in: false, why: p.day.why };
  });
  const here = members.filter((m) => m.in);
  here.forEach((m) => taken.add(m.code));
  const need = Math.max(1, Number(crew.minPeople) || policy.minCrew);
  let start = toMin(override?.start) ?? toMin(crew.start) ?? toMin(policy.routeStart);
  let end = toMin(override?.end) ?? toMin(crew.end) ?? toMin(policy.routeEnd);
  for (const m of here) if (m.start != null) { start = Math.max(start, m.start); end = Math.min(end, m.end); }
  const gross = here.length ? Math.max(0, end - start) : 0;
  const short = here.length < need;
  const breakMin = gross > 300 ? policy.breakMinutes : 0;
  const budget = short ? 0 : Math.max(0, gross - breakMin - policy.bufferMinutes);
  const warnings = [];
  const out = members.filter((m) => !m.in);
  if (out.length) warnings.push(`${out.map((m) => `${m.name} (${m.why})`).join(", ")} ${out.length === 1 ? "is" : "are"} out`);
  if (short) warnings.push(here.length ? `Only ${here.length} of the ${need} it needs: not counted until someone is added for the day` : "Nobody is in: not counted");
  else if (!here.some((m) => m.canDrive)) warnings.push("Nobody on it is marked as a driver");
  if (!short && gross < 240) warnings.push(`A short day: ${clockText(start)} to ${clockText(end)}`);
  const extra = here.filter((m) => m.extra);
  if (extra.length) warnings.push(`${extra.map((m) => m.name).join(", ")} ${extra.length === 1 ? "is" : "are"} outside their usual schedule, and counted because Dispatch put them on for the day`);
  return {
    ...base, runs: true, off: false, short, need,
    members: members.map(({ code, name, in: isIn, why, note }) => ({ code, name, in: isIn, why: why || "", note: note || "" })),
    start: here.length ? start : null, end: here.length ? end : null, gross, breakMinutes: breakMin, bufferMinutes: short ? 0 : policy.bufferMinutes, budget,
    skills: [...new Set(here.flatMap((m) => m.skills))], warnings
  };
}

// ---- a truck for each crew --------------------------------------------------
// The truck is its own thing: it is given to a crew, as a standing pairing
// or for one date. A truck is with one crew a day; a crew a truck was moved
// away from goes without one unless it is given another.
//   crews     crewDay() results for the date (each gets .truck and .space)
//   standing  Map crewId -> vehicleId            the crew's usual truck
//   changes   Map crewId -> vehicleId | "none"   this date only
//   trucks    Map vehicleId -> { id, name, code, points, maxCrew, availability, active }
// A truck marked out of service in Fleet is not counted on any day; one in
// the shop is not counted today and is counted from tomorrow, with a note.
export function assignTrucks(crews, { standing = new Map(), changes = new Map(), trucks = new Map(), date = "", today = "", policy = DEFAULT_POLICY } = {}) {
  const taken = new Set();
  const give = (c, id, changed) => {
    const t = trucks.get(id);
    const label = t ? (t.code && t.name && t.code !== t.name ? `${t.code} ${t.name}` : t.code || t.name || "Truck") : "A truck no longer in Fleet";
    let usable = Boolean(t && t.active !== false), why = usable ? "" : "is no longer in Fleet Management", note = "";
    if (usable && t.availability === "out_of_service") { usable = false; why = "is marked out of service in Fleet Management"; }
    else if (usable && t.availability === "in_shop") { if (date <= today) { usable = false; why = "is in the shop"; } else note = "is marked in the shop in Fleet Management today and is counted from tomorrow on: give the crew another truck for the day if it will not be back"; }
    const points = t ? Math.max(0, num(t.points)) : 0;
    if (usable && !(points > 0)) { why = "has no size in Points yet"; }
    c.truck = { id, name: label, points, usable: usable && points > 0, why, changed };
    c.space = c.truck.usable ? r1(points * policy.truck.loadsPerDay) : 0;
    taken.add(id);
    if (!c.runs || c.short) return;
    if (why) c.warnings.push(`Its truck ${label} ${why}, so it can carry nothing`);
    if (note) c.warnings.push(`Its truck ${label} ${note}`);
    const people = (c.members || []).filter((m) => m.in).length;
    if (t && t.maxCrew > 0 && people > t.maxCrew) c.warnings.push(`${people} people are on it and ${label} seats ${t.maxCrew}`);
  };
  const live = crews.filter((c) => c && c.runs);
  // a truck put with a crew for the day goes there first, whoever usually has it
  for (const c of live) { const ch = changes.get(c.id); if (ch && ch !== "none") give(c, ch, true); }
  for (const c of live) {
    if (c.truck) continue;
    const ch = changes.get(c.id), id = standing.get(c.id);
    if (ch === "none") { c.truck = null; c.space = 0; c.truckNote = "no truck this day"; }
    else if (id && !taken.has(id)) give(c, id, false);
    else { c.truck = null; c.space = 0; c.truckNote = id ? "its truck is with another crew this day" : "no truck"; }
    if (!c.truck && !c.short) c.warnings.push(id && ch !== "none" ? "Its truck is with another crew this day, so it can carry nothing" : "It has no truck, so it can carry nothing");
  }
  return crews;
}

// ---- how long a stop takes, and how much room it needs ----------------------
export function unitsCurve(units, policy = DEFAULT_POLICY) {
  const o = policy.onsite, p = num(units);
  if (!(p > 0)) return 0;
  return Math.round(p <= o.breakUnits ? o.base + o.perUnit * p : o.bigBase + o.bigPerUnit * p);
}
// -> { minutes, from: "netsuite" | "curve" | "standards" | "none" }
//   itemMinutes       NetSuite's minutes on every line (a standard where NetSuite has none)
//   netsuiteLines     how many of those lines NetSuite had minutes for; at 0 the job is not a NetSuite-timed one
//   units             ePASS's figure, for the curve
//   standardsMinutes  Agility's standard minutes
export function onsiteMinutes({ itemMinutes = 0, netsuiteLines, units = 0, standardsMinutes = 0 } = {}, policy = DEFAULT_POLICY) {
  const o = policy.onsite;
  const byItems = netsuiteLines === 0 ? 0 : Math.round(Math.max(0, num(itemMinutes))), byCurve = unitsCurve(units, policy), byStd = Math.round(Math.max(0, num(standardsMinutes)));
  const A = { minutes: byItems > 0 ? byItems + o.stopBase : 0, from: "netsuite" }, B = { minutes: byCurve, from: "curve" }, C = { minutes: byStd, from: "standards" };
  // the chosen way first; a job it has nothing for falls to the next
  const order = o.method === "curve" ? [B, C, A] : o.method === "standards" ? [C, A, B] : o.method === "larger" ? [A, B, C].sort((x, y) => y.minutes - x.minutes) : [A, C, B];
  return order.find((x) => x.minutes > 0) || { minutes: 0, from: "none" };
}
export function straightMiles(lat1, lng1, lat2, lng2) {
  const rad = (d) => (d * Math.PI) / 180, R = 3958.8;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}
const coordOk = (lat, lng) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) > 0.5 && Math.abs(lng) > 0.5 && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
// The allowance for getting to a stop, before any route exists: the fixed
// cost of a stop change plus the drive from the store, one way. Where the
// miles come from, best first: the stop's coordinates (when the store's are
// set), the ZIP's miles from the store, the default.
// -> { minutes, miles (road), from: "coordinates" | "zip" | "default" }
export function transitionFor({ lat, lng, zipMiles } = {}, policy = DEFAULT_POLICY) {
  const t = policy.transition;
  let miles, from;
  if (coordOk(Number(lat), Number(lng)) && coordOk(Number(t.originLat), Number(t.originLng))) { miles = straightMiles(t.originLat, t.originLng, Number(lat), Number(lng)) * t.roadFactor; from = "coordinates"; }
  else if (zipMiles != null && Number.isFinite(Number(zipMiles)) && Number(zipMiles) >= 0) { miles = Number(zipMiles) * (t.zipMilesAreRoad ? 1 : t.roadFactor); from = "zip"; }
  else { miles = t.defaultMiles; from = "default"; }
  return { minutes: Math.round(t.fixedMinutes + (miles / t.mph) * 60), miles: r1(miles), from };
}
const prefixMatch = (table, code) => { const c = String(code || "").toUpperCase(); let best = null, len = 0; for (const k of Object.keys(table || {})) if (k !== "default" && c.startsWith(k.toUpperCase()) && k.length > len) { best = table[k]; len = k.length; } return best ?? table?.default ?? null; };
// The Points of one item's box, best answer first: the item record's Points;
// its three nominal dimensions (plus the box allowance) at so many cubic feet
// a point; the table by product type. An item with none of these has no size.
//   item         { points, width, height, depth } from the item record, or null
//   productCode  the line's ePASS product code
// -> { points, from: "item" | "dimensions" | "type" | "none" }
export function boxPoints(item, productCode, policy = DEFAULT_POLICY) {
  const k = policy.truck;
  if (item && num(item.points) > 0) return { points: num(item.points), from: "item" };
  if (item && item.points === 0) return { points: 0, from: "item" };   // the record says it takes no room
  if (item && num(item.width) > 0 && num(item.height) > 0 && num(item.depth) > 0) return { points: Math.round(((item.width * item.height * item.depth) / 1728) * (1 + k.boxAllowancePct / 100) / k.cubicFeetPerPoint * 100) / 100, from: "dimensions" };
  const byType = productCode ? prefixMatch(k.typePoints, productCode) : null;
  return byType != null && byType > 0 ? { points: num(byType), from: "type" } : { points: 0, from: byType === 0 ? "type" : "none" };
}

// ---- booked work: ePASS orders -> stops --------------------------------------
const SKILL_CLASSES = new Set(["INSTALL", "SURVEY", "DELIVERY"]);
export function stopAddressKey(a1, a2, zip) {
  const n = (s) => String(s || "").toUpperCase().replace(/[.,#]/g, " ").replace(/\bROAD\b/g, "RD").replace(/\bDRIVE\b/g, "DR").replace(/\bSTREET\b/g, "ST").replace(/\bLANE\b/g, "LN").replace(/\bAVENUE\b/g, "AVE").replace(/\bCOURT\b/g, "CT").replace(/\s+/g, " ").trim();
  return n(a1) ? `${n(a1)}|${n(a2)}|${String(zip || "").trim().slice(0, 5)}` : "";
}
// What one open order asks of a crew and of a truck.
//   order    { code, type, jobStatus, scheduleDate, customer, salesperson, address1, address2, city, zip, lat, lng }
//   lines    [{ model, productCode, description, qty }]          its product lines
//   misc     [{ code, description, qty, amount }]                its misc lines (services, parts, fees)
//   ctx      { master: Map code -> { units, minutes, description }   the ePASS service-code list
//              config, classify(line, rules)                        Dispatch Work's standards and line rules
//              codeSkill(code) -> { id } | null                     the skillset a service code calls for
//              item(model) -> { minutes, points, width, height, depth } | null    the NetSuite item record
//              serviceMinutes(code) -> minutes | null               the NetSuite minutes of the service that code is
//              policy }
export function orderWork(order, lines, misc, ctx) {
  const cfg = ctx.config || {}, std = cfg.install_standards || {}, del = cfg.delivery_types || {}, policy = ctx.policy || DEFAULT_POLICY;
  let units = 0, minutes = 0, deliveryBase = 0, products = 0, itemMinutes = 0, points = 0, pointsEst = 0, noSize = 0;
  const skills = new Set(), noSkill = [], services = [], boxes = [], timed = { netsuite: 0, standard: 0, none: 0 };
  // a line's minutes: NetSuite's when it has them, else the standard handed in
  const clock = (ns, fallback, qty) => { if (ns != null && ns >= 0) { itemMinutes += ns * qty; timed.netsuite++; } else if (fallback > 0) { itemMinutes += fallback * qty; timed.standard++; } else timed.none++; };
  for (const m of misc || []) {
    const code = String(m.code || "").trim().toUpperCase(), qty = num(m.qty, 1);
    if (!code || !(qty > 0)) continue;
    const info = ctx.master?.get(code) || {};
    const c = ctx.classify({ model: code, description: m.description || info.description || "", qty, amount: num(m.amount, 1), productCode: "" }, cfg.line_rules || []);
    const u = num(info.units) * qty;
    units += u;
    const ns = ctx.serviceMinutes ? ctx.serviceMinutes(code) : null;
    if (c.cls === "DELIVERY") { const base = num((del[code] || del.default || {}).minutes); deliveryBase = Math.max(deliveryBase, base); clock(ns, base, 1); }
    else if (c.cls === "INSTALL" || c.cls === "SURVEY") { const base = std[code.replace(/-F$/, "")]; const each = base != null ? num(base) : num(info.minutes) > 0 ? num(info.minutes) : num(std.default, 30); minutes += each * qty; clock(ns, each, qty); }
    else if (c.cls === "HAULAWAY") { minutes += 10 * qty; clock(ns, 10, qty); }
    else if (c.cls === "ACCESS") { const each = num(std[code] ?? std.STAIR, 20); minutes += each; clock(ns, each, 1); }
    if (!SKILL_CLASSES.has(c.cls)) continue;
    const sk = ctx.codeSkill ? ctx.codeSkill(code) : null;
    if (sk) skills.add(sk.id); else noSkill.push(code);
    services.push({ code, description: m.description || info.description || "", qty, units: r1(u), minutes: ns, cls: c.cls, skillset: sk?.id || "" });
  }
  for (const l of lines || []) {
    const qty = num(l.qty, 1), model = String(l.model || "").trim();
    if (!(qty > 0) || !model) continue;
    const productCode = String(l.productCode || "").toUpperCase();
    const c = ctx.classify({ model, description: l.description || "", qty, amount: 1, productCode }, cfg.line_rules || []);
    const item = ctx.item ? ctx.item(model) : null;
    const isProduct = c.cls === "PRODUCT";
    if (isProduct) { products += qty; const each = num((prefixMatch(cfg.product_standards, productCode) || {}).minutes); minutes += each * qty; clock(item?.minutes ?? null, each, qty); }
    else if (item && item.minutes != null) clock(item.minutes, 0, qty);
    if (!isProduct && c.cls !== "ACCESSORY") continue;   // a note or a discount line carries no box
    const box = boxPoints(item, productCode, policy);
    points += box.points * qty;
    if (box.from !== "item") pointsEst += box.points * qty;
    if (box.from === "none" && isProduct) noSize += qty;
    if (box.points > 0 || isProduct) boxes.push({ model, productCode, qty, points: r1(box.points * qty), from: box.from });
  }
  if (products && !deliveryBase) deliveryBase = num((del.default || {}).minutes);
  return { units: r1(units), standardsMinutes: Math.round(minutes), deliveryBase, itemMinutes: Math.round(itemMinutes), timed, points: r1(points), pointsEst: r1(pointsEst), noSize, boxes,
    products, skills: [...skills], noSkill: [...new Set(noSkill)], services, isWork: products > 0 || services.length > 0 };
}
// Scheduled orders -> stops by date. Orders at one address on one date are one stop.
//   feed  { orders, linesByInvoice: Map, miscByInvoice: Map }
//   ctx   orderWork's ctx plus { zipMiles(zip) }
// -> Map date -> [stop]
export function buildStops(feed, ctx) {
  const policy = ctx.policy || DEFAULT_POLICY;
  const byKey = new Map();
  for (const o of feed.orders || []) {
    const date = isoDay(o.scheduleDate);
    if (!date) continue;
    if (!policy.departments.includes(String(o.type || "").toUpperCase())) continue;
    if (!holdsTime(o.jobStatus)) continue;   // dated in any other status, it holds nothing
    const w = orderWork(o, feed.linesByInvoice?.get(o.code) || [], feed.miscByInvoice?.get(o.code) || [], ctx);
    if (!w.isWork) continue;
    const key = `${date}|${stopAddressKey(o.address1, o.address2, o.zip) || "ORDER " + o.code}`;
    let s = byKey.get(key);
    if (!s) { s = { key, date, tickets: [], customer: o.customer || "", address: [o.address1, o.address2].filter(Boolean).join(" "), city: o.city || "", zip: String(o.zip || "").slice(0, 5), lat: null, lng: null, units: 0, standards: 0, deliveryBase: 0, itemMinutes: 0, points: 0, pointsEst: 0, noSize: 0, products: 0,
      timed: { netsuite: 0, standard: 0, none: 0 }, skills: new Set(), noSkill: new Set(), services: [], boxes: [] }; byKey.set(key, s); }
    s.tickets.push({ code: o.code, type: o.type || "", jobStatus: o.jobStatus || "", customer: o.customer || "", salesperson: o.salesperson || "" });
    if (s.lat == null && coordOk(Number(o.lat), Number(o.lng))) { s.lat = Number(o.lat); s.lng = Number(o.lng); }
    s.units += w.units; s.standards += w.standardsMinutes; s.deliveryBase = Math.max(s.deliveryBase, w.deliveryBase); s.itemMinutes += w.itemMinutes; s.products += w.products;
    s.points += w.points; s.pointsEst += w.pointsEst; s.noSize += w.noSize;
    for (const k of Object.keys(s.timed)) s.timed[k] += w.timed[k];
    w.skills.forEach((x) => s.skills.add(x)); w.noSkill.forEach((x) => s.noSkill.add(x));
    s.services.push(...w.services.map((x) => ({ ...x, ticket: o.code })));
    s.boxes.push(...w.boxes.map((x) => ({ ...x, ticket: o.code })));
  }
  const out = new Map();
  for (const s of byKey.values()) {
    const skills = [...s.skills];
    if (!skills.length && policy.defaultSkillset) skills.push(policy.defaultSkillset);
    const standardsMinutes = s.standards + s.deliveryBase;
    const onsite = onsiteMinutes({ itemMinutes: s.itemMinutes, netsuiteLines: s.timed.netsuite, units: s.units, standardsMinutes }, policy);
    const travel = transitionFor({ lat: s.lat, lng: s.lng, zipMiles: ctx.zipMiles ? ctx.zipMiles(s.zip) : null }, policy);
    const stop = { key: s.key, date: s.date, tickets: s.tickets, customer: s.customer, address: s.address, city: s.city, zip: s.zip, units: r1(s.units), products: s.products, standardsMinutes, itemMinutes: s.itemMinutes, timed: s.timed,
      onsite: onsite.minutes, onsiteFrom: onsite.from, transition: travel.minutes, miles: travel.miles, milesFrom: travel.from, minutes: onsite.minutes + travel.minutes,
      points: r1(s.points), pointsEst: r1(s.pointsEst), noSize: s.noSize, skills, noSkill: [...s.noSkill], services: s.services, boxes: s.boxes };
    if (!out.has(s.date)) out.set(s.date, []);
    out.get(s.date).push(stop);
  }
  for (const list of out.values()) list.sort((a, b) => b.minutes - a.minutes || a.key.localeCompare(b.key));
  return out;
}

// ---- the day ---------------------------------------------------------------
// A small max flow (Edmonds-Karp). edges: [{ from, to, cap }] -> { total, flow: number per edge }
function maxFlow(n, edges, s, t) {
  const adj = Array.from({ length: n }, () => []), cap = [], to = [];
  for (const e of edges) { adj[e.from].push(cap.length); to.push(e.to); cap.push(e.cap); adj[e.to].push(cap.length); to.push(e.from); cap.push(0); }
  const start = cap.slice();
  let total = 0;
  for (let guard = 0; guard < 20000; guard++) {
    const prev = new Array(n).fill(-1), q = [s]; prev[s] = -2;
    for (let i = 0; i < q.length && prev[t] === -1; i++) for (const id of adj[q[i]]) if (cap[id] > 1e-7 && prev[to[id]] === -1) { prev[to[id]] = id; q.push(to[id]); }
    if (prev[t] === -1) break;
    let push = Infinity;
    for (let v = t; v !== s; v = to[prev[v] ^ 1]) push = Math.min(push, cap[prev[v]]);
    for (let v = t; v !== s; v = to[prev[v] ^ 1]) { cap[prev[v]] -= push; cap[prev[v] ^ 1] += push; }
    total += push;
  }
  return { total, flow: edges.map((_, i) => start[i * 2] - cap[i * 2]) };
}
const hasSkills = (node, skills) => node.any || (skills || []).every((s) => node.skills.has(s));

// The supply and demand of one day, before solving.
//   crews        crewDay() results, each with .space from assignTrucks()
//   stops        buildStops() stops for the date
//   blockers     [{ id, minutes, points, skillsets: [id] }]     holds that are still standing
//   adjustments  [{ id, scope: "crew" | "skillset" | "day", crewId, skillsetId, minutes }]
//   spaceOn      trucks are set up, so truck space is checked (until then only time is)
export function dayModel({ crews = [], stops = [], blockers = [], adjustments = [], spaceOn = false } = {}) {
  const nodes = [], demand = [], ignored = [];
  for (const c of crews) if (c && c.runs && !c.short && c.budget > 0) nodes.push({ id: c.id, name: c.name, kind: "crew", skills: new Set(c.skills), any: false, budget: c.budget, space: spaceOn ? Math.max(0, num(c.space)) : 0, truck: c.truck?.name || "" });
  for (const a of adjustments) {
    const m = Math.round(num(a.minutes));
    if (!m) continue;
    if (a.scope === "crew") { const node = nodes.find((x) => x.id === a.crewId); if (node) node.budget = Math.max(0, node.budget + m); else ignored.push(a.id); continue; }
    const skills = a.scope === "skillset" && a.skillsetId ? [a.skillsetId] : [];
    if (m > 0) nodes.push({ id: "adj:" + a.id, name: "Added by Dispatch", kind: "extra", skills: new Set(skills), any: !skills.length, budget: m, space: 0, truck: "" });
    else demand.push({ kind: "adjustment", ref: a.id, minutes: -m, points: 0, skills });
  }
  for (const s of stops) demand.push({ kind: "stop", ref: s.key, minutes: s.minutes, points: Math.max(0, num(s.points)), skills: s.skills || [] });
  for (const b of blockers) demand.push({ kind: "blocker", ref: b.id, minutes: Math.max(0, Math.round(num(b.minutes))), points: Math.max(0, num(b.points)), skills: b.skillsets || [] });
  return { nodes, demand, ignoredAdjustments: ignored, spaceOn };
}
// Pour the demand into the crews, in minutes ("time") or in Points ("space").
// probe = an extra, bottomless demand: how much of it gets through is the room left for that work.
//   time:  work that has something to carry can only go to a crew with a truck (when trucks are set up);
//          minutes Dispatch added by hand can take anything
//   space: only what has Points, only into trucks
function solve(model, dim = "time", probe = null) {
  const space = dim === "space";
  const nodes = space ? model.nodes.filter((nd) => nd.kind === "crew" && nd.space > 0) : model.nodes;
  const amount = (d) => (space ? d.points : d.minutes), capOf = (nd) => (space ? nd.space : nd.budget);
  const needsTruck = (d) => !space && model.spaceOn && d.points > 0;
  const takes = (nd, c) => hasSkills(nd, c.skills) && (!c.truck || nd.kind === "extra" || nd.space > 0);
  const classes = new Map();
  for (const d of model.demand) {
    if (!(amount(d) > 0)) continue;
    const skills = [...new Set(d.skills)].sort(), truck = needsTruck(d), k = skills.join("+") + (truck ? "|truck" : "");
    const c = classes.get(k) || { key: k, skills, truck, amount: 0 }; c.amount += amount(d); classes.set(k, c);
  }
  const list = [...classes.values()];
  const C = list.length, K = nodes.length, P = probe ? 1 : 0;
  const S = 0, T = 1 + C + P + K, edges = [];
  list.forEach((c, i) => edges.push({ from: S, to: 1 + i, cap: c.amount }));
  if (probe) edges.push({ from: S, to: 1 + C, cap: 1e9 });
  list.forEach((c, i) => nodes.forEach((nd, j) => { if (takes(nd, c)) edges.push({ from: 1 + i, to: 1 + C + P + j, cap: 1e9 }); }));
  if (probe) nodes.forEach((nd, j) => { if (takes(nd, { skills: probe.skills || [], truck: !space && model.spaceOn && Boolean(probe.truck) })) edges.push({ from: 1 + C, to: 1 + C + P + j, cap: 1e9 }); });
  const sinkAt = edges.length;
  nodes.forEach((nd, j) => edges.push({ from: 1 + C + P + j, to: T, cap: capOf(nd) }));
  // the booked work first, then the probe on top of it: so the probe never takes room booked work needs
  const first = maxFlow(T + 1, probe ? edges.map((e, i) => (i === C ? { ...e, cap: 0 } : e)) : edges, S, T);
  const placed = first.total;
  const withProbe = probe ? maxFlow(T + 1, edges, S, T).total : placed;
  return {
    placed, probe: probe ? Math.max(0, withProbe - placed) : 0, supply: nodes.reduce((a, nd) => a + capOf(nd), 0),
    classes: list.map((c, i) => ({ ...c, placed: first.flow[i], short: Math.max(0, c.amount - first.flow[i]) })),
    loads: new Map(nodes.map((nd, j) => [nd.id, first.flow[sinkAt + j]]))
  };
}
const statusOf = ({ supply, unplaced, remaining, tight }) => (unplaced > 0.05 ? "deficit" : supply <= 0 ? "none" : remaining <= 0.05 ? "full" : remaining < tight ? "tight" : "open");
export const STATUS_WORDS = { open: "Open", tight: "Tight", full: "Full", deficit: "Over", none: "No crew", notruck: "No truck", closed: "Closed" };
const RANK = { open: 0, tight: 1, full: 2, notruck: 2, deficit: 3 };
// One state from the two: whichever of time and truck space is worse.
const worst = (time, space) => (time === "none" || time === "closed" || !space ? { status: time, limit: "time" } : (RANK[space] ?? 0) > (RANK[time] ?? 0) ? { status: space, limit: "space" } : { status: time, limit: "time" });
const floor1 = (n) => Math.floor(n * 10 + 1e-6) / 10;

// Room left on a day for work needing these skillsets.
//   points > 0 asks for work that has something to carry
// -> { remaining (minutes), spaceRemaining (Points, null when trucks are not set up), largest, largestTruck, crews }
export function remainingFor(input, skills = [], points = 0) {
  const model = input.nodes ? input : dayModel(input);
  const carry = model.spaceOn && points > 0;
  const able = model.nodes.filter((nd) => hasSkills(nd, skills) && (!carry || nd.kind === "extra" || nd.space > 0));
  const trucks = model.nodes.filter((nd) => nd.kind === "crew" && nd.space > 0 && hasSkills(nd, skills));
  return {
    remaining: Math.floor(solve(model, "time", { skills, truck: carry }).probe + 1e-6), largest: able.reduce((m, nd) => Math.max(m, nd.budget), 0),
    spaceRemaining: model.spaceOn ? floor1(solve(model, "space", { skills }).probe) : null, largestTruck: trucks.reduce((m, nd) => Math.max(m, nd.space), 0),
    crews: able.filter((nd) => nd.kind === "crew").map((nd) => nd.name)
  };
}
// Everything about one day.
//   skillsets  [{ id, name }]   every skillset, so each gets a line even with nothing booked
export function computeDay({ date, closed = "", crews = [], stops = [], blockers = [], adjustments = [], skillsets = [], spaceOn = false, policy = DEFAULT_POLICY } = {}) {
  const model = dayModel({ crews, stops, blockers, adjustments, spaceOn });
  const base = solve(model, "time");
  const sum = (list, f) => list.reduce((a, x) => a + f(x), 0);
  const supply = sum(model.nodes, (nd) => nd.budget);
  const booked = sum(stops, (s) => s.minutes), held = sum(blockers, (b) => Math.max(0, Math.round(num(b.minutes)))), reduced = sum(model.demand.filter((d) => d.kind === "adjustment"), (d) => d.minutes);
  const demand = booked + held + reduced, placed = Math.round(base.placed), unplaced = Math.max(0, Math.round(demand - base.placed));
  const remaining = Math.max(0, Math.round(supply - base.placed));
  const timeStatus = closed ? "closed" : statusOf({ supply, unplaced, remaining, tight: policy.tightMinutes });
  // truck space, beside it
  let space = null, sp = null;
  if (spaceOn) {
    sp = solve(model, "space");
    const sBooked = r1(sum(stops, (s) => Math.max(0, num(s.points)))), sHeld = r1(sum(blockers, (b) => Math.max(0, num(b.points))));
    const sUnplaced = r1(Math.max(0, sBooked + sHeld - sp.placed)), sRemaining = floor1(Math.max(0, sp.supply - sp.placed));
    const anyCrew = model.nodes.some((nd) => nd.kind === "crew");
    space = { supply: r1(sp.supply), booked: sBooked, held: sHeld, placed: r1(sp.placed), unplaced: sUnplaced, remaining: sRemaining,
      status: closed ? "closed" : sUnplaced > 0.05 ? "deficit" : sp.supply <= 0 ? (anyCrew ? "notruck" : "none") : statusOf({ supply: sp.supply, unplaced: sUnplaced, remaining: sRemaining, tight: policy.truck.tightPoints }),
      estimated: r1(sum(stops, (s) => Math.max(0, num(s.pointsEst)))), noSize: sum(stops, (s) => s.noSize || 0) };
  }
  const day = worst(timeStatus, space && space.status !== "none" ? space.status : null);
  const perSkill = skillsets.map((sk) => {
    const able = model.nodes.filter((nd) => hasSkills(nd, [sk.id]));
    const capable = sum(able, (nd) => nd.budget);
    const wants = base.classes.filter((c) => c.skills.includes(sk.id));
    const short = Math.round(sum(wants, (c) => c.short));
    const rem = capable > 0 ? Math.floor(solve(model, "time", { skills: [sk.id], truck: false }).probe + 1e-6) : 0;
    const tStatus = closed ? "closed" : statusOf({ supply: capable, unplaced: short, remaining: rem, tight: policy.tightMinutes });
    let kSpace = null;
    if (spaceOn) {
      const trucks = able.filter((nd) => nd.kind === "crew" && nd.space > 0), cap = sum(trucks, (nd) => nd.space);
      const sWants = sp.classes.filter((c) => c.skills.includes(sk.id)), sShort = r1(sum(sWants, (c) => c.short));
      const sRem = cap > 0 ? floor1(solve(model, "space", { skills: [sk.id] }).probe) : 0;
      kSpace = { capable: r1(cap), trucks: trucks.length, booked: r1(sum(sWants, (c) => c.amount)), short: sShort, remaining: sRem,
        status: closed ? "closed" : sShort > 0.05 ? "deficit" : cap <= 0 ? (able.some((nd) => nd.kind === "crew") ? "notruck" : "none") : statusOf({ supply: cap, unplaced: sShort, remaining: sRem, tight: policy.truck.tightPoints }) };
    }
    const both = worst(tStatus, kSpace && kSpace.status !== "none" ? kSpace.status : null);
    return { id: sk.id, name: sk.name, group: sk.group || "", capable: Math.round(capable), crews: able.filter((nd) => nd.kind === "crew").length, booked: Math.round(sum(wants, (c) => c.amount)), short, remaining: rem,
      timeStatus: tStatus, status: both.status, limit: both.limit, space: kSpace };
  });
  const warnings = [];
  for (const c of crews) if (c && c.runs) for (const w of c.warnings || []) warnings.push(`${c.name}: ${w}`);
  const noSkill = [...new Set(stops.flatMap((s) => s.noSkill || []))];
  if (noSkill.length) warnings.push(`${noSkill.length === 1 ? "A service code on" : noSkill.length + " service codes on"} today's orders ${noSkill.length === 1 ? "has" : "have"} no skillset (${noSkill.slice(0, 6).join(", ")}${noSkill.length > 6 ? "…" : ""}): any crew is assumed able`);
  if (model.ignoredAdjustments.length) warnings.push("An adjustment is on a crew that is not running this day, so it changes nothing");
  if (space && space.noSize) warnings.push(`${space.noSize} ${space.noSize === 1 ? "item" : "items"} on today's orders ${space.noSize === 1 ? "has" : "have"} no size on file, so ${space.noSize === 1 ? "it takes" : "they take"} no truck space here`);
  return {
    date, weekday: weekdayOf(date), closed, status: day.status, limit: day.limit, timeStatus, supply: Math.round(supply), booked, held, reduced, demand, placed, unplaced, remaining, space,
    stops: stops.length, blockers: blockers.length,
    crews: crews.filter(Boolean).map((c) => ({ ...c, load: Math.round(base.loads.get(c.id) || 0) })),
    extras: model.nodes.filter((nd) => nd.kind === "extra").map((nd) => ({ id: nd.id, minutes: nd.budget, skills: [...nd.skills] })),
    skillsets: perSkill,
    shortfalls: [...base.classes.filter((c) => c.short > 0.5).map((c) => ({ skills: c.skills, minutes: Math.round(c.short), truck: c.truck })), ...(sp ? sp.classes.filter((c) => c.short > 0.05).map((c) => ({ skills: c.skills, points: r1(c.short) })) : [])],
    warnings
  };
}
// Would a job fit on a day? It needs room for its minutes among the crews
// holding every skillset it calls for; room for its Points in those crews'
// trucks; and one of those crews with both a day long enough and a truck big
// enough for it on its own (a job is not shared between crews).
// why: "" | "skills" | "notruck" | "long" | "big" | "pair" | "time" | "space"
export function jobFit(input, { minutes, points = 0, skills = [] } = {}, policy = DEFAULT_POLICY) {
  const model = dayModel(input);
  const need = Math.max(0, Math.round(num(minutes))), box = Math.max(0, num(points)), carry = model.spaceOn && box > 0;
  const r = remainingFor(model, skills, box);
  const skilled = model.nodes.filter((nd) => hasSkills(nd, skills));
  const withTruck = skilled.filter((nd) => nd.kind === "crew" && nd.space > 0);
  const pool = carry ? withTruck : skilled;
  const longEnough = pool.filter((nd) => nd.budget >= need), bigEnough = pool.filter((nd) => !carry || nd.space >= box - 1e-6);
  const one = longEnough.filter((nd) => bigEnough.includes(nd));
  const largest = pool.reduce((m, nd) => Math.max(m, nd.budget), 0), largestTruck = withTruck.reduce((m, nd) => Math.max(m, nd.space), 0);
  const why = !(need > 0) ? "time" : !skilled.length ? "skills" : carry && !withTruck.length ? "notruck" : !longEnough.length ? "long" : !bigEnough.length ? "big" : !one.length ? "pair"
    : r.remaining < need ? "time" : carry && r.spaceRemaining < box - 1e-6 ? "space" : "";
  const fits = !why;
  return { fits, why, remaining: r.remaining, after: Math.max(0, r.remaining - need), largest: Math.round(largest), crews: (fits ? one : pool).filter((nd) => nd.kind === "crew").map((nd) => nd.name),
    spaceRemaining: r.spaceRemaining, spaceAfter: r.spaceRemaining == null ? null : r1(Math.max(0, r.spaceRemaining - box)), largestTruck: r1(largestTruck),
    tight: fits && (r.remaining - need < policy.tightMinutes || (carry && r.spaceRemaining - box < policy.truck.tightPoints)) };
}
