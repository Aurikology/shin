/**
 * The name on a package, read off the camera on the phone: what the wait says while Pexi prices it, and what the
 * name field starts with when it cannot. The reading itself is words-read.js.
 */
import { createNativeTextReader, linesFromResult } from './native-text-reader.js';
import { featureOff } from './remote-status.js';

/** A line this share of the tallest line's height, or more, is part of the name; the small print is not. */
export const BIG_SHARE = 0.45;
export const MAX_LINES = 3;
export const MAX_CHARS = 80;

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
