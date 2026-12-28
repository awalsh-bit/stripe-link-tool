// ---------------------------------------------------------------------------
// Model Replacements, marked in NetSuite (Andrew 12/27/2026: "Have we updated
// Lifecycle Status at all? I think we should do that via the Model
// Replacements page in Agility. I've added a Replacement Model free form text
// field in NetSuite").
//
// A pointer on file says a retired model was replaced by another. From its row
// on model-replacements.html a person can mark the retired model's item in
// NetSuite: its Lifecycle Status (Obsolete, Discontinued or Limited Supply)
// and its Replacement Model. Two fields on one item, from one click. Nothing
// here runs by itself, and saving or removing a pointer changes nothing in
// NetSuite.
//
//   GET  /api/model-replacements/netsuite                       what NetSuite holds for each retired model on file
//   POST /api/model-replacements/netsuite { oldModel, status }  mark one, then read it back
//
// The replacement that is sent is the one on file in Agility, never one that
// arrives with the request. The main server file adds these routes with one
// line; they are a file of their own so that the file that is tested is the
// file that runs. They use the page's own gate: whoever keeps the list can
// mark a model. No price and no cost is read or sent here.
// See docs/sales/model-replacements.md.
// ---------------------------------------------------------------------------
import { NetSuiteError, netsuiteConfigured, netsuiteSetItemLifecycle } from "./netsuite.js";
import { netsuiteModelItems, netsuiteLifecycleStatuses } from "./netsuite-reads.js";
import { listModelReplacements, replacementKey } from "./model-replacements.js";

// What a retired model can be marked as, in the order the page offers them. Andrew's word for a replaced model is
// obsolete ("make PDR108MB obsolete"); the other two are for one that is still selling through.
export const RETIRED_STATUSES = ["Obsolete", "Discontinued", "Limited Supply"];
const sameModel = (a, b) => !!replacementKey(a) && replacementKey(a) === replacementKey(b);
// A replacement as it can be written into NetSuite's text field: a model number, nothing that could be anything else.
const SENDABLE = /^[A-Za-z0-9][A-Za-z0-9 ._\/+#&()-]{0,79}$/;

// What NetSuite holds for one pointer's retired model. items: NetSuite's items that go by that model.
//   missing   NetSuite has no item for it            many    more than one item goes by it
//   other     it is not an inventory item            item    the one item, with its status and replacement
// marked: NetSuite already says what the pointer says (a retired status, and this replacement).
export function netsuiteStateOf(pointer, items) {
  const list = Array.isArray(items) ? items : [];
  if (!list.length) return { state: "missing" };
  if (list.length > 1) return { state: "many", names: list.map((i) => i.name).slice(0, 4) };
  const i = list[0];
  if (!i.type) return { state: "other", name: i.name };
  return { state: "item", item: i.id, type: i.type, name: i.name, inactive: !!i.inactive, status: i.statusName || "", replacement: i.replacement || "", marked: RETIRED_STATUSES.includes(i.statusName) && sameModel(i.replacement, pointer.newModel) };
}
// The same, as the page gets it: the kind of record is the server's business.
const shown = ({ type, ...rest }) => rest;

// app: the Express app. gate: the page's own (requirePagePermission for Model Replacements). audit: (req, action, detail).
export function addModelReplacementNetSuiteRoutes(app, { gate, audit }) {
  const failed = (res, err, fallback) => {
    if (err instanceof NetSuiteError) return res.status(502).json({ error: err.message, detail: err.detail || "" });
    console.error("Model replacement to NetSuite failed:", err.message);
    return res.status(500).json({ error: fallback });
  };
  app.get("/api/model-replacements/netsuite", gate, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (!netsuiteConfigured()) return res.json({ connected: false, statuses: [], rows: {} });
    try {
      const pointers = await listModelReplacements();
      const found = await netsuiteModelItems(pointers.map((p) => p.oldModel));
      const offered = pointers.length ? await netsuiteLifecycleStatuses() : [];
      const rows = {};
      for (const p of pointers) rows[p.oldKey] = shown(netsuiteStateOf(p, found[p.oldKey]));
      return res.json({ connected: true, statuses: RETIRED_STATUSES.filter((name) => offered.some((s) => s.name === name)), rows });
    } catch (err) { return failed(res, err, "Unable to read NetSuite."); }
  });
  app.post("/api/model-replacements/netsuite", gate, async (req, res) => {
    try {
      const b = req.body && typeof req.body === "object" ? req.body : {};
      const want = String(b.status || "");
      if (!RETIRED_STATUSES.includes(want)) return res.status(400).json({ error: "Pick Obsolete, Discontinued or Limited Supply." });
      const key = replacementKey(b.oldModel);
      const pointer = key ? (await listModelReplacements()).find((p) => p.oldKey === key) : null;
      if (!pointer) return res.status(404).json({ error: "That model has no replacement recorded." });
      if (!netsuiteConfigured()) return res.status(400).json({ error: "NetSuite is not connected." });
      if (!SENDABLE.test(pointer.newModel)) return res.status(400).json({ error: `${pointer.newModel} cannot go to NetSuite as it is written.` });
      const status = (await netsuiteLifecycleStatuses()).find((s) => s.name === want);
      if (!status) return res.status(400).json({ error: `NetSuite has no Lifecycle Status called ${want}.` });
      const read = async () => netsuiteStateOf(pointer, (await netsuiteModelItems([pointer.oldModel]))[key]);
      const before = await read();
      if (before.state === "missing") return res.status(400).json({ error: `${pointer.oldModel} is not an item in NetSuite.`, row: shown(before) });
      if (before.state === "many") return res.status(400).json({ error: `More than one item in NetSuite goes by ${pointer.oldModel}: ${before.names.join(", ")}.`, row: shown(before) });
      if (before.state === "other") return res.status(400).json({ error: `${before.name} is not an inventory item in NetSuite, so it cannot be marked from here.`, row: shown(before) });
      let unanswered = null;
      try { await netsuiteSetItemLifecycle({ type: before.type, id: before.item, status: status.id, replacement: pointer.newModel }); }
      catch (err) { if (err instanceof NetSuiteError && err.kind === "unreachable") unanswered = err; else throw err; } // no answer: it may have been made, so NetSuite is asked
      let after;
      try { after = await read(); } catch (err) { throw unanswered || err; }
      const took = after.state === "item" && after.status === want && sameModel(after.replacement, pointer.newModel);
      if (!took && unanswered) throw unanswered;
      audit(req, "model_replacement_marked_in_netsuite", { oldModel: pointer.oldModel, newModel: pointer.newModel, item: before.item, status: want, was: before.status, wasReplacement: before.replacement, took });
      if (!took) return res.status(502).json({ error: `NetSuite still shows ${after.status || "no status"}${after.replacement ? `, replaced by ${after.replacement}` : ""}.`, row: shown(after) });
      return res.json({ ok: true, row: shown(after), said: `NetSuite now shows ${after.name} as ${want}, replaced by ${pointer.newModel}.` });
    } catch (err) { return failed(res, err, "Unable to change NetSuite."); }
  });
}
