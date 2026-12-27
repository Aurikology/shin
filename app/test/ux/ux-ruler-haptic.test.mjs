/** The price ruler is felt when the tried price crosses into another zone, and not on every step (Aurik, 2026-12-26: "pay atention to the haptics too"). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launchReturning, reachVerdict, settle } from './ux-b5-harness.test.mjs';

test('dragging across the ruler ticks once per zone crossed, and holding still or stepping inside a zone does not', async () => {
  const app = await launchReturning();
  await reachVerdict(app);
  const slider = app.find('[data-ruler]');
  const [min, max] = ['min', 'max'].map((a) => Number(slider.getAttribute(a)));
  assert.ok(max > min, 'setup: the ruler has no range');
  const felt = () => app.win.__vibrations.length;
  const zone = () => app.find('.ruler-mark').getAttribute('data-z');
  const to = async (n) => { slider.value = String(n); const ev = new (app.win.Event ?? globalThis.Event)('input', { bubbles: true }); try { ev.target = slider; } catch { /* a real Event sets its own */ } slider.dispatchEvent(ev); await settle(2); };
  await to(min);
  let before = felt(); let last = zone(); let crossings = 0; let steps = 0;
  for (let n = min; n <= max; n += 1) { await to(n); steps += 1; if (zone() !== last) { crossings += 1; last = zone(); } }
  assert.ok(crossings >= 2, `setup: only ${crossings} zones crossed`);
  assert.equal(felt() - before, crossings, `${felt() - before} ticks for ${crossings} zones over ${steps} steps`);
  before = felt();
  await to(max); await to(max);
  assert.equal(felt(), before, 'the ruler ticks while nothing changes');
  app.takeErrors();
  app.stop();
});
