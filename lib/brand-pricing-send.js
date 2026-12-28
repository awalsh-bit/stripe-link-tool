// ---------------------------------------------------------------------------
// Sending a brand's prices to NetSuite (Andrew 12/27/2026: "Yes build the step
// that sends it to NetSuite").
//
// What goes: for each item of the brand's price file and each price level its
// rules set, the PRICE (onto the item) and the COST that goes with it (a
// Purchase Rate Mapping row for that item and level: "it will be important to
// bring sell price and the corresponding cost through via price levels in
// Netsuite", Andrew 12/26). Only what differs from NetSuite is sent.
//
// How:
//   1. brandSendPlan   every change set out before anything is sent: new, up, down,
//                 the same, and what is held back and why. It changes nothing.
//   2. startBrandSend  an executive's click turns the plan into a list of changes
//                 kept in Agility's database. One unfinished send per brand.
//   3. stepBrandSend   sends the next few and says how far it has got. THE PAGE
//                 CALLS IT AGAIN AND AGAIN WHILE IT IS OPEN: nothing here runs
//                 on a timer, so a send stops when the page is closed and goes
//                 on when someone presses Continue. Safe with two pages or two
//                 copies of the server at it: a change is claimed before it is
//                 sent, and sending a price twice leaves the same price.
//   4. checkBrandSend  when the last one is done, NetSuite is read again and every
//                 change is compared with what is there.
//
// Never: a price or cost of zero, a delete, a second cost row for an item and
// level, anything for an item whose model in NetSuite is not the file's.
// What NetSuite had before is kept with every change, so there is a record.
//
// Tables (made on first use): brand_pricing_sends, brand_pricing_send_tasks.
// They hold dealer cost: executives only, like the price files.
// See docs/netsuite/brand-pricing-strategy.md.
// ---------------------------------------------------------------------------

import crypto from "crypto";
import { getPostgresPool } from "./data-postgres.js";
import { NetSuiteError, netsuiteSetItemPrices, netsuiteSetCostRow } from "./netsuite.js";
import { netsuiteItemsNow, netsuiteCostRowsNow } from "./netsuite-reads.js";
import { brandPricingKey, say, clean } from "./brand-pricing.js";
import { workPrices } from "./brand-pricing-file.js";

const BIG = 0.2;          // a price that moves by more than this against NetSuite is pointed out
const AT_ONCE = 6;        // changes claimed together
const STEP_MS = 4000;     // how long one call keeps sending before it answers, so the page can show how far it has got
const IN_A_ROW = 5;       // changes NetSuite turns down one after another before the send waits for a person
const LEASE = "3 minutes"; // a change claimed and never finished (the server stopped) is free again after this

const cents = (v) => Math.round(Number(v) * 100);
// NetSuite's name for an item and the file's model are the same model whatever their capitals and spaces. A child
// item is named "parent : child".
const model = (v) => String(v || "").split(" : ").pop().replace(/\s+/g, "").toUpperCase();

let ready = null;
async function db() {
  const pool = await getPostgresPool();
  if (!pool) throw new Error("DATABASE_URL is not configured.");
  if (!ready) {
    ready = pool.query(`
      CREATE TABLE IF NOT EXISTS brand_pricing_sends (
        id BIGSERIAL PRIMARY KEY,
        brand_key TEXT NOT NULL,
        brand TEXT NOT NULL,
        state TEXT NOT NULL DEFAULT 'sending',
        file_name TEXT NOT NULL DEFAULT '',
        levels JSONB NOT NULL DEFAULT '[]'::jsonb,
        before JSONB NOT NULL DEFAULT '{}'::jsonb,
        checked JSONB,
        started_by TEXT NOT NULL DEFAULT '',
        started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        finished_at TIMESTAMPTZ);
      CREATE UNIQUE INDEX IF NOT EXISTS brand_pricing_sends_one_open ON brand_pricing_sends (brand_key) WHERE state = 'sending';
      CREATE TABLE IF NOT EXISTS brand_pricing_send_tasks (
        id BIGSERIAL PRIMARY KEY,
        send_id BIGINT NOT NULL REFERENCES brand_pricing_sends(id) ON DELETE CASCADE,
        seq INTEGER NOT NULL,
        item TEXT NOT NULL,
        model TEXT NOT NULL DEFAULT '',
        kind TEXT NOT NULL,
        data JSONB NOT NULL,
        state TEXT NOT NULL DEFAULT 'waiting',
        error TEXT NOT NULL DEFAULT '',
        claimed_at TIMESTAMPTZ,
        done_at TIMESTAMPTZ);
      CREATE INDEX IF NOT EXISTS brand_pricing_send_tasks_next ON brand_pricing_send_tasks (send_id, state, seq);`)
      .catch((err) => { ready = null; throw err; });
  }
  await ready;
  return pool;
}

