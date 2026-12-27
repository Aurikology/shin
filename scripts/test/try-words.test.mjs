// Tests for linux/try-words: the round's limit on paid questions, and how an answer is marked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { faultOf, makeRelay, ROUND_CAP, saidOf } from '../../linux/try-words/run.mjs';
import { THINGS } from '../../linux/try-words/things.mjs';

test('a round never sends Claude more than its limit, even all at once, and says what it used', async () => {
  const seen = [];
  const claude = createServer((q, r) => { seen.push([q.url, q.headers['x-api-key']]); q.resume(); r.setHeader('content-type', 'application/json'); r.end('{"usage":{"input_tokens":10,"cache_read_input_tokens":5,"output_tokens":2}}'); });
  await new Promise((r) => claude.listen(0, '127.0.0.1', r));
  const relay = await makeRelay({ upstream: `http://127.0.0.1:${claude.address().port}`, cap: 3 });
  try {
    const got = await Promise.all(Array.from({ length: 8 }, () => fetch(`${relay.base}/v1/messages`, { method: 'POST', headers: { 'x-api-key': 'k' }, body: '{}' }).then(async (r) => { await r.text(); return r.status; })));
    assert.equal(got.filter((s) => s === 200).length, 3);
    assert.equal(got.filter((s) => s === 403).length, 5);
    assert.deepEqual(seen, Array(3).fill(['/v1/messages', 'k']));
    assert.deepEqual(relay.count, { sent: 3, refused: 5, input: 45, output: 6 });
  } finally { relay.close(); claude.close(); }
});

test('the limit is the 200 Jamin said yes to, and every list fits in one round', () => {
  assert.equal(ROUND_CAP, 200);
  assert.ok(Object.values(THINGS).flat().length < ROUND_CAP);
});

test('every thing is asked in a language the round runs, and its names do not repeat in a list', () => {
  for (const [list, things] of Object.entries(THINGS)) {
    for (const t of things) assert.ok(t[4] === 'en' || t[4] === 'fr', `${list}/${t[0]}: ${t[4]}`);
    assert.equal(new Set(things.map((t) => t[0])).size, things.length, list);
  }
});

test('an answer is marked on its ending and on its price', () => {
  const answered = (lowCents, highCents, brandUnknown = false) => ({ outcome: 'answered', words: { brandUnknown }, range: { lowCents, highCents } });
  assert.equal(faultOf(answered(500, 900), ['price'], [800, 1200]).fault, '');
  assert.match(faultOf(answered(500, 700), ['price'], [800, 1200]).fault, /price outside \$8 to \$12/);
  assert.match(faultOf(answered(500, 900), ['brand'], null).fault, /ended as price, wanted brand/);
  assert.match(faultOf({ outcome: 'not_asked', reason: 'monthly_cap_reached' }, ['price'], null).fault, /monthly_cap_reached/);
});

test('a miss shows what Claude itself said, the last time it was asked', () => {
  const dir = mkdtempSync(join(tmpdir(), 'try-said-'));
  try {
    mkdirSync(join(dir, 'identify'));
    const row = (brand) => JSON.stringify({ item: 'MOOBLINS / BLIND BOX', raw: { what: 'kind', brand, name: 'Blind box' } });
    writeFileSync(join(dir, 'identify', 'range-ask.answers.jsonl'), `${row('First')}\n${row('Pop Mart')}\n`);
    assert.match(saidOf(dir, ['MOOBLINS', 'BLIND BOX']), /"brand":"Pop Mart"/);
    assert.equal(saidOf(dir, ['OTHER']), 'nothing logged');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
