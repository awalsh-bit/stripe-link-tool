/* Reads a Wilson quote print form (the PDF ePASS prints) and checks it against the BSH form.
   Pure functions, no DOM and no PDF library: readQuote() takes the text runs pdf.js returns,
   so the same code runs in the page and in the tests.

   The print form is a table repeated on every page:
     QTY | MODEL # | DESCRIPTION | PRICE | EXT PRICE
   A model line has a quantity, a model number, a description of one to four rows and then an
   indented "BRAND, PRODUCT TYPE, Colour" row. Service and parts lines have no model number.
   A gift shows up on a quote in one of three ways, and all three are read:
     - the item at its price, then a "-1 Luxury Gift with Purchase" line taking money back off;
     - the item keyed at the upgrade price ($500, $600, $1,000);
     - the item with "-" in both price columns (free).

   Nothing above the table (customer, addresses, phone numbers) is read or kept. */
(function (root) {
  'use strict';

  const round2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
  const BSH_BRANDS = { THERMADOR: 'T', BOSCH: 'B', GAGGENAU: 'G' };
  const UNIT_TOLERANCE = 1; // dollars a unit: quotes are keyed to the whole dollar, the form carries cents

  const text = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const isMoney = (s) => /^-?\$?(\d{1,3}(,\d{3})+|\d+)(\.\d{1,2})?$/.test(s);
  const money = (s) => Number(s.replace(/[$,]/g, ''));
  const isQty = (s) => /^-?\d{1,4}$/.test(s);

  /* Text runs that share a baseline, top of the page first, left to right. */
  function rowsOf(items) {
    const runs = items.map((it) => ({ x: +it.x, y: +it.y, w: +it.w || 0, s: text(it.s) })).filter((it) => it.s);
    runs.sort((a, b) => b.y - a.y || a.x - b.x);
    const rows = [];
    for (const it of runs) {
      const row = rows[rows.length - 1];
      if (row && Math.abs(row.y - it.y) <= 2.5) row.cells.push(it);
      else rows.push({ y: it.y, cells: [it] });
    }
    rows.forEach((r) => r.cells.sort((a, b) => a.x - b.x));
    return rows;
  }

  function findCell(row, test) { return row.cells.find((c) => test(c.s.toUpperCase())); }

  /* The column edges of one page, taken from its own header row. */
  function columnsOf(rows) {
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const qty = findCell(row, (s) => s === 'QTY');
      const model = findCell(row, (s) => /^MODEL\s*#?$/.test(s));
      const price = findCell(row, (s) => s === 'PRICE');
      const ext = findCell(row, (s) => /^EXT\.?\s*PRICE$/.test(s));
      if (!qty || !model || !price || !ext) continue;
      const desc = findCell(row, (s) => s === 'DESCRIPTION');
      const descX = desc ? desc.x : (model.x + price.x) / 2;
      return {
        index: i,
        qtyLeft: qty.x - 10,
        qtyRight: qty.x + qty.w + 3,
        modelRight: model.x + 0.4 * (descX - model.x),
        moneyLeft: price.x - 25,
        moneySplit: (price.x + price.w / 2 + ext.x + ext.w / 2) / 2
      };
    }
    return null;
  }

  function findBelow(rows, labelTest, valueTest) {
    for (let i = 0; i < rows.length; i++) {
      const label = rows[i].cells.find((c) => labelTest(c.s));
      if (!label) continue;
      for (let j = i + 1; j < rows.length && rows[i].y - rows[j].y < 40; j++) {
        const hit = rows[j].cells.find((c) => valueTest(c.s) && c.x + c.w > label.x - 30 && c.x < label.x + label.w + 30);
        if (hit) return hit.s;
      }
    }
    return null;
  }

  function findBeside(rows, labelTest) {
    for (let i = 0; i < rows.length; i++) {
      const label = rows[i].cells.find((c) => labelTest(c.s.toUpperCase()));
      if (!label) continue;
      for (let j = Math.max(0, i - 1); j <= Math.min(rows.length - 1, i + 1); j++) {
        if (Math.abs(rows[j].y - rows[i].y) > 4) continue;
        const hit = rows[j].cells.find((c) => c.x > label.x + label.w && isMoney(c.s));
        if (hit) return money(hit.s);
      }
    }
    return null;
  }

  /* pages: one array per page of {x, y, w, s}; y is measured up from the bottom of the page.
     Returns {ok, reason, number, date, pages, lines, subtotal, linesTotal, adds, split}.
     A line is {qty, model, desc, brand, type, price, ext, free, credits:[{desc, amount}], page}. */
  function readQuote(pages) {
    const out = { ok: false, reason: '', number: null, date: null, pages: pages.length, lines: [], subtotal: null, linesTotal: 0, adds: null, split: false };
    let sawText = false, sawTable = false, lastModelLine = null;

    pages.forEach((items, p) => {
      const rows = rowsOf(items || []);
      if (rows.length) sawText = true;
      if (!out.number) out.number = findBelow(rows, (s) => /^(QUOTE|INVOICE|ORDER)\s+NUMBER$/i.test(s), (s) => /^[A-Z]{1,2}\d{6,}(-\d+)?$/.test(s));
      if (!out.date) out.date = findBelow(rows, (s) => /^DATE$/i.test(s), (s) => /^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(s));
      const sub = findBeside(rows, (s) => s === 'SUB TOTAL' || s === 'SUBTOTAL');
      if (sub != null) out.subtotal = sub;

      const col = columnsOf(rows);
      if (!col) return;
      sawTable = true;

      // Where the description column starts on this page: continuation rows start there, the brand row is indented.
      let descLeft = Infinity;
      const body = [];
      for (let i = col.index + 1; i < rows.length; i++) {
        const row = rows[i];
        const first = row.cells[0].s.toUpperCase();
        if (/^EXTENDED WARRANTY/.test(first) || row.cells.some((c) => /^SUB ?TOTAL$/i.test(c.s))) break;
        const r = { y: row.y, qty: null, model: [], desc: [], price: null, ext: null, dash: false };
        for (const c of row.cells) {
          const right = c.x + c.w;
          if (c.x >= col.qtyLeft && right <= col.qtyRight && isQty(c.s)) r.qty = Number(c.s);
          else if (c.x >= col.qtyRight - 1 && c.x < col.modelRight) r.model.push(c.s);
          else if (c.x >= col.moneyLeft && (isMoney(c.s) || c.s === '-')) {
            const value = c.s === '-' ? 0 : money(c.s);
            if (c.s === '-') r.dash = true;
            if (c.x + c.w / 2 < col.moneySplit) r.price = value; else r.ext = value;
          } else if (c.x >= col.modelRight) r.desc.push(c);
        }
        if (r.qty != null && r.desc.length) descLeft = Math.min(descLeft, r.desc[0].x);
        body.push(r);
      }

      let current = null, lastY = null;
      for (const r of body) {
        const words = r.desc.map((c) => c.s).join(' ');
        if (/has been split/i.test(words)) out.split = true;
        if (r.qty != null) {
          current = {
            qty: r.qty, model: r.model.join('').replace(/\s+/g, '').toUpperCase(), desc: words, brand: '', type: '',
            price: r.price, ext: r.ext != null ? r.ext : (r.price != null ? round2(r.price * r.qty) : null),
            free: r.dash && !r.price && !r.ext, credits: [], page: p + 1
          };
          lastY = r.y;
          if (!current.model && current.ext != null && current.ext < 0 && lastModelLine) {
            // Money taken back off the item above it (a gift, a discount).
            lastModelLine.credits.push({ desc: words, amount: current.ext });
            current.creditFor = lastModelLine.model;
          }
          out.lines.push(current);
          if (current.model) lastModelLine = current;
          continue;
        }
        if (current && r.desc.length && lastY - r.y <= 13.5) {
          lastY = r.y;
          if (r.desc[0].x >= descLeft + 5 && !current.brand) {
            const parts = words.split(',');
            current.brand = text(parts[0]).toUpperCase();
            current.type = text(parts.slice(1).join(','));
          } else if (!current.brand) current.desc = text(current.desc + ' ' + words);
          continue;
        }
        current = null; // a section heading or a note typed on the quote
      }
    });

    if (!sawText) { out.reason = 'no-text'; return out; }
    if (!sawTable) { out.reason = 'not-a-quote'; return out; }
    out.linesTotal = round2(out.lines.reduce((s, l) => s + (l.ext || 0), 0));
    out.adds = out.subtotal == null ? null : Math.abs(out.linesTotal - out.subtotal) < 0.015;
    out.ok = true;
    return out;
  }

  /* Several files dropped together (a quote that was split in two) read as one package. */
  function combine(reads) {
    const good = reads.filter((r) => r && r.ok);
    if (!good.length) return reads[0] || { ok: false, reason: 'not-a-quote', lines: [] };
    if (good.length === 1) return good[0];
    const all = { ok: true, reason: '', number: good.map((r) => r.number).filter(Boolean).join(' + '), date: good[0].date, pages: 0, lines: [], subtotal: 0, linesTotal: 0, adds: true, split: false };
    for (const r of good) {
      all.pages += r.pages; all.lines = all.lines.concat(r.lines); all.linesTotal = round2(all.linesTotal + r.linesTotal);
      all.subtotal = all.subtotal == null || r.subtotal == null ? null : round2(all.subtotal + r.subtotal);
      if (r.adds === false) all.adds = false;
      if (r.adds == null && all.adds) all.adds = null;
      if (r.split) all.split = true;
    }
    return all;
  }

  /* ---------- checking the quote against the form ---------- */

  function within(a, b, qty) { return Math.abs(a - b) <= UNIT_TOLERANCE * Math.max(1, qty) + 0.005; }

  /* read: what readQuote returned. idx/promo/models: the page's data. E: the quote engine.
     costs: {sku: [cost, upgradeCost]} when cost is showing, else null.
     Returns everything the page needs to show the check; see the fields at the bottom. */
  function checkQuote(read, idx, promo, models, E, costs) {
    const merged = new Map();      // BSH models in the form, by SKU
    const missing = [];            // a BSH brand name on the line but the model is not in the form
    const others = [];             // other brands, left out
    let service = 0, looseCredits = 0, returns = 0;

    for (const line of read.lines) {
      if (!line.model) { if (line.creditFor) continue; if ((line.ext || 0) < 0) looseCredits++; else service++; continue; }
      if (line.qty <= 0) { returns++; continue; }
      const m = idx.get(line.model);
      const credit = round2(line.credits.reduce((s, c) => s + c.amount, 0));
      if (!m) {
        const entry = { model: line.model, qty: line.qty, brand: line.brand, ext: line.ext };
        if (BSH_BRANDS[line.brand]) missing.push(entry); else others.push(entry);
        continue;
      }
      const row = merged.get(m.s) || { sku: m.s, model: m, qty: 0, gross: 0, credit: 0, free: false, creditNotes: [] };
      row.qty += line.qty;
      row.gross = round2(row.gross + (line.ext || 0));
      row.credit = round2(row.credit + credit);
      row.free = row.free || line.free;
      line.credits.forEach((c) => row.creditNotes.push(c.desc));
      merged.set(m.s, row);
    }

    const listText = [...merged.values()].map((r) => (r.qty > 1 ? r.qty + ' ' : '') + r.sku)
      .concat(missing.map((r) => (r.qty > 1 ? r.qty + ' ' : '') + r.model)).join('\n');
    const items = [...merged.values()].map((r) => ({ sku: r.sku, qty: r.qty, model: r.model }));

    // What each line is priced as: one unit of a line can carry a gift, the rest are at the regular price.
    const freeList = new Set(promo.free);
    const halfList = new Set(promo.half);
    const manual = {};
    for (const r of merged.values()) {
      const m = r.model;
      const base = m.p != null ? m.p : m.u;
      r.net = round2(r.gross + r.credit);
      const rest = (r.qty - 1) * base;
      const candidates = [{ kind: 'regular', total: r.qty * base, listed: true }];
      candidates.push({ kind: 'free', total: rest, listed: freeList.has(r.sku) || !!(promo.freeWithGifts && promo.freeWithGifts[r.sku]) });
      const upgrade = promo.upgrade[r.sku] != null ? promo.upgrade[r.sku] : m.g;
      if (upgrade != null) candidates.push({ kind: 'upgrade', total: rest + upgrade, listed: promo.upgrade[r.sku] != null });
      candidates.push({ kind: 'half', total: rest + round2(base * 0.5), listed: halfList.has(r.sku) });
      let pick = null;
      for (const c of candidates) {
        if (!within(r.net, c.total, r.qty)) continue;
        const gap = Math.abs(r.net - c.total);
        if (!pick || gap < pick.gap - 0.005 || (Math.abs(gap - pick.gap) <= 0.005 && c.listed && !pick.listed)) pick = { kind: c.kind, gap };
      }
      r.kind = pick ? pick.kind : 'regular';
      r.matched = !!pick;
      if (r.kind !== 'regular') manual[r.sku] = r.kind;
    }
    // A free microwave brings its trim kit with it; the engine frees the trim itself.
    for (const sku of Object.keys(manual)) {
      if (manual[sku] !== 'free' || !promo.bundle || !promo.bundle[sku]) continue;
      for (const extra of promo.bundle[sku]) if (manual[extra] === 'free') delete manual[extra];
    }

    const asWritten = E.quote(items, promo, models, { kitchens: 1, manual, costs: costs || null });
    const best = E.quote(items, promo, models, { kitchens: 1, manual: null, costs: costs || null });
    const bestBySku = new Map(best.lines.map((l) => [l.sku, l]));

    const rows = [];
    let quoted = 0, off = 0, offLines = 0;
    for (const line of asWritten.lines) {
      const r = merged.get(line.sku);
      const diff = round2(r.net - line.ext);
      const ok = within(r.net, line.ext, r.qty);
      const base = line.builder != null ? line.builder : line.umrp;
      const gifted = line.parts.find((p) => p.kind !== 'regular');
      let reads = gifted ? gifted.label : (line.builder != null ? 'Builder price' : 'UMRP (no builder price)');
      if (gifted && gifted.kind === 'upgrade') reads = 'Upgrade price';
      let note = '';
      if (!ok) {
        const each = r.net / r.qty;
        if (line.builder != null && within(each, line.umrp, 1)) { reads = 'UMRP'; note = 'Full UMRP, not the builder price.'; }
        else if (line.builder != null && within(each, round2(line.umrp * 0.95), 1)) { reads = '5% off UMRP'; note = 'The Thermador Builder UMRP price, not Preferred Builder.'; }
        else {
          const pct = base ? Math.abs(100 * diff / (base * r.qty)) : 0;
          reads = pct.toFixed(1) + '% ' + (diff < 0 ? 'under' : 'over') + (line.builder != null ? ' builder price' : ' UMRP');
          note = 'Not a price in the Q4 2026 form.';
        }
        off = round2(off + diff); offLines++;
      } else if (r.credit < 0 && !gifted) {
        note = 'Has a credit line but still reads as the regular price.';
      }
      quoted = round2(quoted + r.net);
      const b = bestBySku.get(line.sku);
      const bestGift = b.parts.find((p) => p.kind !== 'regular');
      rows.push({
        sku: line.sku, desc: line.desc, qty: r.qty, gross: r.gross, credit: r.credit, net: r.net, kind: r.kind,
        reads, note, expected: line.ext, diff, ok, gifted: !!gifted,
        bestExt: b.ext, bestLabel: bestGift ? bestGift.label : '', bestDiffers: Math.abs(b.ext - line.ext) > 0.005
      });
    }

    const giftGap = round2(asWritten.totals.perKitchen - best.totals.perKitchen);
    return {
      number: read.number, date: read.date, pages: read.pages, split: read.split,
      subtotal: read.subtotal, linesTotal: read.linesTotal, adds: read.adds,
      modelLines: read.lines.filter((l) => l.model).length, service, looseCredits, returns,
      rows, missing, others, listText, manual,
      quoted,                                   // what the quote charges for the BSH lines, after gift lines
      expected: asWritten.totals.perKitchen,    // the same gifts at the form's prices
      best: best.totals.perKitchen,             // the form's prices with the best gifts
      priceOff: off, priceOffLines: offLines,
      giftGap,                                  // > 0: better gifts were available
      giftsEarned: asWritten.gifts.earned, giftsUsed: asWritten.gifts.used,
      giftSaving: asWritten.gifts.saving, bestSaving: best.gifts.saving, bestPicks: best.gifts.picks,
      giftWarnings: asWritten.warnings,
      cost: asWritten.totals.cost, margin: asWritten.totals.cost == null ? null : round2(quoted - asWritten.totals.cost)
    };
  }

  const api = { readQuote, combine, checkQuote, rowsOf, UNIT_TOLERANCE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.QuoteReader = api;
})(typeof window !== 'undefined' ? window : globalThis);
