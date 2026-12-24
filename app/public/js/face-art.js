/**
 * Pexi, drawn: the smiling till receipt, on one 88 by 88 viewBox, flat vector, no gradients, no filters,
 * no clip paths. 2026-12-20, from Jamin's design files (docs/design/receipt-redesign/kit). It replaces the
 * cyan head with the propeller hat, which is in git history before that date.
 *
 * He is a character inside the screens, never the logo (Jamin, 2026-12-20: the logo is the price-tag P in
 * lib/brand-art.js), and he may still go: every outline of him is in this file. The design gives one small face (the avatar) and five
 * full-body poses, which are pictures (public/img/pexi/). The thirteen moods in three voices here are ours, in
 * that style: a curled receipt with pie-cut eyes, a thin brow, and the till's barcode along its torn edge.
 *
 * `shin.js` reads this module to render a face inline and to morph one in place; `scripts/build-faces.mjs`
 * writes the standalone files under `public/faces/<who>/<state>.svg` from it.
 *
 * Colour rules:
 *   - Every STROKE is `currentColor`, and the app sets that to the one ink (`--face-ink`, the same value as
 *     INK_DEFAULT; faces.test.mjs holds the two equal). Pexi is black on white in both themes and on every
 *     verdict colour: the paper is always white, so a light ink would erase him.
 *   - Lime and lavender are props only (a sparkle, a coin), never the paper.
 *
 * What tells the three voices apart at 28 px, where a brow is a third of a pixel: Warm's eyes are tall and wide
 * open and the mouth curves; Deadpan's are cut level at half height behind a pair of round glasses; Blunt's are
 * cut on a slant by a heavy brow.
 */
import { STAR } from './lib/icons.js';

export const INK_DEFAULT = '#111210';
const LIME = '#DBFF49';
const PAPER = '#FFFFFF';
const LAVENDER = '#D7CAFF';
/** The ground behind a small round Pexi, one per voice: the same three the voice picker uses. */
export const DISCS = Object.freeze({ warm: LAVENDER, deadpan: '#BFDDFF', blunt: '#FFAB95' });

