// ---------------------------------------------------------------------------
// The routes for sending a brand's prices and their costs to NetSuite, from
// Brand Pricing Strategy (Andrew 12/27/2026: "Yes build the step that sends it
// to NetSuite"). The main server file adds them with one line. They are a file
// of their own so that the file that is tested is the file that runs.
//
// EXECUTIVES ONLY, every one: the plan and the record carry dealer cost.
// Each step is a person's doing:
//   review   every change, counted and listed. Sends nothing.
//   start    the click that turns the plan into a list of changes. It is given
//            the fingerprint of the plan the person was shown, and a plan that
//            has changed since is not started.
//   step     sends the next few. The open page calls it again and again;
//            nothing here runs on a timer, so a closed page is a paused send.
//   stop     drops what has not gone.
//   check    reads NetSuite again and compares.
//   record   what NetSuite had, what was sent, how it went, as a file.
// An audit entry counts what was sent and names no amount.
// The work itself is lib/brand-pricing-send.js.
// See docs/netsuite/brand-pricing-strategy.md.
// ---------------------------------------------------------------------------
import { NetSuiteError } from "./netsuite.js";
import { netsuiteItemsNow } from "./netsuite-reads.js";
import { brandPricingKey, brandPricingRule } from "./brand-pricing.js";
import { brandFile } from "./brand-pricing-file.js";
import { brandSendPlan, startBrandSend, stepBrandSend, stopBrandSend, checkBrandSend, brandSendView, openBrandSend, lastBrandSends, brandSendRecord } from "./brand-pricing-send.js";

