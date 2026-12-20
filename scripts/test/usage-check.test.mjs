// Tests for linux/usage-check.mjs: the Oracle free-allowance and disk-forecast watch. Each line is shown to fail.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { addEgress, defaultIface, diskDaysLeft, judge, FREE_EGRESS_BYTES } from '../../linux/usage-check.mjs';

const DAY = 86400e3;
const T0 = Date.UTC(2026, 11, 1); // 2026-12-01
const floor = { diskFloorBytes: 10e9 };

test('the default-route interface is read from /proc/net/route', () => {
  const route = 'Iface\tDestination\tGateway\nenp0s6\t00000000\t0100000A\nenp0s6\t0000000A\t00000000\n';
  assert.equal(defaultIface(route), 'enp0s6');
  assert.equal(defaultIface('Iface\tDestination\n'), null);
});

test('sent bytes are summed across runs and survive a counter reset (reboot)', () => {
  let s = addEgress({}, 1000, T0);
  assert.equal(s.monthTx, 0); // first reading is the baseline
  s = addEgress(s, 5000, T0 + 3600e3);
  assert.equal(s.monthTx, 4000);
  s = addEgress(s, 700, T0 + 7200e3); // reboot: counter restarted at 0 and is now 700
  assert.equal(s.monthTx, 4700);
});

test('a new month starts the count again', () => {
  let s = addEgress({}, 0, T0);
  s = addEgress(s, 9e9, T0 + 10 * DAY);
  s = addEgress(s, 9.5e9, Date.UTC(2027, 0, 1, 1));
  assert.equal(s.month, '2027-01');
  assert.equal(s.monthTx, 0.5e9);
});

test('FAILS when this month is past a quarter of the free 10 TB', () => {
  const s = { month: '2026-12', monthStart: T0, monthTx: 0.26 * FREE_EGRESS_BYTES };
  const r = judge(s, T0 + 20 * DAY, floor);
  assert.equal(r.problems.length, 1);
  assert.match(r.problems[0], /26\.00% of the free 10 TB/);
});

test('FAILS when on pace to pass half the allowance by month end, quiet in the first 3 days', () => {
  const s = { month: '2026-12', monthStart: T0, monthTx: 0.2 * FREE_EGRESS_BYTES }; // 20% in 5 days -> ~124%
  assert.match(judge(s, T0 + 5 * DAY, floor).problems[0], /on pace/);
  const early = { month: '2026-12', monthStart: T0, monthTx: 0.1 * FREE_EGRESS_BYTES };
  assert.deepEqual(judge(early, T0 + 1 * DAY, floor).problems, []);
});

test('normal Pexi traffic passes', () => {
  const s = { month: '2026-12', monthStart: T0, monthTx: 50e9, disk: [] }; // 50 GB in 15 days
  assert.deepEqual(judge(s, T0 + 15 * DAY, floor).problems, []);
});

test('FAILS when the disk would reach its floor within 30 days at the recent rate', () => {
  // 2 GB a day lost, 50 GB free now, 40 GB above a 10 GB floor -> 20 days
  const disk = Array.from({ length: 8 }, (_, i) => ({ at: T0 + i * DAY, free: 64e9 - i * 2e9 }));
  assert.equal(Math.round(diskDaysLeft(disk, 10e9)), 20);
  const r = judge({ disk }, T0 + 7 * DAY, floor);
  assert.match(r.problems.at(-1), /disk reaches its 10 GB floor in about 20 days/);
});

test('a disk that is steady, growing free space, or has under 3 days of history raises nothing', () => {
  const steady = [{ at: T0, free: 80e9 }, { at: T0 + 7 * DAY, free: 80e9 }];
  const short = [{ at: T0, free: 80e9 }, { at: T0 + DAY, free: 20e9 }];
  assert.equal(diskDaysLeft(steady, 10e9), null);
  assert.equal(diskDaysLeft(short, 10e9), null);
});

test('a disk that was just cleared is out of alarm at the next run, not half a day later', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pexi-usage-'));
  try {
    const h = (n) => Date.now() - n * 3600e3;
    writeFileSync(join(dir, 'usage-state.json'), JSON.stringify({ disk: [{ at: h(240), free: 2e6 }, { at: h(1), free: 1e6 }] }));
    const r = spawnSync(process.execPath, [fileURLToPath(new URL('../../linux/usage-check.mjs', import.meta.url)), '--status'], {
      env: { ...process.env, SHIN_HEALTH_DIR: dir, SHIN_DATA_DIR: dir, SHIN_DISK_MIN_GB: '0' }, encoding: 'utf8',
    });
    assert.equal(r.status, 0, r.stdout + r.stderr);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a refused Claude key is a fault; an accepted one, no key, a busy Anthropic and no network are not', async () => {
  const { claudeKeyFault } = await import('../../linux/usage-check.mjs');
  const answer = (status) => async () => ({ status });
  assert.match(await claudeKeyFault('k-secret', answer(401)), /refuses/);
  assert.match(await claudeKeyFault('k-secret', answer(403)), /refuses/);
  assert.doesNotMatch(await claudeKeyFault('k-secret', answer(401)), /k-secret/);
  assert.equal(await claudeKeyFault('k', answer(200)), null);
  assert.equal(await claudeKeyFault('k', answer(529)), null);
  assert.equal(await claudeKeyFault('', answer(401)), null);
  assert.equal(await claudeKeyFault('k', async () => { throw new Error('no network'); }), null);
});
