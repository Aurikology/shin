#!/usr/bin/env node
/**
 * Starts the server copy with each setting unset, valid and garbage. A bad value may be ignored or may refuse to start
 * with a line that names the setting; it may not crash later, freeze, or start a server that does not answer.
 *
 *   node scripts/system-test/run-settings.mjs --catalogue FILE --prices FILE --commit SHA --out FILE [--port 4198] [--only A,B]
 */
import { writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { start, stop, send, arg, bad, resultBook } from './copy.mjs';

const { SETTINGS } = await import('../../settings/src/index.ts');
const GARBAGE = ['\u{1F600}not-a-value', '-1', '9'.repeat(40)];
/** Settings that name a place to put data, or the port's own plumbing: the copy needs its own, so garbage there is tried as a path. */
const book = resultBook(arg('commit'));

/** A value the setting's own description allows, read from its default text. */
const VALID = { PORT: '4321', SHIN_REQUIRE_DB: 'catalogue' };
function valid(row) {
  if (VALID[row.env]) return VALID[row.env];
  const d = row.default;
  const quoted = /'([^']+)'/.exec(d)?.[1];
  if (row.secret) return 'test-secret-value-0123456789';
  if (quoted && !quoted.includes('/')) return quoted;
  return /(\d+)/.exec(d)?.[1] ?? 'on';
}

async function tryStart(extra) {
  let s;
  try {
    s = await start('empty', { extra });
  } catch (err) {
    return { started: false, text: err.message };
  }
  try {
    const answers = [];
    for (const path of ['/api/health', '/api/app-status', '/api/search?q=milk&limit=3', '/api/identify?gtin=0068100058611', '/']) answers.push([path, await send({ method: 'GET', path, headers: { 'x-shin-device': 'st-settings', 'x-shin-device-key': 'k'.repeat(32) } })]);
    const faults = answers.map(([p, r]) => { const w = bad(r); return w ? `${p}: ${w}` : null; }).filter(Boolean);
    if (s.ended) faults.push(s.ended);
    return { started: true, faults };
  } finally { await stop(s); }
}

/* PORT unset means the server's own 4173 (copy.mjs). On a machine whose own Pexi server holds 4173 (the Mac, 2026-12-21)
   that case can only ever say "port taken", so it is said, not counted either way. */
const portFree = (port) => new Promise((done) => { const t = createServer(); t.once('error', () => done(false)); t.listen(port, '127.0.0.1', () => t.close(() => done(true))); });

const ONLY = (arg('only') ?? '').split(',').filter(Boolean);
for (const row of SETTINGS.filter((r) => ONLY.length === 0 || ONLY.includes(r.env))) {
  const cases = [['unset', [undefined]], ['valid', [valid(row)]], ['garbage value', GARBAGE]];
  for (const [condition, values] of cases) {
    if (row.env === 'PORT' && condition === 'unset' && !(await portFree(4173))) { console.log('NOT PROVEN PORT | unset | 4173, the default, is held by another server on this machine'); continue; }
    const said = [];
    let ok = true;
    for (const v of values) {
      const r = await tryStart({ [row.env]: v });
      if (r.started && r.faults.length) { ok = false; said.push(`${String(v).slice(0, 12)}: ${r.faults[0]}`); }
      else if (r.started) said.push(`${String(v).slice(0, 12)}: five pages answered`);
      else {
        const named = r.text.includes(row.env);
        if (condition !== 'garbage value' || !named) ok = false;
        said.push(`${String(v).slice(0, 12)}: did not start${named ? ', and said which setting' : `: ${r.text.slice(-160)}`}`);
      }
    }
    book.record('setting', row.env, condition, ok, said.join('; '));
  }
}
writeFileSync(arg('out'), JSON.stringify(book.evidence, null, 1));
console.log(`${Object.keys(book.evidence).length} results, ${book.failures()} failed`);
process.exit(book.failures() ? 1 : 0);
