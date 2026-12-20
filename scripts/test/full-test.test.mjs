// The full test must not be able to pass without testing. Each case is a step that lies in one particular way.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { evidenceProof, runStep, steps, verdict } from '../full-test.mjs';

const ROOT = resolve(import.meta.dirname, '..', '..');
const out = mkdtempSync(join(tmpdir(), 'full-test-'));
test.after(() => rmSync(out, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
const say = (code, extra = {}) => ({ id: 'fake', cmd: process.execPath, args: ['-e', code], ms: 20e3, proof: (t) => ({ ok: /ran 5/.test(t), saw: t.trim() || 'nothing' }), ...extra });
const run = (s) => runStep(s, { out, env: process.env });

test('a step that does its work passes', async () => {
  assert.equal((await run(say('console.log("ran 5")'))).state, 'PASS');
});
test('exit 0 without the proof line is a failure', async () => {
  assert.equal((await run(say('console.log("fine")'))).state, 'FAIL');
});
test('the proof line with a bad exit is a failure', async () => {
  assert.equal((await run(say('console.log("ran 5"); process.exit(1)'))).state, 'FAIL');
});
test('a step that hangs is stopped and is a failure', async () => {
  const r = await run(say('setInterval(() => {}, 1000); console.log("ran 5")', { ms: 1500 }));
  assert.equal(r.state, 'FAIL');
  assert.match(r.saw, /without finishing/);
});
test('a program that is not there is a failure', async () => {
  assert.equal((await run(say('', { cmd: 'no-such-program-here' }))).state, 'FAIL');
});
test('a missing need, and exit 2, are never a pass', async () => {
  assert.equal((await run(say('console.log("ran 5")', { needs: () => 'no Mac' }))).state, 'COULD NOT RUN');
  assert.equal((await run(say('console.log("ran 5"); process.exit(2)'))).state, 'COULD NOT RUN');
});
test('a results file with one bad row, or too few rows, or none, is a failure', () => {
  const f = join(out, 'e.json');
  assert.equal(evidenceProof(f, 1)().ok, false);
  writeFileSync(f, JSON.stringify({ a: { ok: true }, b: { ok: false } }));
  assert.equal(evidenceProof(f, 1)().ok, false);
  writeFileSync(f, JSON.stringify({ a: { ok: true } }));
  assert.equal(evidenceProof(f, 2)().ok, false);
  assert.equal(evidenceProof(f, 1)().ok, true);
});
test('the run passes only when every step passed', () => {
  const r = (...s) => verdict(s.map((state) => ({ state }))).code;
  assert.deepEqual([r(), r('PASS'), r('PASS', 'COULD NOT RUN'), r('COULD NOT RUN', 'FAIL')], [2, 0, 2, 1]);
});
test('test counts: zero tests run is not a pass, one failure is not a pass', () => {
  const app = steps({ out, sha: 'abc1234', env: {} }).find((s) => s.id === 'app-tests');
  assert.equal(app.proof('ℹ pass 0\nℹ fail 0\n').ok, false);
  assert.equal(app.proof('ℹ pass 2900\nℹ fail 1\n').ok, false);
  assert.equal(app.proof('# pass 2900\n# fail 0\n').ok, true);
});
test('every script a step names exists, and ids are unique', () => {
  const all = steps({ out, sha: 'abc1234', env: {}, platform: 'darwin' });
  assert.equal(new Set(all.map((s) => s.id)).size, all.length);
  for (const s of all) for (const a of s.args.filter((x) => /^scripts\/.*\.(mjs|mts|sh)$/.test(x) && !x.includes('*'))) assert.ok(existsSync(join(ROOT, a)), `${s.id}: ${a}`);
});
test('without real data or a Mac those steps say so', () => {
  const all = steps({ out, sha: 'abc1234', env: {}, platform: 'linux' });
  for (const id of ['routes', 'settings', 'prices', 'phone', 'iphone-allow', 'walk-en', 'live']) assert.ok(all.find((s) => s.id === id).needs(), id);
});
