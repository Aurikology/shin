/**
 * The third pass of the phone lane (2026-12-03): the buttons that live on an answer, a correction, a shelf, a past scan or a
 * shared card; the camera pieces that are not screens; the US market; the photo-add permission.
 *
 * The state each button needs is made by the app's own path: a barcode drawn on the camera feed, read by the app's own reader,
 * answered by the same server code holding made-up products. Where an answer is replaced (an outage, a server fault), the
 * evidence says "answer replaced". A button passes only when the thing it is for happened (`want`), never because it responded.
 * With `broken`, every press is swallowed before the app sees it: each `want` must then fail, or the check proves nothing.
 */

/** Buttons no state of this build draws, each with the line that shows it. Never counted as proven. */
export const DEAD = Object.freeze({
  savings: 'you.js:667 listens for it; no file draws data-act="savings"',
  market: 'you.js:261 draws it only when the market is not pinned; flags.js market:false, and flags-boot.js applyFlags pins Canada or the store country on every start',
  shoot: 'camera.js:2845 removes the shutter whenever FLAGS.photoId is off; flags.js photoId:false',
  watch: 'camera.js:765 is on verdictSheet, drawn only for an answer of kind "verdict" (camera.js:5238); server.ts /api/price only answers kind "gemini"',
  'pad-reopen': 'camera.js:2446 is on goingRateCard, drawn only for reason "no_asking_price" (camera.js:5246); server.ts /api/price only answers kind "gemini"',
  keepit: 'camera.js:1116 needs lastKeepable, set only at camera.js:5249 for an answer that is not kind "gemini"; server.ts /api/price only answers kind "gemini"',
  outcome: 'camera.js:1416 draws the row only when saysCheaperElsewhere (1276): a zone "over_your_line" or a priceMatch line. The zone is read from grounded.block.verdict (grounded.js:577), and the one grounded answer server.ts builds sets verdict: null (server.ts:1616); no priceMatch key is sent anywhere in server.ts or src/ (src/price-match.ts is only a policy table)',
  notnow: 'onboarding.js:325 draws it only on a step of kind "plans"; the step list is visibleSteps() (onboarding.js:301) over FLOW = welcome, gender, frequency, shops, permissions (onboarding-flow.js:158), and ?step=plans falls back to the first step (onboarding.js:306). setFlow, the only way to change FLOW, is called only from tests',
});
/** Files in screens/ that are not a screen a person opens. */
export const NOT_A_SCREEN = Object.freeze({
  chrome: 'screens/camera/chrome.js exports pieces (photo, back button, grabber) drawn inside every camera sheet; it registers no screen',
  names: 'screens/camera/names.js exports name formatting drawn inside the pad and the answer; it registers no screen',
  pad: 'screens/camera/pad.js exports the price keypad drawn inside the camera price sheet; it registers no screen',
  trouble: 'screens/camera/trouble.js exports the no-connection, busy and server-fault sheets drawn on the camera; it registers no screen',
  market: 'router.js FLAG_GATED: the market screen cannot be opened while flags.js market is false',
});

const SNAP = `
  const sheets = [...document.querySelectorAll('section.sheet')].filter(h.visible);
  const st = JSON.parse(localStorage.getItem('shin.v1') || '{}');
  const lens = Object.entries(st).filter(([, v]) => Array.isArray(v)).map(([k, v]) => k + ':' + v.length).join(',');
  const pressed = [...document.querySelectorAll('[aria-pressed="true"],[aria-checked="true"],[aria-expanded="true"]')].filter(h.visible).map((e) => (e.dataset.act || '') + (e.dataset.unit || e.dataset.outcome || '')).join(',');
  return { sheet: sheets.map((e) => e.className + '|' + (e.dataset.kind || '') + '|' + (e.dataset.zone || '') + '|' + (e.dataset.detent || e.dataset.snap || '')).join(' + '), text: sheets.map((e) => e.innerText).join(' ').slice(0, 900),
    page: (document.getElementById('screen')?.innerText || '').slice(0, 1500), lens, pressed, amount: document.querySelector('[data-corr-amount],.amount')?.innerText ?? null, store: (localStorage.getItem('shin.v1') || '').length,
    modal: h.shown('.pmodal, dialog'), ea: localStorage.getItem('pexi.earlyAccess.seen'), detent: document.querySelector('[data-detent]')?.dataset.detent ?? '', shared: window.__shared || 0, copied: window.__copied || 0,
    agreed: Boolean(st.agreement?.at), noConnection: h.shown('[data-needs-connection]') };`;

