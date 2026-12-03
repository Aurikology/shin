#!/usr/bin/env node
/**
 * The deploy checker on a copy: killed at its two worst moments, started twice, with GitHub and the public address failing
 * in each way. linux/deploy.mjs itself runs, with four things changed in the copy and nothing else: a folder of stand-ins is
 * first on its children's PATH (npm and node say the tests passed, sudo and systemctl restart a small stand-in server), its
 * waits are short, and the public check speaks http. Linux, a private network, no real unit, no real address:
 *
 *   systemd-run -p User=pexi -p PrivateNetwork=yes node scripts/system-test/run-deploy-copy.mjs --commit SHA --out FILE
 */
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const arg = (n, d = '') => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const BREAK = arg('break');
const ROOT = join(import.meta.dirname, '..', '..');
const W = mkdtempSync(join(tmpdir(), 'pexi-deploycopy-'));
const PORT = 4391; const PUB = 4392; const HUB = 4393;
const evidence = {};
const rec = (key, ok, saw) => { evidence[key] = { how: 'full copy of the server', commit: arg('commit'), ok, saw: saw.slice(0, 700), at: new Date().toISOString() }; console.log(`${ok ? 'ok  ' : 'FAIL'} ${key} | ${saw}`); };
const sh = (cmd, args, o = {}) => { const r = spawnSync(cmd, args, { encoding: 'utf8', ...o }); if (r.status !== 0 && !o.may) throw new Error(`${cmd} ${args.join(' ')}: ${r.stderr}`); return (r.stdout ?? '').trim(); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const P = (...a) => join(W, ...a);
const read = (f, none = '') => { try { return readFileSync(f, 'utf8').trim(); } catch { return none; } };

// ---- the code, changed in the four places and in no other -----------------------------------------------------------
let code = readFileSync(join(ROOT, 'linux/deploy.mjs'), 'utf8');
const change = (a, b) => { if (code.split(a).length !== 2) throw new Error(`deploy.mjs no longer has: ${a}`); code = code.replace(a, b); };
change("PATH: '/usr/local/bin:", `PATH: '${P('stub')}:/usr/local/bin:`);
change('restart: 30e3, localHealth: 120e3, tunnelHealth: 60e3, settle: 30e3', 'restart: 30e3, localHealth: 15e3, tunnelHealth: 8e3, settle: 2e3');
change('https://${cfg.SHIN_TUNNEL_HOSTNAME}/api/health', 'http://${cfg.SHIN_TUNNEL_HOSTNAME}/api/health');
change("'git', ['-C', STAGE, ...remote], { timeoutMs: 45e3 }", "'git', ['-C', STAGE, ...remote], { timeoutMs: 8e3 }");
// Broken on purpose, to see the checks below fail: no count of GitHub's failures, and no going back to the version before.
if (BREAK === 'quiet') change("writeState('ls-remote-fails', String(n));", '');
if (BREAK === 'norollback') change("await git(LIVE, ['checkout', '--force', '--detach', prev], T.fetch);", '');
mkdirSync(P('code/linux'), { recursive: true }); mkdirSync(P('code/mac/deploy'), { recursive: true }); mkdirSync(P('code/mac/lib'), { recursive: true });
sh('cp', ['-r', `${join(ROOT, 'mac')}/.`, P('code/mac')]); sh('cp', ['-r', `${join(ROOT, 'linux')}/.`, P('code/linux')]);
for (const d of ['app/src', 'settings']) if (existsSync(join(ROOT, d))) { mkdirSync(P('code', d), { recursive: true }); sh('cp', ['-r', `${join(ROOT, d)}/.`, P('code', d)]); }
writeFileSync(P('code/linux/deploy.mjs'), code);

// ---- the stand-ins ---------------------------------------------------------------------------------------------------
mkdirSync(P('stub')); mkdirSync(P('state-of')); mkdirSync(P('health'));
const stub = (n, text) => { writeFileSync(P('stub', n), text); chmodSync(P('stub', n), 0o755); };
const NODE = process.execPath;
stub('npm', `#!/bin/sh\n[ -e ${P('state-of/slow-gate')} ] && sleep 20\necho "npm $*" >> ${P('state-of/ran')}\nexit 0\n`);
stub('node', `#!/bin/sh\necho "node $*" >> ${P('state-of/ran')}\nexit 0\n`);
// The stand-in server runs from live/app as the real one does (the check reads its folder), and says when it started.
writeFileSync(P('server.mjs'), `import { createServer } from 'node:http'; import { readFileSync, existsSync } from 'node:fs';
const startedAt = new Date().toISOString(); const sha = (() => { try { return readFileSync('../which', 'utf8').trim(); } catch { return ''; } })();
createServer((q, r) => { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify({ ok: true, startedAt, catalogueUp: false, sha })); }).listen(${PORT}, '127.0.0.1');`);
stub('sudo', `#!/bin/sh
echo "restart" >> ${P('state-of/restarts')}
[ -e ${P('state-of/slow-restart')} ] && sleep 20
[ -f ${P('state-of/pid')} ] && kill $(cat ${P('state-of/pid')}) 2>/dev/null; sleep 0.3
cd ${P('opt/live/app')} && nohup ${NODE} ${P('server.mjs')} >/dev/null 2>&1 & echo $! > ${P('state-of/pid')}
sleep 0.5; exit 0
`);
stub('systemctl', `#!/bin/sh\ncase "$*" in *MainPID*) cat ${P('state-of/pid')};; *) echo success;; esac\n`);

// ---- a small repository, stage and live --------------------------------------------------------------------------------
const G = (dir, ...a) => sh('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@t', ...a]);
sh('git', ['init', '-q', '-b', 'main', P('src')]);
for (const d of ['app/scripts', 'spine', 'identify', 'catalogue', 'price', 'bench']) { mkdirSync(P('src', d), { recursive: true }); writeFileSync(P('src', d, 'x.txt'), 'x'); }
writeFileSync(P('src/app/scripts/build-eye.mjs'), '');
mkdirSync(P('src/linux/systemd'), { recursive: true }); writeFileSync(P('src/linux/systemd/pexi-x.service'), '[Unit]\n');
mkdirSync(P('units')); writeFileSync(P('units/pexi-x.service'), '[Unit]\n');
let n = 0;
const commit = () => { n += 1; writeFileSync(P('src/which'), `v${n}\n`); G(P('src'), 'add', '-A'); G(P('src'), 'commit', '-qm', `v${n}`); if (n > 1) G(P('src'), 'push', '-q', P('hub.git'), 'main'); return G(P('src'), 'rev-parse', 'HEAD'); };
const first = commit();
sh('git', ['clone', '-q', '--bare', P('src'), P('hub.git')]);
mkdirSync(P('opt/state'), { recursive: true });
for (const d of ['stage', 'live']) { sh('git', ['clone', '-q', P('hub.git'), P('opt', d)]); G(P('opt', d), 'checkout', '-q', '--detach', first); }
writeFileSync(P('opt/state/last-good'), `${first}\n`);
mkdirSync(P('data/photos'), { recursive: true });
const env = (extra = {}) => { writeFileSync(P('pexi.env'), Object.entries({ PORT, SHIN_HEALTH_DIR: P('health'), ...extra }).map(([k, v]) => `${k}=${v}\n`).join('')); };
const ENV = { PATH: process.env.PATH, HOME: W, TMPDIR: W, PEXI_ENV_FILE: P('pexi.env'), PEXI_ROOT: P('opt'), PEXI_DATA: P('data'), PEXI_UNIT_DIR: P('units'), NODE_NO_WARNINGS: '1' };
// Started exactly as the unit does: under the lock, a second one leaving at once.
const launch = () => spawn('/usr/bin/flock', [...(BREAK === 'nolock' ? ['-s'] : []), '-n', '-E', '0', P('opt/state/deploy.lock'), NODE, P('code/linux/deploy.mjs')], { env: ENV, cwd: P('opt/state'), stdio: ['ignore', 'pipe', 'pipe'], detached: true });
const run = (p = launch()) => new Promise((done) => { let out = ''; p.stdout.on('data', (b) => { out += b; }); p.stderr.on('data', (b) => { out += b; }); p.on('close', (c, sig) => done({ code: c ?? sig, out })); });
const live = () => G(P('opt/live'), 'rev-parse', 'HEAD');
const good = () => read(P('opt/state/last-good'));
const health = (job) => { try { return JSON.parse(read(P('health', `${job}.json`))); } catch { return null; } };
const restarts = () => read(P('state-of/restarts')).split('\n').filter(Boolean).length;
const says = async () => { try { return (await (await fetch(`http://127.0.0.1:${PORT}/api/health`)).json()).sha; } catch { return 'no answer'; } };
const flag = (f, on) => (on ? writeFileSync(P('state-of', f), '') : rmSync(P('state-of', f), { force: true }));

