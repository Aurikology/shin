/**
 * Pexi's logo, in one place: the mark (a P that is also a price tag with a checkmark), the word, and the colours
 * they are drawn in.
 *
 * The outlines are copied verbatim from Jamin's design files (docs/design/receipt-redesign/kit/Logo, 2026-12-20).
 * test/brand-art.test.mjs fails if a path here stops matching those files. Everything that shows the logo is
 * drawn from this module:
 *
 *   in the app      the camera's word (wordmarkSvg) and the share card's (drawWordmark)
 *   app/scripts/build-icon.mjs            icon.svg, icon-maskable.svg, icon-180.png, icon-512.png, the link preview
 *   native/scripts/build-brand-images.mjs the iPhone and Android icons and both launch screens
 *   js/legal/document.js, docs/store      the hosted support, terms and privacy pages (logoSvg)
 *
 * The receipt character is not the logo and nothing of him is here: he is drawn by js/face-art.js alone.
 *
 * Pure strings and a canvas helper, no DOM, so the build scripts import it under Node.
 * The word is outlines, so it needs no font.
 */

/** The logo's own ink and lime, as the kit's files give them. */
export const BRAND_INK = '#0B0C09';
export const BRAND_LIME = '#DBFF49';

/* -------------------------------------------------------------------- mark */

/** The mark on the kit's 560 square. One path with its check and its tag hole cut out, so any ground shows through. */
export const MARK = 'M67 475L161 157C173 114 208 83 253 79L388 66Q420 63 440 88L481 139Q501 164 492 195L456 309C439 363 392 400 335 400H252L402 233C415 219 391 203 373 218L253 314Q250 317 247 314L218 286C202 271 148 281 161 300L202 355Q204 357 203 360L171 472Q170 476 165 476H68Q67 476 67 475Z M426 130A27 27 0 1 1 372 130A27 27 0 1 1 426 130Z';
export const MARK_SIZE = 560;
/** The mark's own edges, as the kit crops it in Pexi-Mark.svg. */
export const MARK_BOX = Object.freeze({ x: 64, y: 62, w: 435, h: 418 });
/** The smallest circle that holds the whole mark: what a round mask has to clear. brand-art.test.mjs re-measures it. */
export const MARK_CIRCLE = Object.freeze({ x: 253, y: 280, r: 271 });
/** How round the lime tile's corners are in the full logo. */
const TILE_RADIUS = 134;

export const markPath = (fill) => `<path fill="${fill}" fill-rule="evenodd" d="${MARK}"/>`;

/**
 * A whole icon as an SVG document: the mark on a square. `fit` null is the kit's icon exactly. A number draws the
 * mark smaller, inside a circle that is that fraction of the square, for a round mask. `ground` null is see-through.
 */
export function iconSvg({ size = 1024, ground = BRAND_LIME, ink = BRAND_INK, fit = null, title = 'Pexi' } = {}) {
  const mid = MARK_SIZE / 2;
  const art = fit === null
    ? markPath(ink)
    : `<g transform="translate(${mid} ${mid}) scale(${((mid * fit) / MARK_CIRCLE.r).toFixed(4)}) translate(${-MARK_CIRCLE.x} ${-MARK_CIRCLE.y})">${markPath(ink)}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MARK_SIZE} ${MARK_SIZE}" width="${size}" height="${size}" role="img" aria-label="${title}">`
    + (ground ? `<rect width="${MARK_SIZE}" height="${MARK_SIZE}" fill="${ground}"/>` : '')
    + `${art}</svg>\n`;
}

/* -------------------------------------------------------------------- word */

/** The word's box. Its left edge is at -1, because the dot on the i is a hair wider than its stem. */
export const WORDMARK_W = 991;
export const WORDMARK_H = 490;
const WORDMARK_X = -1;

