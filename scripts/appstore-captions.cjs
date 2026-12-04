// Marketing frames for the App Store: each raw capture from scripts/appstore-screenshots.cjs gets a
// large caption on top and the app screen below it (rounded, shadowed, cropped at the bottom edge).
// Usage: node scripts/appstore-captions.cjs [iphone iphone63] [en fr]      (no arguments = all 4 sets, 20 images)
// Reads:  docs/store/captions.json {en:[5], fr:[5]} (store order: verdict, chart, search, ranges, saved)
//         docs/store/screenshots/<slot>[-fr]/<nn>-<scene>.png  (the raw captures)
// Writes: docs/store/screenshots-captioned/<slot>[-fr]/<nn>-<scene>.png, each checked for the store's exact size.
// Colours are the app's own (app/public/css/tokens.css): ground #0B0C0E, brand pink #E5165E (the wordmark's full
// stop), great-verdict green #12B76A / #38E08B. Font: Inter, the app's self-hosted face (app/public/fonts).
// The caption takes any text: it wraps balanced to two lines and is sized to fit; the size is the smallest any
// caption of the set needs, so all five frames of a set carry the same type size. French gets a non-breaking
// space before ? ! : ; and inside guillemets, and the curly apostrophe.
const path = require('path');
const fs = require('fs');
const os = require('os');
const TMP = path.join(os.tmpdir(), 'pexi-captions-frame.html');
// A file page, not setContent: Chromium will not load file:// images or fonts into about:blank.
async function load(page, markup) { fs.writeFileSync(TMP, markup); await page.goto('file:///' + TMP.split(path.sep).join('/')); }
function loadPlaywright() {
  try { return require('playwright'); } catch {}
  const root = require('child_process').execSync('npm root -g', { encoding: 'utf8' }).trim();
  return require(path.join(root, 'playwright'));
}
const { chromium } = loadPlaywright();

const ROOT = path.join(__dirname, '..');
const RAW = path.join(ROOT, 'docs', 'store', 'screenshots');
const OUT = path.join(ROOT, 'docs', 'store', 'screenshots-captioned');
const FONT = path.join(ROOT, 'app', 'public', 'fonts', 'inter-var-latin.woff2').replace(/\\/g, '/');
const FONT_EXT = path.join(ROOT, 'app', 'public', 'fonts', 'inter-var-latin-ext.woff2').replace(/\\/g, '/');
const SCENES = ['verdict', 'chart', 'search', 'ranges', 'saved'];
const SLOTS = { iphone: { dir: 'iphone-6.9', want: [1260, 2736] }, iphone63: { dir: 'iphone-6.3', want: [1206, 2622] } };
const C = { ground: '#0B0C0E', pink: '#E5165E', green: '#12B76A', greenBright: '#38E08B', ink: '#F7F5F2' };

const NB = ' ';
function typeset(text, lang) {
  let t = String(text).replace(/'/g, '’').replace(/\s+/g, ' ').trim();
  if (lang === 'fr') {
    t = t.replace(/ +([?!:;»])/g, NB + '$1').replace(/«\s*/g, '«' + NB);
    t = t.replace(/ ([?!:;»])/g, NB + '$1');
  }
  return t;
}
// Escaped for HTML; a hyphenated word never breaks at its hyphen (code-barres stays whole).
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/[^\s-]+(?:-[^\s-]+)+/g, (w) => '<span style="white-space:nowrap">' + w + '</span>');

// Layout in fractions of the canvas width W and height H, so both slots share one design.
function layout(W, H) {
  // 0.81 W: the screen runs 2 percent past the bottom edge, so the Save button on the verdict sheet stays whole.
  const screenW = Math.round(W * 0.81);
  const screenTop = Math.round(H * 0.205);
  return {
    screenW, screenTop,
    screenLeft: Math.round((W - screenW) / 2),
    radius: Math.round(screenW * 0.105),
    capTop: Math.round(H * 0.045), capBottom: screenTop - Math.round(H * 0.028),
    capW: Math.round(W * 0.88),
    maxFont: Math.round(W * 0.098), minFont: Math.round(W * 0.052),
  };
}

