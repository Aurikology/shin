/** `statsOf` sorts once instead of twice (2026-12-25): the same numbers as the plain way, and a shelf of any size. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { statsOf } from '../src/estimate.ts';
import { nearestRankIndex } from '../src/range.ts';

/** The way it was written before. */
function plain(points: readonly { log: number; age: number }[]) {
  if (points.length === 0) return null;
  const mid = points.map((p) => p.log).sort((a, b) => a - b)[nearestRankIndex(points.length, 50)]!;
  const kept = points.filter((p) => Math.abs(p.log - mid) <= Math.log(5));
  const s = kept.map((p) => p.log).sort((a, b) => a - b);
  const at = (p: number) => s[nearestRankIndex(s.length, p)]!;
  return { n: s.length, mu: at(50), sigma: (at(75) - at(25)) / 1.349, p10: at(10), p90: at(90), newestAge: Math.min(...kept.map((p) => p.age)), logs: s };
}

test('the same numbers as sorting and filtering the plain way, wrong rows and ties included', () => {
  let seed = 11;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  assert.equal(statsOf([]), null);
  for (let i = 0; i < 500; i += 1) {
    const points = Array.from({ length: 1 + Math.floor(rnd() * 60) }, () => ({ log: Math.log(1 + Math.floor(rnd() * (rnd() < 0.1 ? 40_000 : 900))), age: Math.floor(rnd() * 700) }));
    assert.deepEqual(statsOf(points), plain(points));
  }
});

test('a shelf of 200,000 prices is answered', () => {
  const s = statsOf(Array.from({ length: 200_000 }, (_, i) => ({ log: Math.log(100 + (i % 300)), age: i % 90 })));
  assert.equal(s?.n, 200_000);
  assert.equal(s?.newestAge, 0);
});