/** p, e, x, i, each with its own shift to the right. The i carries its dot. */
export const LETTERS = Object.freeze([
  { dx: 0, d: 'M0 121Q0 114 7 114H72Q78 114 79 121L81 144C102 119 133 106 168 106C249 106 302 166 302 251C302 334 248 397 168 397C137 397 110 387 92 369V481Q92 488 85 488H7Q0 488 0 481Z M211 251A62.5 63 0 1 1 86 251A62.5 63 0 1 1 211 251Z' },
  { dx: 316, d: 'M294 280H94C101 307 126 324 157 324Q187 324 200 307Q203 302 209 302H286Q293 302 290 310C273 367 221 400 151 400C63 400 0 338 0 252C0 168 63 106 150 106C241 106 299 167 299 254V274Q299 280 294 280Z M92 219H204C199 194 176 176 148 176C120 176 97 194 92 219Z' },
  { dx: 577, d: 'M13 114H102Q108 114 111 119L156 190L202 119Q205 114 211 114H300Q307 114 303 121L210 252L304 386Q310 394 301 394H213Q207 394 204 389L156 315L108 389Q105 394 99 394H7Q0 394 5 386L101 252L9 121Q5 114 13 114Z' },
  { dx: 894, d: 'M0 121Q0 114 7 114H87Q94 114 94 121V387Q94 394 87 394H7Q0 394 0 387Z M95 49A48 48 0 1 1 -1 49A48 48 0 1 1 95 49Z' },
]);

/** The word's shapes with no <svg> round them, their left edge at 0. `fill` is any SVG paint. */
export function wordmarkParts(fill = 'currentColor') {
  return `<g transform="translate(${-WORDMARK_X} 0)" fill="${fill}" fill-rule="evenodd">`
    + LETTERS.map((l) => `<path transform="translate(${l.dx} 0)" d="${l.d}"/>`).join('')
    + '</g>';
}

const nameAttrs = (label) => (label ? `role="img" aria-label="${label}"` : 'aria-hidden="true" focusable="false"');

/**
 * The word as inline SVG. It takes the text colour of whatever it sits in, so a light surface gives the ink
 * version and a dark one the white version. Decorative by default: pass `label` where it is the only thing
 * naming Pexi.
 */
export function wordmarkSvg({ cls = '', fill = 'currentColor', label = '' } = {}) {
  return `<svg${cls ? ` class="${cls}"` : ''} viewBox="0 0 ${WORDMARK_W} ${WORDMARK_H}" ${nameAttrs(label)}>${wordmarkParts(fill)}</svg>`;
}

/** Where the letters stand, as a fraction of the word's height. The p hangs below it. */
export const WORDMARK_BASELINE = 394 / WORDMARK_H;

/** The word's width when it is drawn `height` tall. */
export const wordmarkWidth = (height) => (height * WORDMARK_W) / WORDMARK_H;

/**
 * The same word on a canvas (the share card). `x` is its left edge, `baseline` the line the letters stand on,
 * `height` its whole height including the dot and the p's tail. Returns the width drawn.
 */
export function drawWordmark(g, { x, baseline, height, color }) {
  const k = height / WORDMARK_H;
  g.save();
  g.translate(x, baseline - height * WORDMARK_BASELINE);
  g.scale(k, k);
  g.translate(-WORDMARK_X, 0);
  g.fillStyle = color;
  for (const l of LETTERS) {
    g.save();
    g.translate(l.dx, 0);
    g.fill(new Path2D(l.d), 'evenodd');
    g.restore();
  }
  g.restore();
  return wordmarkWidth(height);
}

/* --------------------------------------------------------------- full logo */

export const LOGO_W = 1628;
export const LOGO_H = 560;

/** The lime tile with the mark, and the word beside it. The tile is the same on light and dark; only the word changes. */
export function logoSvg({ cls = '', fill = 'currentColor', label = '' } = {}) {
  return `<svg${cls ? ` class="${cls}"` : ''} viewBox="0 0 ${LOGO_W} ${LOGO_H}" ${nameAttrs(label)}>`
    + `<rect width="560" height="560" rx="${TILE_RADIUS}" fill="${BRAND_LIME}"/>${markPath(BRAND_INK)}`
    + `<g transform="translate(${638 + WORDMARK_X} 36)">${wordmarkParts(fill)}</g></svg>`;
}
