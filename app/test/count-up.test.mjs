/* Cal AI ledger C8 (2026-12-09): Progress's big numbers roll up from zero when the screen opens, and
   always land on the exact final text; reduced motion and a page with no animation frame skip it. */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { countUp } = await import('../public/js/lib/count-up.js');

function fakeClock() {
  let t = 0;
  const q = [];
  return {
    now: () => t,
    raf: (f) => q.push(f),
    run(ms) { while (q.length) { t += ms; q.shift()(); } },
  };
}

test('rolls up through smaller values and lands on the exact final text', () => {
  const el = { textContent: '7' };
  const c = fakeClock();
  countUp(el, 1234, (n) => { const s = `$${(n / 100).toFixed(2)}`; return s; }, { raf: c.raf, now: c.now, reduced: false });
  assert.equal(el.textContent, '$0.00', 'starts from zero');
  c.run(50);
  assert.equal(el.textContent, '$12.34');
});

test('passes through values in between on the way', () => {
  const el = { textContent: '' };
  let t = 0;
  const frames = [];
  const raf = (f) => frames.push(f);
  countUp(el, 100, String, { raf, now: () => t, reduced: false });
  const mids = [];
  while (frames.length) { t += 100; frames.shift()(); mids.push(el.textContent); }
  assert.ok(mids.some((m) => Number(m) > 0 && Number(m) < 100), `no value in between: ${mids}`);
  assert.equal(mids.at(-1), '100');
});

test('reduced motion, no animation frame, or zero: the final text at once, no frames asked', () => {
  for (const env of [{ reduced: true, raf: () => assert.fail('asked a frame') }, { raf: null, reduced: false }]) {
    const el = { textContent: '' };
    countUp(el, 42, String, env);
    assert.equal(el.textContent, '42');
  }
  const el = { textContent: '' };
  countUp(el, 0, String, { reduced: false, raf: () => assert.fail('asked a frame for zero') });
  assert.equal(el.textContent, '0');
});

// Amended 2026-12-10: DESIGN.md section 6, "Never animate a price counting up". The scan count rolls; money never does.
test('Progress rolls its scan count on open, and never rolls money', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../public/js/screens/progress.js', import.meta.url), 'utf8');
  assert.match(src, /import \{ countUp \} from '\.\.\/lib\/count-up\.js'/);
  assert.match(src, /paint\(\{ roll: true \}\)/, 'the first paint rolls');
  const rolls = [...src.matchAll(/^\s*(?:if \([^)]*\) )?countUp\((.*)\);$/gm)].map((m) => m[1]);
  assert.equal(rolls.length, 1, rolls.join(' | '));
  assert.doesNotMatch(rolls[0], /money|[cC]ents/, 'a dollar figure counts up through values it never had');
});
