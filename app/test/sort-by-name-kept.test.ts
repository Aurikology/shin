/** D-309: a product with no category is sorted by name once, not on every scan. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sortByName, SORTS_KEPT } from '../src/distribution.ts';

function counting(answer: (text: string) => unknown) {
  const asked: string[] = [];
  return { asked, search: async (q: unknown) => { const text = (q as { text: string }).text; asked.push(text); return answer(text); } };
}
const bars = { band: 'good', candidates: [{ leafCategory: 'en:cereal-bars', categoryPath: ['en:snacks', 'en:cereal-bars'] }] };

test('the same name is searched once, and both scans get the same category', async () => {
  const s = counting(() => bars);
  const a = await sortByName(s)!('School Approved Granola Bars - Caramel Apple');
  const b = await sortByName(s)!('School Approved Granola Bars - Caramel Apple');
  assert.deepEqual(a, { leafCategory: 'en:cereal-bars', categoryPath: ['en:snacks', 'en:cereal-bars'] });
  assert.deepEqual(b, a);
  assert.equal(s.asked.length, 1);
});

test('a miss is kept too; a search that throws is not', async () => {
  const miss = counting(() => ({ band: 'miss', candidates: [] }));
  assert.equal(await sortByName(miss)!('zzqx'), null);
  assert.equal(await sortByName(miss)!('zzqx'), null);
  assert.equal(miss.asked.length, 1);
  let n = 0;
  const flaky = { search: async () => { n += 1; if (n === 1) throw new Error('search down'); return bars; } };
  await assert.rejects(sortByName(flaky)!('Granola'));
  assert.equal((await sortByName(flaky)!('Granola'))?.leafCategory, 'en:cereal-bars');
  assert.equal(n, 2);
});

test('another search starts empty, and no more than SORTS_KEPT answers are held', async () => {
  const one = counting(() => bars);
  const two = counting(() => null);
  await sortByName(one)!('Granola');
  assert.equal(await sortByName(two)!('Granola'), null);
  assert.equal(two.asked.length, 1);
  const s = counting(() => bars);
  for (let i = 0; i <= SORTS_KEPT; i++) await sortByName(s)!(`item ${i}`);
  await sortByName(s)!('item 0');
  assert.equal(s.asked.length, SORTS_KEPT + 2, 'the oldest answer was let go and asked again');
  await sortByName(s)!(`item ${SORTS_KEPT}`);
  assert.equal(s.asked.length, SORTS_KEPT + 2, 'the newest is still kept');
});
