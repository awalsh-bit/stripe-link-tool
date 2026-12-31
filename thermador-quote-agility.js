/* Thermador Builder Quote: Agility's rules, laid over Cayden's engine. His engine.js and quote-reader.js are not
   changed; this file is loaded after them and before his page starts, and puts its own quote(), programCheck()
   and checkQuote() in their place. Each one calls his and then applies two things Andrew asked for.

   Andrew 12/30/2026, 11:24 PM: "let's build it so that when the rules for preferred builder are broken, it shows
   the full value of the gift savings and full UMRP so the tool is always compliant. Also, let's call all items
   that are Thermador branded from NetSuite and by merch class display the groups each item belongs to.
   Refrigerators (include all freestanding and built ins). Ventilation (include all vent classes including
   downdraft). Dishwasher I guess is just the one built-in dishwasher category. Cooking includes ranges, cooktops,
   microwave and wall ovens."

   1. Groups. Agility's server adds a group to each Thermador model in the price list, worked out from the model's
      merch class in NetSuite (lib/thermador-quote.js; his own category stands in for a model NetSuite does not
      have). The Preferred Builder check counts those groups: cooking has to be in the package, and three of the
      four groups. His count of serialized pieces is kept as it is. Each line shows its group.
   2. Always compliant. When a package with Thermador in it does not meet the rules, every Thermador line is priced
      at full UMRP in place of the builder price, and a gift is worth its full UMRP value. Bosch and Gaggenau lines
      are left as the form prices them: the rules are Thermador's, and his notes say the check does not cover them.
      A quote that is checked is held to the same thing: a Thermador line at the builder price on a package that
      has not earned it is reported, not passed. */
