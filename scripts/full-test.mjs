#!/usr/bin/env node
/**
 * The whole of Pexi, end to end, in one unattended run (Jamin, 2026-12-20: "combine everything into a full end to end
 * test that will run autonomously and check everything"). It owns no checks of its own: it runs the ones that exist, in
 * order, and refuses to believe a step that does not show it did the work.
 *
 *   node scripts/full-test.mjs                         everything this machine can run
 *   node scripts/full-test.mjs --quick                 code and screens only, no phone app and no server copy
 *   node scripts/full-test.mjs --only walk-en,a11y     some steps (--list names them)
 *   node scripts/full-test.mjs --resume <out folder>   carry on after a stop: steps that passed on this commit are kept
 *
 * Needs, from the environment or found by itself: PLAYWRIGHT_DIR (a folder with node_modules/playwright and axe-core),
 * PEXI_TEST_CATALOGUE and PEXI_TEST_PRICES (real data files; prices are copied before use).
 *
 * A step is PASS only when it exits 0 AND its output holds the line that proves it ran, with at least the count named here.
 * Exit 0 with no proof is FAIL. Over its time is FAIL. Something missing on this machine is COULD NOT RUN, never PASS.
 * Exit 0 all passed, 1 something failed, 2 nothing failed but something could not run.
 *
 * Output: one line a step on stdout; <out>/summary.md, summary.json and a log a step. Read summary.md, not the logs.
 */
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, createWriteStream, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { gateJobs } from '../mac/deploy/lib.mjs';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const MIN = 60e3;

/** node --test ends with "pass N" and "fail N", with a mark that differs by reporter. */
const nodeTests = (floor) => (text) => {
  const last = (word) => Number([...text.matchAll(new RegExp(`^\\S+ ${word} (\\d+)\\s*$`, 'gm'))].at(-1)?.[1] ?? NaN);
  const pass = last('pass');
  const fail = last('fail');
  if (!(pass >= floor)) return { ok: false, saw: `only ${Number.isNaN(pass) ? 'no' : pass} tests reported, expected ${floor} or more` };
  return { ok: fail === 0, saw: `${pass} passed, ${fail} failed` };
};
const line = (re, floor = 0) => (text) => {
  const m = [...text.matchAll(new RegExp(re, 'gm'))].at(-1);
  if (!m) return { ok: false, saw: 'it never printed the line that shows it ran' };
  const n = Number(m[1]);
  return floor && !(n >= floor) ? { ok: false, saw: `${m[0].trim()} (expected ${floor} or more)` } : { ok: true, saw: m[0].trim().slice(0, 200) };
};
/** Results files where every entry says ok or not. run-phone.mjs exits 0 whatever it found, so the file is the answer. */
export function evidenceProof(file, floor) {
  return () => {
    if (!existsSync(file)) return { ok: false, saw: 'no results file was written' };
    const rows = Object.entries(JSON.parse(readFileSync(file, 'utf8')));
    const bad = rows.filter(([, v]) => v.ok !== true).map(([k]) => k);
    if (rows.length < floor) return { ok: false, saw: `only ${rows.length} results, expected ${floor} or more` };
    return { ok: bad.length === 0, saw: `${rows.length} results, ${bad.length} failed${bad.length ? `: ${bad.slice(0, 5).join(', ')}` : ''}` };
  };
}

/** The scenario check leaves a summary.json; a run that asked nothing is not a pass. */
const scenarioProof = (dir) => () => {
  const file = join(dir, 'summary.json');
  if (!existsSync(file)) return { ok: false, saw: 'no summary.json was written' };
  const t = JSON.parse(readFileSync(file, 'utf8')).totals ?? {};
  const asked = t.examples ?? 0;
  return { ok: asked >= 20 && t.breakages === 0, saw: `${asked} products asked, ${t.breakages} breakages` };
};
/** Every pass run-phone.mjs has, so no button is left to a run somebody forgets. */
const PHONE_PHASES = 'screens,buttons,plugins,plugfix,cambuttons,perms,plus,ab,answers,pieces,us,share,six,ranges,textsize,photoadd,update';

