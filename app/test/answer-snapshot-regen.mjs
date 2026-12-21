/**
 * Regenerates snapshots/answer-sheets.json, as answer-snapshot.test.mjs says a deliberate sheet change must:
 * the same fixtures, the current camera.js, Date.now pinned to FIXED_NOW. Run: node test/answer-snapshot-regen.mjs
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const cell = new Map();
globalThis.localStorage = {
  getItem: (k) => (cell.has(k) ? cell.get(k) : null),
  setItem: (k, v) => cell.set(k, String(v)),
  removeItem: (k) => cell.delete(k),
};

const { renderAll, FIXED_NOW } = await import('./answer-snapshot-fixtures.mjs');
const cam = await import('../public/js/screens/camera.js');
const realNow = Date.now;
Date.now = () => FIXED_NOW;
let out;
try { out = renderAll(cam); } finally { Date.now = realNow; }
writeFileSync(fileURLToPath(new URL('./snapshots/answer-sheets.json', import.meta.url)), `${JSON.stringify(out, null, 2)}\n`);
console.log(`wrote ${Object.keys(out).length} sheets`);
