/** The Settings row ranges-open by hand, and one screenshot each of you, pastscans and share (pexi-phonetest-7, 2026-12-04).
 * Right when aria-expanded turns true and #you-ranges is shown; twice fast ends back at false. Normal, twice fast, offline.
 * The break check swallows the press (a capturing listener stops it before the screen's own handler) and must go red. */
import { join } from 'node:path';
import { hands } from './phone-answers.mjs';

export async function rangesPass(c, sha) {
  const H = hands(c);
  const shot = (name) => { const f = join(c.out, `ranges-${name}.png`); c.sim(`io ${c.UD} screenshot "${f}"`); c.say(`SHOT ${f}`); return f; };
  const state = () => H.val(`const b = document.querySelector('[data-act="ranges-open"]'); const p = document.querySelector('#you-ranges');
    return b ? { expanded: b.getAttribute('aria-expanded'), shown: Boolean(p && !p.hidden && h.visible(p)) } : null;`);
  const row = (key, ok, saw) => { c.evidence[key] = { how: 'installed app in a simulator', commit: sha, ok, saw, at: new Date().toISOString() }; c.say(`${ok ? 'PROVEN' : 'NOT PROVEN'} ${key}: ${saw}`); return ok; };
  const fresh = async (mode) => { c.setMode('up'); c.setRules([]); await c.relaunch(); await c.ask('open', { id: 'you' }); await c.sleep(1500); if (mode === 'down') { c.setMode('down'); await c.sleep(500); } };
  const swallow = () => H.val(`const b = document.querySelector('[data-act="ranges-open"]'); if (!b) return false;
    b.addEventListener('click', (e) => { e.stopImmediatePropagation(); e.stopPropagation(); }, true); return true;`);

  const run = async (cond, broken) => {
    await fresh(cond === 'offline' ? 'down' : 'up');
    const before = await state();
    if (!before) return { ok: false, saw: 'ranges-open not on the you screen' };
    if (broken) await swallow();
    await H.press('ranges-open');
    if (cond === 'tapped twice fast') await H.press('ranges-open');
    await c.sleep(800);
    const after = await state();
    const want = cond === 'tapped twice fast' ? (a) => a.expanded === 'false' && !a.shown : (a) => a.expanded === 'true' && a.shown;
    // Twice fast must also have opened in between, or a dead button would pass: check one press opens first.
    let opened = true;
    if (cond === 'tapped twice fast') { await H.press('ranges-open'); await c.sleep(600); const mid = await state(); opened = mid.expanded === 'true' && mid.shown; }
    return { ok: Boolean(want(after) && opened), saw: `before ${JSON.stringify(before)}, after ${JSON.stringify(after)}${cond === 'tapped twice fast' ? `, a third press opens: ${opened}` : ''}` };
  };

  for (const cond of ['normal', 'tapped twice fast', 'offline']) {
    const r = await run(cond, false);
    row(`button:ranges-open:${cond}:checked`, r.ok, r.saw);
    if (cond === 'normal') shot('you-open');
  }
  c.setMode('up');
  let caught = 0;
  for (const cond of ['normal', 'offline']) {
    const r = await run(cond, true);
    c.say(`BREAK ranges-open ${cond}, press swallowed: ${r.ok ? 'MISSED (still green)' : 'caught (red)'}; ${r.saw}`);
    if (!r.ok) caught++;
  }
  row('break:ranges-open', caught === 2, `press swallowed, ${caught} of 2 conditions went red`);
  c.setMode('up'); c.setRules([]);
  for (const id of ['you', 'pastscans', 'share']) { await c.relaunch(); const opened = await c.ask('open', { id }); await c.sleep(1500); c.say(`open ${id}: ${JSON.stringify(opened)?.slice(0, 120)}`); shot(`screen-${id}`); }
}
