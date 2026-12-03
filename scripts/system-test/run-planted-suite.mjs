#!/usr/bin/env node
/**
 * Would the tests that block a deploy catch a planted bug? One bug at a time in a throwaway copy, the typecheck and the
 * test suites are run; a bug is CAUGHT only when a test fails that passed on the clean copy AND fails again on a second
 * run of it alone. (run-planted.mjs called nine bugs caught on timing boxes that had nothing to do with them, 2026-12-03:
 * a catch that does not repeat is noise.)
 *
 *   node scripts/system-test/run-planted-suite.mjs --bugs FILE --out FILE       in a folder with no .git, node_modules in place
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : ''; };
const ROOT = join(import.meta.dirname, '..', '..');
if (existsSync(join(ROOT, '.git'))) { console.error('this edits source files: run it in a throwaway copy'); process.exit(2); }
const bugs = JSON.parse(readFileSync(arg('bugs'), 'utf8'));
const out = [];
const save = () => writeFileSync(arg('out'), JSON.stringify(out, null, 1));
const sh = (cmd, args, cwd) => spawnSync(cmd, args, { cwd, shell: process.platform === 'win32' && cmd === 'npm', encoding: 'utf8', timeout: 25 * 60_000, maxBuffer: 256 * 1024 * 1024 });

const PARTS = ['scripts', 'app', 'price', 'spine', 'catalogue'];
/** Every failing test as `suite > name`; a suite that could not run at all is one name of its own. */
function failing(parts = PARTS) {
  const names = new Map();
  for (const p of parts.filter((x) => x !== 'scripts')) {
    const tc = sh('npm', ['run', '--silent', 'typecheck'], join(ROOT, p));
    if (tc.status !== 0) names.set(`${p} > typecheck`, (tc.stdout + tc.stderr).split('\n').filter((l) => l.includes('error')).slice(0, 1).join('').slice(0, 160));
    const r = sh('npm', ['test', '--silent'], join(ROOT, p));
    const text = `${r.stdout ?? ''}\n${r.stderr ?? ''}`;
    const found = [...text.matchAll(/^\s*✖ (.+?) \([\d.]+ms\)/gm)].map((m) => m[1]).filter((n) => n !== 'failing tests:');
    for (const n of found) names.set(`${p} > ${n}`, '');
    if (found.length === 0 && r.status !== 0) names.set(`${p} > the suite did not finish`, text.slice(-160));
  }
  if (!parts.includes('scripts')) return names;
  const s = sh('node', ['--test', 'scripts/test/*.test.mjs'], ROOT);
  for (const m of `${s.stdout ?? ''}`.matchAll(/^\s*✖ (.+?) \([\d.]+ms\)/gm)) if (m[1] !== 'failing tests:') names.set(`scripts > ${m[1]}`, '');
  return names;
}
/** Does the one test still fail, run alone by name? */
function failsAgain(key) {
  const [p, name] = [key.slice(0, key.indexOf(' > ')), key.slice(key.indexOf(' > ') + 3)];
  if (name === 'typecheck' || name === 'the suite did not finish') return true;
  const cwd = p === 'scripts' ? ROOT : join(ROOT, p);
  const pat = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const files = p === 'scripts' ? ['scripts/test/*.test.mjs'] : p === 'catalogue' ? ['test/**/*.test.ts'] : ['test/*.test.*'];
  const setup = p === 'app' ? ['--test-global-setup=test/setup/global.mjs'] : [];
  const r = sh('node', ['--test', ...setup, `--test-name-pattern=^${pat}$`, ...files], cwd);
  return r.status !== 0 && /✖/.test(r.stdout ?? '');
}

const clean = new Set([...failing().keys()]);
console.log(`clean copy: ${clean.size} failing already (not counted): ${[...clean].slice(0, 6).join(' | ')}`);
for (const b of bugs) {
  const row = { id: b.id, area: b.area, at: new Date().toISOString() };
  const file = join(ROOT, b.file);
  const src = readFileSync(file, 'utf8');
  if (src.split(b.find).length !== 2) { out.push({ ...row, caught: null, by: 'the text is not in this version: not judged' }); save(); console.log(`${b.id} NOT JUDGED`); continue; }
  try {
    writeFileSync(file, src.replace(b.find, () => b.replace));
    // The bug's own package first, and no further than the first catch that repeats: the rest of the hour proves nothing more.
    const own = b.file.split('/')[0];
    const fresh = []; let real = [];
    for (const p of [own, ...PARTS.filter((x) => x !== own)].filter((x) => PARTS.includes(x))) {
      const here = [...failing([p]).keys()].filter((k) => !clean.has(k));
      fresh.push(...here);
      real = here.slice(0, 8).filter((k) => failsAgain(k));
      if (real.length) break;
    }
    out.push({ ...row, caught: real.length > 0, by: real.slice(0, 3).join(' / ') || (fresh.length ? `only failures that did not repeat: ${fresh.slice(0, 2).join(' / ')}` : 'no test failed') });
  } finally {
    writeFileSync(file, src);
  }
  save();
  console.log(`${b.id} ${b.area} ${out.at(-1).caught ? 'CAUGHT' : 'MISSED'} ${out.at(-1).by.slice(0, 200)}`);
}
const judged = out.filter((r) => r.caught !== null);
console.log(`caught ${judged.filter((r) => r.caught).length} of ${judged.length}`);
