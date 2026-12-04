/** The six boxes an outside reader showed were listed wrongly (pexi-phonetest-9, 2026-12-04). Each has a break that must go red.
 * a. chip-barcode in three conditions: it is the mode already selected and has no handler (camera.js:2817), so a press must leave
 *    it pressed (aria-pressed true), on the bare camera, with no fault. Break: the press throws.
 * b. correct-sale, name-open, sale tapped twice fast: two fast taps end where they started, no fault, no stuck busy, and one more
 *    press flips it (so a dead button cannot pass). Break: the second tap is swallowed.
 * c. permission:NSCameraUsageDescription:refused: the driver makes the page's camera request fail with NotAllowedError and the app
 *    must show its own refused line (permissions-panel.js:50, camera.js:161, camera.js:3711) with no error screen. This proves the
 *    app's handling of a refusal, not iOS's. Break: the request fails with another error name, so the app must not say "refused". */
import { hands, rows } from './phone-answers.mjs';

export async function sixPass(c, sha) {
  const H = hands(c);
  const row = (key, ok, saw) => { c.evidence[key] = { how: 'installed app in a simulator', commit: sha, ok, saw: saw.slice(0, 400), at: new Date().toISOString() }; delete c.notProven[key]; c.say(`${ok ? 'PROVEN' : 'FAIL'} ${key}: ${saw.slice(0, 220)}`); return ok; };
  const breakRow = (name, results) => { const red = results.filter((r) => !r.ok).length; row(`break:${name}`, red === results.length, `${red} of ${results.length} conditions went red with the break`); };

  // a. chip-barcode
  const chip = async (cond, broken) => {
    const twice = cond === 'tapped twice fast';
    c.setMode('up'); c.setRules([]);
    const st = await c.relaunch(); const m = st ? await c.ask('measure') : null;
    if (!st || !m || st.screen !== 'camera' || m.sheets.length) return { ok: false, saw: `the bare camera was not reached (on ${st?.screen ?? 'nothing'}, sheets ${m?.sheets.join(', ') || 'none'})` };
    if (cond === 'offline') c.setMode('down');
    if (broken) await H.val(`const b = [...document.querySelectorAll('[data-act="chip-barcode"]')].find(h.visible); if (!b) return false;
      b.addEventListener('click', () => { throw new Error('systest planted break: the chip-barcode press throws'); }); return true;`);
    const r = await c.ask('press', { act: 'chip-barcode', twice });
    await c.sleep(800);
    const after = await c.ask('state'); const m2 = after ? await c.ask('measure') : null;
    c.setMode('up');
    if (!r || r.missing) return { ok: false, saw: r ? 'chip-barcode not on the bare camera' : 'the app stopped answering' };
    const bad = c.fault(r) ?? c.fault(after) ?? (!r.tappable ? `something is on top of it (${r.top})` : r.ariaAfter !== 'true' ? `aria-pressed is ${r.ariaAfter} after the press` : after.screen !== 'camera' ? `left the camera for ${after.screen}` : m2?.sheets.length ? `a sheet opened: ${m2.sheets.join(', ')}` : null);
    return { ok: !bad, saw: `pressed chip-barcode${twice ? ' twice fast' : ''} on the bare camera${cond === 'offline' ? ' with no network' : ''}: aria-pressed ${r.ariaBefore} -> ${r.ariaAfter}, screen ${after?.screen}, ${bad ? bad : 'no fault, no sheet opened'}` };
  };
  const chipBreaks = [];
  for (const cond of ['normal', 'tapped twice fast', 'offline']) {
    const r = await chip(cond, false); row(`button:chip-barcode:${cond}`, r.ok, r.saw);
    const b = await chip(cond, true); c.say(`BREAK chip-barcode ${cond}, press throws: ${b.ok ? 'MISSED (still green)' : 'caught (red)'}; ${b.saw}`); chipBreaks.push(b);
  }
  breakRow('chip-barcode', chipBreaks);

  // b. the three toggles tapped twice fast
  const R = rows(c, H);
  for (const act of ['correct-sale', 'name-open', 'sale']) {
    const aria = () => H.val(`const e = [...document.querySelectorAll('[data-act="${act}"]')].find(h.visible); return e ? (e.getAttribute('aria-pressed') ?? e.getAttribute('aria-expanded')) : null;`);
    const run = async (broken) => {
      let ready = false;
      try { ready = (await H.fresh()) && Boolean(await R[act][0]()) && (await H.has(act)); } catch (e) { c.say(`reach ${act}: ${e.message}`); }
      if (!ready) { const at = await H.snap(); return { ok: false, unreached: true, saw: `its state was not reached (on ${at?.screen}; ${String(at?.sheet).slice(0, 60)})` }; }
      const before = await aria();
      if (broken) await H.val(`let n = 0; addEventListener('click', (e) => { if (e.target?.closest?.('[data-act="${act}"]') && ++n === 2) { e.stopImmediatePropagation(); e.stopPropagation(); } }, true); return 1;`);
      const r = await c.ask('press', { act, twice: true }); await c.sleep(800);
      const after = await aria(); const snap = await H.snap();
      const third = await c.ask('press', { act }); await c.sleep(600); const flipped = await aria();
      const bad = !r || r.missing ? 'it was not pressed' : c.fault(r) ?? (!r.tappable ? `something is on top of it (${r.top})` : after !== before ? `it ended at ${after}, not back at ${before}` : flipped === before ? `one more press did not flip it (${flipped}), so the button may be dead` : null) ?? (snap ? null : 'the app stopped answering');
      return { ok: !bad, saw: `tapped ${act} twice fast on ${snap?.screen}: ${before} -> ${after}, then one more press -> ${flipped}; busy stuck ${Boolean(r?.busyStuck)}; ${bad ?? 'back where it started, no fault'}` };
    };
    const r = await run(false);
    if (r.unreached) { c.unproven(`button:${act}:tapped twice fast`, r.saw); c.say(`NOT REACHED ${act}: ${r.saw}`); } else row(`button:${act}:tapped twice fast`, r.ok, r.saw);
    const b = await run(true); c.say(`BREAK ${act} twice fast, second tap swallowed: ${b.ok ? 'MISSED (still green)' : b.unreached ? 'not reached' : 'caught (red)'}; ${b.saw}`);
    breakRow(`${act}:tapped twice fast`, b.unreached ? [{ ok: true }] : [b]);
  }

  // c. the camera refused, as the app sees it
  const refused = async (errName) => {
    c.setMode('up'); c.setRules([]);
    await H.js(`localStorage.setItem('systest.gumDeny', '${errName}'); localStorage.removeItem('systest.feed'); return 1;`, 8000);
    // No relaunch: a flag written just before the app is killed is not always on disk (the probe saw the camera live). The camera's
    // one session (camera-session.js) is released instead, so the next camera visit asks for the camera again.
    await c.ask('open', { id: 'you' }); await c.sleep(800);
    await H.val(`(await import('/js/camera-session.js')).release(); return 1;`); await c.ask('open', { id: 'camera' });
    let seen = null;
    for (let i = 0; i < 12 && !seen; i++) { seen = await H.val(`const cam = document.querySelector('.cam'); const t = cam ? cam.innerText : ''; return /Camera (is )?off/.test(t) ? { drawn: cam.dataset.camera, line: (t.match(/Camera (is )?off[^.]*\\./) || [''])[0] } : null;`); if (!seen) await c.sleep(400); }
    const st = await c.ask('state'); const camState = await H.val(`return document.querySelector('.cam')?.dataset.camera ?? null;`);
    await H.js(`localStorage.removeItem('systest.gumDeny'); return 1;`, 8000); await c.ask('open', { id: 'you' });
    await H.val(`(await import('/js/camera-session.js')).release(); return 1;`);
    const bad = c.fault(st) ?? (st?.screen !== 'camera' ? `on ${st?.screen}, not the camera` : !seen ? `no refused line on the camera (camera ${camState})` : null);
    return { ok: !bad, saw: `the driver made the page's camera request fail with ${errName}: camera ${seen?.drawn ?? camState}, ${seen ? `the app said "${seen.line}"` : 'no refused line'}; ${bad ?? 'no error screen'}` };
  };
  const pr = await refused('NotAllowedError');
  row('permission:NSCameraUsageDescription:refused', pr.ok, `${pr.saw}. This proves the app's own handling of a refused camera, not iOS's: the refusal is made by the test driver inside the page, not by iOS`);
  const pb = await refused('NotReadableError');
  c.say(`BREAK camera refused, request fails as NotReadableError instead: ${pb.ok ? 'MISSED (still green)' : 'caught (red)'}; ${pb.saw}`);
  breakRow('permission:NSCameraUsageDescription:refused', [pb]);
  c.setMode('up'); c.setRules([]); await c.relaunch();
}
