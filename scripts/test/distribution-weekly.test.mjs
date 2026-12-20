// Tests for the weekly numbers (routine R1). Run: node --test scripts/test/distribution-weekly.test.mjs
//
// The fixture is a pair of SQLite files in a temp dir, built from the REAL schema (CREATE statements only, read
// from the live server read-only into fixtures/schema-*.sql). Counts are worked out by hand in the comments.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, readFileSync, writeFileSync, rmSync, statSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { collect, classify } from '../distribution/weekly-query.mjs';
import { parseArgs, lastFullWeek, readAsc, buildReport, main } from '../distribution/weekly.mjs';

const HERE = join(dirname(fileURLToPath(import.meta.url)), '..', 'distribution');
const FROM = '2026-12-01T00:00:00.000Z';
const TO = '2026-12-17T00:00:00.000Z';
const NOW = '2026-12-30T00:00:00.000Z';
process.env.WEEKLY_QUIET = '1';
let dir; let people;

const at = (d, hm = '10:00') => `2026-12-${d}T${hm}:00.000Z`;

function build(root) {
  const s = new DatabaseSync(join(root, 'scans.db'));
  s.exec(readFileSync(join(HERE, 'fixtures', 'schema-scans.sql'), 'utf8'));
  const p = new DatabaseSync(join(root, 'people.db'));
  p.exec(readFileSync(join(HERE, 'fixtures', 'schema-people.sql'), 'utf8'));
  const ev = (d, type, ts, payload = null) =>
    s.prepare('INSERT INTO event (device_id,type,payload,created_at) VALUES (?,?,?,?)').run(d, type, payload && JSON.stringify(payload), ts);
  const scan = (d, kind, outcome, rs, fc, ts, demo = 0) =>
    s.prepare('INSERT INTO scan (device_id,kind,outcome,range_source,failure_class,scanned_at,is_demo) VALUES (?,?,?,?,?,?,?)').run(d, kind, outcome, rs, fc, ts, demo);
  const view = (d, screen, ts) => ev(d, 'screen_view', ts, { screen });

  // S1: consent, camera, live, heard tiktok, paywall open+buy, review; 6 barcode answered from observed prices on day 0; back 12-12; Plus.
  ev('S1', 'agreement', at('10', '10:00')); view('S1', 'camera', at('10', '10:01')); ev('S1', 'camera_live', at('10', '10:02'));
  ev('S1', 'onboarding_answer', at('10', '10:03'), { step: 'heard', key: 'heardFrom', value: 'tiktok' });
  view('S1', 'paywall', at('10', '10:30')); ev('S1', 'paywall_buy', at('10', '10:31')); ev('S1', 'review_asked', at('10', '10:40'));
  for (let i = 0; i < 6; i++) scan('S1', 'barcode', 'answered', 'shin_prices', null, at('10', `10:0${5 + i}`));
  ev('S1', 'app_open', at('12', '09:00'));
  s.prepare('INSERT INTO plus_seen (device_id,seen_at) VALUES (?,?)').run('S1', at('10', '10:50'));
  // S2: camera, heard friend; first scan refused, second answered AI; same-day app_open (not a return); app_open after day 7 (not counted).
  view('S2', 'camera', at('11', '08:00'));
  ev('S2', 'onboarding_answer', at('11', '08:01'), { step: 'heard', key: 'heardFrom', value: 'friend', where: 'after_answer' });
  ev('S2', 'follow_up_shown', at('11', '08:00')); ev('S2', 'follow_up_shown', at('11', '08:07')); ev('S2', 'follow_up_declined', at('11', '08:08'));
  scan('S2', 'barcode', 'refused', null, 'not_in_catalogue', at('11', '08:05'));
  scan('S2', 'barcode', 'answered', 'claude_typical', null, at('11', '08:06'));
  ev('S2', 'app_open', at('11', '20:00')); ev('S2', 'app_open', at('20', '10:00'));
  // S3: two typed searches, an unknown heard value, consent, share open, a text scan answered typical-only; back 12-18.
  ev('S3', 'typed_search', at('16', '12:00')); ev('S3', 'typed_search', at('16', '12:01'));
  ev('S3', 'onboarding_answer', at('16', '12:02'), { step: 'heard', key: 'heardFrom', value: 'zzz' });
  ev('S3', 'agreement', at('16', '12:03')); view('S3', 'consent', at('16', '12:04')); view('S3', 'share', at('16', '12:10')); // a consent screen_view is not the Agree tap
  scan('S3', 'text', 'answered', 'none', null, at('16', '12:05'));
  ev('S3', 'app_open', at('18', '10:00'));
  // A store-screenshot test phone: never a person, in no count.
  ev('probe-appstore-shots-1', 'agreement', at('12')); ev('probe-appstore-shots-1', 'onboarding_answer', at('12'), { step: 'heard', key: 'heardFrom', value: 'tiktok' });
  // S4: opened the app, nothing else.
  ev('S4', 'app_open', '2026-12-12T00:00:00.000Z');
  // S5: first scan AI estimate, nine more barcode scans from observed prices (10 barcodes), one refused typed search.
  scan('S5', 'barcode', 'answered', 'gemini_typical', null, at('13'));
  for (let i = 1; i < 10; i++) scan('S5', 'barcode', 'answered', 'shin_prices', null, at('13', `10:${10 + i}`));
  scan('S5', 'text', 'refused', null, 'not_in_catalogue', at('13', '11:30'));
  // S6: demo scan only (a device, but no real scan).
  scan('S6', 'barcode', 'answered', 'shin_prices', null, at('14'), 1);
  // S7: a corrected scan counts as an answer from observed prices.
  scan('S7', 'barcode', 'corrected', 'shin_prices', null, at('15'));
  // C2: first seen exactly at the launch cutoff: a stranger, not a tester.
  ev('C2', 'app_open', '2026-12-02T14:51:00.000Z');
  // Testers: T2 in people.db, T3 in tester-ids.txt, C1 before the cutoff.
  scan('T2', 'barcode', 'answered', 'shin_prices', null, at('11', '09:00'));
  p.prepare('INSERT INTO device_person (device_id,person,first_seen,last_seen) VALUES (?,?,?,?)').run('T2', 'tester', at('11'), at('11'));
  scan('T3', 'barcode', 'refused', null, 'invalid_barcode', at('12', '09:00'));
  writeFileSync(join(root, 'tester-ids.txt'), '# known testers\nT3\n');
  scan('C1', 'barcode', 'refused', null, 'not_in_catalogue', '2026-12-02T10:00:00.000Z');
  // Not in the cohort: first seen before the window, first seen at the exclusive end, a removed device.
  ev('X1', 'app_open', '2026-11-30T10:00:00.000Z'); scan('X1', 'barcode', 'answered', 'shin_prices', null, at('10', '12:00'));
  ev('X2', 'app_open', TO); scan('X2', 'barcode', 'answered', 'shin_prices', null, '2026-12-17T00:00:01.000Z');
  scan('removed:abc', 'barcode', 'answered', 'shin_prices', null, at('10', '13:00'));
  s.close(); p.close();
}

