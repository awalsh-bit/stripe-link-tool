// ---------------------------------------------------------------------------
// The routes for Brand Pricing Strategy on the website (lib/website-prices.js).
// Executives only, like the rest of Brand Pricing Strategy.
//
//   GET  /api/brand-pricing/website            every brand's switch, strikethrough and counts
//   POST /api/brand-pricing/website            { brand, on?, strike? }  switch a brand, or change its strikethrough
//   POST /api/brand-pricing/website/look       { brand, strike? }       the counts as they would be, nothing kept
//   POST /api/brand-pricing/website/refresh    { brand? }               work the prices again from what is saved
//
// A brand that is on is worked again by itself whenever its rules are saved or its file is changed (the three
// Brand Pricing Strategy routes below are watched, and only when they succeed), and once an hour, because a rule
// can follow a level RetailDeck fills and those prices move overnight.
//
// addWebsitePriceRoutes has to be added BEFORE the Brand Pricing Strategy routes it watches.
// The audit entries name the brand, the switch, the strikethrough and counts. Never an amount.
// ---------------------------------------------------------------------------

import { setWebsitePricing, workWebsitePrices, refreshWebsitePrices, listWebsitePricing, websitePricing, strikeText, onlineLevel } from "./website-prices.js";
import { brandPricingRule, brandPricingKey } from "./brand-pricing.js";
import { netsuitePriceLevels, netsuitePriceLevelsKept, netsuiteBrandPrices } from "./netsuite-reads.js";

const WATCHED = new Set(["/api/brand-pricing", "/api/brand-pricing/file", "/api/brand-pricing/file/remove"]);
const HOUR = 60 * 60 * 1000;

export function addWebsitePriceRoutes(app, { requireExecutiveApi, recordAudit = async () => {}, onChanged = () => {}, reads = null, timer = true } = {}) {
  // What NetSuite has: the levels as last read (never waited on when a read is already kept), and a brand's prices today.
  const ns = reads || {
    levels: async () => netsuitePriceLevelsKept() || netsuitePriceLevels(),
    prices: (brand) => netsuiteBrandPrices(brand)
  };
  const failed = (res, err, fallback) => {
    if (err?.plain) return res.status(400).json({ error: err.message });
    console.error("Website prices failed:", err.message);
    return res.status(500).json({ error: fallback });
  };
  // The levels as last read, for a level's name. Never waited on here.
  const named = async () => { try { return reads ? await reads.levels() : netsuitePriceLevelsKept(); } catch { return null; } };
  const view = async (b) => {
    const rule = await brandPricingRule(b.brand).catch(() => null);
    return { key: b.key, brand: b.brand, on: b.on, strike: b.strike, strikeName: strikeText(b.strike, rule, await named()), online: onlineLevel(rule)?.name || "", counts: b.counts, workedAt: b.workedAt, problem: b.problem, by: b.by, at: b.at };
  };
  const again = async (brand) => {
    try { const done = await refreshWebsitePrices({ brand, reads: ns }); if (done.some((d) => d.kept)) onChanged(); return done; }
    catch (err) { console.error("Website prices refresh failed:", err.message); return []; }
  };

  // After a brand's rules are saved or its file is changed, its website prices follow, if it is on.
  app.use((req, res, next) => {
    if (req.method === "POST" && WATCHED.has(req.path)) res.on("finish", () => { if (res.statusCode < 300 && req.body?.brand) again(String(req.body.brand)); });
    next();
  });

  app.get("/api/brand-pricing/website", requireExecutiveApi, async (req, res) => {
    try { return res.json({ brands: await Promise.all((await listWebsitePricing()).map(view)) }); }
    catch (err) { return failed(res, err, "Unable to load the website's prices."); }
  });
  app.post("/api/brand-pricing/website/look", requireExecutiveApi, async (req, res) => {
    try {
      const had = await websitePricing(req.body?.brand);
      const out = await workWebsitePrices(req.body?.brand, { reads: ns, keep: false, strike: typeof req.body?.strike === "string" ? req.body.strike : had?.strike ?? "" });
      const rule = await brandPricingRule(out.brand).catch(() => null);
      return res.json({ brand: out.brand, key: out.key, on: Boolean(had?.on), strike: out.strike, strikeName: strikeText(out.strike, rule, await named()), online: onlineLevel(rule)?.name || "", counts: out.counts, problem: out.problem, workedAt: had?.workedAt || "" });
    } catch (err) { return failed(res, err, "Unable to work out the website's prices."); }
  });
  app.post("/api/brand-pricing/website", requireExecutiveApi, async (req, res) => {
    try {
      const body = req.body || {};
      const out = await setWebsitePricing({ brand: body.brand, on: typeof body.on === "boolean" ? body.on : null, strike: typeof body.strike === "string" ? body.strike : null, by: req.authUser?.email || "", reads: ns });
      onChanged();
      const rule = await brandPricingRule(out.brand).catch(() => null);
      if (out.was.on !== out.on || out.was.strike !== out.strike) {
        recordAudit({ ip: req.ip, actorUserId: req.authUser?.id || null, action: out.was.on !== out.on ? (out.on ? "website_prices_on" : "website_prices_off") : "website_strikethrough_set", targetUserId: null,
          detail: { brand: out.brand, on: out.on, strikethrough: strikeText(out.strike, rule, await named()) || "none", items: out.counts.items ?? null, priced: out.counts.priced ?? null, noPrice: out.counts.none ?? null, underCost: out.counts.under ?? null, struck: out.counts.struck ?? null } }).catch(() => {});
      }
      const now = await websitePricing(out.brand);
      return res.json({ ok: true, ...(await view(now)), problem: out.problem || now.problem });
    } catch (err) { return failed(res, err, "Unable to change the website's prices."); }
  });
  app.post("/api/brand-pricing/website/refresh", requireExecutiveApi, async (req, res) => {
    try {
      const done = await again(req.body?.brand ? String(req.body.brand) : "");
      return res.json({ ok: true, worked: done.filter((d) => d.kept).length, problems: done.filter((d) => d.problem).map((d) => ({ brand: d.brand, problem: d.problem })), brands: await Promise.all((await listWebsitePricing()).map(view)) });
    } catch (err) { return failed(res, err, "Unable to work out the website's prices."); }
  });

  // Once an hour, and a few minutes after the server starts. Two copies of the server may both run it: each
  // brand's prices are replaced whole in one step, so the second run only writes the same thing again.
  if (timer) {
    setInterval(() => { again(""); }, HOUR).unref?.();
    setTimeout(() => { again(""); }, 3 * 60 * 1000).unref?.();
  }
  return { again, key: brandPricingKey };
}
