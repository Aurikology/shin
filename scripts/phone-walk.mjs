#!/usr/bin/env node
/**
 * Phone walk: Pexi as a fresh install on five emulated phones (touch, phone user agent, device
 * pixel ratio) in both colour schemes, every tab visited and photographed top and bottom, a typed
 * search that finds something and one that finds nothing. Reads the rendered page, not the
 * stylesheet. Fails on: a page error or console error, a screen wider than the phone (sideways
 * scroll), a visible control cut off past the screen edge, a control that has been made untappable
 * (under 24 px), setup that never reaches the camera, or a search that ends on no sheet.
 * Reported, not failed: controls between 24 and 44 px (Apple's comfortable size). Sizes are tap areas:
 * an invisible ::before/::after hit area counts (2026-12-22).
 *
 * Written 2026-12-07 at Aurik's ask ("test the app on my device on the smartphone option", he
 * picked phone emulation): the a11y and WebKit sweeps run at one size only (iPhone 13), so a
 * layout that breaks at 375 or 360 px wide was never looked at. D-294 (a Saved name split mid-word
 * at 360 px) was found only when the Play screenshots happened to be taken at that size.
 *
 *   PLAYWRIGHT_DIR=<folder holding node_modules/playwright> node scripts/phone-walk.mjs [--out <dir>] [--only <phone name part>] [--lang fr]
 *
 * --lang fr (added 2026-12-08): each phone reports fr-CA as its language, so the app opens in French
 * the way a Quebec phone gets it (flags.js `languages` is on), and the walk taps the French labels.
 * French runs longer than English; D-335 and D-336 were French-only faults no English pass could see.
 *
 * Needs `npx playwright install webkit chromium` there once. iPhones run in WebKit (Safari's engine,
 * no camera on Windows), Androids in Chromium with a fake camera. Starts its own server on a free
 * port, every data path in a fresh temp folder (the real catalogue read-only if present), and kills
 * it at the end. Screenshots go to --out (default the system temp folder); open them and look.
 *
 * WHAT IT CANNOT SEE: a real phone's notch and safe areas (emulation draws none), the iOS keyboard
 * pushing the page up, real camera frames, memory limits, haptics, VoiceOver. It is not a phone.
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, existsSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { createServer } from 'node:net';
import { parseArgs } from 'node:util';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const APP = join(ROOT, 'app');
const { values: args } = parseArgs({ options: { out: { type: 'string' }, only: { type: 'string' }, lang: { type: 'string', default: 'en' } } });
const OUT = resolve(args.out ?? join(tmpdir(), `phone-walk-${new Date().toISOString().replace(/[:.]/g, '-')}`));
mkdirSync(OUT, { recursive: true });

// The labels the walk taps, per language (ui-strings.js and onboarding-strings.js are the source).
const LABELS = {
  en: { locale: 'en-CA', go: /Continue|Get started|Start|Allow|OK|Next/, type: /Find a product|Type name|Manual Search/, skip: /^\s*Skip\s*$/,
    settings: 'Settings', progress: 'Progress', saved: 'Saved items', past: 'All past scans' },
  fr: { locale: 'fr-CA', go: /Continuer|C’est parti|Commencer|Autoriser|OK|Suivant/, type: /Trouver un produit|Écrire le nom|Recherche manuelle/, skip: /^\s*Passer\s*$/,
    settings: 'Réglages', progress: 'Progrès', saved: 'Articles gardés', past: 'Tous les scans' },
};
const L10N = LABELS[args.lang];
if (!L10N) { console.error(`[phone-walk] --lang must be one of ${Object.keys(LABELS).join(', ')}`); process.exit(2); }

const pwDir = process.env.PLAYWRIGHT_DIR;
if (!pwDir || !existsSync(join(pwDir, 'node_modules', 'playwright'))) {
  console.error('[phone-walk] set PLAYWRIGHT_DIR to a folder holding node_modules/playwright');
  process.exit(2);
}
const { webkit, chromium, devices } = await import(pathToFileURL(join(pwDir, 'node_modules', 'playwright', 'index.mjs')).href);

// Widths 320 (the floor: first iPhone SE), 360 (most Androids), 390 (the common iPhone),
// 412 (Pixel) and 430 (the Pro Max). iPhones in WebKit, Androids in Chromium.
const PHONES = [
  { name: 'iPhone SE', engine: webkit, d: devices['iPhone SE'] },
  { name: 'iPhone 13', engine: webkit, d: devices['iPhone 13'] },
  { name: 'iPhone 15 Pro Max', engine: webkit, d: devices['iPhone 15 Pro Max'] },
  { name: 'Galaxy S8', engine: chromium, d: devices['Galaxy S8'] },
  { name: 'Pixel 7', engine: chromium, d: devices['Pixel 7'] },
].filter((x) => !args.only || x.name.toLowerCase().includes(args.only.toLowerCase()));

const port = await new Promise((ok) => { const s = createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)); }); });
const { pathSettings } = await import(pathToFileURL(join(APP, 'test', 'setup', 'data-paths.mjs')).href);
const tmp = mkdtempSync(join(tmpdir(), 'phone-walk-'));
const env = { ...process.env, PORT: String(port) };
for (const s of await pathSettings()) env[s.env] = join(tmp, s.name);
const catalogue = join(ROOT, 'catalogue', 'data', 'catalogue.db');
if (existsSync(catalogue)) env.SHIN_CATALOGUE = catalogue;
const server = spawn(process.execPath, ['server.ts'], { cwd: APP, env, stdio: 'ignore' });
const BASE = `http://localhost:${port}/`;
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { up = (await fetch(`${BASE}api/health`)).ok; } catch {}
  if (!up) await new Promise((r) => setTimeout(r, 250));
}

const problems = [];
const notes = [];
const shots = [];

/** What is wrong with the layout on this screen, read from the rendered boxes. */
const layout = (p) => p.evaluate(() => {
  const vw = document.documentElement.clientWidth;
  const vh = document.documentElement.clientHeight;
  const out = { sideways: document.documentElement.scrollWidth - vw, cut: [], tiny: [], small: [], bar: null, cover: null };
  // A line over the live feed (.scan-note: the first-visit tip, a price saved) must not lie across the
  // scan frame a shopper is aiming with. At 568 px tall the first tip covered the frame's top corners
  // (2026-12-08, the 320 x 568 walk; a 360 x 640 Android loses about that much to its two bars).
  const note = document.querySelector('.cam .scan-note');
  const ret = document.querySelector('.cam[data-state="idle"] .reticle');
  if (note && ret && note.offsetParent && ret.offsetParent) {
    const n = note.getBoundingClientRect(); const r = ret.getBoundingClientRect();
    if (n.bottom > r.top + 1 && n.top < r.bottom && n.right > r.left && n.left < r.right) out.cover = `the note over the feed covers the scan frame by ${Math.round(n.bottom - r.top)} px`;
  }
  // Nor may the frame run into Pexi's line above the buttons (the first fix for the above moved the
  // frame down onto it).
  const bub = document.querySelector('.cam .cam-shin .bubble');
  if (bub && ret && bub.offsetParent && ret.offsetParent) {
    const u = bub.getBoundingClientRect(); const r = ret.getBoundingClientRect();
    if (r.bottom > u.top + 1 && r.top < u.bottom && r.right > u.left && r.left < u.right) out.cover = `${out.cover ? `${out.cover}; ` : ''}the scan frame runs into Pexi's line by ${Math.round(r.bottom - u.top)} px`;
  }
  // The tab bar belongs inside the scrolling page, pinned to the bottom (shell.css .page-bar). A stray
  // </div> once pushed it out of the page and it was drawn over the headings at the top (2026-12-07).
  const bar = [...document.querySelectorAll('.page-bar')].find((b) => b.offsetParent);
  if (bar) {
    const r = bar.getBoundingClientRect();
    if (!bar.closest('.page')) out.bar = `tab bar is outside the page (parent ${bar.parentElement?.tagName.toLowerCase()}#${bar.parentElement?.id})`;
    else if (Math.abs(r.bottom - vh) > 2) out.bar = `tab bar ends at ${Math.round(r.bottom)}, screen ends at ${vh}`;
  }
  for (const e of document.querySelectorAll('button, [role=button], a[href], input, [role=switch], [role=tab]')) {
    if (!e.offsetParent || e.closest('[hidden], [aria-hidden=true]')) continue;
    const r = e.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    // A link inside a sentence is exempt from tap size (WCAG 2.5.8 "inline").
    const inline = e.tagName === 'A' && getComputedStyle(e).display === 'inline';
    const label = (e.getAttribute('aria-label') || e.innerText || e.getAttribute('placeholder') || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 40);
    // A control inside a sideways scroller (a chip row) may sit past the edge on purpose.
    let scroller = false;
    for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) {
      const ox = getComputedStyle(a).overflowX;
      if ((ox === 'auto' || ox === 'scroll') && a.scrollWidth > a.clientWidth) { scroller = true; break; }
    }
    if (!scroller && (r.right > vw + 1 || r.left < -1)) out.cut.push(`${label} (${Math.round(r.left)}..${Math.round(r.right)} of ${vw})`);
    if (inline) continue;
    // The tap area, not the drawn box: a switch drawn 48 x 29 or an arrow drawn 30 x 30 answers a thumb
    // through an invisible ::before/::after that reaches past it (ux-sweep.css, D-140, D-153). Without
    // this every walk listed the same 40 false notes and a real small control would hide among them.
    // Counted only when the pseudo is placed against the control itself (the control is positioned) and
    // nothing clips it (overflow visible), so the reach is real.
    let w = r.width; let h = r.height;
    const cs = getComputedStyle(e);
    if (cs.position !== 'static' && cs.overflow === 'visible') {
      for (const which of ['::before', '::after']) {
        const ps = getComputedStyle(e, which);
        if (ps.content === 'none' || ps.content === 'normal' || ps.position !== 'absolute' || ps.pointerEvents === 'none') continue;
        const reach = (v) => Math.max(0, -(parseFloat(v) || 0));
        w = Math.max(w, r.width + reach(ps.left) + reach(ps.right));
        h = Math.max(h, r.height + reach(ps.top) + reach(ps.bottom));
      }
    }
    const m = Math.min(w, h);
    if (m < 24) out.tiny.push(`${label} ${Math.round(w)}x${Math.round(h)}`);
    else if (m < 44) out.small.push(`${label} ${Math.round(w)}x${Math.round(h)}`);
  }
  return out;
});
const screenName = (p) => p.evaluate(() => {
  const sc = document.querySelector('#screen')?.dataset.screen ?? '?';
  const sh = document.querySelector('.sheet:not([hidden])');
  return sh ? `${sc}+sheet` : sc;
}).catch(() => 'DEAD');

