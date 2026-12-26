// Scope of work for what the shop sells alongside an appliance.
//
// Andrew, 12/22: "We need to build a popup drawer for each installation, delivery, and connector to explain the
// exact inclusions and exclusions (scope of work) so clients know what they are getting. I'd love if it was a few
// bullets so it is easy to scan. We need these to be in place for in cart and in the checkout screen."
//
// Each item has two short lists, Included and Not included, kept on Services, Connectors & Accessories.
// A CLIENT ONLY EVER SEES A LIST A PERSON AT WILSON HAS APPROVED. Until an item has one, the Services page shows a
// draft, written here from the item's name and kind (Andrew chose "Draft them for me": "clients see nothing until
// someone approves it"). A draft is a starting point for a person to correct. It is never stored and never sent
// to a client, and nothing in it is Wilson's word until someone saves it with "Show to clients" ticked.
//
// The item's id is the add-on's id, as the checkout and /api/shop/services use it. Three more ids stand for the
// lines that are not add-ons: "delivery", "pickup" and "uncrate".
import { getPostgresPool } from "./data-postgres.js";

export const SCOPE_MAX_BULLETS = 8, SCOPE_MAX_LENGTH = 160;
export const SCOPE_FIXED_IDS = ["delivery", "pickup", "uncrate"];
const say = (message) => Object.assign(new Error(message), { plain: true });

let ready = null;
async function db() {
  const pool = await getPostgresPool();
  if (!ready) {
    ready = pool.query(`CREATE TABLE IF NOT EXISTS shop_scope (
      item_id TEXT PRIMARY KEY,
      included JSONB NOT NULL DEFAULT '[]',
      excluded JSONB NOT NULL DEFAULT '[]',
      approved BOOLEAN NOT NULL DEFAULT FALSE,
      updated_by TEXT NOT NULL DEFAULT '',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      approved_by TEXT NOT NULL DEFAULT '',
      approved_at TIMESTAMPTZ)`).catch((err) => { ready = null; throw err; });
  }
  await ready;
  return pool;
}