/** The steps every state is built from. */
export function hands(c) {
  const js = async (code, ms = 30000) => c.ask('js', { code }, ms);
  const val = async (code) => (await js(code))?.value;
  const snap = async () => { const r = await js(SNAP); return r ? { ...r.value, screen: r.screen, acts: r.acts } : null; };
  const until = async (code, ms = 12000) => { for (const end = Date.now() + ms; Date.now() < end;) { if (await val(`return Boolean(${code});`)) return true; await c.sleep(400); } return false; };
  const press = (act) => c.ask('press', { act });
  const H = {
    js, val, snap, until, press,
    /** A reopened app on a bare camera, its feed drawn, nothing in the feed yet. */
    fresh: async () => {
      c.setMode('up'); c.setRules([]);
      await js(`localStorage.setItem('systest.feed', '1'); localStorage.removeItem('systest.code'); return 1;`, 8000);
      const s = await c.relaunch(); if (!s) return false;
      await js(`window.__shared = 0; window.__copied = 0;
        try { const w = navigator.clipboard.writeText.bind(navigator.clipboard); navigator.clipboard.writeText = async (t) => { window.__copied++; return w(t).catch(() => {}); }; } catch {}
        try { navigator.share = async () => { window.__shared++; }; } catch {} return 1;`);
      await c.ask('open', { id: 'camera' });
      return true;
    },
    scan: async (code) => {
      await js(`localStorage.setItem('systest.code', ${JSON.stringify(code)}); return 1;`);
      await c.sleep(1200); await press('scan-barcode');
      const got = await until(`h.shown('.padsheet') || h.shown('section.sheet')`, 15000);
      await js(`localStorage.removeItem('systest.code'); return 1;`);
      return got;
    },
    pad: async (digits) => val(`for (const d of ${JSON.stringify([...digits])}) { const k = h.q('[data-pad="' + d + '"]')[0]; if (!k) return false; k.click(); await h.sleep(120); } return true;`),
    answer: async (digits = '499') => (await H.scan(c.codes.fries[0])) && (await H.pad(digits)) && Boolean(await press('pad-confirm')) && until(`h.shown('[data-kind="distribution"]')`),
    asked: async () => (await H.scan(c.codes.fries[0])) && Boolean(await press('pad-skip')) && until(`h.shown('[data-kind="distribution"]')`),
    has: (act) => until(`h.shown('[data-act="${act}"]')`, 5000),
    type: async (text) => {
      if (!(await H.has('chip-name')) && !(await H.has('type'))) { /* the name chip has had several names */ }
      await val(`const b = h.q('.cam-chips [data-act]').find((e) => e.dataset.act !== 'chip-barcode'); if (b) b.click(); await h.sleep(900); return 1;`);
      if (!(await c.ask('fill', { text }))?.filled) return false;
      // A typed name asks the price first (camera.js askPriceFirst kind "text"): skip it, as a shopper with no tag would.
      if (await until(`h.shown('.padsheet')`, 4000)) { await press('pad-skip'); await until(`h.shown('section.sheet:not(.padsheet)')`, 12000); }
      return true;
    },
    full: async () => { for (let i = 0; i < 2; i++) { if (await val(`return h.shown('[data-act="detent-step"]');`)) await press('detent-step'); } return true; },
    row: async (screen) => { await c.ask('open', { id: screen }); return val(`const r = h.q('[data-open]')[0]; if (!r) return false; r.click(); await h.sleep(900); return true;`); },
  };
  return H;
}

/** Buttons whose purpose is a state the next tap undoes; their "want" reads aria state (`pressed`). */
const TOGGLES = new Set(['name-open', 'correct-sale', 'sale']);
const moved = (a, b) => b.screen !== a.screen;
const sheetChanged = (a, b) => b.sheet !== a.sheet;
const grew = (a, b) => b.lens !== a.lens || b.store !== a.store;
const posted = (calls, re) => calls.some((x) => /^(POST|PUT|DELETE)/.test(x) && re.test(x));