/** Every step, in order: what needs to be there, what is run, how long it may take, and what proves it ran. */
export function steps({ out, sha, env, platform = process.platform }) {
  const node = process.execPath;
  const gate = gateJobs({ test: 30 * MIN, typecheck: 5 * MIN, pkgTest: 15 * MIN, scriptTest: 15 * MIN });
  const floors = { 'app tests': 2500, 'price tests': 600, 'catalogue tests': 500, 'spine tests': 200, 'identify tests': 150 };
  const pw = () => (env.PLAYWRIGHT_DIR ? null : 'no PLAYWRIGHT_DIR with playwright in it');
  const data = () => (env.PEXI_TEST_CATALOGUE && env.PEXI_TEST_PRICES ? null : 'no real catalogue and prices files (PEXI_TEST_CATALOGUE, PEXI_TEST_PRICES)');
  const mac = () => (platform === 'darwin' ? null : 'the iPhone app needs the Mac');
  const files = (o) => ['--catalogue', env.PEXI_TEST_CATALOGUE, '--prices', join(out, 'prices-copy.db'), '--commit', sha, '--out', o];
  const ev = (n) => join(out, `evidence-${n}.json`);
  const phoneOut = join(out, 'phone');
  return [
    ...[gate.first, ...gate.rest].map((j) => ({
      id: j.name.replace(/ /g, '-'), about: `code: ${j.name}`, quick: true, cwd: j.cwd, cmd: j.cmd === 'node' ? node : j.cmd, args: j.args, ms: j.t,
      proof: j.name.includes('typecheck') ? null : nodeTests(floors[j.name] ?? 20),
    })),
    // Built, not stored: a fresh copy has no barcode reader, and the live step stops without it.
    { id: 'build', about: 'the barcode reader is built', quick: true, cwd: 'app', cmd: 'npm', args: ['run', 'build-eye'], ms: 10 * MIN, proof: () => ({ ok: existsSync(join(ROOT, 'app/public/js/eye.js')), saw: 'app/public/js/eye.js' }) },
    { id: 'screens', about: 'every screen and journey, driven by taps', quick: true, cwd: 'app', cmd: 'npm', args: ['run', 'test:ux'], ms: 15 * MIN, proof: nodeTests(500) },
    ...['en', 'fr'].map((lang) => ({
      id: `walk-${lang}`, about: `five phones, light and dark, ${lang}`, quick: true, needs: pw, cmd: node, args: ['scripts/phone-walk.mjs', '--lang', lang, '--out', join(out, `walk-${lang}`)],
      ms: 30 * MIN, proof: line(String.raw`^\d+ phones x 2 schemes, (\d+) screens photographed`, 80),
    })),
    { id: 'a11y', about: 'readable and usable by everyone', quick: true, needs: pw, cmd: node, args: ['scripts/a11y-sweep.mjs'], ms: 20 * MIN, proof: line(String.raw`^(\d+) states audited, \d+ taps, 0 problems`, 10) },
    { id: 'safari', about: "Safari's engine", quick: true, needs: pw, cmd: node, args: ['scripts/webkit-sweep.mjs'], ms: 20 * MIN, proof: line(String.raw`^(\d+) buttons tapped, \d+ rounds, 0 problems`, 10) },
    { id: 'live', about: 'this app against the live server, as a test phone', needs: pw, cmd: node, args: ['scripts/e2e-phone-live.mjs', '--out', join(out, 'live')], ms: 60 * MIN, proof: line(String.raw`DONE PASS (\d+) of \d+ steps`, 20) },
    { id: 'prices', about: 'real products in every data state', needs: data, cmd: node, args: ['scripts/scenarios/scenario-check.mts', '--catalogue', env.PEXI_TEST_CATALOGUE, '--prices', join(out, 'prices-copy.db'), '--out', join(out, 'prices')], ms: 45 * MIN, proof: scenarioProof(join(out, 'prices')) },
    { id: 'routes', about: 'every server route in every condition', needs: data, cmd: node, args: ['scripts/system-test/run-routes.mjs', ...files(ev('routes'))], ms: 90 * MIN, proof: evidenceProof(ev('routes'), 400) },
    // 90 min: 218 results took 50 min on an idle Mac on 2026-12-21 (five server starts a setting, each with the 4.5 GB
    // catalogue), and the same step ran past 60 min twice that day with other runs on the machine.
    { id: 'settings', about: 'every setting missing, right and wrong', needs: data, cmd: node, args: ['scripts/system-test/run-settings.mjs', ...files(ev('settings')), '--port', '4198'], ms: 90 * MIN, proof: evidenceProof(ev('settings'), 200) },
    { id: 'iphone-rules', about: 'the iPhone checks fail when they should', needs: mac, cmd: node, args: ['scripts/iphone-run/judge.mjs', '--selftest'], ms: 2 * MIN, proof: line(String.raw`^selftest ok \((\d+) cases\)`, 3) },
    ...['allow', 'deny', 'once', 'off', 'extras'].map((s) => ({
      id: `iphone-${s}`, about: `the installed iPhone app, ${s}`, needs: s === 'extras' ? () => mac() ?? (env.PEXI_GATE_PREV ? null : 'no PEXI_GATE_PREV (the commit shoppers have)') : mac,
      cmd: 'bash', args: ['scripts/iphone-run/run.sh', 'test', sha, s], ms: 60 * MIN, proof: line(String.raw`^GREEN \(${s}\)`),
    })),
    // Proves the next step can fail: exit 0 only when a planted broken screen and a planted dead button are both reported.
    { id: 'phone-planted', about: 'a planted broken screen and button are caught', needs: mac, cmd: node, args: ['scripts/system-test/run-phone.mjs', '--commit', sha, '--break', '--out', `${phoneOut}-planted`], ms: 60 * MIN, proof: line(String.raw`BREAK button guide: CAUGHT`) },
    { id: 'phone', about: 'every screen and button in the iPhone app', needs: mac, cmd: node, args: ['scripts/system-test/run-phone.mjs', '--commit', sha, '--phases', PHONE_PHASES, '--out', phoneOut], ms: 180 * MIN, proof: evidenceProof(join(phoneOut, 'evidence-phone.json'), 250) },
  ];
}