// app: the Express app. requireExecutiveApi and recordAudit: the main server file's own.
export function addBrandSendRoutes(app, { requireExecutiveApi, recordAudit }) {
  const brandSendReads = new Map(); // brand key -> { at, data }: NetSuite as read for a review, kept five minutes so start sees what was shown
  const brandSendNow = async (file, { refresh = false } = {}) => {
    const key = brandPricingKey(file.brand), had = brandSendReads.get(key);
    if (!refresh && had && Date.now() - had.at < 5 * 60 * 1000) return had.data;
    const data = await netsuiteItemsNow(file.rows.map((r) => r.i));
    brandSendReads.set(key, { at: Date.now(), data });
    return data;
  };
  // The brand's file and saved rules, ready to plan from. Says in words why not.
  const brandSendWith = async (brand) => {
    const file = await brandFile(brand, { rows: true });
    if (!file) throw Object.assign(new Error("That brand has no price file yet."), { plain: true });
    const rule = await brandPricingRule(file.brand);
    if (!rule || !rule.levels.some((l) => l.use === "set")) throw Object.assign(new Error("Set a price level and save it first."), { plain: true });
    return { file, rule };
  };
  // What went wrong, for the page: NetSuite's own trouble with its reason; a refusal in plain words; anything else is
  // logged by its message only (never a price or a cost) and said as the fallback.
  const brandSendFailed = (res, err, fallback) => {
    if (err instanceof NetSuiteError) return res.status(502).json({ error: err.message, detail: err.detail || "" });
    if (err?.plain) return res.status(400).json({ error: err.message });
    console.error("Brand price send failed:", err.message);
    return res.status(500).json({ error: fallback });
  };
  const brandSendAudit = (req, action, send, extra = {}) => recordAudit({ ip: req.ip, actorUserId: req.authUser?.id || null, action, targetUserId: null, detail: { brand: send.brand, send: send.id, file: send.file, levels: send.levels.map((l) => l.name), prices: send.prices, costs: send.costs, ...extra } }).catch(() => {});
  // { brand, levels: [numbers], underCost, refresh }: every change, counted and listed. Or the send that is not finished.
  app.post("/api/brand-pricing/send/review", requireExecutiveApi, async (req, res) => {
    try {
      const { file, rule } = await brandSendWith(req.body?.brand);
      const open = await openBrandSend(file.brand), last = await lastBrandSends(file.brand);
      if (open) return res.json({ brand: file.brand, open, last });
      const now = await brandSendNow(file, { refresh: req.body?.refresh === true });
      const { todo, ...plan } = brandSendPlan({ brand: file.brand, rule, file, now, levels: Array.isArray(req.body?.levels) ? req.body.levels : null, underCost: req.body?.underCost === true });
      return res.json({ ...plan, last });
    } catch (err) { return brandSendFailed(res, err, "Unable to read NetSuite for the send."); }
  });
  // { brand, levels, underCost, key }: key is the plan's, as the person saw it. A plan that has changed since is not sent.
  app.post("/api/brand-pricing/send/start", requireExecutiveApi, async (req, res) => {
    try {
      const { file, rule } = await brandSendWith(req.body?.brand);
      const now = await brandSendNow(file);
      const plan = brandSendPlan({ brand: file.brand, rule, file, now, levels: Array.isArray(req.body?.levels) ? req.body.levels : null, underCost: req.body?.underCost === true });
      if (!req.body?.key || plan.key !== req.body.key) return res.status(409).json({ error: "Something changed since you looked. Check NetSuite again." });
      const open = await startBrandSend({ plan, now, by: req.authUser?.email || "" });
      brandSendReads.delete(brandPricingKey(file.brand)); // NetSuite is about to change
      brandSendAudit(req, "brand_prices_send_started", open, { underCost: req.body?.underCost === true });
      return res.json({ brand: file.brand, open });
    } catch (err) { return brandSendFailed(res, err, "Unable to start the send."); }
  });
  app.post("/api/brand-pricing/send/step", requireExecutiveApi, async (req, res) => {
    try {
      const out = await stepBrandSend({ id: String(req.body?.id || "").replace(/\D/g, "") || "0" });
      if (out.finished) brandSendAudit(req, "brand_prices_sent", out.send, { notSent: out.send.prices.failed + out.send.costs.failed, readBackDifferent: out.send.checked ? out.send.checked.differ : null });
      return res.json({ open: out.send, problem: out.problem });
    } catch (err) { return brandSendFailed(res, err, "Unable to go on with the send."); }
  });
  app.post("/api/brand-pricing/send/stop", requireExecutiveApi, async (req, res) => {
    try {
      const id = String(req.body?.id || "").replace(/\D/g, "") || "0", stopped = await stopBrandSend({ id });
      if (stopped) brandSendAudit(req, "brand_prices_send_stopped", stopped, { notSent: stopped.prices.all - stopped.prices.sent + stopped.costs.all - stopped.costs.sent });
      return res.json({ open: stopped || (await brandSendView(id)) });
    } catch (err) { return brandSendFailed(res, err, "Unable to stop the send."); }
  });
  app.post("/api/brand-pricing/send/check", requireExecutiveApi, async (req, res) => {
    try { return res.json({ open: await checkBrandSend({ id: String(req.body?.id || "").replace(/\D/g, "") || "0" }) }); }
    catch (err) { return brandSendFailed(res, err, "Unable to check the send."); }
  });
  // The record of one send as a file: what NetSuite had, what was sent, how it went. Dealer cost: executives only.
  app.get("/api/brand-pricing/send/:id/record.csv", requireExecutiveApi, async (req, res) => {
    try {
      const record = await brandSendRecord(String(req.params.id).replace(/\D/g, "") || "0");
      if (!record) return res.status(404).json({ error: "That send is not there." });
      const cell = (v) => { const s = v == null ? "" : String(v); return /[",\r\n]/.test(s) || /^[=+\-@]/.test(s) ? `"${(/^[=+\-@]/.test(s) ? "'" : "") + s.replace(/"/g, '""')}"` : s; }; // a model that starts with = is text, not a formula
      const lines = [["Model", "NetSuite ID", "What", "Price level", "NetSuite had", "Sent", "Result", "NetSuite said"], ...record.lines.map((l) => [l.model, l.item, l.what, l.level, l.was, l.now, l.result, l.said])];
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${record.brand.replace(/[^A-Za-z0-9 _-]/g, "").trim() || "brand"} send ${String(req.params.id).replace(/\D/g, "")}.csv"`);
      return res.send("\ufeff" + lines.map((l) => l.map(cell).join(",")).join("\r\n") + "\r\n");
    } catch (err) { return brandSendFailed(res, err, "Unable to make the record."); }
  });
}