/** One row a button: how to reach it, what must have happened, and (when a press needs the network) what offline must show. */
export function rows(c, H) {
  const ans = (d) => () => H.answer(d);
  const history = async () => (await H.answer()) && Boolean(await H.press('dist-save')) && (await H.fresh());
  const replaced = (match, status, body) => c.setRules([{ match, status, body }]);
  // The name route for a barcode the made-up catalogue does not hold (camera.js:6731 askNameForUnknownBarcode).
  // `withScan`: the name preview is refused with the server's flood answer, so the full lookup runs and leaves a scan id
  // (server.ts finishCatalogueScan, camera.js:4359) before the name is asked (camera.js:6731). A fresh code each time,
  // because a name once given to a code is remembered on the phone and answers it next time (store.nameOfCode).
  const nameRoute = async (withScan = false) => {
    const base = '0626990' + String(Date.now()).slice(-5); const code = base + check(base);
    if (withScan) c.setRules([{ match: /\/api\/identify\?.*preview=1/, status: 429, body: FLOOD }]);
    if (!(await H.scan(code))) return false;
    if (await H.until(`h.shown('.padsheet')`, 2500)) await H.press('pad-skip');
    const ok = await H.until(`h.shown('[data-textroute-input]')`, 12000); c.setRules([]); return ok;
  };
  const PICKS = () => ({ kind: 'text_match', catalogueUp: true, shelfPrice: null, candidates: [c.codes.fries[0], c.codes.fries[1] ?? c.codes.fries[0], c.codes.taters].map((code, i) => ({ code, product_name: `Crinkle Fries Number ${i}`, brands: `Frost${i}`, quantity: '750 g' })) });
  return {
    'pad-clear': [async () => (await H.scan(c.codes.fries[0])) && H.pad('49'), (a, b) => a.amount !== b.amount],
    'pad-confirm': [async () => (await H.scan(c.codes.fries[0])) && H.pad('499'), (a, b) => /distribution/.test(b.sheet), (a, b) => sheetChanged(a, b) && !/padsheet/.test(b.sheet)],
    'pad-skip': [() => H.scan(c.codes.fries[0]), (a, b) => !/padsheet/.test(b.sheet) && /distribution/.test(b.sheet), (a, b) => sheetChanged(a, b)],
    'pad-shop': [() => H.scan(c.codes.fries[0]), (a, b) => sheetChanged(a, b) && !/padsheet/.test(b.sheet)],
    // Offline, camera.js reopenCandidates keeps the pad and adds the "could not look" line (cam_notthis_failed) under the name.
    notthis: [() => H.scan(c.codes.fries[0]), (a, b) => sheetChanged(a, b) && !/padsheet/.test(b.sheet), (a, b) => /padsheet/.test(b.sheet) && b.text !== a.text],
    'notthis-back': [async () => (await H.scan(c.codes.fries[0])) && Boolean(await H.press('notthis')), (a, b) => /padsheet/.test(b.sheet)],
    'detent-step': [ans(), (a, b) => b.detent !== a.detent || b.sheet !== a.sheet || b.text.length !== a.text.length],
    'name-open': [ans(), (a, b) => a.pressed !== b.pressed],
    'dist-save': [ans(), (a, b) => a.lens !== b.lens],
    'dist-price': [() => H.asked(), (a, b) => /padsheet/.test(b.sheet)],
    'dist-suspect': [ans('35500'), (a, b) => a.text !== b.text],
    correct: [async () => (await H.answer()) && H.full(), (a, b) => b.acts.includes('correct-cancel') && !a.acts.includes('correct-cancel') || moved(a, b)],
    'correct-cancel': [async () => (await H.answer()) && (await H.full()) && Boolean(await H.press('correct')), (a, b) => a.acts.includes('correct-cancel') && !b.acts.includes('correct-cancel')],
    'correct-sale': [async () => (await H.answer()) && (await H.full()) && Boolean(await H.press('correct')), (a, b) => a.pressed !== b.pressed],
    'correct-save': [async () => { if (!((await H.answer()) && (await H.full()) && await H.press('correct'))) return false; await H.val(`const i = h.q('[data-corr-seller]')[0]; if (i) { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, 'Made Up Foods'); i.dispatchEvent(new Event('input', { bubbles: true })); } return 1;`); await H.pad('389'); return true; }, (a, b, calls) => posted(calls, /correction|shopper|report|scan-price/), (a, b) => a.text !== b.text || a.page !== b.page],
    share: [async () => (await H.answer()) && H.full(), (a, b) => b.screen === 'share'],
    'share-sheet': [async () => (await H.answer()) && (await H.full()) && Boolean(await H.press('share')) && H.has('share-sheet'), (a, b, calls, r) => b.shared > a.shared || r.pluginCalls > 0],
    save: [async () => (await H.answer()) && (await H.full()) && Boolean(await H.press('share')) && H.has('save'), (a, b, calls, r) => r.pluginCalls > 0 || b.shared > a.shared || a.page !== b.page],
    copy: [async () => (await H.answer()) && (await H.full()) && Boolean(await H.press('share')) && H.has('copy'), (a, b) => b.copied > a.copied || a.page !== b.page],
    'thumbs-up': [async () => (await H.answer()) && H.full(), (a, b, calls) => posted(calls, /scan-rating/), (a, b) => a.text !== b.text || a.page !== b.page],
    'thumbs-down': [async () => (await H.answer()) && H.full(), (a, b, calls) => posted(calls, /scan-rating/), (a, b) => a.text !== b.text || a.page !== b.page],
    'thumbs-reason': [async () => (await H.answer()) && (await H.full()) && Boolean(await H.press('thumbs-down')) && H.has('thumbs-reason'), (a, b, calls) => posted(calls, /scan-rating/), (a, b) => a.acts.includes('thumbs-reason') && !b.acts.includes('thumbs-reason')],
    'lookup-retry': [async () => { if (!((await H.scan(c.codes.fries[0])) && (await H.pad('499')))) return false; replaced(/\/api\/identify/, 500, { error: 'systest' }); await H.press('pad-confirm'); const ok = await H.has('lookup-retry'); c.setRules([]); return ok; }, (a, b) => /distribution/.test(b.sheet), (a, b, calls) => calls.some((x) => /identify/.test(x)) || a.text !== b.text],
    'unreadable-typeit': [async () => { const cd = c.codes.fries[0]; const wrong = cd.slice(0, 12) + String((Number(cd[12]) + 1) % 10); await H.js(`localStorage.setItem('systest.code', '${wrong}'); return 1;`); await c.sleep(1200); await H.press('scan-barcode'); return H.until(`h.shown('[data-act="unreadable-typeit"]')`, 12000); }, (a, b) => sheetChanged(a, b)],
    // Fourth pass. The server's own flood answer (server.ts:2784, a 429 any route can give) on the barcode lookup:
    // camera.js:4181 draws the rate-limited refusal, whose one action is typeit (camera.js:1120). Typeit opens the name route.
    typeit: [async () => { replaced(/\/api\/identify\?/, 429, FLOOD); if (!(await H.scan(c.codes.fries[0]))) return false; if (await H.has('pad-confirm')) { await H.pad('499'); await H.press('pad-confirm'); } return H.has('typeit'); }, (a, b) => /textroute/.test(b.sheet) && !/textroute/.test(a.sheet)],
    // A name typed for a barcode nothing named, answered by the same 429: the no-match refusal (camera.js:6606) with the
    // price route, because the unknown barcode's lookup left a scan id. Priceonly opens the observation pad.
    priceonly: [async () => (await nameRoute(true)) && (replaced(/\/api\/identify\?/, 429, FLOOD), true) && Boolean((await c.ask('fill', { text: 'Qzxv systest nothing' }))?.filled) && H.has('priceonly'), (a, b) => /padsheet/.test(b.sheet) && !/padsheet/.test(a.sheet)],
    // The price-only card's Retry: the report first refused with a 503, then sent again. Offline the entry must be kept and Retry offered again.
    'obs-retry': [async () => {
      if (!((await nameRoute(true)) && (replaced(/\/api\/identify\?/, 429, FLOOD), true) && (await c.ask('fill', { text: 'Qzxv systest nothing' }))?.filled && (await H.has('priceonly')))) return false;
      await H.press('priceonly'); if (!(await H.until(`h.shown('.padsheet')`, 5000))) return false;
      await H.val(`const m = await import('/js/shops.js'); m.chooseShop({ id: 'node/990001', name: 'Systest Grocer' }); return m.chosenName();`);
      await H.pad('399'); replaced(/\/api\/correction/, 503, { error: 'systest' }); await H.press('pad-confirm');
      const ok = await H.has('obs-retry'); c.setRules([]); return ok;
    }, (a, b, calls) => posted(calls, /correction/) && !b.acts.includes('obs-retry') && a.text !== b.text, (a, b, calls) => posted(calls, /correction/) && b.acts.includes('obs-retry')],
    // geminiFailureSheet's Try again: the price call threw (a 500), then the same scan is sent again (camera.js:6299).
    // Needs the real server setting SHIN_CATALOGUE_FIRST off, so a barcode answer goes on to /api/price (camera.js:4265).
    'gem-retry': [async () => {
      // The made-up catalogue is wired only for catalogue-first, so with the setting off the server would not find the
      // product at all (seen 2026-12-03, run 1). The lookup is answered instead in the product shape that setting gives
      // (camera.js:4460 reads it), and the price call with a 500.
      c.setRules([{ match: /\/api\/identify\?(?!.*preview=1)/, body: { product: { code: c.codes.fries[0], product_name: 'Crinkle Fries Number 0', brands: 'Frost0', quantity: '750 g' }, matchedBy: 'gtin', band: 'high', catalogueUp: true, category: null, categoryWhy: '', otherCandidates: 0, failure: null } },
        { match: /\/api\/price/, status: 500, body: { error: 'systest' } }]);
      if (!(await H.scan(c.codes.fries[0]))) return false; if (await H.has('pad-confirm')) { await H.pad('499'); await H.press('pad-confirm'); }
      const ok = await H.has('gem-retry'); c.setRules([]); return ok;
    }, (a, b, calls) => posted(calls, /\/api\/price/) && a.text !== b.text, (a, b, calls) => posted(calls, /\/api\/price/) && b.acts.includes('gem-retry')],
    'range-save': [async () => (await H.scan(c.codes.taters)) && (await H.pad('499')) && Boolean(await H.press('pad-confirm')) && H.has('range-save'), (a, b) => a.lens !== b.lens],
    // An ambiguous typed name on the name route: the real search answers the made-up Crinkle Fries rows, so the pick list shows.
    'typed-pick-none': [async () => (await nameRoute()) && (c.setRules([{ match: /\/api\/search/, body: PICKS() }]), true) && Boolean((await c.ask('fill', { text: 'Crinkle Fries' }))?.filled) && H.has('typed-pick-none'), (a, b, calls) => !/typedpick|typed-pick/.test(b.sheet) && calls.some((x) => /identify/.test(x)),
      // Offline the typed words cannot be looked up: the pick list must give way to the no-connection sheet (trouble.js:63,
      // camera.js:6563). The double saw no identify request on that run (2026-12-03, run 2), so the sheet is the evidence.
      (a, b) => !/typedpick|typed-pick/.test(b.sheet) && b.noConnection === true],
    'amount-step': [async () => { c.setRules([{ match: /\/api\/identify/, body: BANANAS }]); await H.scan('4011000000000'.slice(0, 12) + check('401100000000')); await H.pad('99'); await H.press('pad-confirm'); return H.has('amount-step'); }, (a, b) => a.text !== b.text],
    'amount-unit': [async () => { c.setRules([{ match: /\/api\/identify/, body: BANANAS }]); await H.scan('4011000000000'.slice(0, 12) + check('401100000000')); await H.pad('99'); await H.press('pad-confirm'); if (!(await H.has('amount-unit'))) return false; return H.val(`const u = h.q('[data-act="amount-unit"][aria-checked="false"]')[0]; if (!u) return false; document.querySelector('[data-act="amount-unit"][aria-checked="true"]')?.setAttribute('data-act', 'amount-unit-on'); return true;`); }, (a, b) => a.text !== b.text],
    'early-access-ok': [async () => { await H.js(`localStorage.removeItem('pexi.earlyAccess.seen'); return 1;`); await c.relaunch(); await c.ask('open', { id: 'camera' }); return H.has('early-access-ok'); }, (a, b) => b.ea === '1' && !b.acts.includes('early-access-ok')],
    'scan-meter': [async () => { c.setRules([{ match: /\/api\/quota/, body: QUOTA }]); await c.relaunch(); await c.ask('open', { id: 'camera' }); return H.has('scan-meter'); }, (a, b) => b.screen === 'paywall'],
    'type-name': [async () => { c.setRules([{ match: /\/api\/identify\?/, status: 402, body: { failure: 'scan_limit', limit: 15, used: 15 } }]); await H.scan(c.codes.fries[0]); await H.pad('499'); await H.press('pad-confirm'); return H.has('type-name'); }, (a, b) => moved(a, b)],
    'close-detail': [async () => (await history()) && (await H.row('pastscans')) && H.has('close-detail'), (a, b) => a.modal && !b.modal],
    modal: [async () => (await history()) && (await H.row('pastscans')) && H.has('modal'), (a, b) => a.modal && !b.modal],
    'undo-remove': [async () => { if (!(await history())) return false; await c.ask('open', { id: 'pastscans' }); await H.val(`const r = h.q('[data-act="remove"], [data-remove]')[0]; if (r) r.click(); await h.sleep(900); return 1;`); return H.has('undo-remove'); }, (a, b) => a.lens !== b.lens || a.page !== b.page],
    retry: [async () => { c.setRules([{ match: /./, drop: true }]); await c.ask('stub', { name: 'Purchases', mode: 'store', scenario: 'unreachable' }, 8000); await c.sleep(2500); await c.relaunch(); await c.ask('open', { id: 'paywall' }); return H.has('retry'); }, (a, b, calls, r) => r.pluginCalls > 0],
    subscribe: [async () => { await c.ask('stub', { name: 'Purchases', mode: 'store', scenario: 'free' }, 8000); await c.sleep(2500); await c.relaunch(); await c.ask('open', { id: 'paywall' }); return H.has('subscribe'); }, (a, b, calls, r) => r.storeCalls.includes('purchasePackage')],
    restore: [async () => { await c.ask('stub', { name: 'Purchases', mode: 'store', scenario: 'free' }, 8000); await c.sleep(2500); await c.relaunch(); await c.ask('open', { id: 'paywall' }); return H.has('restore'); }, (a, b, calls, r) => r.storeCalls.includes('restorePurchases')],
    'screen-error-home': [async () => { await H.val(`const m = await import('/js/router.js'); m.register({ id: 'systest-broken', title: 'x', render() { throw new Error('systest planted'); } }); m.go('systest-broken'); await h.sleep(600); return 1;`); return H.has('screen-error-home'); }, (a, b) => b.screen === 'camera'],
    'agree-go': [async () => { await H.val(`const s = JSON.parse(localStorage.getItem('shin.v1')); delete s.agreement; localStorage.setItem('shin.v1', JSON.stringify(s)); return 1;`); await c.relaunch(); return H.has('agree-go'); }, (a, b) => b.agreed && b.screen !== 'agree'],
    // 2026-12-21 (full test on c04e6380: ref-share offline "changed nothing"). Both hand the words to the phone's own share
    // sheet, which the page cannot see, so "something changed on the page" proved nothing either way. Right when the share
    // or the clipboard was handed the invite (navigator.share and clipboard.writeText are counted in H.fresh), or a native
    // call went out. Offline is set after You has painted the invite, so it is the press with no network, not a hidden row.
    'tell-friend': [async () => { await c.ask('open', { id: 'you' }); return H.has('tell-friend'); }, (a, b, calls, r) => b.shared > a.shared || b.copied > a.copied || r.pluginCalls > 0],
    'ref-share': [async () => { await c.ask('open', { id: 'you' }); return H.until(`h.shown('[data-act="ref-share"]') && Boolean(document.querySelector('[data-ref-code]')?.textContent)`, 8000); }, (a, b, calls, r) => b.shared > a.shared || b.copied > a.copied || r.pluginCalls > 0],
    sale: [async () => { if (!(await history())) return false; await c.ask('open', { id: 'correct' }); await H.val(`const i = h.q('[data-pick-item]')[0]; if (i) i.click(); await h.sleep(700); return 1;`); return H.has('sale'); }, (a, b) => a.pressed !== b.pressed],
  };
}
const check = (d) => String((10 - ([...d].reduce((n, x, i) => n + Number(x) * (i % 2 ? 3 : 1), 0) % 10)) % 10);
/** The server's own flood refusal body, server.ts:2789, with a wait long enough that no countdown re-asks during a box. */
const FLOOD = { error: 'That is a lot of requests in a short time. Give it a few minutes and try again.', retryAfterSeconds: 600 };
let BANANAS = {}; const QUOTA = { enforced: true, limit: 15, used: 4, remaining: 11, resetsAt: new Date(Date.now() + 3 * 864e5).toISOString() };