async function look(p, tag, where) {
  const L = await layout(p).catch(() => null);
  if (!L) { problems.push(`${tag} ${where}: page did not answer`); return; }
  if (L.bar) problems.push(`${tag} ${where}: ${L.bar}`);
  if (L.cover) problems.push(`${tag} ${where}: ${L.cover}`);
  if (L.sideways > 1) problems.push(`${tag} ${where}: page scrolls sideways by ${L.sideways} px`);
  for (const c of L.cut) problems.push(`${tag} ${where}: cut off at the edge: ${c}`);
  for (const t of L.tiny) problems.push(`${tag} ${where}: control too small to tap: ${t}`);
  if (L.small.length) notes.push(`${tag} ${where}: ${L.small.length} controls under 44 px (${L.small.slice(0, 4).join('; ')}${L.small.length > 4 ? '; ...' : ''})`);
  const file = `${tag.replace(/[^a-z0-9]+/gi, '_')}__${where.replace(/[^a-z0-9]+/gi, '_')}`;
  await p.screenshot({ path: join(OUT, `${file}.png`), animations: 'disabled' }).catch(() => {});
  // Pages scroll inside `.page`, not the document; scroll whichever is the visible scroller.
  const tall = await p.evaluate(() => {
    const s = [...document.querySelectorAll('.page')].find((e) => e.offsetParent && e.scrollHeight > e.clientHeight + 40) ?? document.scrollingElement;
    const t = s.scrollHeight > s.clientHeight + 40; if (t) s.scrollTo(0, s.scrollHeight); return t;
  }).catch(() => false);
  if (tall) {
    await p.waitForTimeout(300);
    await p.screenshot({ path: join(OUT, `${file}__bottom.png`), animations: 'disabled' }).catch(() => {});
    await look2(p, tag, `${where} bottom`);
    await p.evaluate(() => { for (const e of document.querySelectorAll('.page')) e.scrollTo(0, 0); document.scrollingElement.scrollTo(0, 0); }).catch(() => {});
  }
  shots.push(file);
}

