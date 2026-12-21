/**
 * The design beside the app, one pair per finished screen: writes screens.jpg next to this file.
 *
 *   node sheet.mjs add <name> <design.png> <ours.png>     keep a pair as two small pictures in pairs/
 *   node sheet.mjs                                        draw the sheet from ROWS
 *
 * To add a screen: `add` its pair, add a row below, run again. English, light, 390 wide.
 * Playwright is read from ~/pexi-playwright, or PLAYWRIGHT_DIR.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROWS = [
  ['scanner', 'Scanner', 'The design shows the pill before any tap; ours shows it after the tap.'],
  ['pad', 'Price pad'],
  ['great', 'Verdict: great', 'Ours shows the photo the phone just took, not a cut-out (here a stand-in picture in the app\'s own photo card: the test camera gives no photo).'],
  ['nophoto', 'Verdict with no photo', 'Pexi stands in. The design has no such screen.'],
  ['good', 'Verdict: good'],
  ['fair', 'Verdict: fair'],
  ['pricey', 'Verdict: pricey'],
  ['progress', 'Progress (the design\'s Activity)', 'Never "Saved": the honest "less than the typical shopper". Range chips instead of a menu; a Bought switch on each row; the comparison line opens the receipt.'],
  ['settings', 'Settings', 'Same look; more rows than the kit, because ours carries Plus, saved items, sharing, language, privacy and help. The deal-rules tile opens the ranges in place.'],
  ['welcome', 'Welcome (first screen of onboarding)', 'Same look. Ours opens on the approved wordmark and keeps "Get started": our next steps are the camera and location choice and How Pexi works, not the kit\'s sample scan.'],
  ['guide', 'How Pexi works (onboarding)', 'Not in the kit as such; drawn from its onboarding cards: a tone band with Pexi, the torn edge, the step on the paper. Ours teaches the four steps; the kit\'s plays a sample scan.'],
  ['paywall', 'Pexi Plus', 'Prices are the store\'s own (a stand-in store here, at the kit\'s prices). The "Save N%" line is back (PC, 2026-12-21), worked out from the store\'s figures. Our heading and button words kept.'],
  ['pastscans', 'Past scans (the design\'s Your scans)', 'Same rows. Ours keeps the chevron and the bin on each row (R-92), names wrap to two lines, and has no filter chips: Saved is its own screen.'],
];

const HERE = dirname(fileURLToPath(import.meta.url));
const pw = process.env.PLAYWRIGHT_DIR || join(homedir(), 'pexi-playwright');
const { chromium } = await import(pathToFileURL(join(pw, 'node_modules/playwright/index.mjs')).href);
const data = (file) => `data:image/${file.endsWith('.png') ? 'png' : 'jpeg'};base64,${readFileSync(file).toString('base64')}`;
const [cmd, name, design, ours] = process.argv.slice(2);
const browser = await chromium.launch();
try {
  if (cmd === 'add') {
    if (!name || !design || !ours) throw new Error('usage: sheet.mjs add <name> <design.png> <ours.png>');
    for (const [side, file] of [['design', design], ['ours', ours]]) {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      await page.setContent(`<body style="margin:0"><img style="display:block;width:390px" src="${data(file)}">`);
      await page.waitForTimeout(150);
      await page.screenshot({ path: join(HERE, 'pairs', `${name}-${side}.jpg`), type: 'jpeg', quality: 82 });
      await page.close();
    }
  } else {
    const pic = (n, side) => {
      const file = join(HERE, 'pairs', `${n}-${side}.jpg`);
      if (!existsSync(file)) throw new Error(`no picture for ${n}: ${file}`);
      return `<figure><figcaption>${side === 'ours' ? 'Pexi now' : 'Design'}</figcaption><img src="${data(file)}"></figure>`;
    };
    const page = await browser.newPage({ viewport: { width: 2080, height: 900 } });
    await page.setContent(`<style>body{margin:0;padding:28px;font:500 17px "DM Sans",system-ui;background:#dcdde0;color:#121311;display:grid;grid-template-columns:repeat(3,1fr);gap:34px 28px}
      h2{margin:0 0 2px;font-size:23px}p{margin:0;height:24px;font-size:14px;color:#55564f}div{display:flex;gap:12px}figure{margin:0}figcaption{padding:8px 0 6px}img{display:block;width:318px;border-radius:20px}</style>
      ${ROWS.map(([n, title, note = '']) => `<section><h2>${title}</h2><p>${note}</p><div>${pic(n, 'design')}${pic(n, 'ours')}</div></section>`).join('')}`);
    await page.waitForTimeout(300);
    const out = join(HERE, 'screens.jpg');
    await page.screenshot({ path: out, type: 'jpeg', quality: 84, fullPage: true });
    console.log(`${out} ${Math.round(statSync(out).size / 1024)} KB, ${ROWS.length} screens`);
  }
} finally {
  await browser.close();
}