// One bullet per line, or a list. Marks a person types in front of a bullet come off; markup never goes in.
export function cleanBullets(value) {
  const lines = Array.isArray(value) ? value : String(value ?? "").split(/\r?\n/);
  const out = [];
  for (const raw of lines) {
    const line = String(raw ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/^\s*(?:[-*•·–—]+|\d+[.)])\s*/, "").replace(/\s+/g, " ").trim();
    if (!line) continue;
    if (line.length > SCOPE_MAX_LENGTH) throw say(`Keep each bullet to ${SCOPE_MAX_LENGTH} characters: "${line.slice(0, 40)}…" is longer.`);
    if (!out.includes(line)) out.push(line);
  }
  if (out.length > SCOPE_MAX_BULLETS) throw say(`A few bullets are easier to scan: keep each list to ${SCOPE_MAX_BULLETS}.`);
  return out;
}
const cleanId = (id) => { const s = String(id ?? "").trim(); return s && s.length <= 160 && !/[\u0000-\u001f<>"]/.test(s) ? s : ""; };

// ---- drafts ---------------------------------------------------------------------------------------------------
// Written from the name alone, so every line is a guess at Wilson's terms for a person to correct.
const NO_NEW_LINES = "New or relocated water, gas, drain or electrical lines";
const NO_CARPENTRY = "Changes to cabinets, countertops, flooring or walls";
const NO_REPAIRS = "Repair of an existing valve, outlet, duct or wiring that is not safe to connect to";
const TEST = "A full test, and a walk through the controls with you";
const DRAFTS = [
  [/gas conversion/, ["Conversion between natural gas and LP with the manufacturer's kit", "Burner and regulator adjustment", "A leak check and a test of every burner"],
    ["The conversion kit, when the manufacturer does not pack one with the appliance", "Gas line, tank or regulator work in the home", "Installation of the appliance itself, which is its own service"]],
  [/door reversal/, ["The door swing reversed, with the handles and hinges refitted", "A check that the door seals and closes properly"],
    ["Models whose doors the manufacturer does not allow to be reversed", "Custom panels or handles made for the original swing"]],
  [/stacking kit/, ["The stacking kit fitted, and the dryer secured on top of the washer", "Both machines levelled and tested"],
    ["The stacking kit itself, which is its own line", "Installation of the washer and dryer, which are their own services", NO_NEW_LINES]],
  [/pedestal/, ["The pedestal attached and the machine set on it and levelled", "A test for vibration on a spin cycle"],
    ["The pedestal itself, which is its own line", "Installation of the washer or dryer, which is its own service"]],
  [/side vent/, ["The dryer's exhaust moved to the side opening with the manufacturer's kit", "Connection to the existing vent at the new position"],
    ["A new vent run, wall cap or roof cap", "The side-vent kit, when it is not on your order", "Installation of the dryer, which is its own service"]],
  [/dish ?drawer|dishwasher/, ["The dishwasher set into the existing opening, levelled and secured", "Connection to the existing water supply, drain and power under the sink", "A test cycle and a check for leaks"],
    [NO_NEW_LINES, NO_CARPENTRY, "The install kit, which is its own line when one is needed"]],
  [/over[- ]the[- ]range/, ["The microwave mounted to the wall and the cabinet above the range", "Connection to the existing outlet in the cabinet", "Connection to the existing vent duct, or set to recirculate", TEST],
    ["A new outlet, duct, wall cap or roof cap", NO_CARPENTRY]],
  [/microwave.*countertop|countertop.*microwave/, ["The microwave unboxed, set on your counter and plugged in", "A test that it heats"], ["Trim kits and built-in fitting", "A new outlet"]],
  [/microwave/, ["The microwave fitted into the existing opening and secured", "The trim kit fitted, when one is on your order", "Connection to the existing outlet", TEST],
    ["Altering the cabinet opening", "A new outlet or circuit", "The trim kit itself, which is its own line"]],
  [/pizza.*countertop/, ["The oven unboxed, set in place and connected to the existing outlet", "A first heat-up and a walk through the controls"], ["A new outlet or circuit", "A stand or cart, unless it is on your order"]],
  [/cooktop|rangetop/, ["The cooktop set into the existing cutout and secured", "Connection to the existing gas or electrical supply, with a leak check on gas", "A test of every burner or element"],
    ["Cutting or enlarging the countertop", "A new gas line, shutoff valve or electrical circuit", "Conversion between natural gas and LP, which is its own service"]],
  [/range/, ["The range set in place, levelled, and its anti-tip bracket fitted", "Connection to the existing outlet or gas shutoff, with a leak check on gas", "A test of every burner and the oven"],
    ["A new gas line, shutoff valve or outlet", "The cord or gas kit, which is its own line", "Conversion between natural gas and LP, which is its own service", NO_CARPENTRY]],
  [/oven/, ["The oven set into the existing cabinet opening and secured", "Connection to the existing electrical supply, and to the water line on a plumbed model", TEST],
    ["Altering the cabinet opening", "A new circuit, junction box or water line", NO_REPAIRS]],
  [/hood|downdraft|liner|insert/, ["The hood mounted at the existing location", "Connection to the existing duct and power", "A test of the fan and the lights"],
    ["New ductwork, wall caps or roof caps", "A new outlet or circuit", "Changes to cabinets, tile or the ceiling", "Duct covers and extensions that are not on your order"]],
  [/ice machine/, ["The ice machine set into the existing opening and levelled", "Connection to the existing water line, drain and outlet", "A first cycle, and a check for leaks"],
    ["A new water line, drain or outlet", "A drain pump, unless it is on your order", "A custom panel, unless the service you chose is the one with a panel"]],
  [/refrigerat|freezer|wine|beverage/, ["The refrigerator set in place and levelled, with its doors adjusted", "Connection to the existing water line for ice and water", "Doors taken off and refitted when that is what it takes to bring it in", "A check that it is cooling before we leave"],
    ["A new water line or shutoff valve", "The water supply line, which is its own line", "Building or altering the opening", "Making or finishing custom panels"]],
  [/washer/, ["The washer set in place and levelled", "Connection to the existing water valves and drain", "A test cycle and a check for leaks"],
    ["New valves, a new drain or a new outlet", "Fill hoses, which are their own line", "A drain pan, unless it is on your order"]],
  [/dryer/, ["The dryer set in place and levelled", "Connection to the existing vent, and to the existing outlet or gas shutoff", "A test that it heats and exhausts"],
    ["A new vent run, gas line or outlet", "The cord and vent kit, which are their own lines", "Cleaning or repair of the existing vent"]],
  [/grill|sideburner|side burner|access door|drawer.*outdoor|outdoor/, ["The unit set into the existing island cutout", "Connection to the existing gas line, with a leak check", "A test of every burner"],
    ["Building, cutting or finishing the island", "A new gas line, regulator or electrical circuit", "Conversion between natural gas and LP, which is its own service"]],
  [/coffee/, ["The coffee system fitted into the existing opening and secured", "Connection to the existing outlet, and to the water line on a plumbed model", "A first brew and a walk through the controls"],
    ["Altering the cabinet opening", "A new water line, outlet or circuit"]],
  [/warming drawer|vacuum/, ["The drawer fitted into the existing opening and secured", "Connection to the existing outlet", TEST],
    ["Altering the cabinet opening", "A new outlet or circuit", "A custom panel, unless the service you chose is the one with a panel"]],
  [/cabinet/, ["The cabinets set in place, levelled and joined", "Doors and drawers adjusted"], ["Countertops, and cutting them", "Gas, water and electrical connections", "Masonry or framing"]]
];
const WITH_PANEL = "Your custom panel and handle fitted and aligned";
const INSTALL_FALLBACK = [["The appliance unboxed and checked for damage", "Set in place, levelled and secured", "Connection to the existing supply that is ready for it", TEST], [NO_NEW_LINES, NO_CARPENTRY, NO_REPAIRS]];
const FIXED_DRAFTS = {
  delivery: [["Delivery into the room you choose", "Each appliance unboxed, checked and set in place", "The appliance it replaces taken away", "All of our packaging taken away"],
    ["Installation and connections, unless they are on your order", "Disconnecting a gas or hard-wired appliance that is being replaced", "Moving furniture or other appliances", "Taking away appliances that are not being replaced"]],
  pickup: [["Your order held for you and ready on the day you choose", "Help loading it into your vehicle"],
    ["Delivery, unboxing and installation", "Taking away the appliance it replaces", "Straps, blankets and a vehicle suited to the load"]],
  uncrate: [["The appliance unboxed and checked for damage", "Set in the place you choose", "Our packaging taken away"],
    ["Connecting water, gas, power or venting", "Fitting into cabinetry, trim or panels", "Testing the appliance"]]
};
// { included, excluded } for an item nobody has written a scope for. Nothing for an accessory: Andrew asked for
// installations, delivery and connectors, and a product's own description says what it is.
export function draftScope({ id = "", name = "", kind = "" } = {}) {
  if (FIXED_DRAFTS[id]) return { included: [...FIXED_DRAFTS[id][0]], excluded: [...FIXED_DRAFTS[id][1]] };
  const n = String(name || "").toLowerCase();
  if (kind === "connector") {
    return { included: ["One new part, matched to your appliance and connection", "Fitted during your installation, when installation is on your order"],
      excluded: ["The labor to connect it, when no installation is on your order", "Changes to the outlet, valve or duct it connects to"] };
  }
  if (kind !== "service") return { included: [], excluded: [] };
  const hit = DRAFTS.find(([test]) => test.test(n));
  const [inc, exc] = hit ? [hit[1], hit[2]] : INSTALL_FALLBACK;
  const included = [...inc], excluded = [...exc];
  if (/with panel/.test(n) && !/no panel/.test(n)) { included.splice(Math.min(2, included.length), 0, WITH_PANEL); const i = excluded.findIndex((x) => /custom panel/i.test(x)); if (i >= 0) excluded.splice(i, 1); if (!excluded.some((x) => /making/i.test(x))) excluded.push("Making or finishing the panel itself"); }
  return { included: included.slice(0, SCOPE_MAX_BULLETS), excluded: excluded.slice(0, SCOPE_MAX_BULLETS) };
}

// ---- what is kept ---------------------------------------------------------------------------------------------
const shape = (r) => ({ included: Array.isArray(r.included) ? r.included : [], excluded: Array.isArray(r.excluded) ? r.excluded : [], approved: r.approved === true,
  updatedBy: r.updated_by || "", updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : null });
async function savedScopes() {
  const pool = await db();
  return new Map((await pool.query(`SELECT item_id, included, excluded, approved, updated_by, updated_at FROM shop_scope`)).rows.map((r) => [r.item_id, shape(r)]));
}
// For the Services page: every item it names, with what is saved for it or, where nothing is, a draft.
//   status: "shown" (clients see it) | "saved" (written, not shown) | "draft" (nobody has written one) | "none"
export async function listScopes(items) {
  const saved = await savedScopes();
  return (Array.isArray(items) ? items : []).slice(0, 2000).map((it) => {
    const id = cleanId(it?.id); if (!id) return null;
    const name = String(it?.name || id).slice(0, 160), kind = String(it?.kind || "").slice(0, 20);
    const s = saved.get(id);
    if (s) return { id, name, kind, ...s, draft: false, status: s.approved && s.included.length ? "shown" : "saved" };
    const d = draftScope({ id, name, kind });
    return { id, name, kind, ...d, approved: false, draft: true, updatedBy: "", updatedAt: null, status: d.included.length || d.excluded.length ? "draft" : "none" };
  }).filter(Boolean);
}
// Save an item's two lists. "Show to clients" needs at least one Included bullet.
export async function saveScope({ id, included, excluded, approved, by = "" }) {
  const itemId = cleanId(id);
  if (!itemId) throw say("Pick an item.");
  const inc = cleanBullets(included), exc = cleanBullets(excluded), show = approved === true;
  if (show && !inc.length) throw say("Add at least one Included bullet before showing it to clients.");
  const pool = await db(), who = String(by || "").slice(0, 120);
  const before = (await pool.query(`SELECT included, excluded, approved FROM shop_scope WHERE item_id = $1`, [itemId])).rows[0] || null;
  const row = (await pool.query(`INSERT INTO shop_scope (item_id, included, excluded, approved, updated_by, updated_at, approved_by, approved_at)
    VALUES ($1, $2::jsonb, $3::jsonb, $4, $5, NOW(), CASE WHEN $4 THEN $5 ELSE '' END, CASE WHEN $4 THEN NOW() ELSE NULL END)
    ON CONFLICT (item_id) DO UPDATE SET included = EXCLUDED.included, excluded = EXCLUDED.excluded, approved = EXCLUDED.approved, updated_by = EXCLUDED.updated_by, updated_at = NOW(),
      approved_by = CASE WHEN EXCLUDED.approved AND NOT shop_scope.approved THEN EXCLUDED.updated_by WHEN EXCLUDED.approved THEN shop_scope.approved_by ELSE '' END,
      approved_at = CASE WHEN EXCLUDED.approved AND NOT shop_scope.approved THEN NOW() WHEN EXCLUDED.approved THEN shop_scope.approved_at ELSE NULL END
    RETURNING item_id, included, excluded, approved, updated_by, updated_at`, [itemId, JSON.stringify(inc), JSON.stringify(exc), show, who])).rows[0];
  const was = before ? shape(before) : null;
  return { id: itemId, ...shape(row), draft: false, status: show ? "shown" : "saved",
    changed: !was || was.approved !== show || JSON.stringify(was.included) !== JSON.stringify(inc) || JSON.stringify(was.excluded) !== JSON.stringify(exc), wasShown: Boolean(was?.approved) };
}
// What a client may be shown: approved lists only, by item id. Never a draft.
export async function clientScopes() {
  const out = {};
  for (const [id, s] of await savedScopes()) if (s.approved && s.included.length) out[id] = { included: s.included, excluded: s.excluded };
  return out;
}
