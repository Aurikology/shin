/**
 * The web app's icons, all drawn from public/js/lib/brand-art.js (Jamin's logo of 2026-12-20).
 *
 *   icon.svg           the icon: the smiling receipt on lime
 *   icon-small.svg     the browser tab: no barcode and no sparkles, which under 48 pixels print as a grey smear
 *   icon-maskable.svg  the same icon drawn smaller, so Android's round mask clips only lime
 *   icon-180.png       the iPhone home screen. iOS ignores an SVG there and uses a screenshot of the page instead
 *   icon-512.png       the install prompt
 *
 * And for the hosted pages, beside them in docs/store: icon.svg and preview.png, the picture a shared link shows.
 *
 *   node scripts/build-icon.mjs              rewrite them all
 *   node scripts/build-icon.mjs --check      fail if an SVG has drifted or a PNG is missing or unusable
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  BRAND_INK, BRAND_LIME, iconSvg, receiptParts, wordmarkParts, WORDMARK_W,
} from '../public/js/lib/brand-art.js';
import { pngHeader, renderSvg } from './render-svg.mjs';

const PUBLIC = fileURLToPath(new URL('../public/', import.meta.url));
const SITE = fileURLToPath(new URL('../../docs/store/', import.meta.url));

export const SVGS = Object.freeze({
  'icon.svg': iconSvg({ size: 512 }),
  'icon-small.svg': iconSvg({ size: 512, barcode: false, sparkles: 0, outline: 1.25 }),
  'icon-maskable.svg': iconSvg({ size: 512, fit: 0.8 }),
});
export const PNGS = Object.freeze({ 'icon-180.png': 180, 'icon-512.png': 512 });

/** The hosted pages' preview: the wordmark and the receipt, side by side on lime, at the size link previews use. */
const PREVIEW = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630">'
  + `<rect width="1200" height="630" fill="${BRAND_LIME}"/>`
  + `<g transform="translate(90 176) scale(${560 / WORDMARK_W})">${wordmarkParts(BRAND_INK)}</g>`
  + `<g transform="translate(694 98) scale(${434 / 1024})">${receiptParts()}</g></svg>`;

/**
 * What a usable icon has to be, read out of the PNG header. Catches the failure that happened once: a render
 * that succeeds and writes a file which is the wrong size, or one flat colour because the SVG did not parse.
 */
export function pngProblems(bytes, size) {
  const h = pngHeader(bytes);
  if (!h) return 'not a PNG';
  if (h.width !== size || h.height !== size) return `${h.width}x${h.height}, wanted ${size}x${size}`;
  if (bytes.length < size * 22) return `only ${bytes.length} bytes, which is a flat or clipped render`;
  return null;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv.includes('--check')) {
    const bad = [];
    for (const [name, svg] of Object.entries(SVGS)) {
      const file = join(PUBLIC, name);
      if (!existsSync(file)) bad.push(`${name} is missing`);
      else if (readFileSync(file, 'utf8').replace(/\r\n/g, '\n') !== svg) bad.push(`${name} is not what brand-art.js draws`);
    }
    for (const [name, size] of Object.entries(PNGS)) {
      const file = join(PUBLIC, name);
      const problem = existsSync(file) ? pngProblems(readFileSync(file), size) : 'missing';
      if (problem) bad.push(`${name}: ${problem}`);
    }
    if (!existsSync(join(SITE, 'icon.svg')) || readFileSync(join(SITE, 'icon.svg'), 'utf8').replace(/\r\n/g, '\n') !== SVGS['icon-small.svg']) bad.push('docs/store/icon.svg is missing or stale');
    if (!existsSync(join(SITE, 'preview.png'))) bad.push('docs/store/preview.png is missing');
    if (bad.length) {
      console.error(`${bad.join('\n')}\nRun \`npm run icon\`.`);
      process.exit(1);
    }
    console.log('icons ok');
  } else {
    for (const [name, svg] of Object.entries(SVGS)) writeFileSync(join(PUBLIC, name), svg);
    for (const [name, size] of Object.entries(PNGS)) {
      const bytes = renderSvg(SVGS['icon.svg'], size);
      const problem = pngProblems(bytes, size);
      if (problem) throw new Error(`${name}: the render is not a usable icon: ${problem}`);
      writeFileSync(join(PUBLIC, name), bytes);
      console.log(`wrote public/${name}, ${bytes.length} bytes`);
    }
    writeFileSync(join(SITE, 'icon.svg'), SVGS['icon-small.svg']);
    writeFileSync(join(SITE, 'preview.png'), renderSvg(PREVIEW, 1200, 630));
    console.log('wrote docs/store/icon.svg and preview.png');
  }
}