// ---- 1. the plan ----
// Every change a send would make, and everything it would leave alone. Nothing is sent and nothing is kept.
//   rule, file   the brand's saved rules and its price file with its rows
//   now          netsuiteItemsNow() for the file's items: what NetSuite holds this minute
//   levels       the levels to send (their numbers); left out, every level the rules set
//   underCost    no longer looked at (12/28). A price under its cost is sent like any other and only flagged
//                (`under` on the level, `u` on the cell). Andrew: "Don't worry about being under cost holding
//                things back, just continue to flag it. I'll know when it is wrong." It usually means a retail
//                SPA or another off-invoice deal the price file does not carry.
// Per item and level:
//   price   none (the rules give no price: NetSuite is left as it is), same, fresh (NetSuite has none), up, down
//   cost    none (no cost known: the price goes without one), same, fresh, change, twice (NetSuite already has two
//           rows for the item and level: left alone, never given a third)
// An item is left out whole when NetSuite has no such item, names it differently from the file, has it inactive, or
// has it as a kind of item Agility does not change.
// key: a fingerprint of exactly what would be sent. startBrandSend is given the key the person was shown, so what they
// approved and what is sent cannot differ.
export function brandSendPlan({ brand, rule, file, now, levels = null, underCost = false }) {
  const worked = workPrices({ rule, file, now: now.prices, rows: true });
  const set = worked.levels.filter((l) => l.set);
  const wanted = levels ? new Set(levels.map(String)) : null;
  const tally = new Map(set.map((l) => [l.id, { id: l.id, name: l.name, chosen: !wanted || wanted.has(l.id), price: { fresh: 0, up: 0, down: 0, same: 0, none: 0 }, cost: { fresh: 0, change: 0, same: 0, none: 0, twice: 0 }, under: 0, big: 0, prices: 0, costs: 0 }]));
  const left = { missing: 0, model: 0, inactive: 0, kind: 0 }, rows = [], todo = [];
  for (const r of worked.rows) {
    const theirs = now.items[r.i] || null;
    const why = !theirs ? "missing" : model(theirs.name) !== model(r.m) ? "model" : theirs.inactive ? "inactive" : !theirs.type ? "kind" : "";
    if (why) left[why] += 1;
    const cells = {}, prices = [], costs = [];
    for (const l of set) {
      const cell = r.l[l.id], t = tally.get(l.id), p = cell.p, c = cell.c !== undefined ? cell.c : r.c;
      const was = now.prices[r.i]?.[l.id] ?? null, had = now.costs[r.i]?.[l.id] || [];
      const op = p == null ? "none" : was == null ? "fresh" : cents(was) === cents(p) ? "same" : p > was ? "up" : "down";
      const cop = p == null ? "" : c == null ? "none" : had.length > 1 ? "twice" : !had.length ? "fresh" : cents(had[0].rate) === cents(c) ? "same" : "change";
      const under = p != null && c != null && p < c, big = p != null && was != null && Math.abs(p - was) / was > BIG;
      if (!why) { t.price[op] += 1; if (cop) t.cost[cop] += 1; if (under) t.under += 1; if (big) t.big += 1; }
      const go = !why && t.chosen && p != null; // under cost goes too (12/28); it is flagged, never held back
      const sp = go && (op === "fresh" || op === "up" || op === "down"), sc = go && (cop === "fresh" || cop === "change");
      if (sp) { t.prices += 1; prices.push({ level: l.id, was, now: p }); }
      if (sc) { t.costs += 1; costs.push({ level: l.id, row: had[0]?.row || "", was: had.length ? had[0].rate : null, now: c }); }
      cells[l.id] = { p, w: was, op, c, cw: had.length === 1 ? had[0].rate : null, cop, ...(under ? { u: 1 } : {}), ...(big ? { b: 1 } : {}), ...(sp ? { sp: 1 } : {}), ...(sc ? { sc: 1 } : {}) };
    }
    rows.push({ i: r.i, m: r.m, d: r.d, why, ...(why === "model" ? { theirs: clean(theirs.name, 80) } : {}), l: cells });
    if (prices.length || costs.length) todo.push({ item: r.i, model: r.m, type: theirs.type, prices, costs });
  }
  const key = crypto.createHash("sha256").update(JSON.stringify(todo.map((t) => [t.item, t.type, t.prices.map((p) => [p.level, cents(p.now)]), t.costs.map((c) => [c.level, c.row, cents(c.now)])]))).digest("hex").slice(0, 32);
  const list = [...tally.values()];
  return {
    brand, file: { name: file.name }, readAt: now.at, key, items: worked.items, left,
    levels: list,
    sending: { items: todo.length, prices: list.reduce((n, l) => n + l.prices, 0), costs: list.reduce((n, l) => n + l.costs, 0) },
    under: list.filter((l) => l.chosen).reduce((n, l) => n + l.under, 0),
    rows, todo
  };
}