/** Nobody can run these from a script, or they belong on the server machine. Printed every time, so a green run never hides them. */
export const NOT_HERE = Object.freeze([
  'A real phone in a hand: the camera on a real barcode, buying and restoring Plus, airplane mode, vibration.',
  'On the server machine only (scripts/system-test/run-data, run-jobs-linux, run-restart, run-crowd, run-deploy-copy, run-offsite-copy): stored data, scheduled jobs, crash recovery, crowds, deploys, backups.',
  'Whether a screen looks right: open the pictures in the walk folders.',
]);

/** One step, with a hard time limit that also ends whatever it started. */
export async function runStep(step, { out, env, root = ROOT }) {
  const missing = step.needs?.();
  if (missing) return { id: step.id, state: 'COULD NOT RUN', saw: missing, seconds: 0 };
  const win = process.platform === 'win32';
  const log = join(out, `${step.id}.log`);
  const started = Date.now();
  let text = '';
  const file = createWriteStream(log);
  const { code, timedOut, broke } = await new Promise((done) => {
    const shell = win && step.cmd === 'npm';
    const child = spawn(step.cmd, step.args, { cwd: join(root, step.cwd ?? '.'), env, shell, detached: !win, stdio: ['ignore', 'pipe', 'pipe'] });
    let late = false;
    const end = () => {
      late = true;
      if (win) spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F']);
      else { try { process.kill(-child.pid, 'SIGKILL'); } catch { child.kill('SIGKILL'); } }
    };
    const timer = setTimeout(end, step.ms);
    const take = (b) => { text = (text + b).slice(-400_000); file.write(b); };
    child.stdout.on('data', take);
    child.stderr.on('data', take);
    child.on('error', (e) => { clearTimeout(timer); done({ code: null, broke: e.message }); });
    child.on('close', (c) => { clearTimeout(timer); done({ code: c, timedOut: late }); });
  });
  await new Promise((r) => file.end(r));
  const seconds = Math.round((Date.now() - started) / 1000);
  const row = (state, saw) => ({ id: step.id, state, saw, seconds, log });
  if (broke) return row('FAIL', `could not start: ${broke}`);
  if (timedOut) return row('FAIL', `stopped after ${Math.round(step.ms / 1000)} s without finishing`);
  let proof;
  try { proof = step.proof ? step.proof(text) : { ok: true, saw: 'exit 0' }; } catch (e) { proof = { ok: false, saw: `its results could not be read: ${e.message}` }; }
  if (code === 0) return row(proof.ok ? 'PASS' : 'FAIL', proof.saw);
  if (/npx playwright install|Executable doesn't exist/.test(text)) return row('COULD NOT RUN', 'the test browser is not installed here (npx playwright install chromium webkit, in PLAYWRIGHT_DIR)');
  const why = text.split('\n').map((l) => l.trim()).filter((l) => /^(✖|not ok|FAIL|RED|STOP|- )/.test(l) && !/failing tests/.test(l));
  // Several of these tools keep 2 for "I could not run", which is not a fault in the app and is never a pass.
  return row(code === 2 ? 'COULD NOT RUN' : 'FAIL', `exit ${code}: ${[...new Set(why)].slice(0, 4).join(' | ') || proof.saw}`.slice(0, 600));
}

export function verdict(rows) {
  if (rows.length === 0) return { code: 2, word: 'NOTHING RAN' };
  if (rows.some((r) => r.state === 'FAIL')) return { code: 1, word: 'FAILED' };
  if (rows.some((r) => r.state !== 'PASS')) return { code: 2, word: 'INCOMPLETE' };
  return { code: 0, word: 'PASSED' };
}

function report({ out, sha, dirty, rows, waiting, startedAt }) {
  const v = waiting.length ? { code: 2, word: 'STILL RUNNING OR STOPPED EARLY' } : verdict(rows);
  const n = (s) => rows.filter((r) => r.state === s).length;
  const md = [
    `# Pexi full test: ${v.word}`, '',
    `Commit ${sha}${dirty ? ' with uncommitted changes' : ''}, started ${startedAt}, ${process.platform}.`,
    `${n('PASS')} passed, ${n('FAIL')} failed, ${n('COULD NOT RUN')} could not run${waiting.length ? `, ${waiting.length} not reached: ${waiting.join(', ')}` : ''}.`, '',
    '| Step | Result | Seconds | What it saw |', '|---|---|---|---|',
    ...[...rows].sort((a, b) => (a.state === 'PASS') - (b.state === 'PASS')).map((r) => `| ${r.id} | ${r.state} | ${r.seconds} | ${r.saw.replace(/\|/g, '/')} |`), '',
    'Never covered by this run:', ...NOT_HERE.map((x) => `- ${x}`), '',
  ].join('\n');
  writeFileSync(join(out, 'summary.md'), md);
  writeFileSync(join(out, 'summary.json'), JSON.stringify({ verdict: v.word, sha, dirty, startedAt, rows, waiting }, null, 1));
  return v;
}

function findEnv() {
  const env = { ...process.env };
  const first = (list) => list.find((p) => p && existsSync(p));
  const home = homedir();
  const pw = first([env.PLAYWRIGHT_DIR, ROOT, join(home, 'pexi-playwright'), join(home, '.cache/pexi-playwright')].map((d) => d && join(d, 'node_modules/playwright')));
  if (pw) env.PLAYWRIGHT_DIR = resolve(pw, '..', '..'); else delete env.PLAYWRIGHT_DIR;
  const cat = first([env.PEXI_TEST_CATALOGUE, join(ROOT, 'catalogue/data/catalogue.db'), join(home, 'shin/catalogue/data/catalogue.db')]);
  const prices = first([env.PEXI_TEST_PRICES, join(ROOT, 'price/data/prices.db'), join(home, 'shin/price/data/prices.db')]);
  if (cat) env.PEXI_TEST_CATALOGUE = cat; else delete env.PEXI_TEST_CATALOGUE;
  if (prices) env.PEXI_TEST_PRICES = prices; else delete env.PEXI_TEST_PRICES;
  return env;
}

async function main() {
  const { values: a } = parseArgs({ options: { quick: { type: 'boolean' }, list: { type: 'boolean' }, only: { type: 'string' }, out: { type: 'string' }, resume: { type: 'string' } } });
  const git = (...x) => spawnSync('git', x, { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
  const sha = git('rev-parse', '--short', 'HEAD');
  const dirty = git('status', '--porcelain', '--untracked-files=no') !== '';
  const startedAt = new Date().toISOString();
  const out = resolve(a.resume ?? a.out ?? join(tmpdir(), `pexi-full-test-${sha}-${startedAt.slice(0, 16).replace(/[:T]/g, '-')}`));
  const env = findEnv();
  const all = steps({ out, sha, env });
  if (a.list) { for (const s of all) console.log(`${s.id.padEnd(24)} ${s.about}${s.needs?.() ? `   [not here: ${s.needs()}]` : ''}`); return 0; }
  const only = a.only?.split(',');
  const unknown = only?.filter((x) => !all.some((s) => s.id === x)) ?? [];
  if (unknown.length) { console.error(`no such step: ${unknown.join(', ')}`); return 2; }
  const todo = all.filter((s) => (only ? only.includes(s.id) : !a.quick || s.quick));
  mkdirSync(out, { recursive: true });
  if (env.PEXI_TEST_PRICES && !existsSync(join(out, 'prices-copy.db')) && todo.some((s) => ['prices', 'routes', 'settings'].includes(s.id) && !s.needs?.())) copyFileSync(env.PEXI_TEST_PRICES, join(out, 'prices-copy.db'));
  let kept = [];
  if (a.resume && existsSync(join(out, 'summary.json'))) {
    const old = JSON.parse(readFileSync(join(out, 'summary.json'), 'utf8'));
    if (old.sha === sha && !old.dirty && !dirty) kept = old.rows.filter((r) => r.state === 'PASS');
  }
  console.log(`Pexi full test of ${sha}${dirty ? ' (uncommitted changes)' : ''}: ${todo.length} steps, results in ${out}`);
  const rows = [];
  for (const [i, s] of todo.entries()) {
    report({ out, sha, dirty, rows, waiting: todo.slice(i).map((x) => x.id), startedAt });
    const row = kept.find((r) => r.id === s.id) ?? (await runStep(s, { out, env }));
    rows.push(row);
    console.log(`${row.state.padEnd(14)} ${s.id.padEnd(24)} ${String(row.seconds).padStart(5)} s  ${row.state === 'PASS' ? '' : row.saw.slice(0, 220)}`);
  }
  const v = report({ out, sha, dirty, rows, waiting: [], startedAt });
  console.log(`${v.word}. Read ${join(out, 'summary.md')}`);
  return v.code;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(await main());
