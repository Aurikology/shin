/* The weekly refresh: retries that ride out a slow spell, and incremental runs (2026-12-20). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchPage, planRun, pageUrl, RETRY_WAITS_MS, FULL_EVERY_DAYS, OVERLAP_DAYS } from '../src/openprices.ts';

const PAGE = { items: [], page: 1, pages: 1, total: 0 };

function flaky(failures: number) {
  let calls = 0;
  const doFetch = async () => {
    calls += 1;
    if (calls <= failures) throw new Error('TimeoutError: The operation was aborted due to timeout');
    return { ok: true, status: 200, json: async () => PAGE };
  };
  return { doFetch, calls: () => calls };
}

test('a page that times out twice in a row still loads (the 2026-12-13 and 12-20 failures)', async () => {
  const f = flaky(2);
  const waits: number[] = [];
  const got = await fetchPage('USD', 263, null, f.doFetch, async (ms: number) => { waits.push(ms); });
  assert.deepEqual(got, PAGE);
  assert.equal(f.calls(), 3);
  assert.deepEqual(waits, [RETRY_WAITS_MS[0], RETRY_WAITS_MS[1]]);
});

test('a page that never answers fails loudly after every retry, naming the page', async () => {
  const f = flaky(99);
  await assert.rejects(
    fetchPage('USD', 7, null, f.doFetch, async () => {}),
    /openprices USD page 7 failed after 4 attempts/,
  );
  assert.equal(f.calls(), RETRY_WAITS_MS.length + 1);
});

test('an HTTP error counts as a failed attempt too', async () => {
  let calls = 0;
  const doFetch = async () => {
    calls += 1;
    return calls === 1 ? { ok: false, status: 503, json: async () => ({}) } : { ok: true, status: 200, json: async () => PAGE };
  };
  assert.deepEqual(await fetchPage('CAD', 1, null, doFetch, async () => {}), PAGE);
  assert.equal(calls, 2);
});

const NOW = new Date('2026-12-27T12:30:00Z');
const DAY = 86_400_000;
const ago = (days: number) => new Date(NOW.getTime() - days * DAY).toISOString();

test('no record of a good refresh or of a full pull means a full pull', () => {
  assert.deepEqual(planRun(null, null, NOW), { full: true, since: null });
  assert.deepEqual(planRun(ago(7), null, NOW), { full: true, since: null });
  assert.deepEqual(planRun(null, ago(7), NOW), { full: true, since: null });
});

test('a full pull is redone once it is FULL_EVERY_DAYS old, or when forced', () => {
  assert.equal(planRun(ago(7), ago(FULL_EVERY_DAYS), NOW).full, true);
  assert.equal(planRun(ago(7), ago(FULL_EVERY_DAYS - 1), NOW).full, false);
  assert.equal(planRun(ago(7), ago(1), NOW, true).full, true);
});

test('otherwise only rows added since the last good refresh, less the overlap', () => {
  const p = planRun(ago(7), ago(14), NOW);
  assert.equal(p.full, false);
  assert.equal(p.since, ago(7 + OVERLAP_DAYS));
});

test('a failed week is covered next week: since follows the last GOOD refresh, not the last attempt', () => {
  /* The mark moves only when a run finished, so two weeks after the last good one the window is 17 days. */
  assert.equal(planRun(ago(14), ago(21), NOW).since, ago(14 + OVERLAP_DAYS));
});

test('the page asks oldest-added first, and an incremental page carries the since filter', () => {
  assert.match(pageUrl('USD', 3), /\?currency=USD&size=100&page=3&order_by=created$/);
  assert.match(pageUrl('USD', 1, '2026-12-10T07:30:00.000Z'), /&order_by=created&created__gte=2026-12-10T07%3A30%3A00\.000Z$/);
});
