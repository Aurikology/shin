/**
 * An SVG drawn to PNG bytes by the headless Chrome already on the machine, so the repo needs no image library.
 * Shared by scripts/build-icon.mjs (the web icons) and native/scripts/build-brand-images.mjs (the phone apps').
 *
 * The SVG goes inside a page that sizes it: a window smaller than the drawing clips it rather than scaling it,
 * and a clipped icon looks plausible at a glance. Every result is checked for size before it is returned.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** CHROME_PATH first, so a machine that keeps it somewhere else can say so without editing this file. */
const CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);

/** Width, height and colour type straight out of the PNG header, or null when it is not a PNG. */
export function pngHeader(bytes) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (bytes.length < 33 || !bytes.subarray(0, 8).equals(sig)) return null;
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), colorType: bytes[25] };
}

/** A whole HTML document, screenshotted at exactly `width` by `height`. */
export function renderHtml(html, width, height, { transparent = false } = {}) {
  const browser = CANDIDATES.find((p) => existsSync(p));
  if (!browser) throw new Error(`no headless browser found. Set CHROME_PATH, or install Chrome. Tried:\n  ${CANDIDATES.join('\n  ')}`);
  const dir = mkdtempSync(join(tmpdir(), 'pexi-render-'));
  try {
    const page = join(dir, 'page.html');
    const out = join(dir, 'out.png');
    writeFileSync(page, html);
    execFileSync(browser, [
      '--headless', '--disable-gpu', '--hide-scrollbars',
      // Its own profile: without it a Chrome that is already open takes the request and nothing is written.
      `--user-data-dir=${join(dir, 'profile')}`,
      // Without this the machine's display scale is baked in and a 180 becomes a 225 on a 125% screen.
      '--force-device-scale-factor=1',
      ...(transparent ? ['--default-background-color=00000000'] : []),
      `--screenshot=${out}`, `--window-size=${width},${height}`,
      pathToFileURL(page).href,
    ], { stdio: 'pipe' });
    const bytes = readFileSync(out);
    const h = pngHeader(bytes);
    if (!h || h.width !== width || h.height !== height) {
      throw new Error(`the render is ${h ? `${h.width}x${h.height}` : 'not a PNG'}, wanted ${width}x${height}`);
    }
    return bytes;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** One SVG, filling a `width` by `height` picture. */
export function renderSvg(svg, width, height = width, opts = {}) {
  const src = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
  return renderHtml([
    '<!doctype html><meta charset="utf-8">',
    `<style>html,body{margin:0;padding:0;overflow:hidden}img{display:block;width:${width}px;height:${height}px}</style>`,
    `<img src="${src}" alt="">`,
  ].join('\n'), width, height, opts);
}

/** The same picture with no alpha channel, which Apple requires of the main icon. macOS only (sips). */
export function withoutAlpha(bytes) {
  const dir = mkdtempSync(join(tmpdir(), 'pexi-flat-'));
  try {
    const [a, b, c] = ['in.png', 'flat.bmp', 'out.png'].map((f) => join(dir, f));
    writeFileSync(a, bytes);
    execFileSync('/usr/bin/sips', ['-s', 'format', 'bmp', a, '--out', b], { stdio: 'pipe' });
    execFileSync('/usr/bin/sips', ['-s', 'format', 'png', b, '--out', c], { stdio: 'pipe' });
    return readFileSync(c);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
