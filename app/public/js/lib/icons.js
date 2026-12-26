/**
 * Every icon in the app, one path each on a 24 by 24 box, from Jamin's receipt design (docs/design/receipt-redesign/
 * kit/Prototype/app.js). One weight, round ends, the ink of whatever they sit on. The five after `thanks` are ours,
 * in the same hand, for screens the design does not draw.
 */
/** The design's four-point sparkle, centred on 0 0 and about 42 wide. */
export const STAR = 'M0-24Q3-3 21 0Q3 3 0 24Q-3 3-21 0Q-3-3 0-24Z';

const PATHS = {
  close: 'M6 6l12 12M6 18L18 6',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  down: 'M5 9l7 7 7-7',
  tick: 'M4 12l5 5L20 6',
  tune: 'M3 7h3m4 0h11M3 17h11m4 0h3M10.5 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0zm8 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0z',
  flash: 'M14 2L4 14h7l-1 8L20 10h-7z',
  scan: 'M3 8V5q0-2 2-2h3m8 0h3q2 0 2 2v3m0 8v3q0 2-2 2h-3m-8 0H5q-2 0-2-2v-3M7 8v8m3-8v8m4-8v8m3-8v8',
  history: 'M3 11a9 9 0 1 1 2 7m-2-7V5m0 6h5m4-4v5l3.5 2',
  search: 'M18.2 10.6a7.6 7.6 0 1 1-15.2 0 7.6 7.6 0 1 1 15.2 0zm-2.3 5.3L21 21',
  save: 'M5 5q0-2 2-2h10q2 0 2 2v16l-7-4-7 4z',
  bag: 'M6 7h12q1.5 0 1.6 1.6l1 11q0 1.5-1.6 1.5H5q-1.6 0-1.6-1.5l1-11Q4.5 7 6 7zm2.5 2V6a3.5 3.5 0 0 1 7 0v3',
  edit: 'M15 5l4 4M4 20l5-1L21 7q1-1 0-2l-2-2q-1-1-2 0L5 15z',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0zM12 11v5m0-9v.25',
  chart: 'M5 20v-6m7 6V5m7 15V9',
  reset: 'M3.5 10a9 9 0 1 1 1.1 7M3.5 4v6h6',
  back: 'M9 5h11q2 0 2 2v10q0 2-2 2H9L2 12zM12 9l6 6m0-6-6 6',
  shop: 'M4 11v10h16V11M4 3h16l2 6q-1.6 5-5 1-2.5 4-5 0-2.5 4-5 0-3.4 4-5-1zM10 21v-6h4v6',
  pin: 'M19.5 10c0 5-7.5 12-7.5 12S4.5 15 4.5 10a7.5 7.5 0 0 1 15 0zm-5 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0z',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
  star: 'M12 2l3 6.4 7 1-5 5 1.2 7-6.2-3.5-6.2 3.5 1.2-7-5-5 7-1z',
  receipt: 'M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2zM9 9h6m-6 4h6',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  globe: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0zM2 12h20M12 2q-9 10 0 20 9-10 0-20',
  camera: 'M4 7h3l2-3h6l2 3h3q1.5 0 1.5 1.5v10Q21.5 20 20 20H4q-1.5 0-1.5-1.5v-10Q2.5 7 4 7zm12 6a4 4 0 1 1-8 0 4 4 0 1 1 8 0z',
  share: 'M12 15V3m-4.5 4L12 3l4.5 4M5 12v7q0 2 2 2h10q2 0 2-2v-7',
  trash: 'M4 6h16M9 6V4q0-1 1-1h4q1 0 1 1v2M6 6l1 13q.1 2 2 2h6q1.9 0 2-2l1-13M10 10.5v6m4-6v6',
  thumb: 'M7 11v9H4v-9zm0 0l4-8q2.5 0 2.5 2.5V9H19q2 0 1.7 2l-1.2 7q-.3 2-2.3 2H7',
  keyboard: 'M4 6h16q2 0 2 2v8q0 2-2 2H4q-2 0-2-2V8q0-2 2-2zm2.5 4v.2m3.7-.2v.2m3.7-.2v.2m3.7-.2v.2M8 14.5h8',
  tag: 'M3 4.5Q3 3 4.5 3H12l9 9q1 1 0 2l-7 7q-1 1-2 0L3 12zM7.5 7.5v.2',
  box: 'M12 2.5l8.5 4.7v9.6L12 21.5l-8.5-4.7V7.2zM3.5 7.2L12 12l8.5-4.8M12 12v9.5',
  play: 'M6 3.8q0-1 1-.4l13 8q1 .6 0 1.2l-13 8q-1 .6-1-.4z',
};

export const ICON_NAMES = Object.freeze(Object.keys(PATHS));

/** One icon as an inline svg, always hidden from a screen reader: the control it sits in carries the words. */
export function icon(name, size = 22, { fill = false, weight = 1.95 } = {}) {
  const d = PATHS[name];
  if (!d) throw new Error(`icon: there is no icon called ${JSON.stringify(name)}`);
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="${weight}" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
}

/**
 * The marks drawn around a picture on a coloured field: two sparkles and two dashes on the left, two dashes and two
 * sparkles on the right, as in the design. Decoration, so hidden from a reader; it fills its box and keeps its shape.
 */
export function doodles(cls = 'doodles') {
  const star = (x, y, k) => `<path transform="translate(${x} ${y}) scale(${k})" d="${STAR}"/>`;
  return `<svg class="${cls}" viewBox="0 0 360 220" preserveAspectRatio="xMidYMid meet" aria-hidden="true">`
    + `<g fill="currentColor">${star(66, 106, 0.6)}${star(86, 80, 0.29)}${star(290, 176, 0.5)}${star(264, 200, 0.29)}</g>`
    + '<g fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"><path d="M72 182L92 173M93 201L102 184M222 43L236 24M231 54L254 44"/></g></svg>';
}

/** The percent stamp: a white badge with a toothed edge. `text` is already escaped or plain digits. */
export function stamp(text) {
  const pts = [];
  for (let i = 0; i < 40; i += 1) {
    const r = i % 2 ? 43 : 48;
    const a = (i * Math.PI) / 20;
    pts.push(`${(50 + r * Math.cos(a)).toFixed(1)} ${(50 + r * Math.sin(a)).toFixed(1)}`);
  }
  return `<span class="stamp"><svg viewBox="0 0 100 100" aria-hidden="true"><path d="M${pts.join('L')}Z" fill="#FFFFFF" stroke="#111210" stroke-width="3" stroke-linejoin="round"/></svg>${text}</span>`;
}
