/*
 * The phone lane's hands inside the installed app (system test, 2026-12-03). NOT part of the product: run-phone.mjs
 * copies this file into a throwaway copy of the built simulator app and loads it ahead of main.js. It takes one small
 * order at a time from the test's own double on this Mac (the address the build already talks to), does it in the real
 * web view, and answers with what it saw. It judges nothing; run-phone.mjs decides what is a pass.
 */
(() => {
  const BASE = (window.SHIN_API_BASE || 'http://127.0.0.1:8899').replace(/\/$/, '');
  const realFetch = window.fetch.bind(window);
  const errors = [];
  const count = { mut: 0, fetch: 0, fetchFail: 0, plugin: 0, nav: 0 };
  let screen = null;
  const note = (kind, m) => { if (errors.length < 20) errors.push(`${kind}: ${String(m).slice(0, 200)}`); };

  addEventListener('error', (e) => note('error', e?.message ?? e?.error?.message ?? 'unknown'));
  addEventListener('unhandledrejection', (e) => note('unhandled', e?.reason?.message ?? e?.reason));
  // The screen that is painted, not the one asked for: a screen that sends itself elsewhere (share with nothing saved) ends with its own
  // event last, and seven share boxes were "proven" on the camera that way (2026-12-03).
  addEventListener('shin:navigated', (e) => { screen = document.getElementById('screen')?.dataset.screen ?? e.detail?.id ?? null; count.nav++; });
  window.fetch = (...a) => {
    count.fetch++;
    return realFetch(...a).catch((err) => { count.fetchFail++; throw err; });
  };

  // A plugin made absent or made to throw, kept across reloads. Every other plugin is only counted.
  let stub = null;
  try { stub = JSON.parse(localStorage.getItem('systest.stub') || 'null'); } catch { stub = null; }
  // The fake store (second pass): RevenueCat's answers for one Plus state, never the real store.
  const storeCalls = [];
  const storeAnswer = (method, scenario) => {
    const down = () => Promise.reject(Object.assign(new Error('systest: the store cannot be reached'), { code: '10' }));
    const info = { customerInfo: { entitlements: { active: scenario === 'subscribed' ? { plus: { identifier: 'plus', isActive: true } } : {} } } };
    const pk = (slot, id, price, period) => ({ identifier: slot, product: { identifier: id, priceString: price, title: 'Pexi Plus (systest)', subscriptionPeriod: period } });
    const off = { identifier: 'default', availablePackages: [pk('$rc_monthly', 'pexi_plus_monthly', '$3.99', 'P1M'), pk('$rc_annual', 'pexi_plus_yearly', '$29.99', 'P1Y')] };
    off.monthly = off.availablePackages[0]; off.annual = off.availablePackages[1];
    if (method === 'configure') return Promise.resolve();
    if (method === 'isConfigured') return Promise.resolve({ isConfigured: true });
    if (method === 'getStorefront') return Promise.resolve({ countryCode: scenario === 'us' ? 'USA' : 'CAN' });
    if (scenario === 'unreachable') return down();
    if (method === 'getCustomerInfo' || method === 'restorePurchases') return Promise.resolve(info);
    if (method === 'getOfferings') return Promise.resolve({ all: { default: off }, current: off });
    if (method === 'purchasePackage') return Promise.reject(Object.assign(new Error('systest: no purchase is ever made'), { userCancelled: true, code: '1' }));
    return Promise.resolve({});
  };
  const fake = (name, mode) => new Proxy({}, {
    get: (_, method) => {
      if (method === 'then') return undefined;
      return () => {
        count.plugin++;
        if (mode === 'store') { storeCalls.push(String(method)); return storeAnswer(String(method), stub.scenario); }
        if (mode === 'throws') throw new Error(`systest: ${name}.${String(method)} threw`);
        return Promise.reject(Object.assign(new Error(`"${name}" plugin is not implemented on ios`), { code: 'UNIMPLEMENTED' }));
      };
    },
  });
  const counted = (real) => new Proxy(real, {
    get: (t, method) => {
      const v = t[method];
      return typeof v === 'function' && method !== 'then' ? (...a) => { count.plugin++; return v.apply(t, a); } : v;
    },
  });
  const cap = window.Capacitor;
  const realRegister = cap && typeof cap.registerPlugin === 'function' ? cap.registerPlugin.bind(cap) : null;
  if (realRegister) {
    cap.registerPlugin = (name, ...rest) => (stub && stub.name === name ? fake(name, stub.mode) : counted(realRegister(name, ...rest)));
    if (stub) { try { cap.Plugins[stub.name] = fake(stub.name, stub.mode); } catch { /* read only: registerPlugin covers it */ } }
  }

  // The fake camera feed (third pass): with localStorage systest.feed set, the camera is a canvas with the barcode in
  // systest.code drawn on it, so the app's own reader decodes it and its own path runs. Nothing after the picture is replaced.
  const ean13 = (d) => {
    const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
    const P = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
    const inv = (b) => [...b].map((c) => (c === '1' ? '0' : '1')).join('');
    const rev = (b) => [...b].reverse().join('');
    const n = [...d].map(Number); let out = '101';
    for (let i = 1; i <= 6; i++) out += P[n[0]][i - 1] === 'L' ? L[n[i]] : rev(inv(L[n[i]]));
    out += '01010';
    for (let i = 7; i <= 12; i++) out += inv(L[n[i]]);
    return out + '101';
  };
  const feed = () => {
    const c = Object.assign(document.createElement('canvas'), { width: 1280, height: 720 }); const x = c.getContext('2d');
    const draw = () => {
      x.fillStyle = '#e8e6e0'; x.fillRect(0, 0, 1280, 720);
      const code = localStorage.getItem('systest.code');
      if (code) { const bits = ean13(code), w = 7, x0 = Math.round((1280 - bits.length * w) / 2); x.fillStyle = '#fff'; x.fillRect(x0 - 80, 180, bits.length * w + 160, 360); x.fillStyle = '#000'; [...bits].forEach((b, i) => { if (b === '1') x.fillRect(x0 + i * w, 220, w, 280); }); }
    };
    draw(); setInterval(draw, 66);
    return c.captureStream(15);
  };
  if (navigator.mediaDevices?.getUserMedia) {
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    // systest.gumDeny (pexi-phonetest-9): the page's camera request fails with that error name, the way a refused camera
    // reaches the app. It proves how the app handles a refusal, not what iOS does.
    navigator.mediaDevices.getUserMedia = async (k) => {
      const deny = localStorage.getItem('systest.gumDeny');
      if (deny) throw new DOMException('systest: the camera was refused', deny);
      return localStorage.getItem('systest.feed') ? feed() : real(k);
    };
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    return typeof el.checkVisibility === 'function' ? el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) : true;
  };
  const busy = () => [...document.querySelectorAll('[aria-busy="true"]')].some(visible);
  const settle = async (first) => {
    await sleep(first);
    const start = Date.now();
    while (busy() && Date.now() - start < 15000) await sleep(250);
    return busy();
  };
  const state = () => ({
    screen,
    search: location.search,
    textLen: (document.getElementById('screen')?.innerText ?? '').trim().length,
    bodyLen: (document.body?.innerText ?? '').trim().length,
    errScreen: Boolean(document.querySelector('[data-act="screen-error-home"]')),
    busy: busy(),
    hidden: document.visibilityState !== 'visible',
    lang: document.documentElement.lang,
    fontPx: parseFloat(getComputedStyle(document.documentElement).fontSize),
    acts: [...new Set([...document.querySelectorAll('[data-act]')].filter(visible).map((e) => e.dataset.act))],
    disabled: [...new Set([...document.querySelectorAll('[data-act]')].filter((e) => visible(e) && (e.disabled || e.getAttribute('aria-disabled') === 'true')).map((e) => e.dataset.act))],
    errors: errors.splice(0),
    stub,
    plusSetting: localStorage.getItem('shin.plus'),
    pwState: document.querySelector('[data-pw-state]')?.dataset.pwState ?? null,
    pwMsg: (document.querySelector('[data-pw-msg]')?.innerText ?? '').trim().slice(0, 120),
    storeCalls: storeCalls.slice(-12),
  });

  const ops = {
    /** A short body the runner sends, run inside the installed app's page. */
    async js({ code }) {
      const fn = new Function('h', `return (async () => { ${code} })();`);
      return { value: await fn({ sleep, visible, settle, q: (sel) => [...document.querySelectorAll(sel)].filter(visible), shown: (sel) => [...document.querySelectorAll(sel)].some(visible) }), ...state() };
    },
    state: async () => state(),
    async open({ id }) {
      for (let i = 0; i < 2; i++) {
        history.pushState({}, '', `?s=${encodeURIComponent(id)}`);
        dispatchEvent(new PopStateEvent('popstate', { state: {} }));
        await sleep(400);
        if (screen === id) break;
      }
      const stuck = await settle(900);
      return { ...state(), busyStuck: stuck };
    },
    async press({ act, twice }) {
      const el = [...document.querySelectorAll(`[data-act="${act}"]`)].find(visible);
      if (!el) return { missing: true, ...state() };
      el.scrollIntoView({ block: 'center' });
      await sleep(150);
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      const tappable = Boolean(hit && (hit === el || el.contains(hit) || hit.contains(el) && hit.closest('[data-act]') === el));
      const ownNow = () => `class "${String(el.className).slice(0, 60)}", busy ${el.getAttribute('aria-busy')}`;
      const before = { ...count, search: location.search, html: document.body.innerHTML.length };
      const ownBefore = ownNow();
      const ariaBefore = el.getAttribute('aria-pressed');
      const sheets = [...document.querySelectorAll('section.sheet')].filter(visible).map((e) => String(e.className).slice(0, 40));
      el.click();
      if (twice) el.click();
      await sleep(300);
      const own = document.contains(el) ? ownNow() : 'gone';
      const stuck = await settle(1200);
      const changed = count.mut > before.mut || count.fetch > before.fetch || count.plugin > before.plugin || count.nav > before.nav
        || location.search !== before.search || document.body.innerHTML.length !== before.html || !document.contains(el);
      return { tappable, changed, own, ownBefore, ariaBefore, ariaAfter: document.contains(el) ? el.getAttribute('aria-pressed') : 'gone', sheets, busyStuck: stuck, fetches: count.fetch - before.fetch, pluginCalls: count.plugin - before.plugin, top: hit ? `${hit.tagName}.${String(hit.className).slice(0, 40)}` : 'nothing', ...state() };
    },
    async fill({ text }) {
      const el = [...document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=hidden]), textarea')].find((e) => visible(e) && !e.value && !e.disabled);
      if (!el) return { filled: false, ...state() };
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, text);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
      if (el.form) el.form.requestSubmit?.();
      await settle(2500);
      return { filled: true, ...state() };
    },
    async tapText({ text }) {
      const el = [...document.querySelectorAll('button, [role=button], [role=option], li, label')].find((e) => visible(e) && e.innerText.trim() === text);
      if (!el) return { tapped: false, ...state() };
      el.click();
      await settle(800);
      return { tapped: true, ...state() };
    },
    async plugin({ name, method, arg }) {
      const out = { available: Boolean(cap?.isPluginAvailable?.(name)), headers: (cap?.PluginHeaders ?? []).map((h) => h.name) };
      if (method && realRegister) {
        // A call that resolves with nothing (Haptics) is an answer: JSON.stringify(undefined) is undefined, which the first pass tripped on.
        try { out.result = String(JSON.stringify(await Promise.race([realRegister(name)[method](arg ?? {}), sleep(8000).then(() => 'NO ANSWER IN 8 S')])) ?? 'nothing (the call resolved)').slice(0, 160); }
        catch (e) { out.threw = `${e?.code ?? ''} ${e?.message ?? e}`.slice(0, 160); }
      }
      return out;
    },
    /** The text size as the page has it: the style the app set, and how tall one line of text really is. */
    async measure() {
      const d = document.createElement('div');
      d.textContent = 'Ag'; d.style.cssText = 'position:absolute;left:0;top:0;visibility:hidden;font-size:16px;line-height:normal;white-space:nowrap';
      document.body.appendChild(d);
      const probeH = Math.round(d.getBoundingClientRect().height * 10) / 10; d.remove();
      const real = [...(document.getElementById('screen') ?? document.body).querySelectorAll('h1,h2,h3,p,button,span,a,label')]
        .find((e) => visible(e) && e.children.length === 0 && e.innerText.trim().length > 1 && e.innerText.trim().length < 30 && e.getClientRects().length === 1);
      const range = real ? document.createRange() : null; if (range) range.selectNodeContents(real);
      return { tsa: document.body.style.webkitTextSizeAdjust || '', probeH, realH: range ? Math.round(range.getBoundingClientRect().height * 10) / 10 : null, realText: real ? real.innerText.trim().slice(0, 30) : null,
        sheets: [...document.querySelectorAll('section.sheet')].filter(visible).map((e) => String(e.className).slice(0, 40)), screen };
    },
    /** What the installed app's native side says about each permission; with pos, a real position is asked for. */
    async perm({ pos, gum }) {
      if (!realRegister) return { noBridge: true };
      const out = {};
      const call = async (name, method, arg) => { try { return await Promise.race([realRegister(name)[method](arg ?? {}), sleep(7000).then(() => 'NO ANSWER IN 7 S')]); } catch (e) { return { threw: `${e?.code ?? ''} ${e?.message ?? e}`.slice(0, 120) }; } };
      out.cam = await call('Camera', 'checkPermissions');
      out.geo = await call('Geolocation', 'checkPermissions');
      if (pos) { const p = await call('Geolocation', 'getCurrentPosition', { enableHighAccuracy: false, timeout: 5000 }); out.pos = p?.coords ? { lat: Math.round(p.coords.latitude * 100) / 100, lon: Math.round(p.coords.longitude * 100) / 100 } : p; }
      if (gum) { try { const s = await Promise.race([navigator.mediaDevices.getUserMedia({ video: true, audio: false }), sleep(6000).then(() => 'NO ANSWER IN 6 S')]); out.gum = typeof s === 'string' ? s : 'stream'; if (s?.getTracks) s.getTracks().forEach((t) => t.stop()); } catch (e) { out.gum = e?.name ?? String(e); } }
      return { ...out, ...state() };
    },
    async stub({ name, mode, scenario }) {
      if (name) localStorage.setItem('systest.stub', JSON.stringify({ name, mode, scenario })); else localStorage.removeItem('systest.stub');
      setTimeout(() => location.replace(location.pathname), 50);
      return { reloading: true };
    },
  };

  async function loop() {
    new MutationObserver((m) => { count.mut += m.length; }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
    for (;;) {
      try {
        const order = await (await realFetch(`${BASE}/__systest/poll`, { cache: 'no-store' })).json();
        if (!order || !order.op) continue;
        let answer;
        try { answer = await (ops[order.op] ?? (async () => ({ unknownOp: order.op })))(order); }
        catch (e) { answer = { driverError: String(e?.message ?? e), ...state() }; }
        await realFetch(`${BASE}/__systest/done`, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ id: order.id, answer }) });
      } catch {
        await sleep(1000);
      }
    }
  }
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', loop); else loop();
})();