const n = (v) => String(Math.round(v * 100) / 100);
const ink = (w) => `stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;

/* ------------------------------------------------------------------ paper */

/** The receipt's shapes on the design's own 1024 square, before the 11 degree lean (kit/Identity). */
const RECEIPT = Object.freeze({
  curl: 'M355 113L828 151Q944 165 907 393L754 377Z',
  paper: 'M827 151C727 144 715 568 718 892L644 840L572 885L500 831L427 876L353 822L281 867L211 815L135 852C144 616 170 131 355 113Q392 110 465 120Z',
  mouth: 'M289 516Q409 586 613 531C552 736 342 729 289 516Z',
  tongue: 'M387 638Q389 591 444 601Q482 589 504 619C468 652 432 663 387 638Z',
  cheeks: 'M271 528Q274 498 307 505M594 519Q631 515 631 546',
});
/** The barcode's bars, left edge and width. */
const BARS = Object.freeze([
  [249, 12], [270, 22], [301, 8], [318, 27], [354, 13], [376, 7], [392, 16],
  [417, 25], [451, 9], [469, 14], [492, 26], [527, 10], [546, 20], [575, 8],
]);

/* Everything inside the head is drawn in those 1024 units, leaning 11 degrees. */
const SHEET = 'translate(43.4 45.6) rotate(-11) scale(0.0735) translate(-512 -506)';

function disc(who) {
  return `<circle class="face-disc" cx="44" cy="44" r="44" fill="${DISCS[who] ?? DISCS.deadpan}"/>`;
}

/** The curl at the top of the receipt. `droop` lets it sag (asleep) or stand (angry). */
const curl = (droop = 0) => `<g class="face-hat"><path${droop ? ` transform="rotate(${droop} 780 150)"` : ''} d="${RECEIPT.curl}" fill="${PAPER}" ${ink(38)}/></g>`;

const sheet = () => `<path class="face-skull" d="${RECEIPT.paper}" fill="${PAPER}" ${ink(38)}/>`;

/** The till's barcode. `lift` raises it a little: the chest out, on a proud or happy Pexi. */
const body = (lift = 0) => `<g class="face-body"${lift ? ` transform="translate(0 ${-lift})"` : ''}><g transform="rotate(4 420 741)">`
  + `<path d="${BARS.map(([x, w]) => `M${x} 708h${w}v66h-${w}Z`).join('')}" fill="currentColor"/></g></g>`;

/* ------------------------------------------------------------------- eyes */

const EYE_L = { cx: 362, cy: 388 };
const EYE_R = { cx: 548, cy: 400 };

/**
 * One pie-cut eye: an upright ellipse with a wedge out of it. The wedge points where he is looking, so `look`
 * (degrees, 0 is right, clockwise) is the whole glance.
 *
 * `lid` is how much of the eye the upper lid covers, 0 to 1, and `slant` tips the lid's edge, inner end down.
 * A lid is a patch of paper with an inked edge, so it needs no clip path.
 */
function eye({ cx, cy }, { rx = 56, ry = 104, look = 12, cut = 24, lid = 0, slant = 0, side = 1 } = {}) {
  const at = (deg) => {
    const a = (deg * Math.PI) / 180;
    return `${n(cx + rx * Math.cos(a))} ${n(cy + ry * Math.sin(a))}`;
  };
  const out = [`<path d="M${n(cx - rx * 0.12)} ${n(cy)}L${at(look + cut)}A${rx} ${ry} 0 1 1 ${at(look - cut)}Z" fill="currentColor"/>`];
  if (lid > 0) {
    const y = cy - ry + 2 * ry * lid;
    const w = rx + 18;
    const inner = y + slant;
    const outer = y - slant;
    const [yl, yr] = side < 0 ? [outer, inner] : [inner, outer];
    out.push(`<path d="M${n(cx - w)} ${n(yl)}L${n(cx + w)} ${n(yr)}V${n(cy - ry - 20)}H${n(cx - w)}Z" fill="${PAPER}"/>`);
    out.push(`<path d="M${n(cx - w)} ${n(yl)}L${n(cx + w)} ${n(yr)}" fill="none" ${ink(24)}/>`);
  }
  return out.join('');
}
const eyes = (o = {}) => eye(EYE_L, { ...o, side: -1 }) + eye(EYE_R, { ...o, side: 1 });

/** Closed eyes: `up` is the arch of a smile, otherwise the sag of sleep. */
function shut(up, { span = 62, depth = 62, weight = 26 } = {}) {
  const one = ({ cx, cy }) => `M${n(cx - span)} ${n(cy + (up ? 22 : -6))}Q${n(cx)} ${n(cy + (up ? 22 - depth * 1.7 : depth))} ${n(cx + span)} ${n(cy + (up ? 22 : -6))}`;
  return `<path d="${one(EYE_L)}${one(EYE_R)}" fill="none" ${ink(weight)}/>`;
}

/** Deadpan's glasses: two round lenses and a bridge, low on the eyes as in the design. */
const GLASSES = `<path d="M${EYE_L.cx - 80} ${EYE_L.cy + 34}a80 80 0 1 0 160 0a80 80 0 1 0-160 0ZM${EYE_R.cx - 80} ${EYE_R.cy + 34}a80 80 0 1 0 160 0a80 80 0 1 0-160 0Z"`
  + ` fill="none" ${ink(17)}/><path d="M${EYE_L.cx + 80} ${EYE_L.cy + 26}Q${(EYE_L.cx + EYE_R.cx) / 2} ${EYE_L.cy + 4} ${EYE_R.cx - 80} ${EYE_R.cy + 26}" fill="none" ${ink(17)}/>`;

/* ------------------------------------------------------------------ brows */

/**
 * Two brows, each three points. Every brow in the file is `M Q M Q` and nothing else: face.css moves `d` between
 * two moods, and a browser only glides between paths with the same commands.
 */
const brows = ([ax, ay, bx, by, cx, cy], [dx, dy, ex, ey, fx, fy], w) => `<path d="M${ax} ${ay}Q${bx} ${by} ${cx} ${cy}M${dx} ${dy}Q${ex} ${ey} ${fx} ${fy}" fill="none" ${ink(w)}/>`;
/** Soft arches. `l` and `r` lift each brow, `in_` raises the inner ends (worry, hope) or lowers them (doubt). */
const arch = (w, l = 0, r = 0, in_ = 0) => brows(
  [304, 246 - l, 348, 196 - l, 414, 232 - l - in_],
  [504, 240 - r - in_, 570, 206 - r, 612, 262 - r], w);
/** Straight and level. */
const level = (w, l = 0, r = 0) => brows([296, 254 - l, 355, 250 - l, 416, 258 - l], [494, 266 - r, 556, 266 - r, 616, 276 - r], w);
/** A scowl: inner ends down. `d` is how hard. */
const scowl = (w, d = 60) => brows([280, 262 - d * 0.7, 348, 262 - d * 0.2, 428, 272 + d * 0.55], [490, 278 + d * 0.55, 566, 276 - d * 0.2, 634, 284 - d * 0.7], w);

/* ----------------------------------------------------------------- mouths */

const line = (d, w = 26) => `<path d="${d}" fill="none" ${ink(w)}/>`;
const MOUTH = {
  /** The logo's open smile. `k` scales it about its own middle. */
  grin: (k = 1) => `<g transform="translate(451 590) scale(${k}) translate(-451 -590)"><path d="${RECEIPT.mouth}" fill="currentColor" ${ink(15)}/>`
    + `<path d="${RECEIPT.tongue}" fill="${PAPER}"/><path d="${RECEIPT.cheeks}" fill="none" ${ink(16)}/></g>`,
  /** A closed smile, with the logo's cheek ticks when it is a real one. */
  smile: (half = 112, depth = 92, cheeks = true) => line(`M${451 - half} 566Q451 ${566 + depth * 1.6} ${451 + half} 574`)
    + (cheeks ? line(`M${451 - half - 18} 578Q${451 - half - 14} 552 ${451 - half + 16} 556M${451 + half - 14} 562Q${451 + half + 20} 560 ${451 + half + 20} 588`, 16) : ''),
  flat: (half = 92, y = 596) => line(`M${451 - half} ${y - 5}L${451 + half} ${y + 5}`),
  aside: (half = 92, tilt = 24) => line(`M${451 - half} ${596 + tilt}Q${451 + half * 0.3} ${600 + tilt * 0.3} ${451 + half} ${596 - tilt}`),
  frown: (half = 100, depth = 60) => line(`M${451 - half} 628Q451 ${628 - depth * 1.7} ${451 + half} 636`),
  /** A small open mouth: a question, or a breath in. */
  o: (rx = 38, ry = 46) => `<ellipse cx="451" cy="600" rx="${rx}" ry="${ry}" fill="currentColor"/><path d="M${451 - rx * 0.55} ${n(600 + ry * 0.62)}Q451 ${n(600 + ry * 0.1)} ${451 + rx * 0.55} ${n(600 + ry * 0.62)}Q451 ${n(600 + ry * 1.06)} ${451 - rx * 0.55} ${n(600 + ry * 0.62)}Z" fill="${PAPER}"/>`,
  /** Blunt out loud: the design's shouting mouth, corners down. */
  shout: (k = 1) => `<g transform="translate(451 596) scale(${k}) translate(-451 -596)"><path d="M352 660Q360 520 462 516Q560 522 560 668Q520 640 470 648Q400 652 352 660Z" fill="currentColor" ${ink(15)}/>`
    + `<path d="M402 636Q430 590 470 604Q508 600 524 636Q470 626 402 636Z" fill="${PAPER}"/></g>`,
  /** Three dots, for `thinking`: face.css animates exactly three circles. */
  dots: (gap = 74, r = 23) => [-1, 0, 1].map((i) => `<circle cx="${451 + i * gap}" cy="${598 + i * 4}" r="${r}" fill="currentColor"/>`).join(''),
};

/* ------------------------------------------------------------------ props */

/* Drawn on the 88 box itself, in the corners the receipt leaves. */
const spark = (x, y, k, fill = 'currentColor') => `<path transform="translate(${x} ${y}) scale(${k})" d="${STAR}" fill="${fill}"${fill === 'currentColor' ? '' : ' stroke="currentColor" stroke-width="5" stroke-linejoin="round"'}/>`;
const dash = (d, w = 2.6) => `<path d="${d}" fill="none" ${ink(w)}/>`;
const PROPS = {
  oneSpark: spark(10, 15, 0.17),
  sparks: spark(9.5, 16, 0.2, LIME) + spark(79, 64, 0.17) + spark(73, 73, 0.075),
  party: spark(9, 17, 0.24, LIME) + spark(79.5, 62, 0.22, LIME) + dash('M20 5.5L22.4 9.6M8.5 33L4.4 34.4'),
  burst: dash('M8.6 13.5L14.2 18.2M17.6 5.2L20.4 11.4M3.8 24.4L10.4 26', 3.2),
  query: dash('M4.8 14.6C4.8 5.6 18 6.2 16.2 14.2C15.4 18 10.8 17.8 10.6 22.6') + '<circle cx="10.4" cy="28.6" r="1.9" fill="currentColor"/>',
  sweat: '<path d="M9.5 20.5C14.6 28 13.4 33.2 9.4 33.2C5.2 33.2 4.6 28 9.5 20.5Z" fill="#BFDDFF" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>',
  ring: dash('M7 14.6C4.6 19 4.6 24 7 28.4M12 17.4C10.6 20 10.6 23 12 25.6'),
  // D-349: off the paper, so the zZ takes the page's text colour (face.css .face-zed) or it vanishes in dark.
  zed: `<g class="face-zed">${dash('M4.8 17.6H13.4L4.8 27.4H13.4')}${dash('M15.2 7.6H20.6L15.2 13.8H20.6', 2.1)}</g>`,
  tick: `<circle cx="11.6" cy="17" r="8" fill="${LIME}" stroke="currentColor" stroke-width="2.4"/>` + dash('M7.9 17.2L10.6 20L15.4 14.4'),
  coin: `<circle cx="12.2" cy="18" r="9" fill="${LIME}" stroke="currentColor" stroke-width="2.6"/>${spark(12.2, 18, 0.13)}` + spark(79.5, 64, 0.16),
};

/* ----------------------------------------------------- the thirteen moods */

/**
 * Each mood names its parts. `pose` is a transform on the whole receipt, `lift` raises the barcode, `droop`
 * turns the curl, `extras` are the props in the corners.
 */
const dEyes = (o = {}) => eyes({ lid: 0.42, ...o }) + GLASSES;
const dShut = (up) => shut(up, { span: 54, depth: 40, weight: 22 }) + GLASSES;
export const DEADPAN = {
  idle: { brows: arch(17, 0, 0), eyes: dEyes(), mouth: MOUTH.flat(74) },
  thinking: { brows: arch(17, 24, 0), eyes: dEyes({ look: -62, lid: 0.3 }), mouth: MOUTH.dots() },
  asking: { pose: 'rotate(-7 44 48)', brows: arch(17, 40, 0), eyes: dEyes({ lid: 0.34 }), mouth: MOUTH.o(28, 34), extras: PROPS.query },
  good: { brows: arch(17, 14, 14), eyes: dEyes({ lid: 0.34 }), mouth: MOUTH.smile(84, 44, false), extras: PROPS.oneSpark },
  delighted: { brows: arch(17, 34, 34), eyes: dEyes({ lid: 0.12 }), mouth: MOUTH.smile(112, 84), extras: PROPS.sparks },
  fair: { brows: level(18), eyes: dEyes({ lid: 0.46 }), mouth: MOUTH.flat(104) },
  walk: { brows: arch(18, -8, 34), eyes: dEyes({ lid: 0.54, look: 170 }), mouth: MOUTH.aside(92, 26) },
  angry: { brows: scowl(22, 34), eyes: dEyes({ lid: 0.56, slant: 14 }), mouth: MOUTH.frown(88, 44), extras: PROPS.burst },
  unknown: { brows: level(18), eyes: dEyes({ lid: 0.6 }), mouth: MOUTH.flat(56) },
  pleased: { lift: 6, brows: arch(17, 22, 22), eyes: dShut(true), mouth: MOUTH.smile(80, 46, false), extras: PROPS.tick },
  nudging: { pose: 'rotate(5 44 48)', brows: arch(17, 0, 40), eyes: dEyes({ look: 190, lid: 0.36 }), mouth: MOUTH.flat(62), extras: PROPS.ring },
  asleep: { pose: 'translate(0 2) rotate(5 44 48)', droop: 1.5, brows: level(17, -14, -14), eyes: dShut(false), mouth: MOUTH.flat(46, 612), extras: PROPS.zed },
  proud: { pose: 'translate(0 -1)', lift: 10, brows: arch(17, 36, 36), eyes: dShut(true), mouth: MOUTH.smile(104, 66), extras: PROPS.coin },
};

const wEyes = (o = {}) => eyes({ rx: 60, ry: 116, ...o });
const wShut = (up) => shut(up, { span: 68, depth: 74, weight: 28 });
export const WARM = {
  idle: { brows: arch(15, 22, 22), eyes: wEyes(), mouth: MOUTH.smile(108, 74) },
  thinking: { brows: arch(15, 40, 18), eyes: wEyes({ look: -58 }), mouth: MOUTH.dots(80) },
  asking: { pose: 'rotate(-10 44 48)', brows: arch(15, 44, 24, 12), eyes: wEyes({ look: -20 }), mouth: MOUTH.o(36, 44), extras: PROPS.query },
  good: { lift: 6, brows: arch(15, 30, 30), eyes: wEyes(), mouth: MOUTH.grin(0.86), extras: PROPS.oneSpark },
  delighted: { pose: 'translate(0 -1)', lift: 10, brows: arch(15, 44, 44), eyes: wEyes({ ry: 122 }), mouth: MOUTH.grin(1.12), extras: PROPS.party },
  fair: { brows: arch(15, 14, 14), eyes: wEyes(), mouth: MOUTH.smile(84, 34, false) },
  walk: { brows: arch(16, 10, 10, 34), eyes: wEyes({ look: 120 }), mouth: MOUTH.frown(76, 34), extras: PROPS.sweat },
  angry: { brows: arch(18, 4, 4, 52), eyes: wEyes({ ry: 122, look: 60 }), mouth: MOUTH.o(54, 62), extras: PROPS.burst },
  unknown: { brows: arch(16, 16, 16, 22), eyes: wEyes({ lid: 0.24 }), mouth: MOUTH.smile(58, 22, false) },
  pleased: { lift: 8, brows: arch(15, 34, 34), eyes: wShut(true), mouth: MOUTH.smile(112, 92), extras: PROPS.tick },
  nudging: { pose: 'rotate(8 44 48)', brows: arch(15, 26, 48), eyes: wEyes({ look: 172 }), mouth: MOUTH.smile(92, 58), extras: PROPS.ring },
  asleep: { pose: 'translate(0 2) rotate(7 44 48)', droop: 2, brows: arch(15, 0, 0), eyes: wShut(false), mouth: MOUTH.smile(50, 24, false), extras: PROPS.zed },
  proud: { pose: 'translate(0 -1.5)', lift: 14, brows: arch(15, 46, 46), eyes: wShut(true), mouth: MOUTH.grin(1), extras: PROPS.coin },
};

const bEyes = (o = {}) => eyes({ rx: 58, ry: 96, lid: 0.3, slant: 26, ...o });
const bShut = (up) => shut(up, { span: 58, depth: 30, weight: 32 });
export const BLUNT = {
  idle: { brows: scowl(30, 30), eyes: bEyes(), mouth: MOUTH.aside(84, 12) },
  thinking: { brows: scowl(30, 44), eyes: bEyes({ look: -48, lid: 0.26 }), mouth: MOUTH.dots(68, 26) },
  asking: { pose: 'rotate(-5 44 48)', brows: scowl(30, 16), eyes: bEyes({ lid: 0.2, slant: 14 }), mouth: MOUTH.o(40, 34), extras: PROPS.query },
  good: { brows: scowl(30, 10), eyes: bEyes({ lid: 0.26, slant: 12 }), mouth: MOUTH.aside(104, 34), extras: PROPS.oneSpark },
  delighted: { lift: 4, brows: scowl(30, 4), eyes: bEyes({ lid: 0.14, slant: 10 }), mouth: MOUTH.grin(0.94), extras: PROPS.sparks },
  fair: { brows: scowl(30, 22), eyes: bEyes({ lid: 0.38, slant: 14 }), mouth: MOUTH.flat(96) },
  walk: { brows: scowl(32, 62), eyes: bEyes({ lid: 0.34, slant: 34, look: 176 }), mouth: MOUTH.frown(100, 54) },
  angry: { pose: 'rotate(-3 44 48)', droop: -6, brows: scowl(36, 84), eyes: bEyes({ lid: 0.3, slant: 46 }), mouth: MOUTH.shout(1.12), extras: PROPS.burst },
  unknown: { brows: scowl(30, 6), eyes: bEyes({ lid: 0.52, slant: 0 }), mouth: MOUTH.flat(70) },
  pleased: { lift: 5, brows: scowl(30, 8), eyes: bShut(true), mouth: MOUTH.aside(98, 28), extras: PROPS.tick },
  nudging: { pose: 'rotate(4 44 48)', brows: scowl(30, 36), eyes: bEyes({ look: 188, lid: 0.28 }), mouth: MOUTH.flat(80), extras: PROPS.ring },
  asleep: { pose: 'translate(0 2) rotate(3 44 48)', droop: 1, brows: scowl(28, 18), eyes: bShut(false), mouth: MOUTH.frown(50, 18), extras: PROPS.zed },
  proud: { pose: 'translate(0 -1)', lift: 10, brows: scowl(30, 0), eyes: bShut(true), mouth: MOUTH.grin(0.84), extras: PROPS.coin },
};

/** The sets a personality can have. All three define all thirteen moods themselves; faces.test.mjs fails otherwise. */
export const FACE_SETS = { deadpan: DEADPAN, warm: WARM, blunt: BLUNT };

/** The state names, in the contract's order (docs/design/AVATAR.md section 6). */
export const FACE_STATES = Object.keys(DEADPAN);

/** The parts of one face, for `morphFace` to swap in place. An unknown mood is `fair`, never a blank. */
export function faceParts(who, state) {
  const set = FACE_SETS[who] ?? DEADPAN;
  const s = set[state] ?? DEADPAN.fair;
  return {
    pose: s.pose ?? '',
    body: body(s.lift ?? 0),
    hat: curl(s.droop ?? 0),
    brows: s.brows,
    eyes: s.eyes,
    mouth: s.mouth,
    extras: s.extras ?? '',
  };
}

/** Everything inside the `<svg>`; the root element is the caller's. */
export function faceInner(who, state) {
  const p = faceParts(who, state);
  return `${disc(who)}
  <g class="face-head"${p.pose ? ` transform="${p.pose}"` : ''}><g transform="${SHEET}">
    ${p.hat}
    ${sheet()}
    ${p.body}
    <g class="face-eyes">${p.eyes}</g>
    <g class="face-brows">${p.brows}</g>
    <g class="face-mouth">${p.mouth}</g>
  </g></g>
  <g class="face-extras">${p.extras}</g>`;
}

/**
 * A standalone SVG document for one mood. It names which face it is (`data-who`, `data-state`, a title of the two)
 * and carries no accessible name in any language: the file cannot know who is reading, so whoever embeds it says.
 */
export function standaloneSvg(who, state) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 88 88" width="88" height="88" color="${INK_DEFAULT}" role="img" data-who="${who}" data-state="${state}">
  <title>Pexi ${who} ${state}</title>
  ${faceInner(who, state)}
</svg>
`;
}