// ---- 2. start ----
// The plan as a list of changes: for each item its cost rows first, then its prices, so a price is not in NetSuite
// ahead of its cost. before: every price the items had at every level, to tell afterwards what else NetSuite moved.
export async function startBrandSend({ plan, now, by = "" }) {
  if (!plan.todo.length) throw say("There is nothing to send.");
  const pool = await db(), tasks = [];
  for (const t of plan.todo) {
    for (const c of t.costs) tasks.push({ seq: tasks.length + 1, item: t.item, model: t.model, kind: "cost", data: c });
    if (t.prices.length) tasks.push({ seq: tasks.length + 1, item: t.item, model: t.model, kind: "price", data: { type: t.type, cells: t.prices } });
  }
  const before = Object.fromEntries(plan.todo.map((t) => [t.item, now.prices[t.item] || {}]));
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const id = (await client.query(`INSERT INTO brand_pricing_sends (brand_key, brand, file_name, levels, before, started_by) VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6) RETURNING id`,
      [brandPricingKey(plan.brand), plan.brand, plan.file.name, JSON.stringify(plan.levels.filter((l) => l.chosen).map((l) => ({ id: l.id, name: l.name }))), JSON.stringify(before), clean(by, 160)])).rows[0].id;
    for (let k = 0; k < tasks.length; k += 2000) {
      await client.query(`INSERT INTO brand_pricing_send_tasks (send_id, seq, item, model, kind, data) SELECT $1, x.seq, x.item, x.model, x.kind, x.data FROM jsonb_to_recordset($2::jsonb) AS x(seq int, item text, model text, kind text, data jsonb)`, [id, JSON.stringify(tasks.slice(k, k + 2000))]);
    }
    await client.query("COMMIT");
    return brandSendView(id);
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    if (err.code === "23505") throw say("A send for this brand is not finished. Continue it or stop it first."); // the one-open-send index
    throw err;
  } finally { client.release(); }
}