export async function answersPass(c) {
  const { readFileSync } = await import('node:fs'); const { join } = await import('node:path');
  BANANAS = JSON.parse(readFileSync(join(import.meta.dirname, '..', '..', 'app', 'test', 'fixtures', 'live-identify-4011-bananas.json'), 'utf8')); BANANAS = BANANAS.body ?? BANANAS;
  const H = hands(c);
  if (!(await H.fresh())) { c.say('answers: the app did not answer'); return false; }
  const reached = await H.answer();
  c.say(`PROBE a drawn barcode, the app's own reader and server: ${reached ? 'an answer sheet is on screen' : 'NO answer sheet'}`);
  const pg = await H.snap(); if (pg && !pg.sheet) c.say(`PROBE driver js order answered: ${JSON.stringify(await H.js('return 1;'))?.slice(0, 160)}`); c.say(`PROBE the app shows: screen ${pg?.screen}; ${pg?.sheet}; buttons ${pg?.acts?.join(', ')}`);
  c.say(`PROBE answer text: ${String(pg?.text).replace(/\s+/g, ' ').slice(0, 240)}`);
  // The same path with the code that has no price: the answer without a price (a range, the catalogue sheet).
  const t0 = (await H.fresh()) && (await H.scan(c.codes.taters)) && (await H.pad('499')) && Boolean(await H.press('pad-confirm')) && (await H.until(`h.shown('section.sheet:not(.padsheet)')`));
  const p0 = await H.snap();
  c.say(`PROBE unpriced code ${c.codes.taters}: ${t0 ? 'an answer sheet' : 'NO answer sheet'}: ${p0?.sheet}; buttons ${p0?.acts?.join(', ')}; ${String(p0?.text).replace(/\s+/g, ' ').slice(0, 200)}`);
  if (!reached) { c.say('STOP: a scan answer could not be reached, so the answer buttons stay not proven'); return false; }
  if (process.env.PHONE_PROBE_ONLY) return true;
  const R = rows(c, H); let caught = 0, missed = 0, none = 0;
  // PHONE_BREAK_OFFLINE: the break check against the offline condition, whose own check (`off`) differs for some rows.
  const conditions = c.broken ? [process.env.PHONE_BREAK_OFFLINE ? ['offline', false, 'down'] : ['normal', false, 'up']] : [['normal', false, 'up'], ['tapped twice fast', true, 'up'], ['offline', false, 'down']];
  const only = process.env.PHONE_ROWS ? new Set(process.env.PHONE_ROWS.split(',')) : null;   // a rerun of named rows only
  for (const [act, [reach, want, off]] of Object.entries(R)) {
    if (only && !only.has(act)) continue;
    for (const [condition, twice, net] of conditions) {
      const key = `button:${act}:${condition}`;
      delete c.evidence[key]; delete c.notProven[key];
      // A toggle tapped twice fast is meant to end where it began (on, then off), so that press cannot fail. Said, not proven.
      if (twice && TOGGLES.has(act)) { c.unproven(key, 'a toggle (aria-pressed / aria-checked / aria-expanded): two fast taps turn it on and off again, so the end state is the start state by design and this press cannot fail'); continue; }
      let ready = false;
      try { ready = (await H.fresh()) && Boolean(await reach()) && (await H.has(act)); } catch (e) { c.say(`reach ${act}: ${e.message}`); }
      if (!ready) { none++; const at = await H.snap(); c.unproven(key, `its state was not reached (on ${at?.screen}; ${String(at?.sheet).slice(0, 60)})`); if (!c.broken && condition === 'normal') c.say(`NOT REACHED ${act}: on ${at?.screen}; ${String(at?.sheet).slice(0, 80)}; ${at?.acts?.join(',').slice(0, 160)}`); break; }
      const a = await H.snap(); c.setMode(net);
      if (c.broken) await H.val(`const stop = (e) => { e.stopImmediatePropagation(); e.preventDefault(); }; for (const t of ['click', 'pointerdown', 'pointerup']) addEventListener(t, stop, true); return 1;`);
      const from = c.seenCalls.length;
      const r = await c.ask('press', { act, twice }); await c.sleep(1500);
      const b = await H.snap(); c.setMode('up');
      const calls = c.seenCalls.slice(from);
      const bad = !r || !b ? 'the app stopped answering' : r.missing ? 'it left the screen before it could be pressed' : c.fault(r) ?? c.fault(b.errors ? b : { ...b, errors: [], bodyLen: 99 }) ?? (!r.tappable ? `something is on top of it (${r.top})` : null);
      const done = !bad && Boolean((net === 'down' && off ? off : want)(a, b, calls, r));
      if (c.broken) { if (done) { missed++; c.say(`BREAK ${act}, its press swallowed: MISSED`); } else caught++; continue; }
      const dup = twice ? calls.filter((x) => !x.startsWith('GET')) : []; const dups = dup.filter((x, i) => dup.indexOf(x) !== i);
      c.put(key, done, done ? `pressed ${act}${twice ? ' twice' : ''} on ${a.screen}${net === 'down' ? ' with no network' : ''}: ${moved(a, b) ? `went to ${b.screen}` : sheetChanged(a, b) ? `sheet became ${b.sheet.slice(0, 50)}` : grew(a, b) ? 'the saved data moved' : 'the thing it is for happened'}; calls ${calls.filter((x) => !x.startsWith('GET')).slice(0, 4).join(', ') || 'none'}${dups.length ? `; the double press repeated ${dups.join(', ')}` : ''}; no error` : `pressing ${act}: ${bad ?? `what it is for did not happen (${a.screen} -> ${b?.screen}; sheet ${a.sheet.slice(0, 50)} -> ${b?.sheet.slice(0, 50)})`}`);
    }
  }
  c.setRules([]); c.setMode('up');
  await c.ask('stub', {}, 8000); await c.sleep(3000);
  if (c.broken) { c.say(`BREAK every answer button with its press swallowed: ${caught} CAUGHT, ${missed} MISSED, ${none} not reached`); return missed === 0 && caught > 0; }
  for (const [act, why] of Object.entries(DEAD)) for (const condition of ['normal', 'tapped twice fast', 'offline']) { delete c.evidence[`button:${act}:${condition}`]; c.notProven[`button:${act}:${condition}`] = `DEAD: ${why}`; }
  return true;
}

