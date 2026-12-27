#!/usr/bin/env node
/**
 * Words walk: the whole "press on anything with words" flow in a real browser (Jamin, 2026-12-26), with a fake
 * camera, a fake on-phone text reader (window.__words is what it "reads") and a fake Claude behind the real server.
 * Prints one line per step and exits 1 if any is wrong. Screenshots to OUT.
 *
 *   UNTIL=tag stops after the price pad and the tag, for a quick look at one more phone size.
 *   TALL=844 gives the app's own height; without it the page is as short as in Safari.
 *
 *   PLAYWRIGHT_DIR=<folder holding node_modules/playwright> [LANG_=fr] [SCHEME=dark] OUT=<dir> node scripts/words-walk.mjs
 *
 * NOT a phone: how well a real phone reads a real shelf only a build can show.
 */
import { mkdtempSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL, fileURLToPath } from 'node:url';
const APP = resolve(fileURLToPath(new URL('../app', import.meta.url)));
if (!process.env.PLAYWRIGHT_DIR) { console.error('[words-walk] set PLAYWRIGHT_DIR'); process.exit(2); }
const { chromium, devices } = await import(pathToFileURL(join(process.env.PLAYWRIGHT_DIR, 'node_modules/playwright/index.mjs')).href);
const { pathSettings } = await import(pathToFileURL(join(APP, 'test/setup/data-paths.mjs')).href);
const OUT = process.env.OUT ?? tmpdir();
const lang = process.env.LANG_ ?? 'en';
const tmp = mkdtempSync(join(tmpdir(), 'words-walk-'));
for (const s of await pathSettings()) process.env[s.env] = join(tmp, s.name);
Object.assign(process.env, { PORT: '0', SHIN_CATALOGUE_FIRST: '1', SHIN_FREE_SCANS_PER_WEEK: '7' });
delete process.env.ANTHROPIC_API_KEY;
delete process.env.SHIN_INVITE_CODE;

// Nothing leaves this computer: the live lookups a barcode falls back on answer "unknown".
const realFetch = globalThis.fetch;
globalThis.fetch = (url, init) => (/^http:\/\/(127\.0\.0\.1|localhost)/.test(String(url?.url ?? url)) ? realFetch(url, init) : Promise.resolve(new Response('{"status":0}', { status: 404 })));
const file = (p) => import(pathToFileURL(join(APP, p)).href);
const { openCatalogue, rebuildFts } = await file('../catalogue/src/schema.ts');
const { Catalogue } = await file('../catalogue/src/search.ts');
const { openPrices } = await file('../price/src/store.ts');
openPrices(process.env.SHIN_PRICES).close();
const db = openCatalogue(':memory:');
db.prepare(`INSERT INTO product (code, name, name_en, name_fr, brands, quantity, size_value, size_unit, category_path, leaf_category, allergens, sold_in_canada, source)
  VALUES (?,?,?,NULL,?,?,?,?,?,?,'[]',1,'test')`).run('0627990010019', 'Maple Cola Classic', 'Maple Cola Classic', 'Fizzco', '2 L', 2000, 'ml', '["en:beverages","en:colas"]', 'en:colas');