// ---- how a send stands ----
// Counted in what a person was shown: prices (one per item and level) and cost rows, not requests.
const shape = (r) => ({ id: String(r.id), brand: r.brand, state: r.state, file: r.file_name, levels: Array.isArray(r.levels) ? r.levels : [], by: r.started_by || "", startedAt: r.started_at ? new Date(r.started_at).toISOString() : "", finishedAt: r.finished_at ? new Date(r.finished_at).toISOString() : "", checked: r.checked || null });
async function counts(pool, ids) {
  const out = new Map(ids.map((id) => [String(id), { prices: { all: 0, sent: 0, failed: 0, waiting: 0 }, costs: { all: 0, sent: 0, failed: 0, waiting: 0 } }]));
  if (!ids.length) return out;
  const rows = (await pool.query(`SELECT send_id, kind, state, SUM(CASE WHEN kind = 'price' THEN jsonb_array_length(data->'cells') ELSE 1 END)::int AS n FROM brand_pricing_send_tasks WHERE send_id = ANY($1::bigint[]) GROUP BY send_id, kind, state`, [ids])).rows;
  for (const r of rows) {
    const c = out.get(String(r.send_id))[r.kind === "price" ? "prices" : "costs"];
    c.all += r.n;
    if (r.state === "sent" || r.state === "failed") c[r.state] += r.n; else if (r.state === "waiting" || r.state === "sending") c.waiting += r.n; // dropped: stopped before its turn
  }
  return out;
}
export async function brandSendView(id) {
  const pool = await db();
  const row = (await pool.query(`SELECT id, brand, state, file_name, levels, checked, started_by, started_at, finished_at FROM brand_pricing_sends WHERE id = $1`, [id])).rows[0];
  if (!row) return null;
  const send = shape(row), names = new Map(send.levels.map((l) => [String(l.id), l.name]));
  const failed = (await pool.query(`SELECT model, kind, data, error FROM brand_pricing_send_tasks WHERE send_id = $1 AND state = 'failed' ORDER BY seq LIMIT 50`, [id])).rows
    .map((t) => ({ model: t.model, kind: t.kind, level: t.kind === "cost" ? names.get(String(t.data.level)) || "" : (t.data.cells || []).map((c) => names.get(String(c.level)) || "").join(", "), error: t.error }));
  return { ...send, ...(await counts(pool, [id])).get(String(id)), failed };
}
// The brand's send that is not finished, or null; and its last few, newest first.
export async function openBrandSend(brand) {
  const pool = await db();
  const row = (await pool.query(`SELECT id FROM brand_pricing_sends WHERE brand_key = $1 AND state = 'sending'`, [brandPricingKey(brand)])).rows[0];
  return row ? brandSendView(row.id) : null;
}
export async function lastBrandSends(brand, { limit = 3 } = {}) {
  const pool = await db();
  const rows = (await pool.query(`SELECT id, brand, state, file_name, levels, checked, started_by, started_at, finished_at FROM brand_pricing_sends WHERE brand_key = $1 AND state <> 'sending' ORDER BY id DESC LIMIT $2`, [brandPricingKey(brand), limit])).rows;
  const n = await counts(pool, rows.map((r) => r.id));
  return rows.map((r) => ({ ...shape(r), ...n.get(String(r.id)) }));
}

// ---- 3. send the next few ----
const CLAIM = `UPDATE brand_pricing_send_tasks SET state = 'sending', claimed_at = NOW()
  WHERE id IN (SELECT t.id FROM brand_pricing_send_tasks t JOIN brand_pricing_sends s ON s.id = t.send_id
               WHERE t.send_id = $1 AND s.state = 'sending' AND (t.state = 'waiting' OR (t.state = 'sending' AND t.claimed_at < NOW() - INTERVAL '${LEASE}'))
               ORDER BY t.seq LIMIT $2 FOR UPDATE OF t SKIP LOCKED)
  RETURNING id, seq, item, model, kind, data`;
