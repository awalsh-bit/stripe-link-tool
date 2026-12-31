/* Thermador builder quote engine.
   Pure functions, no DOM. Loaded by index.html as a classic script (window.QuoteEngine)
   and by the tests through require().

   Pricing follows BSH's "Preferred Quote form" (Std Quote sheet):
     regular  = Preferred Builder price
     free     = 0
     half off = builder price x 0.5
     upgrade  = the form's fixed upgrade price
   Dealer cost follows the same four cases on dealer cost.

   Gift rules follow the promo data file (2026 Gift with Purchase tearpad). */
(function (root) {
  'use strict';

  const round2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;

  const COLUMN = new Set(['column_ff', 'column_fz', 'column_wine']);
  // Categories that count as a serialized appliance for the builder piece count.
  const PIECE = new Set(['fridge_bf', 'column_ff', 'column_fz', 'column_wine', 'undercounter', 'dishwasher',
    'range', 'warming', 'walloven', 'microwave', 'speedoven', 'microdrawer', 'cooktop', 'rangetop', 'hood', 'coffee']);

  const CATEGORY_NAME = {
    fridge_bf: 'Bottom-freezer refrigerator', column_ff: 'Fresh food column', column_fz: 'Freezer column',
    column_wine: 'Wine column', undercounter: 'Under-counter refrigeration', dishwasher: 'Dishwasher',
    range: 'Range', warming: 'Warming drawer', walloven: 'Wall oven', microwave: 'Microwave',
    speedoven: 'Speed oven', microdrawer: 'MicroDrawer', cooktop: 'Cooktop', rangetop: 'Rangetop',
    hood: 'Hood', blower: 'Blower', coffee: 'Coffee machine', accessory: 'Accessory', other: 'Other'
  };

  function buildIndex(models) {
    const idx = new Map();
    for (const m of models) idx.set(m.s.toUpperCase(), m);
    return idx;
  }

  /* ---------- reading a pasted list ---------- */

  function cleanToken(t) {
    return t.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '').toUpperCase();
  }

  function looksLikeModel(t) {
    return t.length >= 5 && t.length <= 14 && /[A-Z]/.test(t) && /\d/.test(t) && /^[A-Z0-9][A-Z0-9\-\/]*$/.test(t);
  }

  function editDistance(a, b) {
    const d = [];
    for (let i = 0; i <= a.length; i++) d.push([i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) {
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
    }
    return d[a.length][b.length];
  }

  function suggest(token, idx) {
    const scored = [];
    for (const key of idx.keys()) {
      if (Math.abs(key.length - token.length) > 2) continue;
      const dist = editDistance(token, key);
      if (dist <= 2) scored.push([dist, key]);
    }
    scored.sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1]));
    return scored.slice(0, 3).map((x) => idx.get(x[1]).s);
  }

  /* Returns {items:[{sku, qty, model}], unknown:[{token, qty, suggestions}]}.
     One model per line is the normal case; several models on one line also work.
     Quantity: "2 PRD486WDHU", "2x PRD486WDHU", "PRD486WDHU x2", "PRD486WDHU qty 2", "PRD486WDHU, 2". */
  function parse(text, idx) {
    const found = new Map();
    const unknown = new Map();
    for (const rawLine of String(text || '').split(/\r?\n/)) {
      const tokens = rawLine.split(/[\s,;|]+/).map(cleanToken).filter(Boolean);
      if (!tokens.length) continue;
      const hits = [];
      tokens.forEach((t, i) => { if (idx.has(t)) hits.push(i); });
      const qtyNear = (i) => {
        const prev = tokens[i - 1] || '';
        const prev2 = tokens[i - 2] || '';
        const next = tokens[i + 1] || '';
        const next2 = tokens[i + 2] || '';
        let m;
        if ((m = /^(\d{1,2})X?$/.exec(prev))) return +m[1];
        if (prev === 'X' && /^\d{1,2}$/.test(prev2)) return +prev2;
        if ((m = /^X(\d{1,2})$/.exec(next))) return +m[1];
        if ((next === 'X' || next === 'QTY') && /^\d{1,2}$/.test(next2)) return +next2;
        if ((m = /^QTY(\d{1,2})$/.exec(next))) return +m[1];
        if (hits.length === 1 && /^\d{1,2}$/.test(next) && i + 2 >= tokens.length) return +next;
        return 1;
      };
      if (hits.length) {
        for (const i of hits) {
          const model = idx.get(tokens[i]);
          const qty = Math.max(1, qtyNear(i));
          found.set(model.s, (found.get(model.s) || 0) + qty);
        }
        continue;
      }
      const i = tokens.findIndex(looksLikeModel);
      if (i >= 0) {
        const qty = Math.max(1, qtyNear(i));
        unknown.set(tokens[i], (unknown.get(tokens[i]) || 0) + qty);
      }
    }
    return {
      items: [...found].map(([sku, qty]) => ({ sku, qty, model: idx.get(sku.toUpperCase()) })),
      unknown: [...unknown].map(([token, qty]) => ({ token, qty, suggestions: suggest(token, idx) }))
    };
  }

  /* ---------- gifts ---------- */

  function count(items, test) {
    return items.reduce((n, it) => n + (test(it.model) ? it.qty : 0), 0);
  }

  /* How many gifts one kitchen earns, and why. */
  function giftsEarned(items, promo) {
    const listed = new Set(promo.listed);
    const thermador = items.filter((it) => it.model.b === 'T');
    const nBF = count(thermador, (m) => m.c === 'fridge_bf');
    const nCol = count(thermador, (m) => COLUMN.has(m.c));
    const nRange = count(thermador, (m) => m.c === 'range');
    const nTop = count(thermador, (m) => m.c === 'cooktop' || m.c === 'rangetop');
    const nOven = count(thermador, (m) => m.c === 'walloven');
    const names = (test) => thermador.filter((it) => test(it.model)).map((it) => it.sku);

    const reasons = [];
    const refrigeration = nBF >= 1 || nCol >= 2;
    if (refrigeration) {
      reasons.push({
        gift: 'Refrigeration',
        because: nBF >= 1 ? 'bottom-freezer refrigerator' : 'two Freedom columns',
        models: nBF >= 1 ? names((m) => m.c === 'fridge_bf') : names((m) => COLUMN.has(m.c))
      });
    }
    const cooking = nRange >= 1 || (nTop >= 1 && nOven >= 1);
    if (cooking) {
      reasons.push({
        gift: 'Cooking',
        because: nRange >= 1 ? 'range' : 'cooktop or rangetop with a wall oven',
        models: nRange >= 1 ? names((m) => m.c === 'range')
          : names((m) => m.c === 'cooktop' || m.c === 'rangetop' || m.c === 'walloven')
      });
    }
    // Third gift: one more column, wine column or bottom freezer on top of a refrigeration and cooking purchase.
    const extraRefrigeration = nBF >= 1 ? nBF + nCol >= 2 : nCol >= 3;
    const bonus = refrigeration && cooking && extraRefrigeration;
    if (bonus) reasons.push({ gift: 'Bonus', because: 'additional refrigeration added to refrigeration and cooking', models: [] });

    const missing = [];
    if (!refrigeration) missing.push(nCol === 1 ? 'one more Freedom column, or a bottom-freezer refrigerator' : 'a bottom-freezer refrigerator or two Freedom columns');
    if (!cooking) {
      if (nTop >= 1 && nOven === 0) missing.push('a wall oven to go with the cooktop or rangetop');
      else if (nOven >= 1 && nTop === 0) missing.push('a cooktop or rangetop to go with the wall oven');
      else missing.push('a range, or a cooktop or rangetop with a wall oven');
    }
    if (refrigeration && cooking && !bonus) missing.push('one more column, wine column or bottom freezer for the third gift');

    const qualifierCats = new Set(['fridge_bf', 'column_ff', 'column_fz', 'column_wine', 'range', 'cooktop', 'rangetop', 'walloven']);
    const unlisted = thermador.filter((it) => qualifierCats.has(it.model.c) && !listed.has(it.sku)).map((it) => it.sku);

    return { earned: reasons.length, refrigeration, cooking, bonus, reasons, missing, unlisted };
  }

  /* Every way one gift (or several, for a free Sapphire) can be spent on this list. */
  function giftOptions(items, promo) {
    const free = new Set(promo.free);
    const half = new Set(promo.half);
    const options = [];
    const bySku = new Map(items.map((it) => [it.sku, it]));
    for (const it of items) {
      const m = it.model;
      if (m.b !== 'T' || m.p == null) continue;
      const units = Math.min(it.qty, 4);
      for (let u = 0; u < units; u++) {
        const unit = it.sku + '#' + u;
        if (free.has(it.sku)) {
          const opt = { units: [unit], sku: it.sku, kind: 'free', gifts: 1, price: 0, save: m.p, label: 'Free' };
          const extras = (promo.bundle && promo.bundle[it.sku]) || [];
          for (const extraSku of extras) {
            const extra = bySku.get(extraSku);
            if (extra && u < extra.qty && extra.model.p != null) {
              opt.units.push(extraSku + '#' + u);
              opt.also = (opt.also || []).concat(extraSku);
              opt.save = round2(opt.save + extra.model.p);
            }
          }
          options.push(opt);
        }
        if (promo.upgrade[it.sku] != null) {
          const price = promo.upgrade[it.sku];
          options.push({ units: [unit], sku: it.sku, kind: 'upgrade', gifts: 1, price, save: round2(m.p - price), label: 'Upgrade at $' + price });
        }
        if (promo.freeWithGifts && promo.freeWithGifts[it.sku]) {
          const n = promo.freeWithGifts[it.sku];
          options.push({ units: [unit], sku: it.sku, kind: 'free', gifts: n, price: 0, save: m.p, label: 'Free using ' + n + ' gifts' });
        }
        if (half.has(it.sku)) {
          options.push({ units: [unit], sku: it.sku, kind: 'half', gifts: 1, price: round2(m.p * 0.5), save: round2(m.p - round2(m.p * 0.5)), label: 'Half off' });
        }
      }
    }
    options.sort((a, b) => b.save - a.save || a.gifts - b.gifts || a.sku.localeCompare(b.sku));
    return options;
  }

  /* Pick the options that take the most off the package with the gifts earned.
     Exhaustive search: there are at most three gifts and a handful of options. */
  function bestGifts(options, earned) {
    let best = { save: 0, gifts: 0, picks: [] };
    const used = new Set();
    const picks = [];
    function walk(start, giftsLeft, save, giftsUsed) {
      if (save > best.save + 1e-9 || (Math.abs(save - best.save) < 1e-9 && giftsUsed < best.gifts)) {
        best = { save: round2(save), gifts: giftsUsed, picks: picks.slice() };
      }
      for (let i = start; i < options.length; i++) {
        const o = options[i];
        if (o.gifts > giftsLeft || o.units.some((u) => used.has(u))) continue;
        o.units.forEach((u) => used.add(u));
        picks.push(o);
        walk(i + 1, giftsLeft - o.gifts, save + o.save, giftsUsed + o.gifts);
        picks.pop();
        o.units.forEach((u) => used.delete(u));
      }
    }
    walk(0, earned, 0, 0);
    return best;
  }

  /* What an unused gift could add for free, best value first. */
  function addIdeas(models, promo, items) {
    const onQuote = new Set(items.map((it) => it.sku));
    const idx = buildIndex(models);
    const best = new Map();
    const consider = (sku, kind, save, price) => {
      const m = idx.get(sku.toUpperCase());
      if (!m || m.p == null || onQuote.has(m.s)) return;
      const key = m.c + '|' + kind;
      if (!best.has(key) || best.get(key).save < save) best.set(key, { sku: m.s, desc: m.d, cat: m.c, kind, save: round2(save), price });
    };
    for (const sku of promo.free) { const m = idx.get(sku); if (m && m.p != null) consider(sku, 'free', m.p, 0); }
    for (const sku of Object.keys(promo.upgrade)) { const m = idx.get(sku); if (m && m.p != null) consider(sku, 'upgrade', m.p - promo.upgrade[sku], promo.upgrade[sku]); }
    for (const sku of promo.half) { const m = idx.get(sku); if (m && m.p != null) consider(sku, 'half', m.p * 0.5, round2(m.p * 0.5)); }
    return [...best.values()].sort((a, b) => b.save - a.save).slice(0, 6);
  }

  /* ---------- Preferred Builder package check (rep's program sheet) ---------- */

  function programCheck(items) {
    const t = items.filter((it) => it.model.b === 'T');
    const has = (test) => count(t, test) > 0;
    const nBF = count(t, (m) => m.c === 'fridge_bf');
    const nCol = count(t, (m) => COLUMN.has(m.c));
    const range = has((m) => m.c === 'range');
    const top = has((m) => m.c === 'cooktop' || m.c === 'rangetop');
    const oven = has((m) => m.c === 'walloven' || m.c === 'speedoven');
    const cooking = range || (top && oven);
    const dishwasher = has((m) => m.c === 'dishwasher');
    const ventilation = has((m) => m.c === 'hood' || m.s === 'MU30WSU');
    const refrigeration = nBF >= 1 || nCol >= 2;

    let pieces = 0;
    const hoods = count(t, (m) => m.c === 'hood');
    for (const it of t) {
      const m = it.model;
      if (!PIECE.has(m.c)) continue;
      const proRange = m.c === 'range' && /^PR[DGI]/.test(m.s);
      pieces += it.qty * (proRange ? 2 : 1);
    }
    // A blower with a hood counts with the hood; a blower on its own counts once.
    const blowers = count(t, (m) => m.c === 'blower');
    if (blowers > hoods) pieces += blowers - hoods;

    const categories = [cooking, dishwasher, ventilation, refrigeration].filter(Boolean).length;
    const checks = [
      { ok: pieces >= 4, text: pieces + ' serialized ' + (pieces === 1 ? 'piece' : 'pieces') + ' (4 needed; a Pro range counts as 2, hood and blower as 1)' },
      { ok: cooking, text: cooking ? 'Cooking is in the package' : (top || oven ? 'Cooking is incomplete: a cooktop or rangetop needs an oven with it' : 'No cooking in the package (required)') },
      { ok: categories >= 3, text: categories + ' of 4 categories (3 needed): ' + [cooking && 'cooking', dishwasher && 'dishwasher', ventilation && 'ventilation', refrigeration && 'refrigeration'].filter(Boolean).join(', ') }
    ];
    return { pieces, categories, checks, ok: checks.every((c) => c.ok) };
  }

  /* ---------- the quote ---------- */

  const TREATMENTS = {
    regular: { label: 'Regular' },
    free: { label: 'Free' },
    half: { label: 'Half off' },
    upgrade: { label: 'Upgrade' }
  };

  function unitPrice(model, kind, promo) {
    const base = model.p != null ? model.p : model.u;
    if (kind === 'free') return 0;
    if (kind === 'half') return round2(base * 0.5);
    if (kind === 'upgrade') return promo.upgrade[model.s] != null ? promo.upgrade[model.s] : (model.g != null ? model.g : base);
    return base;
  }

  function unitCost(model, kind, costs) {
    const c = costs && costs[model.s];
    if (!c) return null;
    if (kind === 'free') return 0;
    if (kind === 'half') return round2(c[0] * 0.5);
    if (kind === 'upgrade') return c.length > 1 ? c[1] : c[0];
    return c[0];
  }

  /* options: {kitchens, manual: {sku: kind} | null, costs: {sku: [cost, upgradeCost]} | null} */
  function quote(items, promo, models, options) {
    const opts = options || {};
    const kitchens = Math.max(1, Math.floor(opts.kitchens || 1));
    const earned = giftsEarned(items, promo);
    const choices = giftOptions(items, promo);
    const best = bestGifts(choices, earned.earned);

    // Which treatment each line's gifted unit gets. One gifted unit per line and treatment.
    const gifted = new Map(); // sku -> [{kind, price, gifts, label}]
    let giftsUsed = 0;
    let warnings = [];
    if (opts.manual) {
      for (const it of items) {
        const kind = opts.manual[it.sku];
        if (!kind || kind === 'regular') continue;
        const allowed = choices.find((o) => o.sku === it.sku && o.kind === kind && o.units[0] === it.sku + '#0');
        if (kind === 'upgrade' && promo.upgrade[it.sku] == null) continue; // no upgrade price exists for this model
        gifted.set(it.sku, [{ kind, price: unitPrice(it.model, kind, promo), gifts: allowed ? allowed.gifts : 1, label: TREATMENTS[kind].label }]);
        giftsUsed += allowed ? allowed.gifts : 1;
        if (!allowed) warnings.push(it.sku + ' is not on the gift list as "' + TREATMENTS[kind].label + '". Check before quoting it.');
        // A free item brings its bundled accessory with it (the microwave's trim kit).
        if (kind === 'free' && promo.bundle && promo.bundle[it.sku]) {
          for (const extraSku of promo.bundle[it.sku]) {
            if (items.some((x) => x.sku === extraSku)) gifted.set(extraSku, [{ kind: 'free', price: 0, gifts: 0, label: 'Free with ' + it.sku }]);
          }
        }
      }
      if (giftsUsed > earned.earned) warnings.push(giftsUsed + ' gifts are marked but the package earns ' + earned.earned + '.');
    } else {
      for (const o of best.picks) {
        o.units.forEach((unit, n) => {
          const sku = unit.split('#')[0];
          const list = gifted.get(sku) || [];
          list.push(n === 0
            ? { kind: o.kind, price: o.price, gifts: o.gifts, label: o.label }
            : { kind: 'free', price: 0, gifts: 0, label: 'Free with ' + o.sku });
          gifted.set(sku, list);
        });
      }
      giftsUsed = best.gifts;
    }

    const lines = [];
    let total = 0, retail = 0, regularTotal = 0, costTotal = 0, costKnown = true;
    for (const it of items) {
      const m = it.model;
      const base = m.p != null ? m.p : m.u;
      const parts = [];
      const giftedUnits = gifted.get(it.sku) || [];
      const regularQty = it.qty - giftedUnits.length;
      if (regularQty > 0) parts.push({ qty: regularQty, kind: 'regular', label: '', each: base, cost: unitCost(m, 'regular', opts.costs) });
      for (const g of giftedUnits) parts.push({ qty: 1, kind: g.kind, label: g.label, each: g.price, cost: unitCost(m, g.kind, opts.costs) });
      const ext = round2(parts.reduce((s, p) => s + p.qty * p.each, 0));
      const cost = parts.every((p) => p.cost != null) ? round2(parts.reduce((s, p) => s + p.qty * p.cost, 0)) : null;
      if (cost == null) costKnown = false; else costTotal += cost;
      total += ext;
      retail += m.u * it.qty;
      regularTotal += base * it.qty;
      lines.push({
        sku: it.sku, desc: m.d, brand: m.b, cat: m.c, catName: CATEGORY_NAME[m.c] || '', qty: it.qty, umrp: m.u,
        builder: m.p, noBuilderPrice: m.p == null, formFlag: m.f === 'form', parts, ext, cost,
        canGift: choices.some((o) => o.sku === it.sku), upgradePrice: promo.upgrade[it.sku] != null ? promo.upgrade[it.sku] : null
      });
    }
    total = round2(total); regularTotal = round2(regularTotal); costTotal = round2(costTotal);

    return {
      kitchens,
      lines,
      gifts: {
        earned: earned.earned, used: giftsUsed, unused: Math.max(0, earned.earned - giftsUsed),
        reasons: earned.reasons, missing: earned.missing, unlisted: earned.unlisted,
        picks: opts.manual ? [] : best.picks, choices,
        saving: round2(regularTotal - total),
        bestSaving: best.save,
        ideas: earned.earned > (opts.manual ? giftsUsed : best.gifts) ? addIdeas(models, promo, items) : []
      },
      program: programCheck(items),
      totals: {
        perKitchen: total, package: round2(total * kitchens), retail: round2(retail * kitchens),
        beforeGifts: round2(regularTotal * kitchens), giftSaving: round2((regularTotal - total) * kitchens),
        savingVsRetail: round2((retail - total) * kitchens),
        cost: costKnown && opts.costs ? round2(costTotal * kitchens) : null,
        margin: costKnown && opts.costs ? round2((total - costTotal) * kitchens) : null
      },
      warnings
    };
  }

  const api = { round2, buildIndex, parse, giftsEarned, giftOptions, bestGifts, programCheck, quote, CATEGORY_NAME, TREATMENTS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.QuoteEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
