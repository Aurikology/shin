/**
 * Pexi's logo, in one place: the wordmark, the smiling receipt, and the colours they are drawn in.
 *
 * The outlines are copied verbatim from Jamin's design files (docs/design/receipt-redesign/kit/Identity,
 * 2026-12-20): Pexi-Ink.svg, Pexi-White.svg and Pexi-Icon.svg. test/brand-art.test.mjs fails if a path here
 * stops matching those files. Everything that shows the logo is drawn from this module:
 *
 *   in the app      the camera's wordmark (wordmarkSvg) and the share card's (drawWordmark)
 *   app/scripts/build-icon.mjs            icon.svg, icon-small.svg, icon-maskable.svg, icon-180.png, icon-512.png
 *   native/scripts/build-brand-images.mjs the iPhone and Android icons and both splash screens
 *   js/legal/document.js                  the hosted terms and privacy pages
 *
 * Pure strings and a canvas helper, no DOM, so the build scripts import it under Node.
 * The wordmark is outlines, so it needs no font.
 */

/** The brand's ink and lime, as the kit's README gives them. */
export const BRAND_INK = '#111210';
export const BRAND_LIME = '#DBFF49';

/* ---------------------------------------------------------------- wordmark */

export const WORDMARK_W = 414;
export const WORDMARK_H = 190;
const WORDMARK_SCALE = 0.965034965034965;

/** The four letters, each with its own shift to the right. All of them lean by the same 7 degrees. */
export const LETTERS = Object.freeze([
  { dx: 0, d: 'M4 48H38V60Q48 45 69 45C99 45 117 69 117 101C117 134 97 157 68 157Q49 157 40 144V188H4ZM39 101C39 137 81 137 81 101C81 65 39 65 39 101Z' },
  { dx: 4, d: 'M229 111H154C156 132 184 136 192 121H228C222 146 199 158 174 158C138 158 117 134 117 102C117 69 139 45 174 45C212 45 233 71 229 111ZM155 90H194C192 66 159 65 155 90Z' },
  { dx: 10, d: 'M211 48H254L271 76L288 48H330L294 100L330 155H287L270 125L251 155H209L248 100Z' },
  { dx: 15, d: 'M330 48H367V155H330Z' },
]);
/** The four-point star: the dot on the i, and the sparkles round the receipt. */
export const STAR = 'M0-24Q3-3 21 0Q3 3 0 24Q-3 3-21 0Q-3-3 0-24Z';
const WORDMARK_STAR = { x: 381, y: 21, scale: 0.87 };
const WORDMARK_STOP = { x: 410, y: 138, r: 16 };

/** The wordmark's shapes, with no <svg> round them. `fill` is any SVG paint. */
export function wordmarkParts(fill = 'currentColor') {
  return `<g transform="scale(${WORDMARK_SCALE})" fill="${fill}" fill-rule="evenodd">`
    + '<g transform="translate(20 0) skewX(-7)">'
    + LETTERS.map((l) => `<path transform="translate(${l.dx} 0)" d="${l.d}"/>`).join('')
    + '</g>'
    + `<path transform="translate(${WORDMARK_STAR.x} ${WORDMARK_STAR.y}) scale(${WORDMARK_STAR.scale})" d="${STAR}"/>`
    + `<circle cx="${WORDMARK_STOP.x}" cy="${WORDMARK_STOP.y}" r="${WORDMARK_STOP.r}"/>`
    + '</g>';
}

/**
 * The wordmark as inline SVG. It takes the text colour of whatever it sits in, so a light surface gives the
 * ink version and a dark one the white version. Decorative by default: pass `label` where it is the only
 * thing naming Pexi.
 */
export function wordmarkSvg({ cls = '', fill = 'currentColor', label = '' } = {}) {
  const name = label ? `role="img" aria-label="${label}"` : 'aria-hidden="true" focusable="false"';
  return `<svg${cls ? ` class="${cls}"` : ''} viewBox="0 0 ${WORDMARK_W} ${WORDMARK_H}" ${name}>${wordmarkParts(fill)}</svg>`;
}

/** Where the letters stand, as a fraction of the wordmark's height: the foot of the e, the x and the i. */
export const WORDMARK_BASELINE = (155 * WORDMARK_SCALE) / WORDMARK_H;

/** The wordmark's width when it is drawn `height` tall. */
export const wordmarkWidth = (height) => (height * WORDMARK_W) / WORDMARK_H;

/**
 * The same wordmark on a canvas (the share card). `x` is its left edge, `baseline` the line the letters stand
 * on, `height` its whole height including the star and the p's tail. Returns the width drawn.
 */
