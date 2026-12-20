/**
 * Every picture of Pexi's logo inside the two phone apps, drawn from app/public/js/lib/brand-art.js:
 *
 *   iPhone   the app icon (normal, dark and tinted) and the launch screen
 *   Android  the launcher icons (square, round, adaptive and themed) and the splash pictures
 *
 * Replaces build-ios-icon.mjs, which drew the iPhone icon only. `cap add` leaves Capacitor's own blue
 * placeholder in every one of these slots, and both splash screens still carried it on 2026-12-20.
 *
 *   node native/scripts/build-brand-images.mjs            rewrite them all (needs a Mac: sips)
 *   node native/scripts/build-brand-images.mjs --check     fail if one is missing, the wrong size, or has alpha
 *                                                          where Apple refuses it
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  BRAND_INK, BRAND_LIME, iconSvg, MARK_BOX, markPath, wordmarkParts, WORDMARK_H, WORDMARK_W,
} from '../../app/public/js/lib/brand-art.js';
import { pngHeader, renderSvg, withoutAlpha } from '../../app/scripts/render-svg.mjs';

const IOS = fileURLToPath(new URL('../ios/App/App/Assets.xcassets/', import.meta.url));
const RES = fileURLToPath(new URL('../android/app/src/main/res/', import.meta.url));

/** An adaptive icon shows 72 of its 108 units and promises only the middle 66, so the mark stays inside 66. */
const ADAPTIVE_FIT = 66 / 108;

const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>`;

/** The pre-Android-8 icon: the art on lime, cut to a rounded square or a circle. */
const legacy = (round) => svg(1024, 1024,
  `<clipPath id="c">${round ? '<circle cx="512" cy="512" r="490"/>' : '<rect x="40" y="40" width="944" height="944" rx="200"/>'}</clipPath>`
  + `<g clip-path="url(#c)">${iconSvg({ fit: round ? 0.76 : 0.84 })}</g>`);

/** Android's themed icon is one colour on nothing, which the mark already is: its check and hole are cut out. */
const monochrome = iconSvg({ ground: null, ink: '#000000', fit: ADAPTIVE_FIT });

/** A launch screen: the mark over the word on lime, the word `art` pixels wide, in the middle where no crop reaches. */
function splash(w, h, art) {
  const word = art;
  const wordH = (word * WORDMARK_H) / WORDMARK_W;
  const mark = art * 0.72;
  const markH = (mark * MARK_BOX.h) / MARK_BOX.w;
  const gap = art * 0.16;
  const top = (h - (markH + gap + wordH)) / 2;
  return svg(w, h, `<rect width="${w}" height="${h}" fill="${BRAND_LIME}"/>`
    + `<g transform="translate(${(w - mark) / 2} ${top}) scale(${mark / MARK_BOX.w}) translate(${-MARK_BOX.x} ${-MARK_BOX.y})">${markPath(BRAND_INK)}</g>`
    + `<g transform="translate(${(w - word) / 2} ${top + markH + gap}) scale(${word / WORDMARK_W})">${wordmarkParts(BRAND_INK)}</g>`);
}

const DENSITY = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const PORT = { mdpi: [320, 480], hdpi: [480, 800], xhdpi: [720, 1280], xxhdpi: [960, 1600], xxxhdpi: [1280, 1920] };

/** file, width, height, the drawing, and whether it may carry alpha. */
function jobs() {
  const list = [];
  const ios = (name, w, drawing) => list.push({ file: join(IOS, name), w, h: w, drawing, alpha: false });
  const droid = (name, w, h, drawing, alpha) => list.push({ file: join(RES, name), w, h, drawing, alpha });

  ios('AppIcon.appiconset/AppIcon-512@2x.png', 1024, iconSvg());
  ios('AppIcon.appiconset/AppIcon-dark.png', 1024, iconSvg({ ground: BRAND_INK, ink: BRAND_LIME }));
  // iOS colours this one itself from how light each part is, so it is greys only.
  ios('AppIcon.appiconset/AppIcon-tinted.png', 1024, iconSvg({ ground: '#000000', ink: '#FFFFFF' }));
  for (const n of ['', '-1', '-2']) ios(`Splash.imageset/splash-2732x2732${n}.png`, 2732, splash(2732, 2732, 560));

  for (const [d, k] of Object.entries(DENSITY)) {
    const icon = 48 * k;
    const layer = 108 * k;
    droid(`mipmap-${d}/ic_launcher.png`, icon, icon, legacy(false), true);
    droid(`mipmap-${d}/ic_launcher_round.png`, icon, icon, legacy(true), true);
    droid(`mipmap-${d}/ic_launcher_foreground.png`, layer, layer, iconSvg({ ground: null, fit: ADAPTIVE_FIT }), true);
    droid(`mipmap-${d}/ic_launcher_monochrome.png`, layer, layer, monochrome, true);
    const [w, h] = PORT[d];
    droid(`drawable-port-${d}/splash.png`, w, h, splash(w, h, w * 0.4), false);
    droid(`drawable-land-${d}/splash.png`, h, w, splash(h, w, w * 0.4), false);
  }
  droid('drawable/splash.png', 480, 320, splash(480, 320, 128), false);
  return list;
}

function problems(bytes, { w, h, alpha }) {
  const head = pngHeader(bytes);
  if (!head) return 'not a PNG';
  if (head.width !== w || head.height !== h) return `${head.width}x${head.height}, not ${w}x${h}`;
  if (!alpha && (head.colorType === 4 || head.colorType === 6)) return 'has an alpha channel';
  return null;
}

const check = process.argv.includes('--check');
const bad = [];
for (const job of jobs()) {
  const short = job.file.replace(/^.*?(Assets\.xcassets|res)\//, '');
  if (!check) {
    const raw = renderSvg(job.drawing, job.w, job.h, { transparent: job.alpha });
    writeFileSync(job.file, job.alpha ? raw : withoutAlpha(raw));
  }
  const problem = existsSync(job.file) ? problems(readFileSync(job.file), job) : 'missing';
  if (problem) bad.push(`${short}: ${problem}`);
  else if (!check) console.log(`wrote ${short}, ${job.w}x${job.h}`);
}
if (bad.length) {
  console.error(bad.join('\n'));
  process.exit(1);
}
console.log(check ? 'phone app logo pictures ok' : 'done');
