/** The share card in its seven conditions (pexi-phonetest-8, 2026-12-04).
 * Share with nothing saved replaces itself with the camera, so a box is green only when the PAINTED screen is share and the
 * card's own content is there: the canvas drawn, its label naming the saved product, the share (or save) button, and none of
 * the camera's buttons. A history is made first with the app's own path (an answer kept with dist-save).
 * --breakshare skips the history, so share opens the camera: every condition must go red. */
import { join } from 'node:path';
import { hands } from './phone-answers.mjs';

const PRODUCT = 'Crinkle Fries';   // FRIES[0] in app/test/customer-data-harness.ts is "Crinkle Fries Number 0"
const CARD = `const cv = document.querySelector('.page-share canvas.shr-canvas');
  return { painted: document.getElementById('screen')?.dataset.screen ?? null, alt: cv?.getAttribute('aria-label') ?? null,
    drawn: Boolean(cv && cv.width > 0 && h.visible(cv)), h1: document.querySelector('.page-share h1')?.innerText.trim() ?? null,
    cta: h.q('.page-share [data-act="share-sheet"], .page-share [data-act="save"]').map((e) => e.dataset.act),
    cam: h.q('[data-act="scan-barcode"], [data-act="torch"], [data-act="chip-barcode"]').map((e) => e.dataset.act) };`;

/** The probe: share opened with nothing saved, before any history. The old driver said "share" here, the fixed one "camera". */
export async function shareProbe(c) {
  const s = await c.ask('open', { id: 'share' }); await c.sleep(1500);
  const H = hands(c); const k = await H.val(CARD);
  c.say(`PROBE share with nothing saved: the driver says "${s?.screen}"; painted ${k?.painted}; camera buttons ${JSON.stringify(k?.cam)}`);
  return s?.screen;
}

export async function sharePass(c, { breakIt, update }) {
  const H = hands(c);
  const makeHistory = async () => {
    if (breakIt) { c.say('BREAK: no history made, share has nothing to show'); return true; }
    await H.fresh();
    const ok = (await H.answer()) && Boolean(await H.press('dist-save')) && (await H.fresh());
    c.say(`history (an answer kept with dist-save): ${ok ? 'made' : 'NOT made'}`);
    return ok;
  };
  const results = {};
  const judge = async (cond, extra = () => null) => {
    const key = `screen:share:${cond}`;
    const s = await c.ask('open', { id: 'share' }); await c.sleep(1500);
    if (!s) { await c.relaunch(); results[cond] = false; c.put(key, false, 'the app stopped answering when share was asked for'); return null; }
    const k = await H.val(CARD);
    const why = [];
    const f = c.fault(s); if (f) why.push(f);
    if (s.screen !== 'share' || k?.painted !== 'share') why.push(`the painted screen is "${k?.painted ?? s.screen}", not share`);
    if (!k?.drawn) why.push('the card canvas is not drawn');
    if (!k?.alt?.includes(PRODUCT)) why.push(`the card does not name ${PRODUCT} (label: ${k?.alt ?? 'none'})`);
    if (!k?.cta?.length) why.push('no share or save button');
    if (k?.cam?.length) why.push(`the camera's buttons are showing (${k.cam.join(', ')})`);
    const more = why.length ? null : await extra(s, k); if (more) why.push(more);
    const ok = why.length === 0;
    results[cond] = ok;
    c.put(key, ok, ok ? `opened share with a saved answer: painted share, card "${k.alt.slice(0, 90)}", title "${k.h1}", button ${k.cta.join('+')}, no camera buttons, no error, language ${s.lang}, text ${s.fontPx}px`
      : `opening share with ${breakIt ? 'NO' : 'a'} saved answer: ${why.join('; ')}`);
    return k;
  };

  if (!(await makeHistory())) {
    for (const cond of ['first launch', 'slow network', 'offline', 'French', 'largest text', 'US phone', 'after an update']) c.unproven(`screen:share:${cond}`, 'the history (an answer kept with dist-save) could not be made in this run');
    return results;
  }
  c.setMode('up'); await c.relaunch(); await judge('first launch');
  if (!breakIt) { const f = join(c.out, 'share-card.png'); c.sim(`io ${c.UD} screenshot "${f}"`); c.say(`SHOT ${f}`); }
  c.setMode('slow'); await c.relaunch(); await judge('slow network'); c.setMode('up');
  c.setMode('down'); await c.relaunch(); await judge('offline'); c.setMode('up');
  await c.relaunch('-AppleLanguages "(fr-CA)" -AppleLocale fr_CA');
  await judge('French', (s, k) => (/^fr/.test(s.lang) && k.h1 === 'Publie-le' ? null : `language "${s.lang}", title "${k.h1}" (French is "Publie-le")`));
  // Largest text, measured as textSizePass does, on the share page's own text.
  c.sim(`ui ${c.UD} content_size large`); await c.relaunch();
  await c.ask('open', { id: 'share' }); await c.sleep(1500); const base = await c.ask('measure');
  c.sim(`ui ${c.UD} content_size accessibility-extra-extra-extra-large`); await c.relaunch();
  await judge('largest text', async () => {
    const m = await c.ask('measure');
    if (!m || !base || base.screen !== 'share' || m.screen !== 'share') return `could not be measured on share at both sizes (normal on ${base?.screen}, largest on ${m?.screen})`;
    const saw = `style ${m.tsa || 'not set'}; 16px box ${m.probeH}px (normal ${base.probeH}px); "${m.realText}" ${m.realH}px (normal "${base.realText}" ${base.realH}px)`;
    c.say(`share largest text: ${saw}`);
    if (m.tsa !== '150%') return `the app did not set the larger size: ${saw}`;
    const realGrew = m.realText === base.realText && m.realH != null && base.realH != null ? m.realH > base.realH * 1.2 : null;
    if (!(m.probeH > base.probeH * 1.2) || realGrew === false) return `the size is set but text did not grow: ${saw}`;
    return null;
  });
  c.sim(`ui ${c.UD} content_size large`); await c.relaunch();
  // US phone: the runner's us mechanics (Purchases replaced, store answering USA), with the saved history in place.
  const market = () => H.val(`const m = await import('/js/store.js'); const x = m.market(); return { code: x.code, currency: x.currency };`);
  await c.ask('stub', { name: 'Purchases', mode: 'store', scenario: 'us' }, 8000); await c.sleep(2500); await c.relaunch(); await c.sleep(1500);
  await judge('US phone', async () => { const m = await market(); return m?.code === 'US' && m?.currency === 'USD' ? null : `the app holds market ${m?.code} in ${m?.currency}, not US/USD`; });
  await c.ask('stub', {}, 8000); await c.sleep(3000); await c.relaunch();
  // After an update: the previous build installed clean, a history made on it, this build installed over it.
  const s = await update(makeHistory);
  if (!s) { results['after an update'] = false; c.put('screen:share:after an update', false, 'the app did not answer after the update'); }
  else await judge('after an update');
  const red = Object.values(results).filter((v) => !v).length;
  c.say(`SHARE ${Object.keys(results).length} conditions: ${Object.values(results).filter(Boolean).length} green, ${red} red`);
  return results;
}
