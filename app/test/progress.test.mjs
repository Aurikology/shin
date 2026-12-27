/**
 * Progress (lib/progress.js, screens/progress.js), Aurik 2026-11-22: "a track progress sector ... show the
 * users they are saving more than the average person. documenting every purchase."
 *
 * WHAT THIS HOLDS
 *   1. The total is the honest spread (RULINGS "No savings claim ships until it is measured"): typical minus
 *      paid, only on Bought rows, only on sure answers (high, medium), never below zero per buy.
 *   2. A thin answer, a scan with no price, and a scan not marked Bought count for nothing.
 *   3. Currencies never mix: the main currency's buys only.
 *   4. Against the typical shopper: (paid - typical) / typical over the buys.
 *   5. The chart (receipt design, 2026-12-20): a period cut into six spans, oldest first, the last holding
 *      today; each span carries its own figures; an unknown range throws.
 *   6. Bought survives the hundred-row cap; setBought writes and unwrites the mark.
 *   7. The screen: the coloured field with the total, the torn receipt with the scans, the chart, the
 *      Bought switch, the bar with Progress, + and Settings, and
 *      never the word "saved" next to money.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { makeDocument, makeStorage, installBrowser } from './mini-dom.mjs';

installBrowser({ doc: makeDocument(), storage: makeStorage() });

const P = await import('../public/js/lib/progress.js');
const store = await import('../public/js/store.js');
const screen = (await import('../public/js/screens/progress.js')).default;
const { TABLES } = await import('../public/js/ui-strings.js');

const DAY = 864e5;
const NOW = Date.parse('2026-11-22T12:00:00Z');
const ans = (paid, typical, { confidence = 'high', currency = 'CAD' } = {}) => ({
  kind: 'distribution', id: 'x', label: 'Milk 2L', zone: 'good', confidence, centreCents: typical,
  p10Cents: typical - 50, p90Cents: typical + 50, currency, askingCents: paid, offByPct: null, basis: 'x',
});
const row = (id, daysAgo, result, bought = true) => ({ id, at: new Date(NOW - daysAgo * DAY).toISOString(), result, query: {}, bought });

test('1. the total is typical minus paid, on Bought sure answers, never below zero per buy', () => {
  const s = P.progressStats([
    row('a', 1, ans(400, 500)), // 100 under
    row('b', 2, ans(300, 350, { confidence: 'medium' })), // 50 under
    row('c', 3, ans(600, 500)), // 100 over: adds nothing to the total
  ], { now: NOW });
  assert.equal(s.underCents, 150);
  assert.equal(s.buys, 3);
  assert.equal(s.beat, 2);
});

test('2. a thin answer, a scan with no price, and a scan not marked Bought count for nothing', () => {
  const s = P.progressStats([
    row('a', 1, ans(400, 500, { confidence: 'low' })),
    row('b', 1, ans(null, 500)),
    row('c', 1, ans(400, 500), false),
    row('d', 1, { kind: 'verdict', tier: 'fair' }),
  ], { now: NOW });
  assert.equal(s.underCents, 0);
  assert.equal(s.buys, 0);
  assert.equal(s.vsTypicalPct, null);
  const all = s.period('all');
  assert.equal(all.underCents, 0);
  assert.ok(all.bars.every((b) => b.buys === 0 && b.underCents === 0), 'a bar counts something that does not count');
});

test('3. currencies never mix', () => {
  const s = P.progressStats([
    row('a', 1, ans(400, 500)), row('b', 2, ans(400, 500)), row('c', 3, ans(100, 900, { currency: 'USD' })),
  ], { now: NOW });
  assert.equal(s.currency, 'CAD');
  assert.equal(s.underCents, 200);
});

test('4. against the typical shopper: paid 900 where typical was 1000 is 10% less', () => {
  const s = P.progressStats([row('a', 1, ans(400, 500)), row('b', 2, ans(500, 500))], { now: NOW });
  assert.equal(s.vsTypicalPct, -10);
});

test('5. the chart is six spans, oldest first, the last holding today, cut by range; an unknown range throws', () => {
  const s = P.progressStats([row('new', 1, ans(400, 500)), row('old', 100, ans(300, 400)), row('now', 0, ans(450, 500))], { now: NOW });
  const all = s.period('all');
  assert.equal(all.bars.length, 6);
  assert.equal(all.underCents, 250, 'everything on record');
  assert.ok(all.bars.every((b, i) => i === 0 || b.from >= all.bars[i - 1].to - 1), 'spans out of order or overlapping');
  assert.ok(all.bars.at(-1).ids.includes('now') && all.bars.at(-1).ids.includes('new'), 'this month is the last bar');
  assert.ok(all.bars.some((b) => b.ids.includes('old')), 'a buy on record fell outside every bar of "all"');
  const d30 = s.period('30d');
  assert.equal(d30.underCents, 150, 'the 30-day total leaves out the buy from 100 days ago');
  assert.deepEqual(d30.bars.at(-1).ids.sort(), ['new', 'now'], 'a mark made today belongs to the last bar');
  assert.equal(d30.bars.reduce((n, b) => n + b.buys, 0), d30.buys, 'the bars and the period disagree');
  assert.throws(() => s.period('1y'));
});

test('5b. counts: this week from the record, all time from scanCount', () => {
  const s = P.progressStats([row('a', 1, ans(1, 2), false), row('b', 9, ans(1, 2), false)], { now: NOW, scanCount: 40 });
  assert.equal(s.scansWeek, 1);
  assert.equal(s.scansTotal, 40);
});

test('6. Bought survives the hundred-row cap, and setBought writes and unwrites the mark', () => {
  const rows = Array.from({ length: 150 }, (_, i) => ({ id: `r${i}`, at: 'x', bought: i === 120 }));
  const kept = store.capHistory(rows);
  assert.equal(kept.length, 101);
  assert.equal(kept.at(-1).id, 'r120');
  store.reset();
  const id = store.recordVerdict(ans(400, 500), {});
  store.setBought(id, true);
  assert.equal(store.get().history[0].bought, true);
  assert.ok(store.get().history[0].boughtAt);
  store.setBought(id, false);
  assert.equal(store.get().history[0].bought, false);
});

test('7. the screen: the field and the receipt, chart, Bought switch, the bar, and no "saved" beside money', () => {
  store.reset();
  const id = store.recordVerdict(ans(400, 500), {});
  store.setBought(id, true);
  const root = { innerHTML: '', addEventListener() {}, removeEventListener() {}, querySelector: () => null };
  const stop = screen.render(root, { go() {}, params: {} });
  const html = root.innerHTML;
  assert.match(html, /class="prog-field /);
  assert.match(html, /class="prog-paper /);
  assert.match(html, /class="prog-chart"/);
  assert.match(html, /data-bought="[^"]+" data-haptic="own" role="switch"\s+aria-checked="true"/);
  assert.match(html, /data-act="progress"[^>]*aria-current="page"/);
  assert.match(html, /class="mini-shutter" data-act="camera"/);
  assert.match(html, /data-act="you"/);
  stop();
  for (const lang of ['en', 'fr']) {
    for (const [k, v] of Object.entries(TABLES[lang])) {
      if (!k.startsWith('prog_') || k === 'prog_saved_items') continue; // the bookmark list's name, not money
      const text = typeof v === 'function' ? v({ n: '2', beat: '1', pct: '5', amount: '$1', paid: '$1', typical: '$2', name: 'x' }) : v;
      assert.doesNotMatch(text, /\bsaved?\b|\bsaving|économis/i, `${lang}.${k} claims a saving: ${text}`);
    }
  }
  const src = readFileSync(fileURLToPath(new URL('../public/js/lib/progress.js', import.meta.url)), 'utf8');
  assert.match(src, /confidence !== 'high' && a\.confidence !== 'medium'/);
});

/* 2026-12-09 walk, read by eye at 360 px: a first visit stacked the comparison line ("Mark a scan as
   Bought to see how you compare"), then a chart panel saying the same thing again ("...Bought below...",
   with nothing below it) over three range buttons that change nothing, under a brand-pink "$0.00".
   Before the first buy the chart stays out and the zero is drawn quiet; the total and the comparison
   line stay from the first visit (Aurik, 2026-11-25). Receipt design 2026-12-20: the panel is the barcode chart. */
