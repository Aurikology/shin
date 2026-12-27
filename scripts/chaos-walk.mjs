#!/usr/bin/env node
/**
 * Chaos walk: a shopper who does everything wrong, in a real browser (Aurik, 2026-12-26: "prioritize taking care of
 * edge cases and unpredictable things the user does while using pexi"). A seeded random run of taps, double taps,
 * back presses, junk typed and pasted, lost signal, app switches, turns of the phone and reloads, with a fake camera, a
 * fake on-phone text reader and a fake Claude (slow, down or odd) behind the real server.
 *
 * After every step the screen is judged: no page error, no "undefined" / "NaN" / "[object" on screen, no sideways
 * scroll, never a wait with no way out. At the end the same shopper calms down and one ordinary scan must still work.
 * A failure prints the seed and the last steps, and the same seed walks the same way again.
 *
 *   PLAYWRIGHT_DIR=<folder holding node_modules/playwright> node scripts/chaos-walk.mjs [--seed 1] [--steps 120]
 *                                                             [--device "iPhone 13"] [--lang fr] [--out DIR]
 *
 * NOT a phone. scripts/crawler does the same on a fake browser, faster, without layout, history or a camera.
 */
import { mkdtempSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL, fileURLToPath } from 'node:url';
const APP = resolve(fileURLToPath(new URL('../app', import.meta.url)));
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
if (!process.env.PLAYWRIGHT_DIR) { console.error('[chaos-walk] set PLAYWRIGHT_DIR'); process.exit(2); }
const pw = await import(pathToFileURL(join(process.env.PLAYWRIGHT_DIR, 'node_modules/playwright/index.mjs')).href);
const { pathSettings } = await import(pathToFileURL(join(APP, 'test/setup/data-paths.mjs')).href);
const SEED = Number(arg('seed', '1'));
const STEPS = Number(arg('steps', '120'));
const OUT = arg('out', mkdtempSync(join(tmpdir(), 'chaos-out-')));
mkdirSync(OUT, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'chaos-walk-'));
for (const s of await pathSettings()) process.env[s.env] = join(tmp, s.name);
Object.assign(process.env, { PORT: '0', SHIN_CATALOGUE_FIRST: '1', SHIN_FREE_SCANS_PER_WEEK: '9999', SHIN_FREE_SCANS_PER_IP_DAY: '9999', SHIN_RATE_CODE_PER_10MIN: '99999', SHIN_RATE_CODE_PER_DAY: '99999', SHIN_RATE_IP_PER_10MIN: '99999', SHIN_RATE_IP_PER_DAY: '99999' });
delete process.env.ANTHROPIC_API_KEY;
delete process.env.SHIN_INVITE_CODE;