function html({ W, H, text, font, first, imgUrl }) {
  const L = layout(W, H);
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:'InterApp';src:url('file:///${FONT_EXT}') format('woff2');font-weight:100 900;unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF}
@font-face{font-family:'InterApp';src:url('file:///${FONT}') format('woff2');font-weight:100 900;unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:${C.ground}}
body{position:relative;font-family:'InterApp',-apple-system,'Helvetica Neue',Arial,sans-serif;-webkit-font-smoothing:antialiased}
.bg{position:absolute;inset:0;background:
  radial-gradient(ellipse 85% 34% at 50% 0%, rgba(229,22,94,${first ? 0.55 : 0.36}) 0%, rgba(229,22,94,0) 100%),
  radial-gradient(ellipse 90% 40% at 50% 100%, rgba(18,183,106,${first ? 0.34 : 0.2}) 0%, rgba(18,183,106,0) 100%),
  linear-gradient(180deg, #14161A 0%, ${C.ground} 60%)}
.cap{position:absolute;left:${(W - L.capW) / 2}px;width:${L.capW}px;top:${L.capTop}px;height:${L.capBottom - L.capTop}px;
  display:flex;align-items:center;justify-content:center;text-align:center}
.cap p{font-weight:800;color:${C.ink};letter-spacing:-0.025em;line-height:1.08;text-wrap:balance;
  font-size:${font}px;text-shadow:0 2px 30px rgba(0,0,0,.35)}
.shot{position:absolute;left:${L.screenLeft}px;top:${L.screenTop}px;width:${L.screenW}px;
  border-radius:${L.radius}px ${L.radius}px 0 0;overflow:hidden;
  box-shadow:0 0 0 ${Math.round(W * 0.0035)}px rgba(255,255,255,.16),0 ${Math.round(W * 0.03)}px ${Math.round(W * 0.09)}px rgba(0,0,0,.6),0 0 ${Math.round(W * 0.12)}px rgba(229,22,94,${first ? 0.28 : 0.16})}
.shot img{display:block;width:100%}
</style></head><body>
<div class="bg"></div>
<div class="cap"><p id="t">${esc(text)}</p></div>
<div class="shot"><img src="${imgUrl}"></div>
</body></html>`;
}

// The largest font size at which the caption sits on two lines or fewer inside its box.
async function fitSize(page, W, H, text) {
  const L = layout(W, H);
  await load(page, html({ W, H, text, font: L.maxFont, first: false, imgUrl: '' }));
  await page.evaluate(() => document.fonts.ready);
  return page.evaluate(([max, min, boxH]) => {
    const p = document.getElementById('t');
    for (let f = max; f >= min; f -= 2) {
      p.style.fontSize = f + 'px';
      const lines = Math.round(p.getBoundingClientRect().height / (f * 1.08));
      if (lines <= 2 && p.getBoundingClientRect().height <= boxH) return f;
    }
    return min;
  }, [L.maxFont, L.minFont, L.capBottom - L.capTop]);
}

(async () => {
  const args = process.argv.slice(2);
  const slots = args.filter((a) => SLOTS[a]);
  const langs = args.filter((a) => a === 'en' || a === 'fr');
  const captions = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs', 'store', 'captions.json'), 'utf8'));
  const browser = await chromium.launch();
  let failed = 0;
  for (const slot of slots.length ? slots : Object.keys(SLOTS)) {
    const { dir, want } = SLOTS[slot];
    const [W, H] = want;
    for (const lang of langs.length ? langs : ['en', 'fr']) {
      const texts = (captions[lang] || []).map((t) => typeset(t, lang));
      if (texts.length !== SCENES.length) { console.error(lang + ': captions.json needs ' + SCENES.length + ' lines'); process.exit(1); }
      const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
      let font = Infinity;
      for (const t of texts) font = Math.min(font, await fitSize(page, W, H, t));
      const sub = dir + (lang === 'en' ? '' : '-fr');
      fs.mkdirSync(path.join(OUT, sub), { recursive: true });
      for (let i = 0; i < SCENES.length; i++) {
        const name = String(i + 1).padStart(2, '0') + '-' + SCENES[i] + '.png';
        const raw = path.join(RAW, sub, name);
        if (!fs.existsSync(raw)) { console.log('MISSING raw capture ' + raw); failed++; continue; }
        const rb = fs.readFileSync(raw);
        if (rb.readUInt32BE(16) !== W || rb.readUInt32BE(20) !== H) { console.log('BAD raw size ' + raw); failed++; continue; }
        await load(page, html({ W, H, text: texts[i], font, first: i === 0, imgUrl: 'file:///' + raw.replace(/\\/g, '/') }));
        await page.evaluate(() => document.fonts.ready);
        await page.evaluate(() => Promise.all([...document.images].map((im) => im.decode().catch(() => {}))));
        const file = path.join(OUT, sub, name);
        await page.screenshot({ path: file });
        const b = fs.readFileSync(file);
        const ok = b.readUInt32BE(16) === W && b.readUInt32BE(20) === H;
        if (!ok) failed++;
        console.log((ok ? 'OK  ' : 'BAD ') + file + ' ' + b.readUInt32BE(16) + 'x' + b.readUInt32BE(20) + ' caption ' + font + 'px');
      }
      await page.close();
    }
  }
  await browser.close();
  if (failed) { console.error(failed + ' frame(s) failed'); process.exit(1); }
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
