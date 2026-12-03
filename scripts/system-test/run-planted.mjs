#!/usr/bin/env node
/**
 * How much does this test miss? Plants bugs, one at a time, in a COPY of the repo and runs the same route test against
 * each. A bug is caught when a box fails that passed on the clean copy, or the server does not start. The bugs are written
 * by someone who has not read the tests, so this is not marking our own homework.
 *
 *   node scripts/system-test/run-planted.mjs --bugs planted.json --clean evidence.json --out planted-result.json
 *        --catalogue FILE --prices FILE --commit SHA     (the run-routes.mjs options)
 *
 * Run it only in a throwaway copy: it edits source files (and puts each one back). It refuses a folder with .git in it. A
 * bug outside the server has no test here yet, and that is a miss, not a skip.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const arg = (n, d = '') => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const ROOT = join(import.meta.dirname, '..', '..');
if (existsSync(join(ROOT, '.git'))) { console.error('this edits source files: run it in a throwaway copy, not in a checkout'); process.exit(2); }
const bugs = JSON.parse(readFileSync(arg('bugs'), 'utf8'));
const clean = JSON.parse(readFileSync(arg('clean'), 'utf8'));
const out = [];
const save = () => writeFileSync(arg('out'), JSON.stringify(out, null, 1));

for (const b of bugs) {
  const row = { id: b.id, area: b.area, what: b.what, commit: arg('commit'), at: new Date().toISOString() };
  if (b.area !== 'server') { out.push({ ...row, caught: false, by: 'no test of this area exists yet' }); save(); continue; }
  const file = join(ROOT, b.file);
  const src = readFileSync(file, 'utf8');
  if (src.split(b.find).length !== 2) { out.push({ ...row, caught: null, by: 'the text is not in this version: not judged' }); save(); continue; }
  const ev = join(tmpdir(), `planted-${b.id}-${process.pid}.json`);
  try {
    writeFileSync(file, src.replace(b.find, () => b.replace));
    const r = spawnSync(process.execPath, ['--no-warnings', join(import.meta.dirname, 'run-routes.mjs'), '--out', ev, '--quick', ...['catalogue', 'prices', 'commit', 'port'].flatMap((n) => (arg(n) ? [`--${n}`, arg(n)] : []))], { encoding: 'utf8', timeout: 40 * 60_000 });
    if (!existsSync(ev)) out.push({ ...row, caught: true, by: `the server did not run: ${(r.stderr ?? '').trim().slice(-160)}` });
    else {
      const got = JSON.parse(readFileSync(ev, 'utf8'));
      const broke = Object.keys(got).filter((k) => clean[k]?.ok === true && got[k].ok === false);
      out.push({ ...row, caught: broke.length > 0, by: broke.slice(0, 3).map((k) => `${k}: ${got[k].saw.slice(0, 90)}`).join(' / ') || 'nothing failed' });
    }
  } finally {
    writeFileSync(file, src);
    rmSync(ev, { force: true });
  }
  save();
  console.log(`${b.id} ${out.at(-1).caught ? 'CAUGHT' : 'MISSED'} ${out.at(-1).by.slice(0, 200)}`);
}
const judged = out.filter((r) => r.caught !== null);
console.log(`caught ${judged.filter((r) => r.caught).length} of ${judged.length}`);
