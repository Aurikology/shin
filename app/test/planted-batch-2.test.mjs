/**
 * The second planted-bug batch (2026-12-04): twelve slips written by someone who had not read the tests. Today's tests
 * caught 5; these close four of the seven misses on the app side, each a slip with a named cost. Each test failed with
 * its slip planted before it was kept.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inviteAllows, inviteWho } from '../src/invite.ts';
import { diskHasRoom, MIN_FREE_BYTES } from '../src/disk-guard.ts';
import { KeyedLimiter, CLAUDE_DEVICE_WINDOWS } from '../src/rate-limit.ts';
import { retryable } from '../public/js/lib/outbox.js';
import { hasValidCheckDigit } from '../public/js/lib/gtin.js';
import { upcEOf, upcAOf } from '../../catalogue/src/upc.ts';

test('N03: a named invite with no code is ignored, so an empty code never opens the door', () => {
  const env = { SHIN_INVITES: 'bob:,ann:s3cret' };
  assert.equal(inviteAllows('', env), false);
  assert.equal(inviteAllows('   ', env), false);
  assert.equal(inviteWho('', env), null);
  assert.equal(inviteWho('s3cret', env), 'ann');
});

test('N04: one phone gets 12 paid answer asks in ten minutes, and the 13th is refused', () => {
  assert.deepEqual(CLAUDE_DEVICE_WINDOWS.map((w) => [w.ms, w.limit]), [[10 * 60_000, 12]], 'a cost limit: change it on purpose, with the bill in mind');
  const l = new KeyedLimiter(CLAUDE_DEVICE_WINDOWS, 'test');
  for (let i = 0; i < 12; i++) assert.equal(l.check('device:a').allowed, true, `ask ${i + 1}`);
  assert.equal(l.check('device:a').allowed, false);
  assert.equal(l.check('device:b').allowed, true, 'another phone has its own');
});

test('N05: a disk that cannot be read has no room; a disk at the floor has', () => {
  assert.equal(diskHasRoom('/x', () => null), false);
  assert.equal(diskHasRoom('/x', () => MIN_FREE_BYTES - 1), false);
  assert.equal(diskHasRoom('/x', () => MIN_FREE_BYTES), true);
});

test('N10: every server error is tried again, a refused request is not', () => {
  for (const s of [500, 502, 503, 504, 408, 429]) assert.equal(retryable(s), true, String(s));
  for (const s of [400, 401, 403, 404, 413, 422]) assert.equal(retryable(s), false, String(s));
});

test('N09: every UPC-E the catalogue writes is a valid code on the phone, for each last digit', () => {
  const withCheck = (body11) => {
    let sum = 0;
    for (let i = 0; i < 11; i++) sum += Number(body11[i]) * (i % 2 === 0 ? 3 : 1);
    return body11 + String((10 - (sum % 10)) % 10);
  };
  // One UPC-A per UPC-E shape: manufacturer endings 000/100/200 (last digit 0-2), 00 (3), 0 (4), and item 5-9.
  const bodies = ['01200000345', '01210000345', '01220000345', '01230000045', '01234000005', '01234500005', '01234500009', '12200000789'];
  let seen = 0;
  for (const b of bodies) {
    const upca = withCheck(b);
    const upce = upcEOf(upca);
    if (upce === null) continue;
    seen++;
    assert.equal(upcAOf(upce), upca, `the catalogue's own round trip for ${upca}`);
    assert.equal(hasValidCheckDigit(upce), true, `phone reads ${upce} (from ${upca}) as valid`);
  }
  assert.ok(seen >= 6, `only ${seen} shapes made a UPC-E`);
});
