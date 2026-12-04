#!/usr/bin/env node
/**
 * Which boxes were really run. A box is proven only by an entry in evidence.json that says what was run, on which commit,
 * when and with what result. It falls back to "never run" when its thing is gone from the product or the evidence is older
 * than STALE_DAYS, and a failing run is a failure, not a gap. "I read the code" is not a kind of run (HOW below).
 *
 *   node scripts/system-test/ledger.mjs             the three numbers and the open boxes by risk
 *   node scripts/system-test/ledger.mjs --gate      exits 1 while a money-or-data or crash box is unproven or failing
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { boxes, NOT_EXTRACTED } from './inventory.mjs';

export const STALE_DAYS = 30;
/** What counts as running it. */
export const HOW = Object.freeze(['full copy of the server', 'installed app in a simulator', 'real phone', 'live, read only', 'live server', 'real outside service']);
const RISKS = ['money-or-data', 'crash', 'experience'];

/** One evidence entry's fault, or null when it can be believed. Pure. */
export function badEvidence(e, now = Date.now()) {
  if (!e || typeof e !== 'object') return 'not an entry';
  if (!HOW.includes(e.how)) return `"${e.how}" is not a way of running it`;
  if (!/^[0-9a-f]{7,40}$/.test(e.commit ?? '')) return 'no commit';
  if (e.ok !== true && e.ok !== false) return 'no result';
  if (typeof e.saw !== 'string' || e.saw.trim().length < 8) return 'does not say what was seen';
  const at = Date.parse(e.at);
  if (!Number.isFinite(at) || at > now + 86_400_000) return 'no date';
  return (now - at) / 86_400_000 > STALE_DAYS ? 'older than 30 days' : null;
}

/** A box nobody can run, with the reason: a sentence, a name and a date, never a blank. It is counted apart, never as proven. */
export function cannotReason(c) {
  return c && typeof c.why === 'string' && c.why.trim().length >= 30 && /^\d{4}-\d\d-\d\d$/.test(c.on ?? '') ? c.why.trim() : null;
}

/** The counts. Pure: `all` from inventory.boxes, `evidence` by box key, `planted` the planted-bug record. */
export function score(all, evidence, planted = [], now = Date.now(), cannot = {}) {
  const rows = all.map((b) => {
    const e = evidence[b.key];
    const why = e ? badEvidence(e, now) : 'never run';
    // A failing run is a failure whatever the list says.
    const listed = why ? cannotReason(cannot[b.key]) : null;
    return { ...b, state: listed ? 'cannot' : why ? 'unproven' : e.ok ? 'proven' : 'FAILING', why: listed ?? why ?? e.saw };
  });
  const by = Object.fromEntries(RISKS.map((r) => [r, { total: 0, proven: 0, failing: 0 }]));
  for (const r of rows) { const b = by[r.risk]; b.total++; if (r.state === 'proven') b.proven++; if (r.state === 'FAILING') b.failing++; }
  const judged = planted.filter((p) => p.caught === true || p.caught === false);
  return { rows, by, total: rows.length, proven: rows.filter((r) => r.state === 'proven').length, cannot: rows.filter((r) => r.state === 'cannot').length, failing: rows.filter((r) => r.state === 'FAILING').length, plantedTried: judged.length, plantedCaught: judged.filter((p) => p.caught).length, plantedMissed: judged.filter((p) => p.caught === false).length, plantedMissedNowCaught: judged.filter((p) => p.caught === false && p.replanted?.caught === true).length };
}

/** Why a build may not be submitted, or null. No planted bug tried is a reason: the test itself is then untested. */
export function gateFault(s) {
  const blocked = s.rows.filter((r) => r.risk !== 'experience' && r.state !== 'proven' && r.state !== 'cannot').length;
  if (blocked) return `${blocked} money, data or crash boxes are not proven`;
  if (s.failing) return `${s.failing} boxes are failing`;
  if (s.plantedTried === 0) return 'no planted bug was tried: nothing shows this test catches anything';
  return null;
}

if (import.meta.main) {
  const root = join(import.meta.dirname, '..', '..');
  const json = (f, none) => (existsSync(join(import.meta.dirname, f)) ? JSON.parse(readFileSync(join(import.meta.dirname, f), 'utf8')) : none);
  const s = score(boxes(root), json('evidence.json', {}), json('planted.json', []), Date.now(), json('cannot.json', {}));
  console.log(`BOXES ${s.total}   PROVEN ${s.proven}   CANNOT BE RUN (reason listed) ${s.cannot}   FAILING ${s.failing}   PLANTED BUGS CAUGHT ${s.plantedCaught} of ${s.plantedTried} the first time${s.plantedMissed ? `; of the ${s.plantedMissed} missed, ${s.plantedMissedNowCaught} caught when planted again` : ''}`);
  for (const r of RISKS) console.log(`  ${r.padEnd(14)} ${s.by[r].proven} of ${s.by[r].total} proven, ${s.by[r].failing} failing`);
  const kinds = new Map();
  for (const r of s.rows) { const k = kinds.get(r.kind) ?? { n: 0, p: 0 }; k.n++; if (r.state === 'proven') k.p++; kinds.set(r.kind, k); }
  for (const [k, v] of kinds) console.log(`  ${k.padEnd(14)} ${v.p} of ${v.n}`);
  for (const r of s.rows.filter((x) => x.state === 'FAILING')) console.log(`FAILING ${r.key}: ${r.why}`);
  console.log('Not covered by any box: ' + NOT_EXTRACTED.join('; ') + '.');
  if (process.argv.includes('--gate')) {
    const why = gateFault(s);
    console.log(why ? `NOT READY: ${why}` : 'READY');
    process.exit(why ? 1 : 0);
  }
}