export function drawWordmark(g, { x, baseline, height, color }) {
  const k = (height / WORDMARK_H) * WORDMARK_SCALE;
  g.save();
  g.translate(x, baseline - height * WORDMARK_BASELINE);
  g.scale(k, k);
  g.fillStyle = color;
  g.save();
  g.translate(20, 0);
  g.transform(1, 0, Math.tan((-7 * Math.PI) / 180), 1, 0, 0);
  for (const l of LETTERS) {
    g.save();
    g.translate(l.dx, 0);
    g.fill(new Path2D(l.d), 'evenodd');
    g.restore();
  }
  g.restore();
  g.save();
  g.translate(WORDMARK_STAR.x, WORDMARK_STAR.y);
  g.scale(WORDMARK_STAR.scale, WORDMARK_STAR.scale);
  g.fill(new Path2D(STAR));
  g.restore();
  g.beginPath();
  g.arc(WORDMARK_STOP.x, WORDMARK_STOP.y, WORDMARK_STOP.r, 0, Math.PI * 2);
  g.fill();
  g.restore();
  return wordmarkWidth(height);
}

/* ------------------------------------------------------- the smiling receipt */

/** The receipt's shapes on the icon's own 1024 square, before the 11 degree lean. */
export const RECEIPT = Object.freeze({
  curl: 'M355 113L828 151Q944 165 907 393L754 377Z',
  paper: 'M827 151C727 144 715 568 718 892L644 840L572 885L500 831L427 876L353 822L281 867L211 815L135 852C144 616 170 131 355 113Q392 110 465 120Z',
  eye: 'M0 0C0-71 29-118 64-118C93-118 106-91 106-53L53-15L102 4C93 56 70 97 39 97C10 97-2 53 0 0Z',
  mouth: 'M289 516Q409 586 613 531C552 736 342 729 289 516Z',
  tongue: 'M387 638Q389 591 444 601Q482 589 504 619C468 652 432 663 387 638Z',
  cheeks: 'M271 528Q274 498 307 505M594 519Q631 515 631 546',
});
/** The barcode's bars, left edge and width. */
export const BARS = Object.freeze([
  [249, 12], [270, 22], [301, 8], [318, 27], [354, 13], [376, 7], [392, 16],
  [417, 25], [451, 9], [469, 14], [492, 26], [527, 10], [546, 20], [575, 8],
]);
/** The sparkles: centre and scale. The last is the small one. */
export const SPARKLES = Object.freeze([[110, 182, 1.96], [868, 713, 2.7], [819, 797, 0.93]]);

/**
 * The receipt and its sparkles, on the 1024 square. `barcode` off and `sparkles` fewer is the small version:
 * below about 48 pixels the bars are thinner than a pixel and print as a grey smear.
 */
export function receiptParts({
  ink = BRAND_INK, paper = '#FFFFFF', barcode = true, sparkles = SPARKLES.length, sparkle = ink, outline = 1,
} = {}) {
  const line = (w) => `stroke="${ink}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;
  const eye = (x, y) => `<path transform="translate(${x} ${y}) rotate(8)" d="${RECEIPT.eye}" fill="${ink}"/>`;
  return '<g transform="rotate(-11 512 512)"><g transform="translate(2 0) scale(0.99609375)">'
    + `<path d="${RECEIPT.curl}" fill="${paper}" ${line(35 * outline)}/>`
    + `<path d="${RECEIPT.paper}" fill="${paper}" ${line(36 * outline)}/>`
    + eye(313, 382) + eye(487, 397)
    + `<path d="${RECEIPT.mouth}" fill="${ink}" ${line(15)}/>`
    + `<path d="${RECEIPT.tongue}" fill="${paper}"/>`
    + `<path d="${RECEIPT.cheeks}" fill="none" ${line(14 * outline)}/>`
    + (barcode
      ? `<g transform="rotate(4 420 741)" fill="${ink}">${BARS.map(([x, w]) => `<rect x="${x}" y="713" width="${w}" height="60"/>`).join('')}</g>`
      : '')
    + '</g></g>'
    + SPARKLES.slice(0, sparkles).map(([x, y, s]) => `<path transform="translate(${x} ${y}) scale(${s})" d="${STAR}" fill="${sparkle}"/>`).join('');
}

/**
 * The smallest circle that holds the whole receipt, measured off the drawing above (outline included):
 * what a round mask has to clear. test/brand-art.test.mjs re-measures it from the paths.
 */
export const RECEIPT_CIRCLE = Object.freeze({ x: 541, y: 503, r: 552 });

/** A whole icon as an SVG document. `art` is the fraction of the canvas radius the receipt may fill, for a round mask. */
export function iconSvg({ size = 1024, ground = BRAND_LIME, fit = null, title = 'Pexi', ...receipt } = {}) {
  const inner = receiptParts(receipt);
  const body = fit === null
    ? inner
    : `<g transform="translate(512 512) scale(${((512 * fit) / RECEIPT_CIRCLE.r).toFixed(4)}) translate(${-RECEIPT_CIRCLE.x} ${-RECEIPT_CIRCLE.y})">${inner}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="${size}" height="${size}" role="img" aria-label="${title}">`
    + (ground ? `<rect width="1024" height="1024" fill="${ground}"/>` : '')
    + `${body}</svg>\n`;
}