(function (root) {
  'use strict';
  const E = root.QuoteEngine, R = root.QuoteReader;
  if (!E || E.agility) return;

  const GROUPS = ['cooking', 'dishwasher', 'ventilation', 'refrigeration'];
  const NAME = { cooking: 'Cooking', dishwasher: 'Dishwasher', ventilation: 'Ventilation', refrigeration: 'Refrigeration' };
  const NOTICE = 'Preferred Builder rules are not met, so Thermador is priced at full UMRP. Gifts are shown at their full UMRP value.';
  const his = { quote: E.quote, programCheck: E.programCheck, checkQuote: R ? R.checkQuote : null };
  const isThermador = (m) => !!m && m.b === 'T';
  const groupOf = (m) => (isThermador(m) && NAME[m.grp] ? m.grp : '');

  /* The Preferred Builder check on Andrew's groups. His piece count stands. */
  function programCheck(items) {
    const base = his.programCheck(items);
    const t = items.filter((it) => isThermador(it.model));
    const inGroup = (g) => t.filter((it) => groupOf(it.model) === g).map((it) => it.sku);
    const have = GROUPS.filter((g) => inGroup(g).length);
    const cooking = have.includes('cooking');
    const checks = [
      base.checks[0],
      { ok: cooking, text: cooking ? 'Cooking is in the package: ' + inGroup('cooking').join(', ') : 'No cooking in the package (required): a range, cooktop, rangetop, wall oven or microwave' },
      { ok: have.length >= 3, text: have.length + ' of 4 groups (3 needed)' + (have.length ? ': ' + have.map((g) => NAME[g].toLowerCase()).join(', ') : '') }
    ];
    return { pieces: base.pieces, categories: have.length, groups: have, checks, ok: checks.every((c) => c.ok), thermador: t.length > 0 };
  }

  /* A Thermador model with full UMRP where its builder price was. */
  const atUmrp = (m) => (isThermador(m) && m.p !== m.u ? Object.assign({}, m, { p: m.u }) : m);

  function quote(items, promo, models, options) {
    const program = programCheck(items);
    const revert = program.thermador && !program.ok;
    const q = revert
      ? his.quote(items.map((it) => Object.assign({}, it, { model: atUmrp(it.model) })), promo, models.map(atUmrp), options)
      : his.quote(items, promo, models, options);
    q.program = program;
    q.atUmrp = revert;
    const bySku = new Map(items.map((it) => [it.sku, it.model]));
    for (const line of q.lines) {
      const m = bySku.get(line.sku);
      if (!isThermador(m)) continue;
      const g = groupOf(m), kind = m.ncl || line.catName || '';
      line.group = g;
      line.catName = g ? NAME[g] + (kind && kind !== NAME[g] ? ' \u00b7 ' + kind : '') : kind;
      if (revert) line.builder = null;   // his page then writes "none" under Builder: no builder price applies
    }
    if (revert) q.warnings = [NOTICE].concat(q.warnings || []);
    return q;
  }

  /* The check of a quote that is already written. The same rule: a package that has not earned builder pricing is
     checked at full UMRP, and a line found at the builder price is named as that. */
  function checkQuote(read, idx, promo, models, engine, costs) {
    const count = new Map();
    for (const line of (read && read.lines) || []) {
      if (!line.model || line.qty <= 0) continue;
      const m = idx.get(line.model);
      if (m) count.set(m.s, (count.get(m.s) || 0) + line.qty);
    }
    const items = [...count].map(([sku, qty]) => ({ sku, qty, model: idx.get(sku.toUpperCase()) }));
    const program = programCheck(items);
    if (!(program.thermador && !program.ok)) { const c = his.checkQuote(read, idx, promo, models, engine, costs); c.atUmrp = false; return c; }

    const c = his.checkQuote(read, new Map([...idx].map(([k, m]) => [k, atUmrp(m)])), promo, models.map(atUmrp), engine, costs);
    const near = (a, b) => Math.abs(a - b) <= (R.UNIT_TOLERANCE || 1) + 0.005;
    for (const r of c.rows) {
      const m = idx.get(r.sku.toUpperCase());
      if (!isThermador(m)) continue;
      if (r.ok) { if (!r.gifted) r.reads = 'UMRP'; continue; }
      const each = r.net / r.qty;
      if (m.p != null && m.p !== m.u && near(each, m.p)) { r.reads = 'Builder price'; r.note = 'Preferred Builder price, which this package has not earned.'; }
      else if (near(each, E.round2(m.u * 0.95))) { r.reads = '5% off UMRP'; r.note = 'The Thermador Builder UMRP price. This package is checked at full UMRP.'; }
    }
    c.giftWarnings = ['This quote does not meet the Preferred Builder rules, so Thermador is checked at full UMRP. ' + program.checks.filter((x) => !x.ok).map((x) => x.text + '.').join(' ')].concat(c.giftWarnings || []);
    c.atUmrp = true;
    return c;
  }

  E.quote = quote;
  E.programCheck = programCheck;
  if (R) R.checkQuote = checkQuote;
  E.agility = { his, GROUPS, NAME, NOTICE, groupOf, atUmrp };
  if (typeof module !== 'undefined' && module.exports) module.exports = E.agility;

  /* Two headings on his page say "builder price" whatever was priced. When the package is at UMRP they are
     corrected after he draws them. The page says which state it is in by showing the sentence above. */
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
  const WAS = 'Package at builder price', NOW = 'Package, Thermador at full UMRP';
  function relabel() {
    const gifts = document.getElementById('gifts');
    const on = !!gifts && gifts.textContent.indexOf(NOTICE) !== -1;
    document.documentElement.classList.toggle('tq-umrp', on);
    const spots = [document.querySelector('#figures .figure.main .k'), document.querySelector('#lines tr.total td')];
    for (const el of spots) {
      if (!el) continue;
      const text = el.textContent, want = on ? text.replace(WAS, NOW) : text.replace(NOW, WAS);
      if (want !== text) el.textContent = want;
    }
  }
  function watch() {
    const wrap = document.querySelector('.wrap');
    if (!wrap) return;
    new MutationObserver(relabel).observe(wrap, { childList: true, subtree: true });
    relabel();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
})(typeof window !== 'undefined' ? window : globalThis);
