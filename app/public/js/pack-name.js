/**
 * "Scan the package text" on the name sheet: the name of a product Pexi does not have, read off the package
 * instead of typed (Jamin, 2026-12-25: "shouldn't the user be able to scan the text on the package in order to
 * input it that way instead of typing").
 *
 * It is the on-phone reader (native-text-reader.js) pointed at one job: fill the name field. The picture never
 * leaves the phone, nothing is identified or priced from it, and the words go nowhere until the shopper searches,
 * exactly as if they had typed them. It is not the pick-of-3 that watched the camera all the time (text-match.js),
 * which stays switched off: this one runs only after a tap, and stops by itself.
 */
import { createNativeTextReader, linesFromResult } from './native-text-reader.js';
import { featureOff } from './remote-status.js';

/** A line this share of the tallest line's height, or more, is part of the name; the small print is not. */
export const BIG_SHARE = 0.45;
export const MAX_LINES = 3;
export const MAX_CHARS = 80;
/** It reads for this long after the tap, then stops. */
export const READ_MS = 15000;

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const letters = (s) => (s.match(/\p{L}/gu) ?? []).length;

/** The product's name as printed: the biggest words on the package, in reading order, or '' when there are none. */
export function packName(result) {
  const height = new Map();
  for (const block of Array.isArray(result?.blocks) ? result.blocks : []) {
    for (const line of Array.isArray(block?.lines) ? block.lines : []) {
      const b = line?.boundingBox;
      const h = b ? b.bottom - b.top : NaN;
      const text = clean(line?.text);
      if (Number.isFinite(h) && h > (height.get(text) ?? 0)) height.set(text, h);
    }
  }
  // Three letters or more, and more letters than digits: a weight, a price or a barcode's digits is not a name.
  const named = [...new Set(linesFromResult(result))].filter((s) => letters(s) >= 3 && letters(s) > (s.match(/\d/g) ?? []).length);
  const tallest = Math.max(0, ...named.map((s) => height.get(s) ?? 0));
  const big = tallest > 0 ? named.filter((s) => (height.get(s) ?? 0) >= tallest * BIG_SHARE) : named;
  let name = '';
  for (const s of big.slice(0, MAX_LINES)) {
    const next = name ? `${name} ${s}` : s;
    if (next.length > MAX_CHARS) break;
    name = next;
  }
  return name || clean(big[0]).slice(0, MAX_CHARS).trim();
}

/** The phone's reader, or null: a browser, a build without the plugin, or switched off by the server. */
export function packTextReader(options) {
  return featureOff('packtext') ? null : createNativeTextReader(options);
}

/**
 * One reading at a time. `onName` gets each new name while it reads; `onEnd(found)` runs once when it stops by
 * itself after READ_MS. `stop()` is silent, for the caller that already knows.
 */
export function createPackText({
  reader = packTextReader(),
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id),
} = {}) {
  let timer = null;
  let running = false;
  function stop() {
    if (!running) return;
    running = false;
    clearTimer(timer);
    timer = null;
    reader.stop();
  }
  return {
    running: () => running,
    start({ onName, onEnd }) {
      if (!reader || running) return false;
      running = true;
      let last = '';
      reader.start((_lines, result) => {
        const name = packName(result);
        if (!running || name === '' || name === last) return;
        last = name;
        onName(name);
      });
      timer = setTimer(() => { stop(); onEnd(last !== ''); }, READ_MS);
      return true;
    },
    stop,
  };
}
