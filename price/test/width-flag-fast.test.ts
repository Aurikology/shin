/** D-309: the width flag without 500 sorts gives the answer the 500 sorts gave, to the last digit, and fast. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flagWide, widthInterval, sampleWidth, TARGET_WIDTH, BOOTSTRAP_RESAMPLES, BOOTSTRAP_SEED, MIN_PRICES, UPPER_PERCENTILE } from '../src/width-flag.ts';
import { nearestRankIndex } from '../src/range.ts';

/** The way it was done until 2026-12-04. */
function slowUpper(prices: number[]): number {
  const n = prices.length;
  let a = BOOTSTRAP_SEED >>> 0;
  const rnd = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const widths: number[] = [];
  for (let b = 0; b < BOOTSTRAP_RESAMPLES; b++) widths.push(sampleWidth(Array.from({ length: n }, () => prices[Math.floor(rnd() * n)]!)));
  widths.sort((x, y) => x - y);
  return widths[nearestRankIndex(widths.length, UPPER_PERCENTILE)]!;
}

let seed = 7;
const r = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

test('the same upper end as the old way on 300 price lists of every shape', () => {
  for (let k = 0; k < 300; k++) {
    const n = MIN_PRICES + Math.floor(r() * (k % 3 === 0 ? 400 : 40));
    const ties = k % 4 === 0;
    const prices = Array.from({ length: n }, () => (ties ? 100 * (1 + Math.floor(r() * 5)) : Math.round(50 + r() * r() * 5000) / 7));
    const got = widthInterval(prices);
    assert.equal(got.upper, slowUpper(prices), `list ${k}, ${n} prices`);
    assert.equal(got.point, sampleWidth(prices));
  }
});

test('a category of 20,000 prices takes well under a tenth of what the old way took', () => {
  const prices = Array.from({ length: 20_000 }, () => 100 + r() * 900);
  let t = performance.now();
  const fast = widthInterval(prices).upper;
  const fastMs = performance.now() - t;
  t = performance.now();
  const slow = slowUpper(prices);
  const slowMs = performance.now() - t;
  assert.equal(fast, slow);
  assert.ok(fastMs * 10 < slowMs, `${fastMs.toFixed(0)} ms against ${slowMs.toFixed(0)} ms`);
});

test('the flag that stops early says what the whole interval says, on wide, narrow and borderline lists', () => {
  const said = { true: 0, false: 0 };
  for (let k = 0; k < 600; k++) {
    const n = 1 + Math.floor(r() * 60);
    const width = 1 + r() * 1.2; // around the 1.5x target, where a resample more or less decides it
    const prices = Array.from({ length: n }, () => (k % 5 === 0 ? 100 * (1 + Math.floor(r() * 3)) : 200 * width ** r()));
    const whole = widthInterval(prices).upper > TARGET_WIDTH;
    assert.equal(flagWide(prices), whole, `list ${k}, ${n} prices`);
    said[`${whole}`] += 1;
  }
  assert.ok(said.true > 100 && said.false > 100, `both answers were met: ${JSON.stringify(said)}`);
  assert.throws(() => flagWide([]), RangeError);
  assert.throws(() => flagWide([100, 0, 100, 100, 100]), RangeError);
});
