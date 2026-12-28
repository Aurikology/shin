/**
 * One press reads the words in front of the camera, on the phone, and hands back the best frame of them (Jamin,
 * 2026-12-26: "people will think it can scan everything and then they will scan a bunch of random things and they
 * will get nothing"). The picture never leaves the phone and no field is ever written to while it reads.
 *
 * It replaced a button on the name step that wrote each frame's words into the name field for 15 seconds: "the text
 * constantly gets inputted into the input field which makes it unusable".
 */
import { packTextReader } from './pack-name.js';
import { sizedLines } from './tag-price.js';

/** A frame is tried this often; the first one at once. */
export const READ_EVERY_MS = 300;
/** Longest wait for a frame with words in it. */
export const READ_MAX_MS = 3500;

/** How long "Read the package" waits for its press. */
export const WORDS_FOR_MS = 60 * 1000;
/**
 * The barcode the next words are about, or null once the shopper has had time to walk away: a shoe box read ten minutes
 * later took the price typed for the first package, and was saved as that barcode's name (D-403).
 */
export const wordsAbout = (about, now = Date.now()) => (about && now - about.at >= 0 && now - about.at <= WORDS_FOR_MS ? about : null);

/** A pack with more lines than this is mostly small print. */
export const MOST_LINES = 24;
/**
 * The lines to ask about, in reading order: all of them, or on a pack covered in small print only the biggest. A 7 kg bag of
 * rice was priced as a $10 bag, its name and size lost among 59 lines of addresses and cooking steps (2026-12-27).
 */
export function mainLines(lines, result) {
  if (!Array.isArray(lines) || lines.length <= MOST_LINES) return lines;
  const size = new Map();
  for (const { text, h } of sizedLines(result)) { const k = text.replace(/\s+/g, ' '); size.set(k, Math.max(h, size.get(k) ?? 0)); }
  if (size.size === 0) return lines;
  const big = new Set(lines.map((l, i) => i).sort((a, b) => (size.get(lines[b]) ?? 0) - (size.get(lines[a]) ?? 0) || a - b).slice(0, MOST_LINES));
  return lines.filter((l, i) => big.has(i));
}

const letters = (lines) => lines.join('').match(/\p{L}/gu)?.length ?? 0;

/** The barcode printed as digits under the bars, when the bars themselves would not read: 12 or 13 digits that check. */
export function printedCode(lines) {
  for (const line of lines ?? []) {
    const digits = String(line).replace(/[\s-]/g, '');
    if (!/^\d{12,13}$/.test(digits)) continue;
    const d = [...digits].reverse().map(Number);
    const sum = d.slice(1).reduce((a, n, i) => a + n * (i % 2 === 0 ? 3 : 1), 0);
    if ((10 - (sum % 10)) % 10 === d[0]) return digits;
  }
  return null;
}

/** Words worth a question about a package whose barcode nobody knows: not only digits, a "best before" or a lone word. */
export const namesSomething = (lines) => (lines ?? []).filter((l) => letters([l]) >= 3).length >= 2;

/** Digits that look like part of a barcode: the shopper is aiming at one, so the bars get their full time. */
export const aimsAtCode = (lines) => (lines ?? []).some((l) => /\d{5,}/.test(String(l).replace(/[\s-]/g, '')) && letters([l]) === 0);

/**
 * Reads until the words stop getting better, or READ_MAX_MS. Resolves `{ lines, result }`, or null when no words
 * were seen. `stop()` ends it at once with null. Null itself when this phone cannot read text. `codeKnown`: the barcode
 * has been read already, so its printed digits do not end the reading.
 */
export function readWords({
  reader = packTextReader({ tickMs: READ_EVERY_MS, firstMs: 0, digits: true }),
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id),
  maxMs = READ_MAX_MS,
  codeKnown = false,
} = {}) {
  if (!reader) return null;
  let best = null;
  let timer = null;
  let finish;
  const done = new Promise((resolve) => {
    finish = (value) => {
      if (!finish) return;
      finish = null;
      clearTimer(timer);
      reader.stop();
      resolve(value);
    };
  });
  timer = setTimer(() => finish?.(best), maxMs);
  reader.start((lines, result) => {
    if (!finish) return;
    // The digits printed under a barcode are the barcode, whatever else is in the frame.
    if (!codeKnown && printedCode(lines)) { finish({ lines, result }); return; }
    const score = letters(lines);
    if (score === 0) return;
    // A second frame that reads no more than the first: the picture has settled.
    const settled = best !== null && score <= best.score * 1.1;
    if (best === null || score > best.score) best = { lines, result, score };
    if (settled) finish(best);
  });
  return { done, stop: () => finish?.(null) };
}
