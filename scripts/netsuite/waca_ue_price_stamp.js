/**
 * @NApiVersion 2.1
 * @NScriptType UserEventScript
 * @NModuleScope SameAccount
 */
// ---------------------------------------------------------------------------
// Wilson AC & Appliance: stamp each sales order line with the date its price
// was set and the price level it was set from.
//
// THIS FILE RUNS INSIDE NETSUITE, NOT IN AGILITY. It is kept in the Agility
// repo so there is one place to find it. Install steps: docs/netsuite/price-stamp.md
//
// Andrew, 12/26/2026: "Can we stamp an order line with the price level and
// date it was saved in NetSuite?" ... "we can build a report of aging pricing
// lines anytime we want at the brand level". And later that day: "the date
// should move when the line is repriced because the pricing is now pulling
// from the current prices, not historic pricing ... We'll control that in
// Agility POS, so it should be today's pricing engine and that will override
// the price and date stamp on the line".
//
// The rule (the same rule Agility's quote tool and POS will follow):
// the stamp is the day the line's price was last set, and the level it was
// set from.
//   1. A new line is stamped today (Central time) with the name of the price
//      level on the line.
//   2. A line that is re-priced is stamped again, today. Re-priced means its
//      price level changed, its rate changed, or its product was swapped for
//      another. A change of quantity alone is not a re-price.
//   3. A stamp that comes with the save is never touched. When Agility saves
//      a line, or re-prices one, it sends its own date and level, and those
//      stand. So does a date a person types over.
//   4. Nothing else moves a stamp. Saving the order again leaves it alone.
//   5. A line that was on the order before this script was installed has no
//      stamp. The first time that order is saved again, the line takes the
//      date the ORDER was first saved (or, failing that, the order's own
//      date), unless it is re-priced in that save: then it takes today.
//
// It writes two line fields and nothing else:
//   custcol_waca_price_date    Price Date              (Date)
//   custcol_waca_price_level   Price Level When Priced (Free-Form Text)
// If anything goes wrong it writes one line to the script's log and lets the
// order save. It never stops an order from saving.
// ---------------------------------------------------------------------------
define(['N/search', 'N/log'], (search, log) => {
  const LINES = 'item';
  const PRICE_DATE = 'custcol_waca_price_date';
  const PRICE_LEVEL = 'custcol_waca_price_level';
  // Lines that are not something being sold at a price level.
  const NOT_PRICED = new Set(['Subtotal', 'Description', 'Discount', 'Markup', 'Payment', 'Group', 'EndGroup']);

  // The calendar date in Central time for a moment in time, as a date NetSuite reads the same way whatever time
  // zone its server or the person saving is in (noon of that day, built from the day's own year, month and day).
  // Daylight time in the US runs from 2 AM on the second Sunday of March to 2 AM on the first Sunday of November.
  const centralDate = (moment) => {
    const t = moment.getTime(), year = moment.getUTCFullYear();
    const sunday = (month, nth) => { const first = new Date(Date.UTC(year, month, 1)).getUTCDay(); return 1 + ((7 - first) % 7) + 7 * (nth - 1); };
    const starts = Date.UTC(year, 2, sunday(2, 2), 8);    // 2 AM CST is 08:00 UTC
    const ends = Date.UTC(year, 10, sunday(10, 1), 7);    // 2 AM CDT is 07:00 UTC
    const central = new Date(t - (t >= starts && t < ends ? 5 : 6) * 3600000);
    return new Date(central.getUTCFullYear(), central.getUTCMonth(), central.getUTCDate(), 12);
  };

  const isDate = (d) => !!d && typeof d.getTime === 'function' && !isNaN(d.getTime());
  const value = (rec, field, line) => rec.getSublistValue({ sublistId: LINES, fieldId: field, line });
  // A rate or an amount as text that compares the same whether NetSuite hands it over as 1000, 1000.00 or "1000".
  const money = (v) => { if (v === '' || v === null || v === undefined) return ''; const n = Number(v); return isNaN(n) ? String(v) : n.toFixed(6); };
  // A stamped date as its calendar day, to tell whether this save changed it.
  const day = (d) => (isDate(d) ? `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` : String(d || ''));

  // The name of the price level on a line: "Wilson Price (Base Price)", "UMRP", or "Custom" for a typed-in price.
  const names = new Map();
  const levelName = (rec, line) => {
    const id = String(value(rec, 'price', line) || '');
    if (!id) return '';
    if (id === '-1') return 'Custom';
    if (names.has(id)) return names.get(id);
    let name = '';
    try { name = String(rec.getSublistText({ sublistId: LINES, fieldId: 'price', line }) || ''); } catch (e) { name = ''; }
    if (!name) {
      try { name = String(search.lookupFields({ type: 'pricelevel', id, columns: ['name'] }).name || ''); } catch (e) { name = ''; }
    }
    if (!name) return `Level ${id}`;   // not remembered: the next line asks again
    names.set(id, name);
    return name;
  };

  // The order as it was before this save, by each line's own key: its product, its price and its stamp.
  const linesBefore = (rec) => {
    const was = new Map();
    if (!rec) return was;
    const count = rec.getLineCount({ sublistId: LINES });
    for (let i = 0; i < count; i++) {
      const key = String(value(rec, 'lineuniquekey', i) || '');
      if (!key) continue;
      was.set(key, {
        item: String(value(rec, 'item', i) || ''), level: String(value(rec, 'price', i) || ''),
        rate: money(value(rec, 'rate', i)), amount: money(value(rec, 'amount', i)),
        date: day(value(rec, PRICE_DATE, i)), stamped: String(value(rec, PRICE_LEVEL, i) || ''),
      });
    }
    return was;
  };

  const stamp = (rec, before) => {
    const was = linesBefore(before);
    const today = centralDate(new Date());
    // For a line that was already on the order, has no stamp and is not re-priced: the day the order was first saved, else the
    // order's own date (a plain calendar date, so its day is taken as it stands), else today.
    const firstSaved = before ? before.getValue({ fieldId: 'createddate' }) : null;
    const orderDate = before ? before.getValue({ fieldId: 'trandate' }) : null;
    const orderDay = isDate(firstSaved) ? centralDate(firstSaved) : isDate(orderDate) ? new Date(orderDate.getFullYear(), orderDate.getMonth(), orderDate.getDate(), 12) : today;
    const count = rec.getLineCount({ sublistId: LINES });
    for (let i = 0; i < count; i++) {
      const item = String(value(rec, 'item', i) || '');
      if (!item || NOT_PRICED.has(String(value(rec, 'itemtype', i) || ''))) continue;
      const key = String(value(rec, 'lineuniquekey', i) || '');
      const old = key !== '' ? was.get(key) : undefined;       // the line as it was before this save, if it was there
      // Re-priced: another product, another price level, another rate (or, on a line with no rate, another amount).
      const repriced = !!old && (old.item !== item || old.level !== String(value(rec, 'price', i) || '')
        || old.rate !== money(value(rec, 'rate', i)) || (old.rate === '' && old.amount !== money(value(rec, 'amount', i))));
      const date = value(rec, PRICE_DATE, i);
      // A stamp that came with this save: on a new line, or changed from what the line held before. It stands.
      const sent = !!date && (!old || day(date) !== old.date || String(value(rec, PRICE_LEVEL, i) || '') !== old.stamped);
      if (date && (sent || !repriced)) {                       // the stamp stands
        if (!value(rec, PRICE_LEVEL, i)) rec.setSublistValue({ sublistId: LINES, fieldId: PRICE_LEVEL, line: i, value: levelName(rec, i) });
        continue;
      }
      const when = old && !repriced ? orderDay : today;        // only an old line nobody re-priced takes the order's day
      rec.setSublistValue({ sublistId: LINES, fieldId: PRICE_DATE, line: i, value: when });
      rec.setSublistValue({ sublistId: LINES, fieldId: PRICE_LEVEL, line: i, value: levelName(rec, i) });
    }
  };

  const beforeSubmit = (context) => {
    try {
      const types = context.UserEventType;
      if (context.type !== types.CREATE && context.type !== types.EDIT) return;
      stamp(context.newRecord, context.type === types.EDIT ? context.oldRecord : null);
    } catch (e) {
      try { log.error({ title: 'Price stamp skipped', details: e && e.message ? e.message : String(e) }); } catch (ignore) { /* the order still saves */ }
    }
  };

  return { beforeSubmit };
});
