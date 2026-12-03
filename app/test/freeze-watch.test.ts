/** A server whose event loop is stuck is killed so systemd restarts it; a busy, slow or idle one is left alone. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';

const MODULE = pathToFileURL(fileURLToPath(new URL('../src/freeze-watch.ts', import.meta.url))).href;

/** Runs `body` in a child with the watch on at `limit` ms; what ended it and how long it took. */
function run(limit: number, body: string, watch = true): Promise<{ code: number | null; signal: string | null; err: string; ms: number }> {
  const src = `import { startFreezeWatch } from ${JSON.stringify(MODULE)}; ${watch ? `startFreezeWatch(${limit});` : ''} ${body}`;
  return new Promise((resolve) => {
    const t0 = performance.now();
    const c = spawn(process.execPath, ['--no-warnings', '--input-type=module', '-e', src], { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    c.stderr.on('data', (d) => { err += d; });
    const stop = setTimeout(() => c.kill('SIGKILL'), 20_000);
    c.on('close', (code, signal) => { clearTimeout(stop); resolve({ code, signal, err, ms: performance.now() - t0 }); });
  });
}

const BLOCK = (ms: number) => `setTimeout(() => { const end = Date.now() + ${ms}; while (Date.now() < end) {} setTimeout(() => process.exit(7), 300); }, 1500);`;

test('a stuck event loop is killed and says why; without the watch it stays stuck', async () => {
  const r = await run(2_500, BLOCK(12_000));
  assert.match(r.err, /frozen, restarting it/);
  assert.notEqual(r.code, 7, 'it ran on past the freeze');
  assert.ok(r.ms < 11_000, `took ${r.ms} ms`);
  const off = await run(2_500, BLOCK(6_000), false);
  assert.equal(off.code, 7, 'the fixture itself must come back by itself when nothing watches');
});

test('a long but shorter freeze, an idle server and a busy one are left alone', async () => {
  assert.equal((await run(6_000, BLOCK(3_000))).code, 7, 'a freeze under the limit');
  assert.equal((await run(2_500, 'setTimeout(() => process.exit(7), 6000);')).code, 7, 'idle for longer than the limit');
  assert.equal((await run(2_500, 'const t = Date.now(); const f = () => { if (Date.now() - t > 6000) process.exit(7); const e = Date.now() + 300; while (Date.now() < e) {} setTimeout(f, 0); }; f();')).code, 7, 'busy, but still turning');
});

test('the watch does not keep a finished process running', async () => {
  const r = await run(60_000, '');
  assert.equal(r.code, 0);
  assert.ok(r.ms < 10_000);
});