test('8. before the first buy: no chart, no range buttons, a quiet zero; after it, all three back', () => {
  store.reset();
  const root = { innerHTML: '', addEventListener() {}, removeEventListener() {}, querySelector: () => null };
  let stop = screen.render(root, { go() {}, params: {} });
  let html = root.innerHTML;
  assert.match(html, /data-prog-under/, 'the total shows from the first visit');
  assert.match(html, /class="prog-vs /, 'the comparison line shows from the first visit');
  assert.doesNotMatch(html, /class="prog-chart"/, 'an empty chart repeats the comparison line');
  assert.doesNotMatch(html, /data-range=/, 'range buttons with no buys change nothing');
  assert.match(html, /prog-sum prog-none/, 'the zero total is not drawn quiet');
  // Amended 2026-12-26 (Aurik: "show only $0.00 until the first purchase").
  assert.doesNotMatch(html, /prog-under-h|prog-under-sub/, 'zero buys are compared with the typical shopper');
  stop();
  const id = store.recordVerdict(ans(400, 500), {});
  store.setBought(id, true);
  stop = screen.render(root, { go() {}, params: {} });
  html = root.innerHTML;
  assert.match(html, /class="prog-chart"/);
  assert.match(html, /data-range="30d"/);
  assert.doesNotMatch(html, /prog-none/);
  assert.match(html, /prog-under-h/, 'the first buy does not say what the total is');
  assert.match(html, /prog-under-sub[^>]*>on 1 buy</);
  stop();
  // A buy from last year only: "30 days" holds none, so it makes no claim, and still says it is on 0 buys.
  const old = new Date(Date.now() - 400 * 86_400_000).toISOString();
  store.update((x) => ({ ...x, history: x.history.map((h) => ({ ...h, at: old, boughtAt: old })) }));
  stop = screen.render(root, { go() {}, params: {} });
  assert.doesNotMatch(root.innerHTML, /prog-under-h/, 'a period with no buy is called less than the typical shopper');
  assert.match(root.innerHTML, /prog-under-sub[^>]*>on 0 buys</);
  stop();
});

/* 2026-12-09 Cal AI pass (polish-loop ledger C6): with no scans, Recent was one grey line pointing at the
   + in the bar. Cal AI's empty Home is one card with the way on in it; Past scans and Saved already draw
   the asleep face with a Scan button. Progress now draws the same empty block. */
test('9. no scans yet: Recent is the empty block with the face and one Scan button to the camera', () => {
  store.reset();
  const root = { innerHTML: '', addEventListener() {}, removeEventListener() {}, querySelector: () => null };
  const stop = screen.render(root, { go() {}, params: {} });
  const html = root.innerHTML;
  assert.match(html, /<div class="empty prog-empty-card">/, 'no empty block');
  assert.match(html, /prog-empty-card">[\s\S]*class="face[\s\S]*data-act="camera"[^>]*>/, 'no face or no Scan button in it');
  assert.doesNotMatch(html, /<p class="prog-empty">/, 'the bare grey line is still there');
  stop();
  store.recordVerdict(ans(400, 500), {});
  const stop2 = screen.render(root, { go() {}, params: {} });
  assert.doesNotMatch(root.innerHTML, /prog-empty-card/, 'the empty block outlives the first scan');
  stop2();
});

/* 2026-12-09 Cal AI pass (ledger C5): Cal AI's recent rows carry when, in a small grey chip beside the
   name. Progress rows said what and how much, never when; a shopper with three scans of the same item
   could not tell them apart. */
test('10. each recent row says when, beside the name', () => {
  store.reset();
  store.recordVerdict(ans(400, 500), {});
  const root = { innerHTML: '', addEventListener() {}, removeEventListener() {}, querySelector: () => null };
  const stop = screen.render(root, { go() {}, params: {} });
  // Receipt design 2026-12-20: name, then the prices, then the answer's word and when, as the kit's rows.
  assert.match(root.innerHTML, /<div class="prog-row-t">\s*<b>[^<]+<\/b>[\s\S]*?<time class="prog-time" datetime="[^"]+">0 min ago<\/time>/);
  stop();
});