/** The layout checks again at the end of the scroll, without another photo. */
async function look2(p, tag, where) {
  const L = await layout(p).catch(() => null);
  if (!L) return;
  if (L.bar) problems.push(`${tag} ${where}: ${L.bar}`);
  if (L.sideways > 1) problems.push(`${tag} ${where}: page scrolls sideways by ${L.sideways} px`);
  for (const c of L.cut) problems.push(`${tag} ${where}: cut off at the edge: ${c}`);
}

async function walk(phone, scheme) {
  const tag = `${phone.name} ${scheme}${args.lang === 'en' ? '' : ` ${args.lang}`}`;
  const opts = { ...phone.d, colorScheme: scheme, locale: L10N.locale };
  const launchArgs = phone.engine === chromium ? { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] } : {};
  if (phone.engine === chromium) opts.permissions = ['camera'];
  const b = await phone.engine.launch(launchArgs);
  try {
    const ctx = await b.newContext(opts);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => problems.push(`${tag}: page error ${e.message} @ ${(e.stack ?? '').split('\n')[1]?.trim() ?? ''}`));
    p.on('console', (m) => {
      if (m.type() !== 'error') return;
      const t = m.text();
      // WebKit on Windows has no camera at all; the app says so in the console on purpose.
      if (phone.engine === webkit && /getUserMedia|NotAllowedError|NotFoundError|camera|media/i.test(t)) return;
      problems.push(`${tag}: console error ${t.slice(0, 180)}`);
    });
    await p.goto(BASE); await p.waitForTimeout(1500);
    await look(p, tag, '01 first screen');
    if (await p.locator('[data-act="agree-go"]').count()) await p.locator('[data-act="agree-go"]').tap().catch(() => p.locator('[data-act="agree-go"]').click());
    for (let i = 0; i < 12; i++) { // the five-screen welcome, then the walkthrough (as webkit-sweep.mjs)
      await p.waitForTimeout(400);
      if (i === 1 || i === 3) await look(p, tag, `02 setup ${i}`);
      const opt = p.locator('#screen .onb-opt:visible').first();
      if (await opt.count()) await opt.tap().catch(() => opt.click().catch(() => {}));
      const c = p.locator('#screen button:visible', { hasText: L10N.go }).first();
      if (!(await c.count())) break;
      await c.tap().catch(() => c.click().catch(() => {})); await p.waitForTimeout(600);
    }
    if ((await screenName(p)) !== 'camera') { problems.push(`${tag}: setup ended on ${await screenName(p)}, not the camera`); await look(p, tag, '02 setup stuck'); return; }
    await p.waitForTimeout(800);
    await look(p, tag, '03 camera');
    // "Nothing handy? Try one" (camera/example.js), offered until a first real reading.
    const tryOne = p.locator('[data-act="try-one"]:visible').first();
    if (!(await tryOne.count())) problems.push(`${tag}: a first visit is not offered the example`);
    else {
      await tryOne.tap(); await p.waitForTimeout(700);
      await look(p, tag, '03 example');
      await p.locator('[data-example] .pill.solid').tap(); await p.waitForTimeout(700);
      if ((await screenName(p)) !== 'camera') problems.push(`${tag}: the example did not go back to the camera`);
    }

    for (const q of ['oreo', 'zzqx nothing like this']) {
      const ms = p.getByRole('button', { name: L10N.type }).first();
      if (!(await ms.count())) { problems.push(`${tag}: no ${L10N.type} button on the camera`); break; }
      await ms.tap().catch(() => ms.click().catch(() => {})); await p.waitForTimeout(500);
      if (q === 'oreo') await look(p, tag, '04 type name');
      await p.fill('[data-textroute-input]', q).catch(() => {});
      await p.locator('form.textroute-form button[type=submit]').click().catch(() => {}); await p.waitForTimeout(2500);
      const at = await screenName(p);
      if (!at.endsWith('+sheet') && at !== 'camera') notes.push(`${tag} search "${q}": ended on ${at}`);
      await look(p, tag, `05 search ${q.split(' ')[0]}`);
      const skip = p.locator('.sheet button:visible', { hasText: L10N.skip }).first();
      if (await skip.count()) { await skip.tap().catch(() => skip.click().catch(() => {})); await p.waitForTimeout(2000); await look(p, tag, `06 answer ${q.split(' ')[0]}`); }
      await p.goto(BASE); await p.waitForTimeout(1500);
    }

    // The pages behind the camera; Saved items and All past scans are rows in Settings ("Your scans").
    const tapName = async (name) => {
      const el = p.getByRole('button', { name, exact: true }).or(p.getByRole('link', { name, exact: true })).first();
      if (!(await el.count())) return false;
      await el.tap().catch(() => el.click().catch(() => {})); await p.waitForTimeout(900); return true;
    };
    // The camera's gear is labelled "Settings"; the bar then reaches Progress and back.
    const route = [[L10N.settings, '07 Settings'], [L10N.progress, '08 Progress'], [L10N.settings, '07 Settings again'], [L10N.saved, '09 Saved items'], [L10N.past, '10 Past scans']];
    await p.goto(BASE); await p.waitForTimeout(1200);
    for (const [name, where] of route) {
      if (where === '07 Settings again') { if (!(await tapName(name))) problems.push(`${tag}: no "${L10N.settings}" in the bar on ${await screenName(p)}`); continue; }
      if (where === '10 Past scans') { await p.goBack().catch(() => {}); await p.waitForTimeout(800); }
      if (!(await tapName(name))) { problems.push(`${tag}: no "${name}" control on ${await screenName(p)}`); break; }
      await look(p, tag, where);
    }

    // A return visit with something saved (camera.js savedReturnFacts), with a name long enough to wrap.
    await p.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('shin.v1') ?? '{}');
      s.interruptions = [];
      s.watchlist = [{ id: '0068100084245', label: 'Kraft Dinner Original Macaroni & Cheese 225 g', category: null, lastCents: 199, askingSeller: null, usualCents: 149, savedAt: new Date().toISOString() }];
      localStorage.setItem('shin.v1', JSON.stringify(s));
    });
    await p.goto(BASE); await p.waitForTimeout(1500);
    if (!(await p.locator('[data-saved-return]:visible').count())) problems.push(`${tag}: a return visit with a saved item is not greeted with it`);
    await look(p, tag, '11 saved greeting');
    // Its window, and "Check a new price", which opens the pad on it with no package in hand (2026-12-29).
    await p.locator('[data-saved-return]').tap().catch(() => {}); await p.waitForTimeout(900);
    await p.locator('[data-open]').first().tap().catch(() => {}); await p.waitForTimeout(700);
    await look(p, tag, '12 saved item');
    const again = p.locator('[data-act="check-again"]:visible');
    if (!(await again.count())) problems.push(`${tag}: a saved item has no way to check a new price`);
    else {
      await again.tap(); await p.waitForTimeout(1200);
      if (!(await p.locator('[data-pad]:visible').count())) problems.push(`${tag}: "Check a new price" did not open the price pad`);
      await look(p, tag, '13 saved item pad');
    }
  } finally {
    await b.close().catch(() => {});
  }
}

try {
  if (!up) throw new Error('the temp server never answered /api/health');
  for (const phone of PHONES) for (const scheme of ['light', 'dark']) {
    console.log(`[phone-walk] ${phone.name} ${scheme} (${phone.d.viewport.width}x${phone.d.viewport.height})`);
    await walk(phone, scheme);
  }
} catch (e) {
  problems.push(String(e.message ?? e));
} finally {
  const exited = new Promise((r) => server.once('exit', r));
  server.kill();
  await exited;
  rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

const uniq = [...new Set(problems)];
const report = [
  `# Phone walk (${args.lang}) ${new Date().toISOString()}`,
  `${PHONES.length} phones x 2 schemes, ${shots.length} screens photographed in ${OUT}`,
  '', `## Problems (${uniq.length})`, ...uniq.map((x) => `- ${x}`),
  '', `## Notes (${notes.length})`, ...[...new Set(notes)].map((x) => `- ${x}`),
].join('\n');
writeFileSync(join(OUT, 'summary.md'), report);
console.log(`\n${report}`);
process.exit(uniq.length ? 1 : 0);