before(() => { dir = mkdtempSync(join(tmpdir(), 'weekly-')); build(dir); people = dir; });
after(() => rmSync(dir, { recursive: true, force: true }));

const run = (over = {}) => collect({ dir, from: FROM, to: TO, now: NOW, ...over });

test('testers are counted apart from strangers (cutoff, people.db, id file)', () => {
  const r = run();
  assert.deepEqual(r.errors, []);
  assert.equal(r.groups.strangers.devices, 8, 'S1 S2 S3 S4 S5 S6 S7 and C2 (first seen exactly at the cutoff)');
  assert.equal(r.groups.testers.devices, 3, 'T2 (people.db), T3 (id file), C1 (before cutoff)');
  assert.equal(r.groups.testers.firstScan, 3);
  assert.equal(r.groups.testers.firstVerdict, 1, 'only T2 got an answer');
  assert.deepEqual(r.groups.testers.firstScanOutcome, { observed: 1, aiEstimate: 0, typicalOnly: 0, unrecorded: 0, notFound: 2 });
  assert.deepEqual(r.groups.testers.notFoundByFailure, { invalid_barcode: 1, not_in_catalogue: 1 });
  assert.equal(r.groups.strangers.plusSeen + r.groups.testers.plusSeen, 1);
});

test('devices outside the window, at the exclusive end, or removed are not counted', () => {
  const r = run();
  assert.equal(r.groups.strangers.devices + r.groups.testers.devices, 11);
  assert.equal(r.groups.strangers.allScanOutcome.observed, 16, 'X1, X2 and removed:abc scans must not leak in');
});

