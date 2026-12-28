#!/usr/bin/env node
/**
 * The checks the server runs on a push (gateJobs, mac/deploy/lib.mjs), here, before the push. 2026-12-28: a push that had
 * passed the app tests, the typecheck and the screen tests was refused by the server, because scripts/test was red and nobody
 * had run it. Also runs the screen tests (app/test/ux), which the server does not.
 *
 *   node scripts/server-gate.mjs [--lanes 3] [--out <dir>] [--only <part of a job's name>]
 *
 * The app suite is cut in three parts and runs before everything else, as on the server: it fails when a real data file changes
 * during the run, and the catalogue tests touch two. Each lane runs one job at a time, two or three test files at once (about
 * 1.5 GB at the worst); with every core at work the catalogue's timing tests fail on this PC. Exit 0 only when every job is green.
 */
import { spawn } from 'node:child_process';
import { createWriteStream, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { gateJobs } from '../mac/deploy/lib.mjs';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const { values: args } = parseArgs({ options: { lanes: { type: 'string', default: '3' }, out: { type: 'string' }, only: { type: 'string' } } });
const OUT = args.out ? resolve(args.out) : mkdtempSync(join(tmpdir(), 'pexi-server-gate-'));
mkdirSync(OUT, { recursive: true });

const g = gateJobs({ test: 30 * 60e3, typecheck: 5 * 60e3, pkgTest: 12 * 60e3, scriptTest: 40 * 60e3 });
const app = ['--test', '--test-global-setup=test/setup/global.mjs', '--test-concurrency=2'];
const quiet = (j) => (j.name === 'catalogue tests' ? { ...j, cmd: 'node', args: ['--test', '--test-concurrency=3', 'test/*.test.ts'] } : j);
const wanted = (j) => !args.only || j.name.includes(args.only);
const first = [
  ...[3, 1, 2].map((i) => ({ name: `app tests ${i} of 3`, cwd: 'app', cmd: 'node', args: [...app, `--test-shard=${i}/3`, 'test/*.test.{ts,mjs}'], t: g.first.t })),
].filter(wanted);
const rest = [
  ...g.rest.map(quiet).sort((a, b) => /mac-test/.test(b.name) - /mac-test/.test(a.name)),
  { name: 'app screen tests', cwd: 'app', cmd: 'node', args: [...app, 'test/ux/*.test.mjs'], t: g.first.t },
].filter(wanted);
const jobs = [...first, ...rest];
if (!jobs.length) { console.error(`no job is called ${args.only}`); process.exit(2); }

function run(job) {
  return new Promise((done) => {
    const t0 = Date.now();
    const log = join(OUT, `${job.name.replace(/[^a-z0-9]+/gi, '-')}.log`);
    const file = createWriteStream(log);
    const npm = job.cmd === 'npm' && process.platform === 'win32';
    const child = npm
      ? spawn(`npm ${job.args.join(' ')}`, { cwd: join(ROOT, job.cwd), shell: true })
      : spawn(job.cmd === 'node' ? process.execPath : job.cmd, job.args, { cwd: join(ROOT, job.cwd) });
    let out = '';
    for (const s of [child.stdout, child.stderr]) s.on('data', (b) => { out += b; file.write(b); });
    const timer = setTimeout(() => { out += '\ntimed out\n'; child.kill(); }, job.t);
    child.on('close', (code) => {
      clearTimeout(timer);
      file.end();
      const count = (k) => Number((out.match(new RegExp(`^(?:ℹ|#) ${k} (\\d+)`, 'm')) ?? [])[1] ?? 0);
      const at = out.indexOf('failing tests:');
      const red = [...new Set((at < 0 ? '' : out.slice(at)).split('\n').filter((l) => /^\s*✖ (?!failing)/.test(l)).map((l) => l.trim()))];
      console.log(`${code === 0 ? 'green' : 'RED  '} ${job.name}: ${count('pass')} pass, ${count('fail')} fail, ${Math.round((Date.now() - t0) / 1000)} s${code === 0 ? '' : `  ${log}`}`);
      for (const l of red.slice(0, 8)) console.log(`        ${l}`);
      done(code === 0);
    });
  });
}

const results = [];
for (const queue of [first, rest]) {
  await Promise.all(Array.from({ length: Math.max(1, Number(args.lanes) || 3) }, async () => {
    while (queue.length) results.push(await run(queue.shift()));
  }));
}
const red = results.filter((ok) => !ok).length;
console.log(red ? `RED: ${red} of ${results.length} jobs. Do not push.` : `GREEN: all ${jobs.length} jobs.`);
process.exit(red ? 1 : 0);