/** The camera pieces, each looked at where it appears. Evidence is not given to a thing that is not a screen. */
export async function piecesPass(c) {
  const H = hands(c);
  for (const [cond, net] of [['first launch', 'up'], ['slow network', 'slow'], ['offline', 'down'], ['French', 'up'], ['largest text', 'up']]) {
    if (!(await H.fresh())) { c.say(`pieces: no app under ${cond}`); continue; }
    if (cond === 'French') await c.relaunch('-AppleLanguages "(fr-CA)" -AppleLocale fr_CA');
    if (cond === 'largest text') { c.sim(`ui ${c.UD} content_size accessibility-extra-extra-extra-large`); await c.relaunch(); }
    c.setMode(net);
    await H.scan(c.codes.fries[0]);
    const keys = await H.val(`return { keys: h.q('[data-pad]').length, back: h.q('.sheet [data-act="cancel-scan"], .sheet [data-act]').length, name: (h.q('.padsheet .itemname')[0]?.innerText || '').slice(0, 40), lang: document.documentElement.lang };`);
    await H.pad('499'); await H.press('pad-confirm'); await c.sleep(cond === 'slow network' ? 9000 : 3000);
    const s = await H.snap();
    c.say(`PIECES ${cond}: pad keys ${keys?.keys}, name "${keys?.name}", back control ${keys?.back}, language ${keys?.lang}; after confirm: ${s?.sheet?.slice(0, 70)}; buttons ${s?.acts?.join(',').slice(0, 120)}`);
    c.setMode('up'); if (cond === 'largest text') c.sim(`ui ${c.UD} content_size large`);
  }
  for (const [id, why] of Object.entries(NOT_A_SCREEN)) for (const k of Object.keys(c.notProven).filter((x) => x.startsWith(`screen:${id}:`))) { if (!k.endsWith('US phone') || id !== 'market') c.notProven[k] = `NOT A SCREEN: ${why}`; }
  for (const id of Object.keys(NOT_A_SCREEN)) for (const cond of ['first launch', 'after an update', 'offline', 'slow network', 'French', 'largest text', 'US phone']) { delete c.evidence[`screen:${id}:${cond}`]; c.notProven[`screen:${id}:${cond}`] = `NOT A SCREEN: ${NOT_A_SCREEN[id]}`; }
}

