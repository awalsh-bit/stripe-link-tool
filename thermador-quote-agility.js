/* Thermador Builder Quote: Agility's rules, laid over Cayden's engine. His engine.js and quote-reader.js are not
   changed; this file is loaded after them and before his page starts, and puts its own quote(), programCheck()
   and checkQuote() in their place. Each one calls his and then applies two things Andrew asked for.

   Andrew 12/30/2026, 11:24 PM: "let's build it so that when the rules for preferred builder are broken, it shows
   the full value of the gift savings and full UMRP so the tool is always compliant. Also, let's call all items
   that are Thermador branded from NetSuite and by merch class display the groups each item belongs to.
   Refrigerators (include all freestanding and built ins). Ventilation (include all vent classes including
   downdraft). Dishwasher I guess is just the one built-in dishwasher category. Cooking includes ranges, cooktops,
   microwave and wall ovens."

   Andrew 12/31/2026, 10:18 AM, asked whether a cooktop alone or a microwave alone should pass as cooking: "darn,
   yes. the program must include cooking by Thermador's program rule to qualify as "cooking" which means a range or
   wall oven and cooktop or rangetop".

   1. Groups. Agility's server adds a group to each Thermador model in the price list, worked out from the model's
      merch class in NetSuite (lib/thermador-quote.js; his own category stands in for a model NetSuite does not
      have). Each line shows its group. The Preferred Builder check wants three of the four groups, and cooking by
      Thermador's own rule: a range, or a cooktop or rangetop with a wall oven. A microwave is in the Cooking
      group and is shown that way, and does not make a package qualify: the Cooking group counts toward the three
      only when that rule is met. His count of serialized pieces is kept as it is.

   Andrew 12/31/2026, 10:59 AM, on refrigeration and on where the rules are read from: "needs any two columns, but
   stupidly a freestanding refrigerator counts or a built in on it's own. I'm guessing we should have it pull from
   the merch classes or subclasses to remain consistent across brands for how we apply promotions". So both rules
   are read from NetSuite's class and subclass (see programCheck).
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
  // The group comes with the model from Agility's server. A row that carries none at all (a list sent some other way)
  // takes the group of his own category, as the server does for a model NetSuite does not have.
  const GROUP_BY_HIS_CATEGORY = { fridge_bf: 'refrigeration', column_ff: 'refrigeration', column_fz: 'refrigeration', column_wine: 'refrigeration', hood: 'ventilation', dishwasher: 'dishwasher',
    range: 'cooking', cooktop: 'cooking', rangetop: 'cooking', walloven: 'cooking', microwave: 'cooking', speedoven: 'cooking', microdrawer: 'cooking' };
  const groupOf = (m) => { if (!isThermador(m)) return ''; const g = m.grp != null ? m.grp : GROUP_BY_HIS_CATEGORY[m.c]; return NAME[g] ? g : ''; };

  /* The Preferred Builder check (Andrew 12/31). The part each model plays comes from NetSuite's class and subclass,
     sent by Agility's server as "prt"; his own category stands in when a row does not carry one.
       Cooking, required:  a range, or a cooktop or rangetop with a wall oven.
       Refrigeration:      one refrigerator, freestanding or built-in, or any two columns.
       Dishwasher, Ventilation: one model of the group.
     Three of the four are needed. His count of serialized pieces is kept as he wrote it. */
  const PART_BY_HIS_CATEGORY = { range: 'range', cooktop: 'top', rangetop: 'top', walloven: 'oven', speedoven: 'oven', fridge_bf: 'fridge', column_ff: 'column', column_fz: 'column', column_wine: 'column' };
  const partOf = (m) => (!isThermador(m) ? '' : m.prt != null ? m.prt : PART_BY_HIS_CATEGORY[m.c] || '');
  function programCheck(items) {
    const base = his.programCheck(items);
    const t = items.filter((it) => isThermador(it.model));
    const n = (part) => t.reduce((sum, it) => sum + (partOf(it.model) === part ? it.qty : 0), 0);
    const inGroup = (g) => t.some((it) => groupOf(it.model) === g);
    const range = n('range') > 0, top = n('top') > 0, oven = n('oven') > 0, columns = n('column');
    const met = { cooking: range || (top && oven), refrigeration: n('fridge') >= 1 || columns >= 2, dishwasher: inGroup('dishwasher'), ventilation: inGroup('ventilation') };
    const have = GROUPS.filter((g) => met[g]);
    const cooking = met.cooking;
    const cookingText = cooking ? 'Cooking is in the package'
      : top ? 'Cooking is incomplete: a cooktop or rangetop needs a wall oven with it'
        : oven ? 'Cooking is incomplete: a wall oven needs a cooktop or rangetop with it'
          : 'No cooking in the package (required): a range, or a cooktop or rangetop with a wall oven';
    const checks = [
      base.checks[0],
      { ok: cooking, text: cookingText },
      { ok: have.length >= 3, text: have.length + ' of 4 groups (3 needed)' + (have.length ? ': ' + have.map((g) => NAME[g].toLowerCase()).join(', ') : '') +
        (!met.refrigeration && columns === 1 ? '. One column is not refrigeration: it needs a second column' : '') }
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
    q.blocked = giftTrouble(items, promo, q, options);
    if (onQuote && !checking) onQuote(items, q, models);
    return q;
  }

  /* Gifts placed by hand that the package has not earned (Andrew 12/31, 11:54 AM: "when the promo is broken, there
     is an error that must be resolved before it shows pricing again, because right now it's showing an error, but
     it still is also showing an excessive discount for free gifts that isn't real"). His engine prices whatever is
     marked and adds a warning. Here the package is marked as blocked, with what is wrong, and the screen shows no
     price until it is put right. Gifts his engine chooses itself are always within what is earned.
       over:      more gifts placed than the package earns (a free Sapphire dishwasher takes two or three)
       notListed: a gift of a kind the gift list does not give that model */
  function giftTrouble(items, promo, q, options) {
    const manual = options && options.manual;
    if (!manual || !q.gifts) return null;
    const placed = [], notListed = [];
    for (const it of items) {
      const kind = manual[it.sku];
      if (!kind || kind === 'regular') continue;
      if (kind === 'upgrade' && (!promo || !promo.upgrade || promo.upgrade[it.sku] == null)) continue;   // his engine leaves this one regular
      const listed = q.gifts.choices.find((o) => o.sku === it.sku && o.kind === kind && o.units[0] === it.sku + '#0');
      placed.push({ sku: it.sku, kind, gifts: listed ? listed.gifts : 1 });
      if (!listed) notListed.push(it.sku);
    }
    const over = q.gifts.used > q.gifts.earned;
    if (!over && !notListed.length) return null;
    return { over, used: q.gifts.used, earned: q.gifts.earned, notListed, placed };
  }
  /* The screen (below) is told of each package his page prices. The check of a quote file prices packages of its
     own on the way, and those are not the page's. */
  let onQuote = null, checking = false;

  /* The check of a quote that is already written. The same rule: a package that has not earned builder pricing is
     checked at full UMRP, and a line found at the builder price is named as that. */
  function checkQuote(read, idx, promo, models, engine, costs) {
    checking = true;
    try { return checkedQuote(read, idx, promo, models, engine, costs); } finally { checking = false; }
  }
  function checkedQuote(read, idx, promo, models, engine, costs) {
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
  E.agility = { his, GROUPS, NAME, NOTICE, groupOf, partOf, atUmrp, giftTrouble };
  if (typeof module !== 'undefined' && module.exports) module.exports = E.agility;

  /* Two headings on his page say "builder price" whatever was priced. When the package is at UMRP they are
     corrected after he draws them. The page says which state it is in by showing the sentence above. */
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
  const WAS = 'Package at builder price', NOW = 'Package, Thermador at full UMRP';
  /* His page says "gifts" where the team says gift credits (Andrew 12/31, 12:18 PM: "talking about them in terms of
     "gift credits earned" will work the best"). Its own sentences are kept and only those words are changed, in the
     Gifts panel and the quote lines, after he draws them. */
  const CREDIT_WORDS = [
    [/\b(\d+) gifts? earned\b/, (m, n) => n + (n === '1' ? ' gift credit' : ' gift credits') + ' earned'],
    [/\bFree using (\d+) gifts\b/, 'Free using $1 gift credits'],
    [/\b(\d+) gifts are marked but the package earns (\d+)\./, '$1 gift credits are used but the package has earned $2.'],
    [/\b(\d+) gift is unused\b/, '$1 gift credit is unused'], [/\b(\d+) gifts are unused\b/, '$1 gift credits are unused'],
    [/This list earns no gift yet\./, 'This list earns no gift credit yet.'], [/for the third gift\b/, 'for a third gift credit']
  ];
  function creditWords() {
    for (const id of ['gifts', 'lines']) {
      const box = document.getElementById(id);
      if (!box) continue;
      const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        let text = node.nodeValue;
        for (const [find, put] of CREDIT_WORDS) text = text.replace(find, put);
        if (text !== node.nodeValue) node.nodeValue = text;
      }
    }
  }
  function relabel() {
    creditWords();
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
    build(wrap);
  }

  /* ---------- Promotion Maximizer: the screen ----------
     Andrew's mock-up, 12/31/2026: "name change, search and select by category, gift drag and drop, limit on screen
     explainer text", and "we enhanced Cayden's page, no reason for a whole new page as this should facilitate the
     function of Cayden's design". So this adds to his page and works it the way a person would: a model picked in
     a card is written into his list of models, and a gift dropped on a model is set with his own "Choose myself"
     boxes. His page still does all the pricing and all the drawing of the results. */
  const TITLE = 'Promotion Maximizer';
  const CARDS = ['refrigeration', 'ventilation', 'dishwasher', 'cooking'];   // the order Andrew listed them in
  const HITS = 8;
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const seen = { items: [], q: null, models: null, index: null };
  let armed = false, dragging = false, drawQueued = false, sayTimer = null;

  function build(wrap) {
    const bench = wrap.querySelector('.bench'), box = $('models');
    if (!bench || !box || $('pm-bar')) return;
    document.documentElement.classList.add('pm');
    const h1 = wrap.querySelector('header.top h1');
    if (h1) h1.textContent = TITLE;
    document.title = TITLE;

    // "Upload ePass Quote": his own file box, opened from a button where his drop area was
    const file = $('quote-file'), top = wrap.querySelector('header.top');
    if (file && top) {
      const up = document.createElement('button');
      up.type = 'button'; up.id = 'pm-upload'; up.className = 'pm-upload'; up.textContent = 'Upload ePass Quote';
      up.addEventListener('click', () => file.click());
      top.appendChild(up);
    }

    const bar = document.createElement('div');
    bar.id = 'pm-bar'; bar.className = 'pm-bar';
    bar.innerHTML = '<label for="pm-brand">Brand</label><select id="pm-brand"><option value="T">Thermador</option></select>' +
      '<span class="pm-credits" id="pm-credits"></span><span class="pm-say" id="pm-say" role="status"></span>' +
      '<button type="button" id="pm-gift" class="pm-gift" draggable="true" aria-pressed="false">Gift</button>';
    const cards = document.createElement('div');
    cards.id = 'pm-cards'; cards.className = 'pm-cards';
    cards.innerHTML = CARDS.map((g) => '<section class="pm-card" data-group="' + g + '"><h2>' + NAME[g] + '</h2>' +
      '<div class="pm-find"><input type="search" id="pm-find-' + g + '" placeholder="Search ' + NAME[g].toLowerCase() + '" aria-label="Search ' + NAME[g].toLowerCase() + '" autocomplete="off" autocapitalize="characters" spellcheck="false">' +
      '<ul class="pm-hits" hidden></ul></div><ul class="pm-tiles"></ul></section>').join('');
    const also = document.createElement('section');
    also.id = 'pm-also'; also.className = 'pm-also'; also.hidden = true;
    also.innerHTML = '<h2>Also in the package</h2><ul class="pm-tiles"></ul>';
    const stop = document.createElement('section');
    stop.id = 'pm-blocked'; stop.className = 'pm-blocked-box'; stop.hidden = true; stop.setAttribute('role', 'alert');
    wrap.insertBefore(bar, bench); wrap.insertBefore(stop, bench); wrap.insertBefore(cards, bench); wrap.insertBefore(also, bench);
    stop.addEventListener('click', (ev) => { if (ev.target.closest('#pm-best')) { const auto = $('mode-auto'); if (auto) auto.click(); } });

    // his notes at the foot of the page, folded away
    const foot = wrap.querySelector('footer');
    if (foot && !foot.querySelector('details')) {
      const d = document.createElement('details'), sum = document.createElement('summary');
      sum.textContent = 'Sources and notes';
      d.appendChild(sum);
      while (foot.firstChild) d.appendChild(foot.firstChild);
      foot.appendChild(d);
    }

    cards.querySelectorAll('.pm-card').forEach(wireSearch);
    for (const area of [cards, also]) wireTiles(area);
    wireGift($('pm-gift'));
    onQuote = (items, q, models) => {
      // at once, before his page draws the figures: no price is on the screen while the gifts are wrong
      document.documentElement.classList.toggle('pm-blocked', !!q.blocked);
      seen.items = items; seen.q = q;
      if (seen.models !== models) { seen.models = models; seen.index = E.buildIndex(models); }
      if (!drawQueued) { drawQueued = true; setTimeout(draw, 0); }
    };
  }

  function say(text) {
    const el = $('pm-say');
    if (!el) return;
    el.textContent = text || '';
    clearTimeout(sayTimer);
    if (text) sayTimer = setTimeout(() => { el.textContent = ''; }, 5000);
  }

  /* A model's picture, in a frame of one size (Andrew 12/31: "the main photo from wilsonappliance.com or Retail Deck
     thumbnail to the left of each item"). The address comes with the model from Agility's server. A model with no
     picture, or one whose picture does not load, keeps the empty frame so the rows still line up. */
  function picHtml(m) {
    return '<span class="pm-pic">' + (m && m.img ? '<img src="' + esc(m.img) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">' : '') + '</span>';
  }
  if (typeof document !== 'undefined') document.addEventListener('error', (ev) => { const el = ev.target; if (el && el.tagName === 'IMG' && el.parentNode && el.parentNode.className === 'pm-pic') el.remove(); }, true);

  /* ---- search and select ---- */
  function found(group, text) {
    const words = String(text || '').toUpperCase().split(/\s+/).filter(Boolean), first = words[0] || '';
    const list = (seen.models || []).filter((m) => groupOf(m) === group && words.every((w) => (m.s + ' ' + (m.d || '')).toUpperCase().indexOf(w) !== -1));
    const starts = (m) => (first && m.s.toUpperCase().indexOf(first) === 0 ? 0 : 1);
    return list.sort((a, b) => starts(a) - starts(b) || a.s.localeCompare(b.s));
  }
  function wireSearch(card) {
    const group = card.dataset.group, input = card.querySelector('input'), list = card.querySelector('.pm-hits');
    const close = () => { list.hidden = true; list.innerHTML = ''; };
    const open = () => {
      const all = found(group, input.value);
      list.innerHTML = all.slice(0, HITS).map((m) => '<li><button type="button" class="pm-hit" data-sku="' + esc(m.s) + '">' + picHtml(m) + '<span class="mono">' + esc(m.s) + '</span><span class="pm-hd">' + esc(m.d || '') + '</span></button></li>').join('') +
        (all.length > HITS ? '<li class="pm-more">' + (all.length - HITS) + ' more. Keep typing.</li>' : '') + (all.length ? '' : '<li class="pm-more">No match.</li>');
      list.hidden = false;
    };
    const pick = (sku) => { add(sku); input.value = ''; close(); input.focus(); };
    input.addEventListener('input', open);
    input.addEventListener('focus', open);
    input.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') { input.value = ''; close(); }
      if (ev.key === 'Enter') { ev.preventDefault(); const hit = list.querySelector('.pm-hit'); if (hit && input.value.trim()) pick(hit.dataset.sku); }
    });
    list.addEventListener('mousedown', (ev) => ev.preventDefault());   // the search box keeps the cursor
    list.addEventListener('click', (ev) => { const hit = ev.target.closest('.pm-hit'); if (hit) pick(hit.dataset.sku); });
    card.querySelector('.pm-find').addEventListener('focusout', (ev) => { if (!ev.relatedTarget || !ev.currentTarget.contains(ev.relatedTarget)) close(); });
  }

  /* ---- the list of models is his box; a card writes into it ---- */
  function handGifts() {   // gifts placed by hand, when his page is in "Choose myself": { model: kind }
    if (!$('mode-auto') || !seen.q) return null;
    const kept = {};
    for (const line of seen.q.lines) for (const part of line.parts) if (part.kind !== 'regular' && !/^Free with /.test(part.label || '')) kept[line.sku] = part.kind;
    return kept;
  }
  function setTreatments(want) {   // want: { model: kind }; every other model is put back to regular
    const manual = $('mode-manual');
    if (manual) manual.click();   // his page starts "Choose myself" from the best gifts
    for (let guard = 0; guard < 60; guard += 1) {
      const next = [...document.querySelectorAll('#lines select[data-sku]')].map((sel) => {
        const kind = want[sel.dataset.sku];
        return { sel, kind: kind && [...sel.options].some((o) => o.value === kind) ? kind : 'regular' };
      }).find((x) => x.sel.value !== x.kind);
      if (!next) return;
      next.sel.value = next.kind;
      next.sel.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }
  function setQty(sku, qty) {
    const box = $('models');
    if (!box || !seen.index) return;
    const parsed = E.parse(box.value, seen.index), list = parsed.items.map((it) => ({ sku: it.sku, qty: it.qty }));
    const at = list.find((x) => x.sku === sku), n = Math.max(0, Math.min(99, qty));
    if (at) at.qty = n; else if (n > 0) list.push({ sku, qty: n });
    const kept = handGifts();
    box.value = list.filter((x) => x.qty > 0).map((x) => (x.qty > 1 ? x.qty + ' ' : '') + x.sku).concat((parsed.unknown || []).map((u) => u.token)).join('\n');
    box.dispatchEvent(new Event('input', { bubbles: true }));   // his page prices the new list (and goes back to the best gifts)
    if (kept) { if (n === 0) delete kept[sku]; setTreatments(kept); }   // gifts placed by hand stay where they were put
  }
  const qtyOf = (sku) => { const it = seen.items.find((x) => x.sku === sku); return it ? it.qty : 0; };
  function add(sku) { setQty(sku, qtyOf(sku) + 1); }

  /* ---- the gift ---- */
  const lineOf = (sku) => (seen.q ? seen.q.lines.find((l) => l.sku === sku) : null);
  const optionsFor = (sku) => seen.q.gifts.choices.filter((o) => o.sku === sku && o.units[0] === sku + '#0');   // best saving first
  /* One drop of Gift is one gift (Andrew 12/31, 12:03 PM: "sapphire is counting as free not upgrade"). The first
     gift on a model puts on what one gift gives it: free for most, the $500 upgrade for a Sapphire dishwasher, the
     $1,000 upgrade for a Star Sapphire. Gift dropped again on the same model steps it up to what more gifts give: a
     Sapphire free with two, a Star Sapphire free with three. A gift goes on only if the package has earned it. */
  function give(sku) {
    const line = lineOf(sku), options = line && line.canGift ? optionsFor(sku) : [];
    if (!options.length) { say(sku + ' cannot take a gift.'); return; }
    const want = handGifts() || Object.fromEntries(seen.q.gifts.picks.map((o) => [o.sku, o.kind]));
    const giftsOn = (k) => { if (!want[k]) return 0; const o = optionsFor(k).find((x) => x.kind === want[k]); return o ? o.gifts : 1; };
    const here = giftsOn(sku), earned = seen.q.gifts.earned;
    const left = earned - Object.keys(want).filter((k) => k !== sku).reduce((n, k) => n + giftsOn(k), 0);   // what this model may use in all
    const next = options.slice().sort((a, b) => a.gifts - b.gifts || b.save - a.save).find((o) => o.gifts > here);
    if (!next) { say(sku + ' already has its gift.'); return; }
    if (left <= here) { say(earned ? 'No gift credit is left. Take a gift off first.' : 'This package has not earned a gift credit.'); return; }
    if (next.gifts > left) { say(tooFew(sku, next, left)); return; }
    want[sku] = next.kind;
    setTreatments(want);
    say('');
  }
  const credits = (n) => n + (n === 1 ? ' gift credit' : ' gift credits');
  const tooFew = (sku, option, left) => E.TREATMENTS[option.kind].label + ' on ' + sku + ' uses ' + credits(option.gifts) + ', and ' + left + (left === 1 ? ' is' : ' are') + ' left for it.';
  /* The offers a model can take are all on its tile, each with the gift credits it uses, and a tap changes between
     them (Andrew 12/31, 12:18 PM: "make it clear that free sapphire and free star sapphire are consuming "2 gift
     credits" and "3 gift credits" and ability to easily cycle through gift credits"). */
  function choose(sku, kind) {
    const option = optionsFor(sku).find((o) => o.kind === kind);
    if (!option) return;
    const want = handGifts() || Object.fromEntries(seen.q.gifts.picks.map((o) => [o.sku, o.kind]));
    if (want[sku] === kind) return;
    const giftsOn = (k) => { if (!want[k]) return 0; const o = optionsFor(k).find((x) => x.kind === want[k]); return o ? o.gifts : 1; };
    const left = seen.q.gifts.earned - Object.keys(want).filter((k) => k !== sku).reduce((n, k) => n + giftsOn(k), 0);
    if (option.gifts > left) { say(tooFew(sku, option, left)); return; }
    want[sku] = kind;
    setTreatments(want);
    say('');
  }
  function ungive(sku) {
    const want = handGifts() || Object.fromEntries(seen.q.gifts.picks.map((o) => [o.sku, o.kind]));
    delete want[sku];
    setTreatments(want);
  }
  function arm(on) {
    armed = !!on;
    const button = $('pm-gift');
    document.documentElement.classList.toggle('pm-gifting', armed || dragging);
    if (button) { button.setAttribute('aria-pressed', armed ? 'true' : 'false'); button.firstChild.textContent = armed ? 'Pick a model' : 'Gift'; }
    document.querySelectorAll('.pm-tile').forEach((tile) => { if (armed && tile.classList.contains('can')) { tile.tabIndex = 0; tile.setAttribute('role', 'button'); } else { tile.removeAttribute('tabindex'); tile.removeAttribute('role'); } });
  }
  function wireGift(button) {
    if (!button) return;
    button.addEventListener('click', () => arm(!armed));
    button.addEventListener('dragstart', (ev) => {
      dragging = true;
      ev.dataTransfer.setData('text/plain', 'Gift'); ev.dataTransfer.effectAllowed = 'copy';
      document.documentElement.classList.add('pm-gifting');
    });
    button.addEventListener('dragend', () => { dragging = false; document.documentElement.classList.toggle('pm-gifting', armed); document.querySelectorAll('.pm-tile.over').forEach((x) => x.classList.remove('over')); });
    document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && armed) arm(false); });
  }
  function wireTiles(area) {
    const tileOf = (ev) => (ev.target.closest ? ev.target.closest('.pm-tile') : null);
    area.addEventListener('click', (ev) => {
      const tile = tileOf(ev);
      if (!tile) return;
      const act = ev.target.closest('button[data-act]'), sku = tile.dataset.sku;
      if (act) {
        if (act.dataset.act === 'more') setQty(sku, qtyOf(sku) + 1);
        if (act.dataset.act === 'less') setQty(sku, qtyOf(sku) - 1);
        if (act.dataset.act === 'ungift') ungive(sku);
        if (act.dataset.act === 'offer') choose(sku, act.dataset.kind);
        return;
      }
      if (armed) { arm(false); give(sku); }
    });
    area.addEventListener('keydown', (ev) => {
      const tile = tileOf(ev);
      if (armed && tile && ev.target === tile && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); arm(false); give(tile.dataset.sku); }
    });
    area.addEventListener('dragover', (ev) => {
      const tile = tileOf(ev);
      if (!dragging || !tile || !tile.classList.contains('can')) return;
      ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy'; tile.classList.add('over');
    });
    area.addEventListener('dragleave', (ev) => { const tile = tileOf(ev); if (tile && !tile.contains(ev.relatedTarget)) tile.classList.remove('over'); });
    area.addEventListener('drop', (ev) => {
      const tile = tileOf(ev);
      if (!dragging || !tile) return;
      ev.preventDefault(); tile.classList.remove('over');
      give(tile.dataset.sku);
    });
  }

  /* ---- drawing the models that are in the package, each under its group ---- */
  /* What an offer is called: the upgrade with its price, the others by his own names. */
  function offerWords(line, kind, each) {
    if (kind === 'upgrade') return 'Upgrade at $' + Number(line.upgradePrice != null ? line.upgradePrice : each).toLocaleString('en-US');
    return E.TREATMENTS[kind] ? E.TREATMENTS[kind].label : kind;
  }
  /* The gift on a tile: every offer that model can take, fewest gift credits first, each saying what it uses; the
     one that is on is marked. A trim kit that is free with its microwave just says so. */
  function giftHtml(sku, line, part) {
    if (/^Free with /.test(part.label || '')) return '<span class="pm-g"><span class="pill">' + esc(part.label) + '</span></span>';
    const offers = [];
    for (const o of optionsFor(sku).slice().sort((a, b) => a.gifts - b.gifts || b.save - a.save)) if (!offers.some((x) => x.kind === o.kind)) offers.push(o);
    if (!offers.some((o) => o.kind === part.kind)) offers.push({ kind: part.kind, gifts: 1 });   // marked, and not an offer the list gives it
    return '<span class="pm-g"><span class="pm-offers" role="group" aria-label="Gift on ' + esc(sku) + '">' + offers.map((o) => '<button type="button" class="pm-offer' + (o.kind === part.kind ? ' on' : '') + '" data-act="offer" data-kind="' + esc(o.kind) + '" aria-pressed="' + (o.kind === part.kind ? 'true' : 'false') + '">' +
      '<span class="pm-ol">' + esc(offerWords(line, o.kind, part.each)) + '</span><span class="pm-oc">' + credits(o.gifts) + '</span></button>').join('') + '</span>' +
      '<button type="button" class="pm-x" data-act="ungift" aria-label="Take the gift off ' + esc(sku) + '">\u00d7</button></span>';
  }
  function tileHtml(it, line) {
    const gift = line ? line.parts.find((p) => p.kind !== 'regular') : null;
    return '<li class="pm-tile' + (line && line.canGift ? ' can' : '') + (gift ? ' gifted' : '') + '" data-sku="' + esc(it.sku) + '">' + picHtml(it.model) +
      '<span class="pm-m mono">' + esc(it.sku) + '</span><span class="pm-d">' + esc(it.model.d || '') + '</span>' + (gift ? giftHtml(it.sku, line, gift) : '') +
      '<span class="pm-q"><button type="button" data-act="less" aria-label="One fewer ' + esc(it.sku) + '">\u2212</button><span class="pm-n" aria-label="Quantity">' + it.qty + '</span>' +
      '<button type="button" data-act="more" aria-label="One more ' + esc(it.sku) + '">+</button></span></li>';
  }
  function draw() {
    drawQueued = false;
    const cards = $('pm-cards'), also = $('pm-also'), q = seen.q;
    if (!cards || !also || !q) return;
    const active = document.activeElement, held = active && active.closest && active.closest('.pm-tile') ? { sku: active.closest('.pm-tile').dataset.sku, act: active.dataset ? active.dataset.act : '' } : null;
    const lines = new Map(q.lines.map((l) => [l.sku, l])), by = { '': [] };
    for (const g of CARDS) by[g] = [];
    for (const it of seen.items) by[groupOf(it.model)].push(it);
    for (const card of cards.querySelectorAll('.pm-card')) card.querySelector('.pm-tiles').innerHTML = by[card.dataset.group].map((it) => tileHtml(it, lines.get(it.sku))).join('');
    also.querySelector('.pm-tiles').innerHTML = by[''].map((it) => tileHtml(it, lines.get(it.sku))).join('');
    also.hidden = by[''].length === 0;
    const stop = $('pm-blocked'), was = stop ? stop.hidden : true;
    if (stop) {
      const b = q.blocked;
      stop.hidden = !b;
      if (b) {
        const count = (n) => (n === 0 ? 'none' : String(n));
        const why = [];
        if (b.over) why.push(credits(b.used) + (b.used === 1 ? ' is' : ' are') + ' used and this package has earned ' + count(b.earned) + '.');
        for (const sku of b.notListed) why.push(sku + ' cannot take the gift that is on it.');
        stop.innerHTML = '<h2>Fix the gifts to see pricing</h2><p>' + why.map(esc).join(' ') + '</p>' +
          '<p class="pm-placed">' + b.placed.map((g) => '<span><span class="mono">' + esc(g.sku) + '</span> ' + esc(E.TREATMENTS[g.kind] ? E.TREATMENTS[g.kind].label.toLowerCase() : g.kind) + ', ' + credits(g.gifts) + '</span>').join('') + '</p>' +
          '<div class="row"><button type="button" id="pm-best" class="primary">Use the best gifts</button></div>';
        if (was) stop.scrollIntoView({ block: 'nearest' });
      } else stop.innerHTML = '';
    }
    const button = $('pm-gift'), left = q.gifts ? q.gifts.unused : 0;
    if (button) {
      button.innerHTML = '<span>' + (armed ? 'Pick a model' : 'Gift') + '</span>' + (left > 0 ? '<span class="pm-left">' + left + '</span>' : '');
      button.setAttribute('aria-label', 'Gift' + (left > 0 ? ', ' + credits(left) + ' left' : ''));
    }
    // "Gift credits earned", beside the button: how many this package has earned, and how many are left to place
    const tally = $('pm-credits');
    if (tally && q.gifts) {
      const g = q.gifts, over = g.used > g.earned;
      tally.className = 'pm-credits' + (over ? ' over' : '');
      tally.innerHTML = '<strong>' + credits(g.earned) + ' earned</strong>' + (q.kitchens > 1 ? ' per kitchen' : '') + (g.earned || g.used ? ' \u00b7 ' + (over ? g.used + ' used' : g.unused + ' left') : '');
    }
    if (armed) arm(true);
    if (held) {
      const again = [...document.querySelectorAll('.pm-tile')].find((x) => x.dataset.sku === held.sku);
      // the same button on the same model, if the model is still there. When - took the last one out, the cursor goes
      // nowhere: putting it in the search opened the search (Andrew 12/31, 12:09 PM: "a bit annoying").
      const to = again ? again.querySelector('button[data-act="' + (held.act === 'ungift' ? 'more' : held.act) + '"]') : null;
      if (to) to.focus({ preventScroll: true });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
})(typeof window !== 'undefined' ? window : globalThis);
