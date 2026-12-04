/** Two checks by hand on 63c584d (2026-12-03): the offline notice, and the too-broad typed search. Screenshots go to c.out. */
import { join } from 'node:path';
import { hands } from './phone-answers.mjs';

const check = (d) => String((10 - ([...d].reduce((n, x, i) => n + Number(x) * (i % 2 ? 3 : 1), 0) % 10)) % 10);

export async function abPass(c) {
  const H = hands(c);
  const shot = (name) => { const f = join(c.out, `ab-${name}.png`); c.sim(`io ${c.UD} screenshot "${f}"`); c.say(`SHOT ${f}`); };
  const row = (key, ok, saw) => { c.evidence[key] = { how: 'installed app in a simulator', commit: '63c584d', ok, saw, at: new Date().toISOString() }; c.say(`${ok ? 'PROVEN' : 'NOT PROVEN'} ${key}: ${saw}`); };
  // (a) server unreachable on the camera screen
  const pill = () => H.val(`const e = document.querySelector('.connection-notice'); return e ? e.textContent : null;`);
  c.setMode('down'); c.setRules([]);
  await c.relaunch(); await c.ask('open', { id: 'camera' }); await c.sleep(4000);
  const down = await pill(); shot('a-down');
  c.say(`(a) server down: notice text = ${JSON.stringify(down)}`);
  c.setMode('up');
  let gone = false; let after = null;
  for (let i = 0; i < (process.env.AB_SKIP_A ? 0 : 30) && !gone; i++) { await c.sleep(5000); after = await pill(); gone = after === null; }
  shot('a-up');
  c.say(`(a) server back, no relaunch: notice = ${JSON.stringify(after)}`);
  row('check:offline-notice', Boolean(down) && gone, `server down: notice ${JSON.stringify(down)}; server back: ${gone ? 'notice removed' : 'still showing ' + JSON.stringify(after)} (no relaunch)`);
  // (b) a typed search whose search answers error
  if (!(await H.fresh())) { c.say('(b) the app did not answer'); return; }
  const base = '0626990' + String(Date.now()).slice(-5); const code = base + check(base);
  c.setRules([{ match: /\/api\/identify\?.*preview=1/, status: 429, body: { error: 'flood', retryAfterSeconds: 600 } }]);
  const opened = (await H.scan(code)) && (await (async () => { if (await H.until(`h.shown('.padsheet')`, 2500)) await H.press('pad-skip'); return H.until(`h.shown('[data-textroute-input]')`, 12000); })());
  c.say(`(b) name route reached: ${opened}`); c.setRules([]);
  c.setRules([{ match: /\/api\/search/, body: { error: 'search_timeout', candidates: [] } }]);
  const filled = Boolean((await c.ask('fill', { text: 'water' }))?.filled);
  await c.sleep(300);
  const shown = await H.until(`h.shown('[data-search-too-broad]')`, 15000);
  const s1 = await H.snap(); shot('b-sheet');
  c.say(`(b) filled=${filled} sheet=${shown}; text: ${String(s1?.text).replace(/\s+/g, ' ').slice(0, 200)}; buttons: ${s1?.acts?.join(', ')}`);
  const hasBoth = (await H.has('typeit')) && (await H.has('lookup-retry'));
  const before = c.seenCalls.filter((x) => /api\/search/.test(x)).length;
  await H.press('lookup-retry'); await c.sleep(2500);
  const again = await H.until(`h.shown('[data-search-too-broad]')`, 10000);
  const calls = c.seenCalls.filter((x) => /api\/search/.test(x)).length - before;
  shot('b-after-try-again');
  c.say(`(b) Try again: sheet back=${again}, new search calls=${calls}`);
  await H.press('typeit'); await c.sleep(1500);
  const typed = await H.until(`h.shown('[data-textroute-input]')`, 8000); shot('b-after-type-the-name');
  c.say(`(b) Type the name: input shown=${typed}`);
  c.setRules([]);
  row('check:search-too-broad', shown && hasBoth && again && calls >= 1 && typed, `sheet "${String(s1?.text).replace(/\s+/g, ' ').slice(0, 90)}"; both buttons present=${hasBoth}; Try again re-searched (${calls} calls) and showed the sheet=${again}; Type the name showed the input=${typed}`);
}