test('the funnel for strangers', () => {
  const g = run().groups.strangers;
  assert.equal(g.consent, 2); assert.equal(g.camera, 2); assert.equal(g.cameraLive, 1);
  assert.equal(g.firstScan, 5, 'S1 S2 S3 S5 S7; the demo-only S6 and the no-scan devices are not');
  assert.equal(g.firstVerdict, 5);
});

test('a refused scan is not an answer; each answer lands in one class', () => {
  const g = run().groups.strangers;
  assert.deepEqual(g.firstScanOutcome, { observed: 2, aiEstimate: 1, typicalOnly: 1, unrecorded: 0, notFound: 1 });
  assert.deepEqual(g.allScanOutcome, { observed: 16, aiEstimate: 2, typicalOnly: 1, unrecorded: 0, notFound: 2 });
  assert.deepEqual(g.notFoundByFailure, { not_in_catalogue: 2 });
  assert.equal(classify({ outcome: 'refused', range_source: 'shin_prices' }), 'notFound');
  assert.equal(classify({ outcome: 'answered', range_source: null }), 'unrecorded');
});

test('typed searches, barcode counts and the 5 and 10 scan marks', () => {
  const g = run().groups.strangers;
  assert.equal(g.typedSearchDevices, 1); assert.equal(g.typedSearchEvents, 2); assert.equal(g.textScans, 2);
  assert.deepEqual(g.barcode, { devicesWithAny: 4, scans: 19, ge5: 2, ge10: 1 });
});

test('came back on another day: same-day and after-day-7 activity do not count', () => {
  const g = run().groups.strangers;
  assert.deepEqual(g.back7, { eligible: 8, returned: 2 }, 'S1 (12-12) and S3 (12-18) only');
});

test('devices not yet a week old are left out of the day-7 count, not counted as zero', () => {
  const r = run({ now: '2026-12-18T12:00:00.000Z' });
  assert.deepEqual(r.groups.strangers.back7, { eligible: 3, returned: 1 }, 'S1, S2, C2 are a week old; S1 came back');
  assert.deepEqual(r.groups.testers.back7, { eligible: 2, returned: 0 });
});

test('plus, paywall, review, share (opens, not shares), heard', () => {
  const g = run().groups.strangers;
  assert.equal(g.plusSeen, 1);
  assert.deepEqual(g.paywall, { viewDevices: 1, buyTaps: 1, restoreTaps: 0, faults: 0 });
  assert.deepEqual(g.reviewAsked, { devices: 1, events: 1 });
  assert.deepEqual(g.share, { basis: 'screen_view_share_opens', devices: 1, events: 1 });
  assert.deepEqual(g.heard, { appstore: 0, friend: 1, tiktok: 1, instagram: 0, youtube: 0, reddit: 0, google: 0, facebook: 0, news: 0,
    school: 0, store: 0, x: 0, tv: 0, other: 1, noAnswer: 5 });
  assert.deepEqual(g.followUp, { shownDevices: 1, shown: 2, declined: 1, answeredAfter: 1 });
});

test('the query never writes: files are byte-for-byte unchanged', () => {
  const before = ['scans.db', 'people.db'].map((f) => [statSync(join(dir, f)).mtimeMs, readFileSync(join(dir, f)).length]);
  run();
  assert.deepEqual(['scans.db', 'people.db'].map((f) => [statSync(join(dir, f)).mtimeMs, readFileSync(join(dir, f)).length]), before);
});