let r0 = (SEED * 2654435761) >>> 0;
const rnd = () => { r0 = (r0 + 0x6d2b79f5) >>> 0; let t = r0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (a) => a[Math.floor(rnd() * a.length)];

// Nothing leaves this computer.
const realFetch = globalThis.fetch;
globalThis.fetch = (url, init) => (/^http:\/\/(127\.0\.0\.1|localhost)/.test(String(url?.url ?? url)) ? realFetch(url, init) : Promise.resolve(new Response('{"status":0}', { status: 404 })));
const file = (p) => import(pathToFileURL(join(APP, p)).href);
const { openCatalogue, rebuildFts } = await file('../catalogue/src/schema.ts');
const { Catalogue } = await file('../catalogue/src/search.ts');
const { openPrices } = await file('../price/src/store.ts');
openPrices(process.env.SHIN_PRICES).close();
const db = openCatalogue(':memory:');
const add = db.prepare(`INSERT INTO product (code, name, name_en, name_fr, brands, quantity, size_value, size_unit, category_path, leaf_category, allergens, sold_in_canada, source)
  VALUES (?,?,?,NULL,?,?,?,?,?,?,'[]',1,'test')`);
add.run('0627990010019', 'Maple Cola Classic', 'Maple Cola Classic', 'Fizzco', '2 L', 2000, 'ml', '["en:beverages","en:colas"]', 'en:colas');
add.run('0627990010026', 'Maple Cola Zero', 'Maple Cola Zero', 'Fizzco', '2 L', 2000, 'ml', '["en:beverages","en:colas"]', 'en:colas');
add.run('0627990010033', 'Maple Cola Cherry', 'Maple Cola Cherry', 'Fizzco', '355 ml', 355, 'ml', '["en:beverages","en:colas"]', 'en:colas');
rebuildFts(db);
const off = async () => { throw new Error('off'); };
const none = { tag_price_cents: null, tag_was_cents: null, tag_unit: null, size: null, brand: null, grocery: false, confidence: 'medium' };
let calm = false;
const claude = [
  [/orange/i, { ...none, what: 'kind', name: 'cara cara oranges', tag_price_cents: 158, tag_was_cents: 299, tag_unit: 'lb', low_cents: 249, high_cents: 399, unit: 'per lb' }],
  [/air max/i, { ...none, what: 'product', name: 'Air Max 90 shoes', brand: 'Nike', low_cents: 15000, high_cents: 19000, unit: 'one pair' }],
  [/sparkling/i, { ...none, what: 'product', name: 'Lime sparkling water', grocery: true, size: '12 x 330 ml', low_cents: 599, high_cents: 899, unit: 'case of 12 cans' }],
  [/yamaha/i, { ...none, what: 'unclear', name: null, brand: 'Yamaha', low_cents: null, high_cents: null, unit: null }],
];
const { server, setCatalogueForTests, setCatalogueFirstForTests } = await file('server.ts');
if (!server.listening) await new Promise((r) => server.once('listening', r));
const catalogue = new Catalogue(db, { id: 'test:none', dim: 384, embedPassages: off, embedQuery: off });
setCatalogueForTests(catalogue);
setCatalogueFirstForTests({ searcher: catalogue, db, requireClaudeConsent: false, rangeAskProvider: { name: 'fake', async send(req) {
  await new Promise((r) => setTimeout(r, calm ? 100 : pick([50, 300, 1500, 4000])));
  const value = claude.find(([re]) => re.test(req.user))?.[1];
  if (!value || (!calm && rnd() < 0.15)) throw new Error('no answer');
  return { value, usage: { inputTokens: null, outputTokens: null, cacheReadTokens: null, cacheCreationTokens: null }, provider: 'anthropic', model: 'claude-test' };
} } });
const BASE = `http://127.0.0.1:${server.address().port}/`;

const JUNK = ['', '   ', '🍎🍎🍎', 'a', '....', '<img src=x onerror=alert(1)>', "'; DROP TABLE scan;--", 'maple cola', 'MAPLE COLA 2L!!!', '0627990010019', '$4.99', 'lait 2% 4L à 5,99 $', 'x'.repeat(600), 'line one\nline two\nline three', 'constructor', '__proto__', '١٢٣', 'ＡＢＣ', 'nike air max', 'zzzz qqqq'];
const WORDS = [[], ['NIKE', 'AIR MAX 90'], ['CARA CARA ORANGES', '$1.58 LB'], ['YAMAHA'], ['0 627990 010019'], ['0699999999992'], ['0688888888882', 'SPARKLING WATER', 'LIME'], ['12345'], ['???', '!!'], ['A'.repeat(400)], Array.from({ length: 80 }, (_, i) => `LINE ${i} OF A POSTER`), ['EXIT', 'SORTIE'], ['<b>BOLD</b> & "QUOTES"', 'SALE']];

const log = [];
const faults = [];
/** Where the shopper was, by step, and the steps nothing could be read: a clean walk that went nowhere is not a pass. */
const seen = new Map();
let blind = 0;
const fault = (what) => { if (!faults.some((f) => f.what === what)) { faults.push({ what, step: log.length, trail: log.slice(-8) }); console.log(`FAIL seed ${SEED} step ${log.length}: ${what}\n     after: ${log.slice(-8).join(' > ')}`); } };
const browser = await pw.chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
try {
  const device = pw.devices[arg('device', 'iPhone 13')];
  const ctx = await browser.newContext({ ...device, defaultBrowserType: undefined, permissions: ['camera'], locale: arg('lang', 'en') === 'fr' ? 'fr-CA' : 'en-CA', colorScheme: SEED % 2 ? 'light' : 'dark' });
  await ctx.addInitScript(() => {
    window.__words = [];
    const lines = () => window.__words.map((text, i) => ({ text, boundingBox: { left: 10, right: 300, top: 40 + i * 60, bottom: 90 + i * 60 } }));
    window.Capacitor = {
      getPlatform: () => 'ios',
      isPluginAvailable: (n) => ['TextRecognition', 'Filesystem'].includes(n),
      Plugins: {
        TextRecognition: { processImage: async () => { await new Promise((r) => setTimeout(r, 80)); const l = lines(); return { text: '', blocks: l.map((x) => ({ lines: [x], boundingBox: x.boundingBox })) }; } },
        Filesystem: { writeFile: async () => ({ uri: 'file:///x.jpg' }), deleteFile: async () => {} },
      },
    };
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(4000);
  p.on('pageerror', (e) => fault(`page error: ${e.message.slice(0, 200)}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load|haptic fault|scan ended with no name|suggestion search failed|tell a friend failed: NotAllowedError|capture lookup failed|ERR_INTERNET|net::/.test(m.text())) fault(`console: ${m.text().slice(0, 200)}`); });
  p.on('dialog', (d) => { fault(`a system dialog opened: ${d.message().slice(0, 80)}`); void d.dismiss(); });

  const settle = async () => {
    await p.waitForTimeout(1000);
    if (await p.locator('[data-act="agree-go"]').count()) await p.locator('[data-act="agree-go"]').click();
    for (let i = 0; i < 40; i += 1) {
      if (await p.evaluate(() => document.querySelector('.cam')?.dataset.camera === 'live')) return true;
      const opt = p.locator('#screen .onb-opt:visible').first();
      if (await opt.count()) await opt.click({ timeout: 800 }).catch(() => {});
      const go = p.locator('#screen .cta:visible:enabled, #screen button.solid:visible:enabled').last();
      if (await go.count()) await go.click({ timeout: 800 }).catch(() => {});
      await p.waitForTimeout(250);
    }
    return false;
  };
  await p.goto(BASE, { timeout: 30000 });
  if (!await settle()) throw new Error('setup never reached the camera');

  const look = () => p.evaluate(() => {
    const s = document.querySelector('#screen');
    const shown = (el) => { const r = el.getBoundingClientRect(); const c = getComputedStyle(el); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && c.opacity !== '0' && !el.closest('[inert]') && r.bottom > 0 && r.top < innerHeight; };
    const text = s?.innerText ?? '';
    const typed = [...document.querySelectorAll('input')].map((i) => i.value);
    const ways = s ? [...s.querySelectorAll('button,a,[role="button"],input')].filter((e) => shown(e) && !e.disabled).length : 0;
    // Words the shopper typed or the camera read are theirs to show back.
    const mine = [...typed, ...(window.__words ?? [])].join(' ');
    const odd = (text.match(/\b(undefined|NaN|\[object \w+\]|Infinity)\b|\$-|\bnull\b/g) ?? []).filter((w) => !mine.includes(w));
    return { screen: s?.dataset.screen, state: s?.querySelector('.cam')?.dataset.state ?? null, empty: text.trim() === '' && ways === 0, ways, odd, wide: document.documentElement.scrollWidth - innerWidth, tail: text.replace(/\s+/g, ' ').slice(0, 160), marks: document.querySelectorAll('img[src="x"]').length };
  });
  /** Reads the screen as it is now and says what is wrong with it. Also called half way through an act, or a sheet that is up for a moment is never looked at. */
  const judge = async () => {
    const s = await look().catch(() => null);
    if (!s) { blind += 1; return null; }
    const at2 = `${s.screen}${s.state ? `/${s.state}` : ''}`;
    seen.set(at2, (seen.get(at2) ?? 0) + 1);
    if (s.odd.length) fault(`"${s.odd[0]}" on screen ${s.screen}/${s.state}: ${s.tail}`);
    if (s.wide > 1) fault(`${s.wide}px of sideways scroll on ${s.screen}/${s.state}`);
    if (s.marks) fault(`typed HTML became an element on ${s.screen}`);
    return s;
  };
  const tap = async (n = 1) => {
    const all = p.locator('#screen button:visible:enabled, #screen a[data-act]:visible, #screen [role="radio"]:visible');
    const count = await all.count();
    if (!count) return 'nothing to tap';
    const el = all.nth(Math.floor(rnd() * count));
    const name = await el.evaluate((e) => e.dataset.act ?? e.dataset.pad ?? Object.keys(e.dataset)[0] ?? e.className).catch(() => '?');
    // Leaving the app or the test's own footing is not a fault of the screen.
    if (name === 'torch' && rnd() < 0.8) return 'left the torch';
    if (/^(legal|share-sheet|tell-friend|ref-share|disagree)$/.test(name)) return `skipped ${name}`;
    for (let i = 0; i < n; i += 1) await el.click({ timeout: 700, force: n > 1, noWaitAfter: true }).catch(() => {});
    return `${n > 1 ? `tap x${n}` : 'tap'} ${name}`;
  };
  const press = (sel) => p.locator(`#screen ${sel}:visible`).first().click({ timeout: 2500 }).catch(() => {});
  const type = async () => {
    const f = p.locator('#screen input:visible:not([type="range"]):not([type="checkbox"])').first();
    if (!await f.count()) return tap();
    const j = pick(JUNK);
    await f.fill(j.replace(/\n/g, ' '), { timeout: 700 }).catch(() => {});
    if (rnd() < 0.75) { await f.press('Enter', { timeout: 700 }).catch(() => {}); if (rnd() < 0.3) await p.keyboard.press('Enter').catch(() => {}); }
    return `type ${JSON.stringify(j.slice(0, 24))}`;
  };
  // A shopper with something in mind; left to random taps alone, four steps in five were spent on the idle camera.
  const acts = [
    [16, async () => { if (!await p.locator('.cam').count()) { await press('[data-act="camera"], #screen [data-act="open-camera"], #screen [data-act="back"]'); await p.waitForTimeout(400); } if (await p.locator('.cam[data-state="idle"]').count()) await press('[data-act="manual-search"]'); await p.waitForTimeout(250); await judge(); return `name: ${await type()}`; }],
    [14, async () => { if (!await p.locator('#screen [data-pad]:visible').count()) return tap(); for (let i = pick([1, 3, 3, 9]); i > 0; i -= 1) await press(`[data-pad="${pick(['1', '4', '9', '0', '5'])}"]`); await press(pick(['[data-act="pad-confirm"]', '[data-act="pad-confirm"]', '[data-act="pad-skip"]'])); return 'price'; }],
    [10, async () => { const to = pick(['progress', 'you', 'watchlist', 'pastscans', 'removed', 'plus', 'market', 'guide', 'report', 'correct', 'share']); if (/^(watchlist|pastscans|removed|plus|market|guide|report)$/.test(to) && !await p.locator(`#screen [data-act="${to}"]:visible`).count()) { await press('[data-act="you"]'); await p.waitForTimeout(300); } await press(`[data-act="${to}"]`); await p.waitForTimeout(300); await judge(); return `to ${to}`; }],
    [20, () => tap()],
    [10, () => tap(2)],
    [3, () => tap(5)],
    [14, async () => { const w = pick(WORDS); await p.evaluate((x) => { window.__words = x; }, w); await p.waitForTimeout(pick([0, 300])); await p.locator('.scan-code-btn').click({ timeout: 2500 }).catch(() => {}); await p.waitForTimeout(pick([0, 500, 3000])); return `scan ${JSON.stringify(w).slice(0, 40)}`; }],
    [8, type],
    [6, async () => { await p.evaluate(() => history.back()); return 'back'; }],
    [2, async () => { await p.evaluate(() => { history.back(); setTimeout(() => history.back(), 30); }); return 'back x2'; }],
    [4, async () => { await ctx.setOffline(true); return 'signal lost'; }],
    [6, async () => { await ctx.setOffline(false); return 'signal back'; }],
    [4, async () => { await p.evaluate(() => { for (const v of ['hidden', 'visible']) { Object.defineProperty(document, 'visibilityState', { value: v, configurable: true }); Object.defineProperty(document, 'hidden', { value: v === 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); } }); return 'switch app and back'; }],
    [3, async () => { const v = p.viewportSize(); await p.setViewportSize({ width: v.height, height: v.width }); await p.waitForTimeout(250); await p.setViewportSize(v); return 'turn the phone and back'; }],
    [4, async () => { const v = p.viewportSize(); const x = rnd() * v.width; const y = v.height * (0.3 + rnd() * 0.6); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x, y + pick([-300, 300, 60]), { steps: 4 }); await p.mouse.up(); return 'drag'; }],
    [1, async () => { await ctx.setOffline(false); await p.reload({ timeout: 30000 }); await settle(); return 'reload'; }],
  ];
  const total = acts.reduce((a, [w]) => a + w, 0);
  let stuck = 0;
  for (let i = 0; i < STEPS; i += 1) {
    let at = rnd() * total;
    const act = acts.find(([w]) => (at -= w) < 0)[1];
    log.push(await act().catch((e) => `(${e.message.split('\n')[0].slice(0, 60)})`));
    await p.waitForTimeout(pick([0, 60, 250, 900]));
    // Back past the first screen leaves the app, as on any phone: the shopper opens it again.
    if (!p.url().startsWith(BASE)) { await ctx.setOffline(false); await p.goto(BASE, { timeout: 30000 }); await settle(); log.push('left the app, opened again'); }
    const s = await judge();
    if (!s) continue;
    stuck = s.empty || (s.ways === 0 && s.state !== 'framing') ? stuck + 1 : 0;
    if (stuck > 5) { fault(`no way out of ${s.screen}/${s.state}: ${s.tail}`); await p.screenshot({ path: join(OUT, `stuck-${SEED}.png`) }); stuck = 0; }
    if (faults.length && !faults.at(-1).shot) { faults.at(-1).shot = 1; await p.screenshot({ path: join(OUT, `seed${SEED}-step${log.length}.png`) }).catch(() => {}); }
  }

  if (STEPS >= 60 && seen.size < 6) fault(`the walk saw only ${seen.size} places, so it proves little`);
  // Calm again: the signal is there and one ordinary scan works, without a reload.
  calm = true;
  log.push('calm');
  await ctx.setOffline(false);
  await p.evaluate(() => { window.__words = []; });
  const idle = () => p.evaluate(() => document.querySelector('.cam')?.dataset.state === 'idle' && document.querySelector('.cam')?.dataset.camera === 'live');
  const toCamera = async () => {
    for (let i = 0; i < 30 && !await idle(); i += 1) {
      const out = p.locator('#screen [data-act="cancel-scan"]:visible, #screen [data-act="camera"]:visible, #screen [data-act="open-camera"]:visible, #screen [data-act="notnow"]:visible, #screen [data-act="notthis-back"]:visible, #screen [data-act="back"]:visible, #screen [data-act="close"]:visible').first();
      if (await out.count()) await out.click({ timeout: 800 }).catch(() => {});
      else await p.evaluate(() => history.back());
      await p.waitForTimeout(400);
    }
  };
  await toCamera();
  // A press just made is still looking, at rest to the eye: its sheet can come up seconds later, over the button. The shopper closes that too.
  await p.waitForTimeout(4500);
  await toCamera();
  if (!await idle()) fault(`no way back to the camera: ${JSON.stringify(await look())}`);
  else {
    await p.evaluate(() => { window.__words = ['NIKE', 'AIR MAX 90']; });
    await p.locator('.scan-code-btn').click().catch((e) => fault(`the scan button cannot be pressed: ${e.message.split('\n')[0]}`));
    const ok = await p.waitForFunction(() => /Air Max 90/.test(document.querySelector('[data-dist-name]')?.innerText ?? ''), null, { timeout: 40000 }).then(() => true, () => false);
    if (!ok) fault(`an ordinary scan no longer works: ${JSON.stringify(await look())}`);
  }
  if (faults.length) await p.screenshot({ path: join(OUT, `seed${SEED}-end.png`) }).catch(() => {});
} catch (e) { fault(`the walk stopped: ${e.message.slice(0, 300)}`); } finally { await browser.close(); server.close(); }
console.log(`seed ${SEED}: ${log.length} steps, ${faults.length} problems; saw ${[...seen].map(([k, n]) => `${k} ${n}`).join(', ')}${blind ? `; ${blind} steps unread` : ''}`);
process.exit(faults.length ? 1 : 0);