rebuildFts(db);
const off = async () => { throw new Error('off'); };
const catalogue = new Catalogue(db, { id: 'test:none', dim: 384, embedPassages: off, embedQuery: off });
const none = { why_unclear: 'none', brand_unknown: false, tag_price_cents: null, tag_was_cents: null, tag_unit: null, size: null, brand: null, grocery: false, confidence: 'medium' };
let asks = 0;
let lastAsk = '';
const claude = [
  [/navel/i, { ...none, what: 'kind', name: 'navel oranges', tag_price_cents: 158, tag_unit: 'lb', low_cents: 229, high_cents: 349, unit: 'per lb' }],
  [/orange/i, { ...none, what: 'kind', name: 'cara cara oranges', tag_price_cents: 158, tag_was_cents: 299, tag_unit: 'lb', low_cents: 249, high_cents: 399, unit: 'per lb' }],
  [/air max 95/i, { ...none, what: 'product', name: 'Air Max 95 shoes', brand: 'Nike', low_cents: 20000, high_cents: 25000, unit: 'one pair' }],
  [/air max/i, { ...none, what: 'product', name: 'Air Max 90 shoes', brand: 'Nike', low_cents: 15000, high_cents: 19000, unit: 'one pair' }],
  [/\brice/i, { ...none, what: 'product', name: 'Jasmine Rice', brand: 'Golden Phoenix', grocery: true, size: '8 kg', low_cents: 1999, high_cents: 2799, unit: '8 kg bag' }],
  [/sparkling/i, { ...none, what: 'product', name: 'Lime sparkling water', grocery: true, size: '12 x 330 ml', low_cents: 599, high_cents: 899, unit: 'case of 12 cans' }],
  [/zorvella/i, { ...none, what: 'kind', name: 'Lip oil', brand: 'Zorvella', brand_unknown: true, low_cents: 1000, high_cents: 2500, unit: 'one tube' }],
  [/sortie|exit/i, { ...none, what: 'unclear', why_unclear: 'not_for_sale', name: null, brand: null, low_cents: null, high_cents: null, unit: null }],
  [/naan/i, { ...none, what: 'unclear', why_unclear: 'several', name: null, brand: null, low_cents: null, high_cents: null, unit: null }],
  [/x1l tt/i, { ...none, what: 'unclear', why_unclear: 'unreadable', name: null, brand: null, low_cents: null, high_cents: null, unit: null }],
  [/yamaha/i, { ...none, what: 'unclear', why_unclear: 'unknown', name: null, brand: 'Yamaha', low_cents: null, high_cents: null, unit: null }],
];
const { server, setCatalogueForTests, setCatalogueFirstForTests } = await file('server.ts');
if (!server.listening) await new Promise((r) => server.once('listening', r));
setCatalogueForTests(catalogue);
setCatalogueFirstForTests({ searcher: catalogue, db, requireClaudeConsent: false, rangeAskProvider: { name: 'fake', async send(req) {
  asks += 1;
  lastAsk = req.user;
  await new Promise((r) => setTimeout(r, 400));
  const value = claude.find(([re]) => re.test(req.user))?.[1];
  if (!value) throw new Error('no answer');
  return { value, usage: { inputTokens: null, outputTokens: null, cacheReadTokens: null, cacheCreationTokens: null }, provider: 'anthropic', model: 'claude-test' };
} } });
const BASE = `http://127.0.0.1:${server.address().port}/`;

