// ---------------------------------------------------------------------------
// Approximate cargo space for the company vehicles, in Capacity points.
//
// Andrew, 12/3, with the list of vehicles in Samsara: "Can you do some research
// on the approximate point count? I'm looking for points as if 1 point is 1%
// of a 53' trailer. If you could load that against the vehicles for me, it
// would be a big help on the next deploy."
//
// One point is 1% of a 53-foot trailer, taken as 3,800 cubic feet, so a point
// is 38 cubic feet (the same figure Capacity uses: docs/dispatch/capacity-engine.md).
//
// These are estimates from published figures, not measurements. Where a body
// had to be assumed (a chassis cab is sold bare, a van comes in several
// lengths), `assumed` is true and `basis` says what was assumed and what the
// other choices come to. lib/fleet-postgres.js fills a vehicle's Capacity
// points from this list once, only where none has been entered, and marks it
// an estimate until someone changes or confirms it. docs/dispatch/truck-sizes.md
// has the sources.
// ---------------------------------------------------------------------------

// "b" (12/3): Andrew confirmed the F-650's 26 ft box and gave the F-450 bed lengths (9 ft; truck 4, GSW7862, 11 ft 4 in),
// and sent the fleet master sheet (unit names and VINs). The vans' lengths and roofs are now read from their VINs:
//   E-250       1FTNS2E… is the extended van, 1FTNE2E… the regular one
//   Transit     1FTNR2C… is the medium roof on the 148 in wheelbase
//   Transit Connect  NM0LS7… is the long wheelbase (NM0LS6… the short)
// A vehicle still carrying the first list's estimate is corrected to this one at the next deploy.
export const FLEET_ESTIMATE_VERSION = "2026-12-03b";
export const CUBIC_FEET_PER_POINT = 38;

// Each kind of body: the cubic feet it was sized from, the points that comes to (to the nearest half below 10,
// the nearest whole above), and what a person should know about the number.
export const FLEET_BODIES = {
  BOX_26: {
    cubicFeet: 1700, points: 45, assumed: false,
    basis: "26 ft box: about 1,700 cu ft inside (26 ft long, 8 ft wide, a little over 8 ft high). Rental 26 ft boxes run 1,682 to 1,800 cu ft."
  },
  OPEN_BED_9: {
    cubicFeet: 432, points: 11, assumed: true,
    basis: "Open 9 ft bed, about 8 ft wide, loaded to about 6 ft high: 432 cu ft. The width and the loading height are assumed."
  },
  OPEN_BED_11_4: {
    cubicFeet: 544, points: 14, assumed: true,
    basis: "Open 11 ft 4 in bed, about 8 ft wide, loaded to about 6 ft high: 544 cu ft. The width and the loading height are assumed."
  },
  E250_REGULAR: {
    cubicFeet: 237.8, points: 6.5, assumed: false,
    basis: "Regular-length cargo van (by its VIN): 238 cu ft (Ford's figure)."
  },
  E250_EXTENDED: {
    cubicFeet: 278.3, points: 7.5, assumed: false,
    basis: "Extended cargo van (by its VIN): 278 cu ft (Ford's figure)."
  },
  TRANSIT_148_MEDIUM: {
    cubicFeet: 357.1, points: 9.5, assumed: false,
    basis: "Transit 250, medium roof, 148 in wheelbase (by its VIN): 357 cu ft (Ford's figure)."
  },
  TRANSIT_CONNECT_LONG: {
    cubicFeet: 127.4, points: 3.5, assumed: false,
    basis: "Long-wheelbase cargo van (by its VIN): 127 cu ft behind the seats (Ford's figure)."
  },
  MAVERICK: {
    cubicFeet: 33.3, points: 1, assumed: false,
    basis: "4.5 ft bed, 33.3 cu ft (Ford's figure)."
  },
  F150_2021: {
    cubicFeet: 62.3, points: 1.5, assumed: true,
    basis: "Pickup bed: 53 cu ft with the 5.5 ft bed, 62 with the 6.5 ft. The 8 ft bed is 77 cu ft: 2."
  },
  F150_2014: {
    cubicFeet: 66, points: 1.5, assumed: true,
    basis: "Pickup bed, 6.5 ft assumed: about 66 cu ft. The 8 ft bed is 81 cu ft: 2."
  },
  F250_8FT: {
    cubicFeet: 78, points: 2, assumed: true,
    basis: "Pickup bed, 8 ft assumed: 78 cu ft. The 6¾ ft bed is 65 cu ft: 1.5."
  }
};

