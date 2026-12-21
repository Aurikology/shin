/** A full copy of the server with every write in a temp folder and no outside network: started, asked, stopped. */
import { spawn } from 'node:child_process';
import { appendFileSync, mkdtempSync, readFileSync, rmSync, existsSync, openSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { pathSettings } from '../../app/test/setup/data-paths.mjs';
import { buildSpawnEnv } from '../load/spawn-env.mjs';
import { LEAK } from './routes.mjs';

export const arg = (n, d = '') => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };

export const ROOT = join(import.meta.dirname, '..', '..');
const PORT = Number(arg('port', '4199'));
/** The port the server copy listens on now: its own setting's when a run changes that, 4173 (its default) when a run removes it. */
let ask = PORT;
const FAKE_KEY = `sk-ant-fake-${randomBytes(8).toString('hex')}`;
const TIMEOUT = 20_000;


export function resultBook(commit, how = 'full copy of the server') {
  const evidence = {};
  let failed = 0;
  return {
    evidence,
    failures: () => failed,
    fail: (why) => { failed++; console.log(`FAIL ${why}`); },
    record(kind, id, condition, ok, saw) {
      if (!ok) failed++;
      evidence[`${kind}:${id}:${condition}`] = { how, commit, ok, saw: saw.slice(0, 300), at: new Date().toISOString() };
      console.log(`${ok ? 'ok  ' : 'FAIL'} ${id} | ${condition} | ${saw.slice(0, 220)}`);
    },
  };
}

export function send({ method, path, body, headers = {}, raw, chunks }) {
  return new Promise((resolve) => {
    const t0 = performance.now();
    let settled = false;
    const done = (r) => { if (!settled) { settled = true; resolve({ ms: Math.round(performance.now() - t0), ...r }); } };
    const payload = raw ?? (body === undefined ? null : JSON.stringify(body));
    let req;
    try {
      req = http.request({ host: '127.0.0.1', port: ask, method, path, headers: { ...(payload !== null ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) } : {}), ...headers } }, (res) => {
        let text = '';
        res.on('data', (d) => { if (text.length < 200_000) text += d; });
        res.on('end', () => done({ status: res.statusCode, text }));
        res.on('error', () => done({ status: 0, text: 'the answer broke off' }));
      });
    } catch (err) { return done({ status: -1, text: `not sendable: ${err.message}` }); }
    req.setTimeout(TIMEOUT, () => { req.destroy(); done({ status: 0, text: `no answer in ${TIMEOUT / 1000} s` }); });
    req.on('error', (e) => done({ status: 0, text: e.code ?? e.message }));
    if (payload !== null) req.write(payload);
    if (chunks) chunks(req);
    req.end();
  });
}

/** What is wrong with an answer whatever was asked, or null. */
export function bad(r, allowed503 = false) {
  if (r.status === 0) return r.text;
  if (r.status >= 500 && !(allowed503 && (r.status === 503 || r.status === 507))) return `${r.status} ${r.text.slice(0, 120)}`;
  const leak = LEAK.exec(r.text ?? '');
  if (leak) return `${r.status} leaks "${leak[0].slice(0, 60)}"`;
  if ((r.text ?? '').includes(FAKE_KEY) || /sk_fake_revenuecat|fake-admin-token/.test(r.text ?? '')) return 'leaks a key';
  return null;
}

const settingsRows = await pathSettings();
/** `extra` settings are added last; undefined removes one (never a data location: those stay in the temp folder). */
export async function start(net, { extra = {} } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'pexi-systest-'));
  const writes = {};
  for (const s of settingsRows) if (s.env !== 'SHIN_CATALOGUE') writes[s.env] = join(dir, s.name);
  if (arg('prices')) writes.SHIN_PRICES = arg('prices');
  const log = openSync(join(dir, 'server.out'), 'a');
  const env = buildSpawnEnv(process.env, { writes, catalogue: arg('catalogue'), port: PORT, dataDir: dir, invite: '' });
  // The live server's keys, all made up: without them the paid and Plus paths are never reached, and a pass means nothing.
  Object.assign(env, { ANTHROPIC_API_KEY: FAKE_KEY, REVENUECAT_SECRET_KEY: 'sk_fake_revenuecat_key', SHIN_ADMIN_TOKEN: 'fake-admin-token-0123456789', ...(arg('usnames') ? { SHIN_US_NAMES_INDEX: arg('usnames') } : {}), SYSTEM_TEST_NET: net, SYSTEM_TEST_NET_LOG: join(dir, 'hosts.log'), SHIN_FREE_SCANS_PER_WEEK: '100000', SHIN_FREE_SCANS_PER_IP_DAY: '100000' });
  for (const [k, v] of Object.entries(extra)) { if (v === undefined && !(k in writes)) delete env[k]; else if (v !== undefined) env[k] = v; }
  const portSet = 'PORT' in extra ? Number(extra.PORT ?? 4173) : PORT;
  ask = Number.isInteger(portSet) && portSet > 0 && portSet < 65536 ? portSet : PORT;
  // Run from the temp folder (2026-12-21): a setting holding a bare word ("on", "-1") is a path relative to the working
  // folder, and from app/ the settings run left files named on, -1 and 999... in the checkout.
  const child = spawn(process.execPath, ['--no-warnings', '--import', pathToFileURL(join(import.meta.dirname, 'net-double.mjs')).href, join(ROOT, 'app', 'server.ts')], { cwd: dir, env, stdio: ['ignore', log, log] });
  const state = { dir, child, ended: null, net, scans: writes.SHIN_SCANS };
  child.on('exit', (code, signal) => { state.ended = `the server ended, code ${code} signal ${signal}`; });
  const refuse = (why) => { rmSync(dir, { recursive: true, force: true }); throw new Error(why); };
  for (let i = 0; i < 240; i++) {
    if (state.ended) return refuse(`${state.ended}: ${readFileSync(join(dir, 'server.out'), 'utf8').slice(-4000)}`); // the sentence that names the setting is before the fault line
    if ((await send({ method: 'GET', path: '/api/health' })).status === 200) return state;
    await new Promise((r) => setTimeout(r, 500));
  }
  child.kill('SIGKILL'); // or it holds its port, and the next start fails for a reason that is not its own
  if (!state.ended) await new Promise((r) => child.once('exit', r));
  refuse('the server copy never answered');
}
/** The outside hosts the copy has called so far, in order. */
export function hostsCalled(s) {
  const f = join(s.dir, 'hosts.log');
  return existsSync(f) ? readFileSync(f, 'utf8').trim().split('\n').map((l) => l.split(' ')[1]).filter(Boolean) : [];
}
export async function stop(s) {
  s.hosts = hostsCalled(s);
  const out = readFileSync(join(s.dir, 'server.out'), 'utf8');
  if (arg('keep-log')) appendFileSync(arg('keep-log'), `==== ${s.net}\n${out}\n${existsSync(join(s.dir, 'hosts.log')) ? readFileSync(join(s.dir, 'hosts.log'), 'utf8') : ''}\n`);
  if (!s.ended) { s.child.kill('SIGTERM'); await new Promise((r) => { s.child.once('exit', r); setTimeout(() => { s.child.kill('SIGKILL'); r(); }, 15_000); }); }
  rmSync(s.dir, { recursive: true, force: true });
}
