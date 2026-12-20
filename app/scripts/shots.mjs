/**
 * Pictures of the app's screens, for checking the look: a server on temporary data, a headless browser with a drawn
 * camera, and one picture per step.
 *
 *   node app/scripts/shots.mjs <out-folder> <steps.mjs> [--lang en,fr] [--scheme light,dark] [--size 390x844]
 *
 * The steps file exports `default async ({ page, shot, tap, scan }) => {}`; `shot('name')` writes
 * `<out>/<name>-<lang>-<scheme>-<width>.png`, and `scan(code)` taps a barcode held in front of the camera.
 * The server's answers are the crawler's sample ones (scripts/crawler/lib/routes.mjs); `routes` in the steps file
 * replaces any of them. The shopper has finished the first run unless it exports `first = true`; `seed` adds to what
 * the phone remembers. Prints any page error and fails on one.
 * Playwright is read from ~/pexi-playwright, or PLAYWRIGHT_DIR.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const opt = (name, dflt) => { const i = argv.indexOf(`--${name}`); return i < 0 ? dflt : argv.splice(i, 2)[1]; };
const langs = opt('lang', 'en').split(',');
const schemes = opt('scheme', 'light').split(',');
const sizes = opt('size', '390x844').split(',');
const [outArg, stepsArg] = argv;
if (!outArg || !stepsArg) throw new Error('usage: shots.mjs <out-folder> <steps.mjs>');
const OUT = resolve(outArg);
mkdirSync(OUT, { recursive: true });
const steps = await import(pathToFileURL(resolve(stepsArg)).href);
const pw = process.env.PLAYWRIGHT_DIR || join(homedir(), 'pexi-playwright');
const { chromium } = await import(pathToFileURL(join(pw, 'node_modules/playwright/index.mjs')).href);
const { normalRoutes } = await import(pathToFileURL(join(APP, '../scripts/crawler/lib/routes.mjs')).href);
const { pathSettings } = await import(pathToFileURL(join(APP, 'test/setup/data-paths.mjs')).href);

const port = await new Promise((ok) => { const s = createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)); }); });
const tmp = mkdtempSync(join(tmpdir(), 'pexi-shots-'));
const env = { ...process.env, PORT: String(port) };
for (const s of await pathSettings()) env[s.env] = join(tmp, s.name);
const base = `http://localhost:${port}/`;
const server = spawn(process.execPath, ['server.ts'], { cwd: APP, env, stdio: 'ignore' });
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const errors = [];

/* Stands in for the camera reader: the page gets `__eye.see(code)` and `__eye.tap(code)`. */
const EYE = `
let h = null; let held = null;
export async function attachEye(video, surfaces, handlers) {
  h = handlers; video.closest('.cam').dataset.camera = 'drawn';
  return { live: true, setTorch: async (on) => on, setTorchSetting() {}, select() {}, capture: async () => {}, setBarcodeMode() {}, stop() {},
    scanBarcode: () => { if (!held) return false; const c = held; held = null; queueMicrotask(() => h.onBarcode({ value: c, format: 'ean_13', frames: 6, box: { x: 0, y: 0, w: 1, h: 1 } })); return true; } };
}
export async function startCaptureQueue() { return () => {}; }
globalThis.__eye = {
  see(code) { held = code; h.onBarcodes?.([{ value: code }]); h.onBarcodeReady?.({ value: code, format: 'ean_13', frames: 6 }); },
  tap(code) { h.onCodeTap?.({ value: code, format: 'ean_13', frames: 6, box: { x: 0, y: 0, w: 1, h: 1 } }); },
  coach(key) { h.onCoach?.(key); },
};`;
const AISLE = join(APP, '../docs/design/receipt-redesign/kit/Prototype/aisle.webp');
const SEED = {
  'shin.v1': {
    seenIntro: true, consentSeen: true, permissionsSeen: true, onboarding: { doneAt: '2026-10-01T00:00:00.000Z', answers: {} },
    market: { country: 'Canada', currency: 'CAD', code: 'CA', region: 'Ontario' },
    agreement: { at: '2026-11-25T00:00:00.000Z', version: 99, claude: true, usage: true, improve: true, aiText: 'yes' },
  },
  'pexi.guide.seen': '1',
};
const routes = { ...normalRoutes(), ...(steps.routes ?? {}) };
async function answer(route) {
  const req = route.request();
  const url = new URL(req.url());
  const key = routes[url.pathname] !== undefined ? url.pathname : /^\/api\/scan\/\d+\//.test(url.pathname) ? '/api/scan/*' : null;
  if (key === null) { await route.fulfill({ status: 404, json: {} }); return; }
  let body = null;
  try { body = req.postDataJSON(); } catch { /* not JSON */ }
  const h = routes[key];
  const out = typeof h === 'function' ? await h({ path: url.pathname, query: Object.fromEntries(url.searchParams), body, method: req.method() }) : h;
  if (out === 'offline') await route.abort();
  else if (out?.__status) await route.fulfill({ status: out.__status, json: out.body ?? {} });
  else await route.fulfill({ json: out });
}
try {
  let up = false;
  for (let i = 0; i < 80 && !up; i += 1) {
    try { up = (await fetch(`${base}api/health`)).ok; } catch { /* not yet */ }
    if (!up) await new Promise((r) => setTimeout(r, 250));
  }
  if (!up) throw new Error('the server never came up');
  for (const lang of langs) for (const scheme of schemes) for (const size of sizes) {
    const [width, height] = size.split('x').map(Number);
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, permissions: ['camera'], locale: lang === 'fr' ? 'fr-CA' : 'en-CA', colorScheme: scheme, serviceWorkers: 'block' });
    const seed = { ...(steps.first ? {} : { ...SEED, 'shin.v1': { ...SEED['shin.v1'], ...(steps.seed?.['shin.v1'] ?? {}) } }), 'shin.locale': lang };
    for (const [k, v] of Object.entries(steps.seed ?? {})) if (k !== 'shin.v1') seed[k] = v;
    await ctx.addInitScript((all) => {
      if (sessionStorage.getItem('shots')) return;
      sessionStorage.setItem('shots', '1');
      for (const [k, v] of Object.entries(all)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    }, seed);
    await ctx.route(/\/api\//, answer);
    await ctx.route(/\/js\/eye-attach\.js/, (route) => route.fulfill({ contentType: 'text/javascript', body: EYE }));
    await ctx.route(/\/__aisle\.webp/, (route) => route.fulfill({ path: AISLE }));
    const page = await ctx.newPage();
    const tag = `${lang}-${scheme}-${width}`;
    page.on('pageerror', (e) => errors.push(`${tag}: ${e.message}`));
    await page.goto(base);
    const shot = async (name) => { await page.waitForTimeout(450); await page.screenshot({ path: join(OUT, `${name}-${tag}.png`) }); };
    await page.addStyleTag({ content: '.feed{background:url(/__aisle.webp) center/cover}.feed-video,.feed-fallback{display:none !important}' });
    const scan = async (code = '0068100084245') => { await page.evaluate((c) => globalThis.__eye.tap(c), code); await page.waitForTimeout(1100); };
    const tap = async (sel) => { await page.locator(sel).first().click({ timeout: 6000 }); await page.waitForTimeout(250); };
    try {
      await steps.default({ page, shot, tap, scan, base, lang, scheme, width });
    } catch (err) {
      await shot('FAILED').catch(() => {});
      errors.push(`${tag}: ${String(err.message).split('\n')[0]}`);
    }
    await ctx.close();
  }
} finally {
  await browser.close();
  const gone = new Promise((r) => server.once('exit', r));
  server.kill();
  await gone;
  rmSync(tmp, { recursive: true, force: true });
}
console.log(errors.length ? `PROBLEMS:\n${errors.join('\n')}` : `pictures in ${OUT}, no page errors`);
if (errors.length) process.exitCode = 1;