// Answers { send, problem, finished }. problem: { message, detail } when the send is waiting for a person: NetSuite is
// busy, is not answering, will not let Agility in or will not allow the change (nothing is marked as failed for
// those: the change goes back to wait), or it has turned down several changes in a row. finished: this call was
// the one that sent the last change, so the caller writes the audit entry once.
export async function stepBrandSend({ id, ms = STEP_MS }) {
  const pool = await db(), started = Date.now();
  let turnedDown = 0, problem = null, finished = false;
  const done = (t, state, error = "", data = null) => pool.query(`UPDATE brand_pricing_send_tasks SET state = $2, error = $3, done_at = NOW(), data = COALESCE($4::jsonb, data) WHERE id = $1 AND state = 'sending'`, [t.id, state, clean(error, 300), data ? JSON.stringify(data) : null]);
  const back = (list) => (list.length ? pool.query(`UPDATE brand_pricing_send_tasks SET state = 'waiting', claimed_at = NULL WHERE id = ANY($1::bigint[]) AND state = 'sending'`, [list.map((t) => t.id)]) : null);
  while (!problem) {
    const send = (await pool.query(`SELECT state FROM brand_pricing_sends WHERE id = $1`, [id])).rows[0];
    if (!send) throw say("That send is not there.");
    if (send.state !== "sending") break;
    const mine = (await pool.query(CLAIM, [id, AT_ONCE])).rows.sort((a, b) => a.seq - b.seq);
    if (!mine.length) {
      const busy = (await pool.query(`SELECT COUNT(*)::int AS n FROM brand_pricing_send_tasks WHERE send_id = $1 AND state = 'sending'`, [id])).rows[0].n;
      if (busy) break; // another page has the last of them
      finished = !!(await pool.query(`UPDATE brand_pricing_sends SET state = 'done', finished_at = NOW() WHERE id = $1 AND state = 'sending' RETURNING id`, [id])).rows[0];
      if (finished) await checkBrandSend({ id }).catch(() => {}); // a check that cannot be read is said on the page, with Check again
      break;
    }
    let at = 0;
    try {
      // A cost row is only made where NetSuite has none this minute: another page, an earlier try that got no answer
      // or a load from outside may have made it since the plan was read.
      const making = mine.filter((t) => t.kind === "cost" && !t.data.row);
      const rows = making.length ? await netsuiteCostRowsNow(making.map((t) => t.item)) : {};
      for (; at < mine.length; at += 1) {
        const t = mine[at];
        try {
          if (t.kind === "price") {
            await netsuiteSetItemPrices({ type: t.data.type, id: t.item, prices: t.data.cells.map((c) => ({ level: c.level, price: c.now })) });
            await done(t, "sent");
          } else {
            const there = t.data.row ? null : rows[t.item]?.[String(t.data.level)] || [];
            if (there && there.length > 1) { await done(t, "failed", "NetSuite has two cost rows for this item at this level."); turnedDown = 0; continue; }
            const row = t.data.row || there[0]?.row || "";
            if (there && there.length === 1 && cents(there[0].rate) === cents(t.data.now)) { await done(t, "sent", "", { ...t.data, row, was: there[0].rate }); turnedDown = 0; continue; } // already there
            const out = await netsuiteSetCostRow({ row, item: t.item, level: t.data.level, rate: t.data.now });
            await done(t, "sent", "", { ...t.data, row: out.row, ...(out.made ? { made: true } : {}), ...(there && there.length ? { was: there[0].rate } : {}) });
          }
          turnedDown = 0;
        } catch (err) {
          if (!(err instanceof NetSuiteError)) throw err;
          if (err.kind !== "turned_down" && err.kind !== "not_a_change") { problem = { message: err.message, detail: err.detail || "" }; break; } // not this change's fault: it waits
          await done(t, "failed", err.detail || err.message);
          turnedDown += 1;
          if (turnedDown >= IN_A_ROW) { problem = { message: `NetSuite turned down ${IN_A_ROW} changes in a row.`, detail: err.detail || "" }; at += 1; break; }
        }
      }
    } catch (err) {
      await back(mine.slice(at));
      if (!(err instanceof NetSuiteError)) throw err;
      problem = { message: err.message, detail: err.detail || "" };
    }
    if (problem) await back(mine.slice(at));
    if (Date.now() - started > ms) break;
  }
  return { send: await brandSendView(id), problem, finished };
}