let bad = 0;
const check = (name, ok, got = '') => { if (!ok) bad += 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `  got: ${JSON.stringify(got)}`}`); };
const errs = [];
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
try {
  const ctx = await b.newContext({ ...devices[process.env.DEVICE ?? 'iPhone 13'], ...(process.env.TALL ? { viewport: { width: Number(process.env.WIDE ?? 390), height: Number(process.env.TALL) } } : {}), permissions: ['camera'], locale: lang === 'fr' ? 'fr-CA' : 'en-CA', colorScheme: process.env.SCHEME ?? 'light' });
  await ctx.addInitScript(() => {
    window.__words = [];
    // Every line the camera says, from its first moment; the picture comes up slowly, as on a phone asking permission.
    window.__said = new Set();
    new MutationObserver(() => { const l = document.querySelector('.cam-shin')?.textContent.trim(); if (l) window.__said.add(l); }).observe(document, { childList: true, subtree: true, characterData: true });
    const open = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (c) => { await new Promise((r) => setTimeout(r, 900)); return open(c); };
    window.__tall = 50; // how tall the letters are in the picture
    // A line written `[words, height]` is that tall: the price on a tag is bigger than the rest of it.
    const lines = () => { let top = 40; return window.__words.map((w) => { const [text, tall] = Array.isArray(w) ? w : [w, window.__tall]; const b = { left: 10, right: 300, top, bottom: top + tall }; top += Math.max(60, tall + 20); return { text, boundingBox: b }; }); };
    window.Capacitor = {
      getPlatform: () => 'ios',
      isPluginAvailable: (n) => ['TextRecognition', 'Filesystem', 'Haptics'].includes(n),
      Plugins: {
        Haptics: { impact: async () => { (window.__felt ??= []).push('tick'); }, notification: async ({ type }) => { (window.__felt ??= []).push(type); } },
        TextRecognition: { processImage: async () => { await new Promise((r) => setTimeout(r, 120)); const l = lines(); return { text: '', blocks: l.map((x) => ({ lines: [x], boundingBox: x.boundingBox })) }; } },
        Filesystem: { writeFile: async () => ({ uri: 'file:///x.jpg' }), deleteFile: async () => {} },
      },
    };
  });
  const p = await ctx.newPage();
  const filed = [];
  p.on('request', (r) => { if (/\/api\/scan-price/.test(r.url())) filed.push(r.postData()); });
  p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => errs.push(`pageerror ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/402|Failed to load|haptic fault|scan ended with no name/.test(m.text())) errs.push(`console ${m.text().slice(0, 200)}`); });
  await p.goto(BASE); await p.waitForTimeout(1200);
  if (await p.locator('[data-act="agree-go"]').count()) await p.locator('[data-act="agree-go"]').click();
  for (let i = 0; i < 40; i += 1) {
    if (await p.evaluate(() => document.querySelector('.cam')?.dataset.camera === 'live')) break;
    const opt = p.locator('#screen .onb-opt:visible').first();
    if (await opt.count()) await opt.click({ timeout: 1000 }).catch(() => {});
    const go = p.locator('#screen .cta:visible:enabled, #screen button.solid:visible:enabled').last();
    if (await go.count()) await go.click({ timeout: 1000 }).catch(() => {});
    await p.waitForTimeout(400);
  }
  const where = () => p.evaluate(() => document.querySelector('#screen')?.dataset.screen);
  const state = () => p.evaluate(() => document.querySelector('.cam')?.dataset.state);
  const dock = () => p.evaluate(() => document.querySelector('.cam-shin')?.innerText.trim() ?? '');
  const text = (sel) => p.locator(sel).first().innerText({ timeout: 6000 }).catch(() => null);
  const shot = (n) => p.screenshot({ path: join(OUT, `${n}-${lang}.png`) });
  const see = (...l) => p.evaluate((x) => { window.__words = x; }, l);
  const press = async () => { await p.waitForTimeout(700); await p.locator('.scan-code-btn').click(); };
  const until = (s, ms = 7000) => p.waitForFunction((x) => document.querySelector('.cam')?.dataset.state === x, s, { timeout: ms }).then(() => true, () => false);
  const home = async () => { if (await state() !== 'idle') await p.locator('#screen [data-act="cancel-scan"]:visible').first().click(); await until('idle'); };
  const used = () => p.evaluate(async () => (await (await import('/js/api.js')).quota())?.used);
  await p.waitForTimeout(2500);
  check('camera is live', await state() === 'idle', await state());
  const said = await p.evaluate(() => [...window.__said]);
  check('no line, not even the first, says barcodes only', said.length > 0 && !said.some((l) => /tap its box|touche son cadre/i.test(l)), said);
  await shot('0-idle'); console.log('     dock:', await dock());

  await press();
  await p.waitForTimeout(4600);
  check('no words in view: stays on the camera with a line that says what to do', await state() === 'idle', await state());
  console.log('     dock:', await dock());
  check('and nothing was asked', asks === 0, asks);

  await see('NIKE', 'AIR MAX 90'); await p.evaluate(() => { window.__felt = []; }); await press();
  check('a shoe box is read', await until('reading'));
  check('and its capture is felt once', JSON.stringify(await p.evaluate(() => window.__felt)) === '["tick"]', await p.evaluate(() => window.__felt));
  await shot('1-reading');
  check('and answered', await until('result'));
  await p.waitForTimeout(900); await shot('2-shoes');
  check('named', /Nike Air Max 90/.test(await text('[data-dist-name]') ?? ''), await text('[data-dist-name]'));
  check('says what the price is for', /one pair/.test(await text('[data-words-unit]') ?? ''), await text('[data-words-unit]'));
  check('one scan', await used() === 1, await used());

  await p.locator('[data-act="words-fix"]').click(); await until('texting'); await p.waitForTimeout(500); await shot('3-fix');
  check('the fix starts from the name', await p.locator('[data-textroute-input]').inputValue() === 'Nike Air Max 90 shoes', await p.locator('[data-textroute-input]').inputValue());
  await p.locator('#screen [data-act="cancel-scan"]:visible').first().click(); await until('result');
  check('closing the fix goes back to the answer', /Air Max 90/.test(await text('[data-dist-name]') ?? ''));
  await p.locator('[data-act="words-fix"]').click(); await until('texting');
  await p.locator('[data-textroute-input]').fill('Nike Air Max 95'); await p.locator('[data-textroute-input]').press('Enter');
  await until('reading'); await until('result'); await p.waitForTimeout(500);
  check('the fixed name is priced', /Air Max 95/.test(await text('[data-dist-name]') ?? ''), await text('[data-dist-name]'));
  check('the fix is free', await used() === 1, await used());
  check('Past scans has the item once, under the right name', JSON.stringify(await p.evaluate(async () => (await import('/js/store.js')).get().history.map((h) => h.query?.text))) === '["Nike Air Max 95 shoes"]', await p.evaluate(async () => (await import('/js/store.js')).get().history.map((h) => h.query?.text)));
  // The thing says what it is, the tag says what it costs: the pad offers the price the phone reads off the tag.
  const asked = asks;
  const addPrice = async () => { await p.locator('[data-act="dist-price"]:visible').first().click(); return until('asking'); };
  const tag = () => see(['AIR MAX 95', 40], ['$159.99', 120], ['REG $189.99', 40]);
  await addPrice(); await p.waitForTimeout(1500);
  check('the shoe box itself offers no price, and the pad says to point at the tag', await p.locator('.pad-tag-use').count() === 0 && await p.locator('.pad-tag-look').count() === 1);
  const top = () => p.evaluate(() => Math.round(document.querySelector('.padsheet').getBoundingClientRect().top));
  const sheetAt = await top();
  await shot('4c-pad');
  const keyTop = () => p.evaluate(() => Math.round(document.querySelector('.padsheet [data-pad="1"]').getBoundingClientRect().top));
  const keysAt = await keyTop();
  await tag();
  check('the tag in view offers its price', /159[.,]99/.test(await text('.pad-tag-use') ?? ''), await text('.pad-tag-use'));
  check('nothing moves when it does', await keyTop() === keysAt && await top() === sheetAt, [keysAt, await keyTop(), sheetAt, await top()]);
  check('and the whole pad is still on the screen', await p.evaluate(() => { const s = document.querySelector('.padsheet').getBoundingClientRect(); const b = document.querySelector('.padsheet .key-confirm').getBoundingClientRect(); return s.top >= 0 && b.bottom <= innerHeight; }), await p.evaluate(() => [innerHeight, document.querySelector('.padsheet .key-confirm').getBoundingClientRect().bottom]));
  check('nothing is filled in before it is pressed', await p.locator('.pad-amount.is-empty').count() === 1);
  await shot('4d-pad-tag');
  await p.locator('.padsheet [data-pad="1"]').click(); await p.waitForTimeout(1500);
  check('typing takes the offer away for good', await p.locator('.pad-tag-use').count() === 0);
  await p.locator('[data-act="pad-skip"]').click(); await until('result');
  await addPrice();
  await p.locator('.pad-tag-use').click({ timeout: 5000 }).catch(() => {});
  check('one press judges the price', await until('result', 5000), await state());
  await p.waitForTimeout(900);
  check('against the tag', /159[.,]99/.test(await text('.v-price') ?? ''), await text('.v-price'));
  check('reading a tag asks Claude nothing', asks === asked, asks - asked);
  await shot('4e-judged');
  if (process.env.UNTIL === 'tag') { check('no page errors', errs.length === 0, errs); throw new Error('stopped here on purpose'); }
  filed.length = 0; // pressed by the shopper, so filed as theirs; the next check is about a price nobody pressed

  await home();

  await see('CARA CARA ORANGES', '$1.58 LB', 'Reg $2.99'); await press();
  check('a sale tag is answered', await until('result', 9000));
  await p.waitForTimeout(900); await shot('4-tag');
  check('against the price on the tag', /1[.,]58/.test(await text('.v-price') ?? ''), await text('.v-price'));
  await p.locator('[data-act="words-fix"]').click(); await until('texting');
  await p.locator('[data-textroute-input]').fill('Navel oranges'); await p.locator('[data-textroute-input]').press('Enter');
  await until('reading'); await until('result'); await p.waitForTimeout(500);
  check('a fixed name keeps the tag price per pound', /Navel/.test(await text('[data-dist-name]') ?? '') && /1[.,]58[\s\S]*\b(lb|livre)\b/.test(await text('.v-price') ?? ''), [await text('[data-dist-name]'), await text('.v-price')]);
  check('the tag went to Claude with the name', /1\.58 \/ lb/.test(lastAsk), lastAsk);
  check('a price the camera read is not filed as the shopper\'s', filed.length === 0, filed);
  await p.locator('[data-act="words-fix"]').click(); await until('texting');
  await p.locator('[data-textroute-input]').fill('Zzz unknown'); await p.locator('[data-textroute-input]').press('Enter');
  await until('reading'); await until('result'); await p.waitForTimeout(500);
  check('a fix that cannot be priced keeps the last answer and says so', /Navel/.test(await text('[data-dist-name]') ?? '') && Boolean(await text('.v-words [role="status"]')), await text('.v-words'));
  await shot('4b-fix-failed');
  await home();

  await see('YAMAHA'); await press();
  check('a brand alone ends at the name field', await until('texting', 9000), await state());
  await p.waitForTimeout(500); await shot('5-unclear');
  const gap = await p.evaluate(() => { const h = document.querySelector('.textroute .head-row')?.getBoundingClientRect(); const f = document.querySelector('.textroute-form')?.getBoundingClientRect(); return h && f ? Math.round(f.top - h.bottom) : null; });
  check('the heading stands clear of the field and its focus ring', gap !== null && gap >= 16, `${gap}px`);
  check('with what was read in it', await p.locator('[data-textroute-input]').inputValue() === 'Yamaha', await p.locator('[data-textroute-input]').inputValue());
  check('and is free', await used() === 2, await used());
  await home();

  await see('YAMAHA'); await press(); await until('texting', 9000);
  await p.locator('[data-textroute-input]').fill('Zzzq unknown'); await p.locator('[data-textroute-input]').press('Enter');
  await until('result', 12000); await p.waitForTimeout(700); await shot('5b-no-price');
  console.log('     no price:', (await text('.sheet') ?? '').replace(/\s+/g, ' ').slice(0, 260));
  check('a name nobody knows shows no number', !/\$\d/.test(await text('.sheet') ?? ''), await text('.sheet'));
  check('uses no scan', await used() === 2, await used());
  check('and the way on is the package, not a barcode that failed', await p.locator('.sheet .actions-primary [data-act="cancel-scan"]').innerText().then((x) => /package|emballage/.test(x), () => false));
  await home();

  const rows = () => p.evaluate(async () => (await import('/js/store.js')).get().history.map((h) => h.query?.text));
  const kept = (await rows()).length;
  await see('NIKE', 'AIR MAX 95', 'M 10'); await press(); await until('reading');
  await p.locator('#screen [data-act="cancel-scan"]:visible').first().click(); await until('idle'); await p.waitForTimeout(1500);
  check('closing the wait keeps the answer in Past scans', (await rows()).length === kept + 1 && (await rows()).some((r) => /Air Max 95/.test(r)), await rows());

  await see('0 627990 010019'); await press();
  check('digits under a barcode are the barcode', await p.waitForFunction(() => /Maple Cola/.test(document.querySelector('#screen')?.innerText ?? ''), null, { timeout: 9000 }).then(() => true, () => false), await state());
  await p.waitForTimeout(500); await shot('6-digits');
  await p.reload(); await p.waitForTimeout(3500);

  const kept2 = asks;
  await see('0688888888882', 'SPARKLING WATER', 'LIME', '12 x 330 ML'); await press(); // nobody has it, but the box says what it is
  check('an unknown barcode is priced from the words on the box, in the same press', await until('result', 12000), await state());
  await p.waitForTimeout(700); await shot('7a-unknown-words');
  check('named, for the whole case', /sparkling water/i.test(await text('[data-dist-name]') ?? '') && /12 cans/.test(await text('[data-words-unit]') ?? ''), [await text('[data-dist-name]'), await text('[data-words-unit]'), lastAsk]);
  check('with one question to Claude', asks === kept2 + 1, asks - kept2);
  check('and the name kept for that barcode', Boolean(await p.evaluate(async () => (await import('/js/store.js')).nameOfCode('0688888888882'))), await p.evaluate(async () => (await import('/js/store.js')).nameOfCode('0688888888882')));
  await home();

  await see('0699999999992'); await press(); // a barcode nobody has
  check('an unknown barcode asks for the name', await until('texting', 12000), await state());
  await p.waitForTimeout(600); await shot('7-unknown');
  console.log('     heading:', await text('.textroute h2'));
  await p.locator('[data-act="pack-text"]').click(); await until('idle');
  check('reading the package goes back to the camera and says so', /Check price|Vérifier le prix/.test(await dock()), await dock());
  await shot('8-turn');
  await see('GOLDEN PHOENIX', 'JASMINE RICE', '8 KG'); await press();
  check('the package is priced', await until('result', 9000), await state());
  await p.waitForTimeout(900); await shot('9-rice');
  check('and the name is kept for that barcode', /Jasmine Rice/.test(await p.evaluate(async () => (await import('/js/store.js')).nameOfCode('0699999999992')) ?? ''), await p.evaluate(async () => (await import('/js/store.js')).nameOfCode('0699999999992')));
  await home();

  /* A press with no price: each ending says its own thing on the live camera, uses no scan, and asks for no typing. */
  const L = lang === 'fr' ? 1 : 0;
  const free = await used();
  const fresh = async () => { await p.reload(); await p.waitForTimeout(3500); }; // misses in a row start again
  const dockIs = (re) => p.waitForFunction((s) => new RegExp(s, 'i').test(document.querySelector('.cam-shin')?.innerText ?? ''), re.source, { timeout: 9000 }).then(() => true, () => false);
  const ending = async (name, words, re, { tall = 50, sent = 1 } = {}) => {
    await fresh();
    const was = asks;
    await p.evaluate((n) => { window.__tall = n; }, tall);
    await see(...words); await press();
    check(`${name}: says so`, await dockIs(re[L]), await dock());
    check(`${name}: the camera stays open`, await state() === 'idle' && await p.locator('.textroute').count() === 0, await state());
    check(`${name}: ${sent} question${sent === 1 ? '' : 's'} to Claude`, asks === was + sent, asks - was);
    await p.waitForTimeout(3000);
    check(`${name}: still there after 3 s`, re[L].test(await dock()), await dock());
    await shot(`e-${name}`);
    await p.evaluate(() => { window.__tall = 50; });
  };
  await ending('sign', ['SORTIE', 'EXIT'], [/not for me/i, /pas pour moi/i]);
  await ending('menu', ['GARLIC NAAN 4.50', 'BUTTER CHICKEN 15.95'], [/point (me )?at (just )?one/i, /une seule|vise-en une/i]);
  await ending('receipt', ['EGGS LARGE 12 4.99', 'MILK 2L 5.49', 'SUBTOTAL 10.48', 'TOTAL 10.48'], [/point (me )?at (just )?one/i, /une seule|vise-en une/i], { sent: 0 });
  await ending('far', ['X1L TT', 'QQ RRV'], [/tiny|too far/i, /tout petit|trop loin/i], { tall: 9 });
  await ending('card', ['SCOTIABANK', '4539 1488 0343 6467', 'VALID THRU 09/28', 'J SMITH'], [/personal card/i, /carte personnelle/i], { sent: 0 });
  await ending('nothing', [], [/no words/i, /aucun texte|trop flou|flou/i], { sent: 0 });

  // Two in a row: three things that work, once.
  await see('SORTIE', 'EXIT'); await press();
  check('the second miss in a row shows three things that work', await p.locator('.sheet.miss .miss-tries li').count().then(async (n) => { if (n) return n === 3; await p.locator('.sheet.miss').waitFor({ timeout: 9000 }).catch(() => {}); return await p.locator('.miss-tries li').count() === 3; }), await state());
  await p.waitForTimeout(700); await shot('e-examples');
  console.log('     examples:', (await text('.sheet.miss') ?? '').replace(/\s+/g, ' '));
  const pill = await p.locator('.sheet.miss .pill').boundingBox();
  check('its button is whole on the screen', pill !== null && pill.y + pill.height <= p.viewportSize().height, [pill, p.viewportSize()]);
  await p.locator('.sheet.miss .pill').click(); check('its button goes back to the camera', await until('idle'), await state());
  await see('SORTIE', 'EXIT'); await press();
  check('and the third is one line again', await dockIs([/not for me/i, /pas pour moi/i][L]) && await p.locator('.sheet.miss').count() === 0, await state());
  check('none of them used a scan', await used() === free, [free, await used()]);

  await fresh();
  await see('YAMAHA'); await press(); await until('texting', 9000);
  check('something for sale it cannot name says so', [/don.t know this one yet/i, /connais pas encore/i][L].test(await text('.textroute h2') ?? ''), await text('.textroute h2'));
  await p.waitForTimeout(400); await shot('e-unknown'); await home();

  await see('ZORVELLA', 'LIP OIL', 'ROSE'); await press(); await until('result', 9000); await p.waitForTimeout(800);
  check('an unknown brand says so, with a price for the kind', [/don.t know this brand/i, /connais pas cette marque/i][L].test(await text('.v-words-brand') ?? '') && /\$|\d/.test(await text('.sheet') ?? ''), await text('.v-words-brand'));
  await shot('e-brand'); await home();

  const missNow = asks;
  await see('NOBODY ANSWERS', 'THIS QUESTION'); await press();
  check('trouble on our side says so, with Try again', await p.locator('[data-server-fault] [data-act="lookup-retry"]').waitFor({ timeout: 12000 }).then(() => true, () => false), await state());
  await shot('e-fault'); await p.locator('[data-act="lookup-retry"]').click();
  await p.waitForTimeout(3500);
  check('and Try again asks again', asks > missNow + 1, asks - missNow);
  await home();

  await ctx.setOffline(true);
  await see('NIKE', 'AIR MAX 90'); await press();
  check('no signal says so, with Try again', await p.locator('[data-act="lookup-retry"]').waitFor({ timeout: 20000 }).then(() => true, () => false), await state());
  await shot('10-offline');
  check('the no-connection notice does not lie on the scan count', await p.evaluate(() => { const m = document.querySelector('.cam-meter'); return !document.querySelector('.connection-notice') || !m || getComputedStyle(m).visibility === 'hidden'; }));
  await ctx.setOffline(false);
  const before = await used();
  await p.locator('[data-act="lookup-retry"]').click();
  await p.waitForTimeout(3000);
  console.log('     used', before, '->', await used(), 'screen', await where());
  await home().catch(() => {});
  for (let i = 0; i < 4 && !/paywall/.test(await where()); i += 1) { await see('NIKE', `AIR MAX 90 ${i}`); await press(); await p.waitForTimeout(3500); await home().catch(() => {}); }
  check('no scans left opens the subscription screen', /paywall/.test(await where()), await where());
  await shot('11-paywall');
  check('no page errors', errs.length === 0, errs);
} catch (e) {
  if (e.message !== 'stopped here on purpose') { bad += 1; console.log('FAIL walk stopped:', e.message.slice(0, 400), errs); }
} finally { await b.close(); server.close(); }
console.log(bad ? `${bad} wrong` : 'all right');
process.exit(bad ? 1 : 0);