try {
  env();
  // The stand-in must be able to say yes, or every refusal below proves nothing.
  let sha = commit();
  let r = await run();
  if (good() !== sha || live() !== sha || (await says()) !== `v${n}`) { console.error(`STOP an ordinary deploy did not go live on the copy: ${r.out.slice(-600)}`); process.exit(2); }
  console.log(`an ordinary deploy goes live on the copy: v${n}, restarts ${restarts()}`);

  // ---- killed half way, twice: while its tests run, and after the new code is in live but before the restart
  const before = good();
  sha = commit(); flag('slow-gate', true);
  let p = launch(); await wait(4000); process.kill(-p.pid, 'SIGKILL'); await run(p).catch(() => {});
  flag('slow-gate', false);
  const a = { live: live() === before, good: good() === before, up: (await says()) === `v${n - 1}` };
  sh('pkill', ['-f', P('stub/npm')], { may: true });
  r = await run();
  a.next = good() === sha && (await says()) === `v${n}`;
  const before2 = good();
  sha = commit(); flag('slow-restart', true);
  p = launch(); for (let i = 0; i < 100 && live() !== sha; i++) await wait(200);
  await wait(800); process.kill(-p.pid, 'SIGKILL'); await run(p).catch(() => {}); sh('pkill', ['-f', P('stub/sudo')], { may: true });
  flag('slow-restart', false);
  const b = { liveNew: live() === sha, goodOld: good() === before2, up: (await says()) === `v${n - 1}` };
  r = await run();
  b.next = good() === sha && (await says()) === `v${n}`;
  rec('job:pexi-deploy:killed half way', Object.values(a).every(Boolean) && Object.values(b).every(Boolean), `SIGKILL during its tests: live, last-good and the running server unchanged ${JSON.stringify(a)}; SIGKILL after the new code was in live but before the restart: the old server kept answering and the next run finished the deploy ${JSON.stringify(b)}`);

  // ---- twice at once
  sha = commit(); const r0 = restarts();
  const two = await Promise.all([run(), run()]);
  rec('job:pexi-deploy:run twice at once', good() === sha && restarts() - r0 === 1 && two.every((x) => x.code === 0), `two started together under the unit's own lock: exits ${two.map((x) => x.code).join(' and ')}, ${restarts() - r0} restart of the server, last-good is the new commit: ${good() === sha}`);

  // ---- GitHub failing in each way: live untouched, loud by the tenth, and the next good answer deploys
  let mode = 'up';
  const hub = createServer((q, s) => {
    if (mode === 'slow') return; // no answer
    if (mode === 'limited') { s.writeHead(429, { 'retry-after': '60' }); return s.end('rate limited'); }
    if (mode === 'rejected') { s.writeHead(401, { 'www-authenticate': 'Basic realm="GitHub"' }); return s.end('Bad credentials'); }
    s.writeHead(200, { 'content-type': 'text/html' }); s.end('<html>\u0000 not a git answer');
  });
  await new Promise((x) => hub.listen(HUB, '127.0.0.1', x));
  for (const [m, label] of [['down', 'down'], ['slow', 'slow'], ['garbage', 'garbage answer'], ['limited', 'rate limited'], ['rejected', 'key rejected']]) {
    mode = m;
    const was = good(); const wasLive = live();
    sha = commit();
    env({ SHIN_DEPLOY_REMOTE: `http://127.0.0.1:${m === 'down' ? HUB + 90 : HUB}/pexi.git` });
    writeFileSync(P('opt/state/ls-remote-fails'), '0\n');
    const t0 = Date.now(); const one = await run(); const took = Math.round((Date.now() - t0) / 1000);
    const quiet = health('checker')?.ok === true;
    for (let i = 0; i < 9; i++) if (m !== 'slow' || i > 7) await run(); else writeFileSync(P('opt/state/ls-remote-fails'), `${i + 2}\n`);
    const loud = health('checker')?.ok === false; const said = health('checker')?.detail ?? '';
    const untouched = good() === was && live() === wasLive;
    env(); await run();
    const back = good() === sha && health('checker')?.ok === true;
    rec(`service:github.com:${label}`, quiet && loud && untouched && back && took <= 20 && one.code === 0, `${took} s a try; the first try is not an alarm (${quiet}), ten in a row is (${loud}: "${said.slice(0, 120)}"); live and last-good untouched: ${untouched}; with GitHub back the waiting commit went live and the alarm cleared: ${back}`);
  }
  hub.close(); hub.closeAllConnections?.();

  // ---- the public address failing in each way: the deploy is undone and says so
  const pub = createServer(async (q, s) => {
    if (mode === 'slow') return;
    if (mode === 'limited') { s.writeHead(429); return s.end(); }
    if (mode === 'rejected') { s.writeHead(403); return s.end(); }
    if (mode === 'garbage') { s.writeHead(200); return s.end('<html>cloudflare</html>'); }
    const x = await fetch(`http://127.0.0.1:${PORT}/api/health`); s.setHeader('content-type', 'application/json'); s.end(await x.text());
  });
  await new Promise((x) => pub.listen(PUB, '127.0.0.1', x));
  mode = 'up'; env({ SHIN_DEPLOY_CHECK_PUBLIC: '1', SHIN_TUNNEL_HOSTNAME: `127.0.0.1:${PUB}` });
  sha = commit(); r = await run();
  const okUp = good() === sha;
  for (const [m, label] of [['down', 'down'], ['slow', 'slow'], ['garbage', 'garbage answer'], ['limited', 'rate limited'], ['rejected', 'key rejected']]) {
    mode = m; env({ SHIN_DEPLOY_CHECK_PUBLIC: '1', SHIN_TUNNEL_HOSTNAME: `127.0.0.1:${m === 'down' ? PUB + 90 : PUB}` });
    const was = good(); sha = commit(); const t0 = Date.now(); r = await run(); const took = Math.round((Date.now() - t0) / 1000);
    const h = health('deploy');
    const undone = good() === was && live() === was && (await says()) === `v${read(P('opt/live/which')).slice(1)}`;
    const failedOnce = read(P('opt/state/failed.json')).includes(sha);
    rec(`service:relay.anjiawenda.com:${label}`, okUp && undone && h?.ok === false && failedOnce, `with the address answering, the copy's deploy passed its public check (${okUp}); then: ${took} s, undone to the version before and answering (${undone}), not tried again by itself (${failedOnce}), alarm "${String(h?.detail).slice(0, 190)}"`);
  }
  pub.close(); pub.closeAllConnections?.();
} finally {
  const pid = Number(read(P('state-of/pid'))); if (pid) try { process.kill(pid); } catch { /* gone */ }
  if (!process.argv.includes('--keep')) rmSync(W, { recursive: true, force: true });
}
if (arg('out')) writeFileSync(arg('out'), JSON.stringify(evidence, null, 1));
process.exit(Object.values(evidence).every((e) => e.ok) ? 0 : 1);