// Stop: what has not gone is dropped. What has gone stays in NetSuite. Answers the send, or null when it was not open.
export async function stopBrandSend({ id }) {
  const pool = await db();
  const row = (await pool.query(`UPDATE brand_pricing_sends SET state = 'stopped', finished_at = NOW() WHERE id = $1 AND state = 'sending' RETURNING id`, [id])).rows[0];
  if (!row) return null;
  await pool.query(`UPDATE brand_pricing_send_tasks SET state = 'dropped' WHERE send_id = $1 AND (state = 'waiting' OR (state = 'sending' AND claimed_at < NOW() - INTERVAL '${LEASE}'))`, [id]);
  return brandSendView(id);
}

// ---- 4. the check ----
// NetSuite read again: every price and cost row that was sent, against what is there now. also: levels that were
// NOT sent and moved anyway on the same items (NetSuite works some levels out from Base Price by itself).
// Kept on the send as checked: { at, prices, costs, differ, first: [{ model, level, kind }], also: [{ level, n }] }.
export async function checkBrandSend({ id }) {
  const pool = await db();
  const send = (await pool.query(`SELECT id, before FROM brand_pricing_sends WHERE id = $1`, [id])).rows[0];
  if (!send) throw say("That send is not there.");
  const tasks = (await pool.query(`SELECT item, model, kind, data FROM brand_pricing_send_tasks WHERE send_id = $1 AND state = 'sent' ORDER BY seq`, [id])).rows;
  const now = await netsuiteItemsNow(tasks.map((t) => t.item));
  const differ = [], sentAt = new Map(), also = new Map();
  let prices = 0, costs = 0;
  for (const t of tasks) {
    if (t.kind === "price") for (const c of t.data.cells) {
      prices += 1;
      if (!sentAt.has(t.item)) sentAt.set(t.item, new Set());
      sentAt.get(t.item).add(String(c.level));
      if (cents(now.prices[t.item]?.[c.level] ?? 0) !== cents(c.now)) differ.push({ model: t.model, level: String(c.level), kind: "price" });
    } else {
      costs += 1;
      const there = now.costs[t.item]?.[String(t.data.level)] || [];
      if (there.length !== 1 || cents(there[0].rate) !== cents(t.data.now)) differ.push({ model: t.model, level: String(t.data.level), kind: "cost" });
    }
  }
  const before = send.before && typeof send.before === "object" ? send.before : {};
  for (const [item, sent] of sentAt) {
    const was = before[item] || {}, is = now.prices[item] || {};
    for (const level of new Set([...Object.keys(was), ...Object.keys(is)])) if (!sent.has(level) && cents(was[level] ?? 0) !== cents(is[level] ?? 0)) also.set(level, (also.get(level) || 0) + 1);
  }
  const checked = { at: now.at, prices, costs, differ: differ.length, first: differ.slice(0, 20), also: [...also].map(([level, n]) => ({ level, n })).sort((a, b) => Number(a.level) - Number(b.level)) };
  await pool.query(`UPDATE brand_pricing_sends SET checked = $2::jsonb WHERE id = $1`, [id, JSON.stringify(checked)]);
  return brandSendView(id);
}

// The record of a send, one line per price and per cost row: what NetSuite had, what was sent, and how it went.
export async function brandSendRecord(id) {
  const pool = await db();
  const send = (await pool.query(`SELECT id, brand, levels FROM brand_pricing_sends WHERE id = $1`, [id])).rows[0];
  if (!send) return null;
  const names = new Map((Array.isArray(send.levels) ? send.levels : []).map((l) => [String(l.id), l.name]));
  const said = { sent: "Sent", failed: "Not sent", dropped: "Stopped before it went", waiting: "Not sent yet", sending: "Not sent yet" };
  const lines = [];
  for (const t of (await pool.query(`SELECT item, model, kind, data, state, error FROM brand_pricing_send_tasks WHERE send_id = $1 ORDER BY seq`, [id])).rows) {
    const line = (what, level, was, now) => lines.push({ model: t.model, item: t.item, what, level: names.get(String(level)) || String(level), was, now, result: said[t.state] || t.state, said: t.error });
    if (t.kind === "price") for (const c of t.data.cells) line("Price", c.level, c.was, c.now); else line("Cost", t.data.level, t.data.was, t.data.now);
  }
  return { brand: send.brand, lines };
}