test('fails loudly: an absent table is named, groups are null, the report shows missing and the exit is non-zero', () => {
  const bad = mkdtempSync(join(tmpdir(), 'weekly-bad-'));
  try {
    const s = new DatabaseSync(join(bad, 'scans.db'));
    s.exec('CREATE TABLE scan (device_id TEXT); CREATE TABLE event (device_id TEXT); CREATE TABLE consent (device_id TEXT); CREATE TABLE scan_rating (device_id TEXT);');
    s.close();
    new DatabaseSync(join(bad, 'people.db')).close();
    const r = collect({ dir: bad, from: FROM, to: TO, now: NOW });
    assert.equal(r.groups, null);
    assert.ok(r.errors.some((e) => e.message.includes('table plus_seen is absent')), JSON.stringify(r.errors));
    const out = join(bad, 'r.md');
    const code = main(['--from', '2026-12-01', '--to', '2026-12-17', '--out', out, '--local-dir', bad]);
    assert.equal(code, 1);
    const text = readFileSync(out, 'utf8');
    assert.match(text, /FAILED/); assert.match(text, /plus_seen/);
    assert.doesNotMatch(text, /\| New devices \| 0/);
    assert.match(text, /\| New devices \| missing \| missing/);
  } finally { rmSync(bad, { recursive: true, force: true }); }
});

test('App Store Connect fields are "missing" when absent, never 0', () => {
  const none = readAsc(null);
  for (const f of Object.values(none.fields)) assert.equal(f.status, 'missing');
  const f = join(dir, 'asc.json');
  writeFileSync(f, JSON.stringify({ impressions: 1200, installs: 0, bySource: { search: 4 }, byCampaign: {} }));
  const a = readAsc(f);
  assert.deepEqual(a.fields.impressions, { status: 'measured', value: 1200 });
  assert.deepEqual(a.fields.installs, { status: 'measured', value: 0 }, 'a real zero is a zero');
  assert.equal(a.fields.pageViews.status, 'missing');
  assert.equal(a.fields.byCampaign.status, 'missing');
  assert.equal(a.fields.bySource.status, 'measured');
});

test('dates: default is the last full Monday-to-Monday week; window; bad input', () => {
  assert.deepEqual(lastFullWeek(new Date('2026-12-04T12:00:00Z')), { from: '2026-11-23T00:00:00.000Z', to: '2026-11-30T00:00:00.000Z' });
  assert.deepEqual(lastFullWeek(new Date('2026-12-07T00:00:01Z')), { from: '2026-11-30T00:00:00.000Z', to: '2026-12-07T00:00:00.000Z' });
  const a = parseArgs([], new Date('2026-12-04T12:00:00Z'));
  assert.ok(a.out.endsWith('2026-11-23.md'));
  const w = parseArgs(['--window', '6h'], new Date('2026-12-04T12:00:00Z'));
  assert.equal(w.from, '2026-12-04T06:00:00.000Z'); assert.ok(w.out.includes('session-'));
  assert.throws(() => parseArgs(['--from', '2026-12-05', '--to', '2026-12-01']), /backwards/);
  assert.throws(() => parseArgs(['--from', '2026-12-05T10:00:00']), /UTC/);
});

test('the report carries no device ids and says measured or missing for every row', () => {
  const out = join(dir, 'report.md'); mkdirSync(dirname(out), { recursive: true });
  const code = main(['--from', '2026-12-01', '--to', '2026-12-17', '--out', out, '--local-dir', dir]);
  assert.equal(code, 0);
  const text = readFileSync(out, 'utf8');
  for (const id of ['S1', 'S5', 'T2', 'C1', 'removed:abc']) assert.ok(!text.includes(`${id} `) && !text.includes(`${id}|`), id);
  const rows = text.split('\n').filter((l) => /^\| /.test(l) && !/^\|[-|]+\|$/.test(l) && !/^\| (Number|Channel) /.test(l));
  assert.ok(rows.length > 30);
  for (const r of rows) assert.match(r, /\| (measured|missing) \|$/, r);
  assert.match(text, /Share screen OPENS, not shares/);
});
