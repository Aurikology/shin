/** scripts/miss-report.mjs on a made-up database built through the app's own migrations. Nothing real is touched. */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileQuery } from '../funnel-report.mjs';
import { missReport, formatMisses } from '../miss-report.mjs';

const { openScanStore } = await import('../../app/src/scans.ts');
const root = mkdtempSync(join(tmpdir(), 'pexi-misses-'));
const path = join(root, 'scans.db');
openScanStore(path).db?.close();
const db = new DatabaseSync(path);
after(() => { db.close(); rmSync(root, { recursive: true, force: true }); });
const ev = (device, type, at, payload = {}) => db.prepare('INSERT INTO event (device_id, type, payload, created_at) VALUES (?, ?, ?, ?)').run(device, type, JSON.stringify(payload), at);
const scan = (device, text, why, at = '2026-12-24T10:00:00.000Z', outcome = 'refused') => db.prepare("INSERT INTO scan (device_id, kind, outcome, failure_class, query_text, scanned_at, is_demo) VALUES (?, 'text', ?, ?, ?, ?, 0)").run(device, outcome, why, text, at);

ev('A', 'miss_shown', '2026-12-24T10:00:00.000Z', { ending: 'several' });
ev('A', 'barcode_scan_pressed', '2026-12-24T10:01:30.000Z');
ev('B', 'miss_shown', '2026-12-24T10:00:00.000Z', { ending: 'several' });
ev('B', 'barcode_scan_pressed', '2026-12-24T10:03:00.000Z'); // too late to be the same try
ev('C', 'barcode_scan_pressed', '2026-12-24T09:59:59.000Z'); // the press that missed, not a second one
ev('C', 'miss_shown', '2026-12-24T10:00:00.000Z', { ending: 'blurry' });
ev('C', 'miss_shown', '2026-12-10T10:00:00.000Z', { ending: 'blurry' }); // before the range
ev('probe-x', 'miss_shown', '2026-12-24T10:00:00.000Z', { ending: 'blurry' });
scan('A', 'ZORVELLA\nLIP OIL', 'no_price');
scan('B', 'zorvella\nlip oil', 'no_price');
scan('A', 'YAMAHA', 'not_in_catalogue');
scan('A', 'YAMAHA', 'not_in_catalogue');
scan('A', 'YAMAHA', 'not_in_catalogue');
scan('A', 'EXIT', 'not_for_sale');
scan('A', 'MILK', 'no_price', '2026-12-24T10:00:00.000Z', 'answered');
scan('probe-x', 'PROBE THING', 'no_price');

test('endings are counted with who pressed again, and products by how many phones met them', async () => {
  const r = await missReport(fileQuery(path), { to: '2026-12-26' });
  assert.deepEqual([r.range.from, r.range.to], ['2026-12-20', '2026-12-26']);
  assert.deepEqual(r.endings.map((e) => ({ ...e })), [{ ending: 'several', n: 2, phones: 2, again: 1 }, { ending: 'blurry', n: 1, phones: 1, again: 0 }]);
  assert.deepEqual(r.products.map((p) => [p.what.toLowerCase(), p.why, p.n, p.phones]), [['zorvella / lip oil', 'no_price', 2, 2], ['yamaha', 'not_in_catalogue', 3, 1]]);
  const text = formatMisses(r);
  assert.match(text, /3 in all; pressed again within 2 minutes: 33% \(1 of 3\)/);
  assert.doesNotMatch(text, /PROBE|EXIT|MILK/);
});

test('a week with nothing in it reads as nothing', async () => {
  const text = formatMisses(await missReport(fileQuery(path), { from: '2026-01-01', to: '2026-01-07' }));
  assert.match(text, /0 in all; pressed again within 2 minutes: none/);
});