/** The US store: the replaced Purchases plugin answers USA, and the app must hold the US market on every screen. */
export async function usPass(c) {
  const H = hands(c);
  const market = () => H.val(`const m = await import('/js/store.js'); const x = m.market(); return { code: x.code, currency: x.currency };`);
  const go = async (scenario) => { await c.ask('stub', { name: 'Purchases', mode: 'store', scenario }, 8000); await c.sleep(2500); await c.relaunch(); await c.sleep(1500); return market(); };
  const ca = await go('free'); const us = await go('us');
  c.say(`US market: store says CAN -> the app holds ${JSON.stringify(ca)}; store says USA -> ${JSON.stringify(us)}`);
  c.say(`BREAK US check against a Canadian store: ${ca?.code === 'US' ? 'MISSED' : 'CAUGHT'}`);
  for (const id of c.SCREENS) {
    if (NOT_A_SCREEN[id]) continue;
    const key = `screen:${id}:US phone`; const s = await c.ask('open', { id });
    if (!s) { await c.relaunch(); c.unproven(key, 'the app stopped answering'); continue; }
    if (s.screen !== id) { delete c.evidence[key]; c.unproven(key, `asking for it shows "${s.screen}" instead`); continue; }
    const m = await market(); const bad = c.fault(s);
    c.put(key, !bad && m?.code === 'US' && m?.currency === 'USD', `opened ${id} with the store (replaced plugin) answering USA: the app holds market ${m?.code} in ${m?.currency}${bad ? '; ' + bad : '; no error'}`);
  }
  await c.ask('stub', {}, 8000); await c.sleep(3000); await c.relaunch();
}

export function photoAddNote(c) {
  const why = 'the app has no call that asks to add to the library: no saveToGallery, createAsset or PHPhotoLibrary in app/public/js or the app target, and @capacitor/camera asks only with saveToGallery (CameraPlugin.swift). Not a test. Before removing: iOS may need this line for "Save Image" in the share sheet that share.js opens (assumed from how iOS works, not tested here)';
  for (const k of ['allowed', 'refused', 'refused then allowed in Settings', 'names Pexi in the prompt']) { const key = `permission:NSPhotoLibraryAddUsageDescription:${k}`; delete c.evidence[key]; c.notProven[key] = why; }
  c.say('photo-add permission: no call site found, listed as such');
}