// The vehicles, by licence plate as Fleet Management has it from Samsara. `unit` is the name on the fleet master
// sheet (12/3). The last two Transit Connects are on that sheet but were not in Fleet Management on 12/3; they
// are sized if they turn up.
export const FLEET_CAPACITY_ESTIMATES = [
  { plate: "VJC9696", unit: "Box Truck", vehicle: "2022 Ford F-650", body: "BOX_26" },
  { plate: "PBR2277", unit: "Del 1", vehicle: "2021 Ford F-450", body: "OPEN_BED_9" },
  { plate: "WKS7238", unit: "Del 2", vehicle: "2025 Ford F-450", body: "OPEN_BED_9" },
  { plate: "DNL9911", unit: "Del 3", vehicle: "2015 Ford F-450", body: "OPEN_BED_9" },
  { plate: "GSW7862", unit: "Del 4", vehicle: "2015 Ford F-450", body: "OPEN_BED_11_4" }, // truck 4 (Andrew, 12/3)
  { plate: "PTN2007", unit: "Del 5", vehicle: "2021 Ford F-450", body: "OPEN_BED_9" },
  { plate: "PJK6480", unit: "Del 6", vehicle: "2021 Ford F-450", body: "OPEN_BED_9" },
  { plate: "GSW7867", unit: "SV 8", vehicle: "2015 Ford Transit", body: "TRANSIT_148_MEDIUM" },
  { plate: "HNN1264", unit: "CAB 1", vehicle: "2014 Ford E-250", body: "E250_EXTENDED" },
  { plate: "BH64589", unit: "SV 1", vehicle: "2012 Ford E-250", body: "E250_REGULAR" },
  { plate: "TWL8711", unit: "SV 3", vehicle: "2023 Ford Transit Connect", body: "TRANSIT_CONNECT_LONG" },
  { plate: "NYZ5823", unit: "SV 4", vehicle: "2020 Ford Transit Connect", body: "TRANSIT_CONNECT_LONG" },
  { plate: "TWL8712", unit: "SV 6", vehicle: "2023 Ford Transit Connect", body: "TRANSIT_CONNECT_LONG" },
  { plate: "LDZ1154", unit: "SV 9", vehicle: "2018 Ford Transit Connect", body: "TRANSIT_CONNECT_LONG" },
  { plate: "JWJ2918", unit: "Hot Shot", vehicle: "2017 Ford F-250", body: "F250_8FT" },
  { plate: "JWJ2397", unit: "HVAC 1", vehicle: "2017 Ford F-250", body: "F250_8FT" },
  { plate: "AK95276", unit: "Brown Truck", vehicle: "2002 Ford F-250", body: "F250_8FT" },
  { plate: "VBP7260", unit: "Warehouse Pickup", vehicle: "2023 Ford F-150", body: "F150_2021" },
  { plate: "DHW3593", unit: "HVAC 2", vehicle: "2014 Ford F-150", body: "F150_2014" },
  { plate: "WTT4021", unit: "Maverick 1", vehicle: "2025 Ford Maverick", body: "MAVERICK" },
  { plate: "XNK5016", unit: "Maverick 2", vehicle: "2026 Ford Maverick", body: "MAVERICK" },
  { plate: "YJR8260", unit: "Maverick 3", vehicle: "2026 Ford Maverick", body: "MAVERICK" },
  { plate: "YJR8567", unit: "", vehicle: "2026 Ford Maverick", body: "MAVERICK" }, // in Fleet Management, not on the fleet master sheet
  { plate: "NYZ5822", unit: "SV 5", vehicle: "2020 Ford Transit Connect", body: "TRANSIT_CONNECT_LONG" },
  { plate: "NTZ3039", unit: "SV 7", vehicle: "2020 Ford Transit Connect", body: "TRANSIT_CONNECT_LONG" }
];

// A plate as it is compared: letters and digits only, upper case.
export const plateKey = (plate) => String(plate || "").toUpperCase().replace(/[^A-Z0-9]/g, "");

// The list as rows ready to apply: { plate, vehicle, points, cubicFeet, basis, assumed }. A row whose body is not
// in the table, or whose plate is empty or repeated, is left out rather than guessed at.
export function fleetCapacityRows(list = FLEET_CAPACITY_ESTIMATES, bodies = FLEET_BODIES) {
  const seen = new Set(), out = [];
  for (const e of Array.isArray(list) ? list : []) {
    const plate = plateKey(e?.plate), b = bodies[e?.body];
    if (!plate || seen.has(plate) || !b || !(Number(b.points) > 0)) continue;
    seen.add(plate);
    out.push({ plate, unit: String(e.unit || ""), vehicle: String(e.vehicle || ""), body: String(e.body), points: Number(b.points), cubicFeet: Number(b.cubicFeet) || 0, basis: String(b.basis || ""), assumed: b.assumed === true });
  }
  return out;
}
export function fleetCapacityEstimate(plate, rows = fleetCapacityRows()) {
  const k = plateKey(plate);
  return (k && rows.find((r) => r.plate === k)) || null;
}
