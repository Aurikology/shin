// Tests for linux/ (the OVH VPS setup): the HTTPS alert sender, and that the generated files and the
// units still point at real files in the repo. None of this needs systemd or a Linux box.
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import * as alerts from '../../linux/alert.mjs';
import { buildRequests, jobFromUnit, sendAlert } from '../../linux/alert.mjs';
import { inGateTmp, parseEnv, unitDrift } from '../../linux/deploy.mjs';

const REPO = join(import.meta.dirname, '..', '..');
const mkEnv = (extra = {}) => ({ SHIN_HEALTH_DIR: mkdtempSync(join(tmpdir(), 'pexi-alert-')), ...extra });
const okFetch = (calls) => async (url, init) => (calls.push({ url, init }), { status: 200 });

test('a failure goes to the Healthchecks fail address for that job, with the detail as the body', async () => {
  const calls = [];
  const env = mkEnv({ SHIN_HC_PING_KEY: 'KEY123' });
  const r = await sendAlert({ job: 'backup', ok: false, detail: 'disk full', env, fetchFn: okFetch(calls) });
  assert.equal(r.code, 0);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://hc-ping.com/KEY123/pexi-backup/fail?create=1');
  assert.match(calls[0].init.body, /FAILED backup .*disk full/);
});

test('the other route gets a POST with a Title; both routes are used when both are set', () => {
  const reqs = buildRequests({ job: 'kroger', ok: false, detail: 'x', host: 'h', env: { SHIN_HC_PING_KEY: 'K', SHIN_ALERT_URL: 'https://ntfy.sh/pexi-t' } });
  assert.deepEqual(reqs.map((r) => r.route), ['healthchecks', 'url']);
  assert.equal(reqs[1].init.headers.Title, 'Pexi FAILED: kroger');
});

test('NO route configured is loud: exit code 3 and a message that names the setting', async () => {
  const r = await sendAlert({ job: 'backup', ok: false, detail: 'd', env: mkEnv(), fetchFn: async () => assert.fail('must not call the network') });
  assert.equal(r.code, 3);
  assert.match(r.message, /NO ALERT ROUTE.*SHIN_HC_PING_KEY/);
});

test('a route that is down is reported as not delivered (exit 1), never as sent', async () => {
  const r = await sendAlert({ job: 'backup', ok: false, detail: 'd', env: mkEnv({ SHIN_HC_PING_KEY: 'K' }), retryMs: 0, fetchFn: async () => ({ status: 500 }) });
  assert.equal(r.code, 1);
  assert.match(r.message, /not delivered.*HTTP 500/);
});

test('a recovery is sent only after a failure was sent, and only once', async () => {
  const calls = [];
  const env = mkEnv({ SHIN_HC_PING_KEY: 'K' });
  const none = await sendAlert({ job: 'offsite', ok: true, env, fetchFn: okFetch(calls) });
  assert.equal(none.code, 0);
  assert.equal(calls.length, 0, 'nothing to clear, so no network call');
  await sendAlert({ job: 'offsite', ok: false, detail: 'd', env, fetchFn: okFetch(calls) });
  await sendAlert({ job: 'offsite', ok: true, env, fetchFn: okFetch(calls) });
  await sendAlert({ job: 'offsite', ok: true, env, fetchFn: okFetch(calls) });
  assert.deepEqual(calls.map((c) => c.url.replace(/^.*pexi-/, '')), ['offsite/fail?create=1', 'offsite?create=1']);
});

test('unit names map to job names, and bad job names are refused', () => {
  assert.equal(jobFromUnit('pexi-backup.service'), 'backup');
  assert.equal(jobFromUnit('pexi-tunnel.service'), 'tunnel');
  assert.throws(() => buildRequests({ job: 'Bad Name', ok: false, env: {} }), /bad job name/);
  assert.throws(() => buildRequests({ job: 'x', ok: false, env: { SHIN_ALERT_URL: 'http://plain.example/' } }), /https/);
});

test('mac/lib/health.mjs sends the HTTPS alert for a failure when a route is set (the CLI path every mac job uses)', () => {
  // The sender is spawned with the real node; with no network the call fails, which must show as "https alert failed",
  // not as silence. SHIN_HEALTH_MAIL=off so no mailbox is touched.
  const dir = mkdtempSync(join(tmpdir(), 'pexi-health-'));
  const r = spawnSync(process.execPath, [join(REPO, 'mac', 'lib', 'health.mjs'), 'fail', 'backup', 'test failure'], {
    env: { ...process.env, SHIN_HEALTH_DIR: dir, WORKER_STATEDIR: join(dir, 's'), SHIN_HEALTH_MAIL: 'off', SHIN_ALERT_URL: 'https://127.0.0.1:9/none' },
    encoding: 'utf8',
    timeout: 90e3,
  });
  assert.equal(r.status, 0);
  assert.match(r.stderr, /FAILED recorded \(https alert (sent|failed \(1\)); mail off\)/);
  assert.ok(existsSync(join(dir, 'backup.FAILED')));
});

test('the env file parser reads what systemd reads and keeps quotes out of values', () => {
  assert.deepEqual(parseEnv('PORT=4173\n# c\nSHIN_X="a b"\n\nbad line\nY=\n'), { PORT: '4173', SHIN_X: 'a b', Y: '' });
});

test('the generated files are current (run node linux/make-env-example.mjs / make-units.mjs when this fails)', () => {
  for (const script of ['make-env-example.mjs', 'make-units.mjs']) {
    const r = spawnSync(process.execPath, [join(REPO, 'linux', script), '--check'], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  }
});

test('every settings variable is in the env template (the code can read nothing the template does not name)', async () => {
  const { SETTINGS } = await import('../../settings/src/index.ts');
  const text = readFileSync(join(REPO, 'linux', 'pexi.env.example'), 'utf8');
  const missing = SETTINGS.filter((s) => !new RegExp(`^#? ?${s.env}=`, 'm').test(text)).map((s) => s.env);
  assert.deepEqual(missing, []);
  // names only: no value after = for a secret
  for (const s of SETTINGS.filter((x) => x.secret)) assert.match(text, new RegExp(`^${s.env}=$`, 'm'), `${s.env} must be blank in the template`);
});

test('every unit runs a file that exists in the repo, and every enabled timer has its service', () => {
  const dir = join(REPO, 'linux', 'systemd');
  const names = readdirSync(dir);
  for (const f of names.filter((n) => n.endsWith('.service'))) {
    const text = readFileSync(join(dir, f), 'utf8');
    for (const m of text.matchAll(/^Exec(?:Start|StartPost|StopPost)=-?(?:\S*flock -n -E 0 \S+ )?(?:\/bin\/sh |\/usr\/local\/bin\/node )?(\/opt\/pexi\/live\/\S+)/gm)) {
      assert.ok(existsSync(join(REPO, m[1].replace('/opt/pexi/live/', ''))), `${f} runs ${m[1]}, which is not in the repo`);
    }
    // A script committed from Windows has no exec bit (git mode 100644), so systemd refuses to run it directly
    // ("Permission denied", seen on pexi-server 2026-11-28). Every .sh goes through /bin/sh.
    for (const m of text.matchAll(/^Exec(?:Start|StartPre|StartPost|StopPost)=-?(\/opt\/\S+\.sh)\b/gm)) {
      assert.fail(`${f} runs ${m[1]} directly; write ExecX=/bin/sh ${m[1]}`);
    }
  }
  for (const t of names.filter((n) => n.endsWith('.timer'))) {
    assert.ok(names.includes(t.replace(/\.timer$/, '.service')), `${t} has no service`);
  }
});

test('the server unit keeps the drain window and the safe defaults the brief requires', () => {
  const u = readFileSync(join(REPO, 'linux', 'systemd', 'pexi-server.service'), 'utf8');
  assert.match(u, /^TimeoutStopSec=30$/m);
  assert.match(u, /^Restart=always$/m);
  assert.match(u, /^EnvironmentFile=\/etc\/pexi\/pexi\.env$/m);
});

test('units drift: an exact install matches, and a changed, missing or extra-new unit is named until installed again', () => {
  const src = join(REPO, 'linux', 'systemd');
  const dest = mkdtempSync(join(tmpdir(), 'pexi-units-'));
  cpSync(src, dest, { recursive: true });
  assert.deepEqual(unitDrift(src, dest), []);
  writeFileSync(join(dest, 'pexi-backup.timer'), 'old');
  rmSync(join(dest, 'pexi-server.service'));
  assert.deepEqual(unitDrift(src, dest), ['pexi-backup.timer', 'pexi-server.service']);
  cpSync(src, dest, { recursive: true });
  assert.deepEqual(unitDrift(src, dest), []);
  assert.deepEqual(unitDrift(join(dest, 'nope'), dest), [join(dest, 'nope') + ' unreadable']);
});

test('a reworded label or comment in a unit is not drift; a changed setting still is', () => {
  const src = join(REPO, 'linux', 'systemd');
  const dest = mkdtempSync(join(tmpdir(), 'pexi-units-'));
  cpSync(src, dest, { recursive: true });
  const file = join(dest, 'pexi-backup.service');
  const text = readFileSync(file, 'utf8');
  const reworded = `# an older note\n${text.replace(/^Description=.*$/m, 'Description=older words')}`;
  assert.notEqual(reworded, text);
  writeFileSync(file, reworded);
  assert.deepEqual(unitDrift(src, dest), []);
  for (const [was, now] of [[/^ExecStart=.*$/m, 'ExecStart=/bin/true'], [/^OnFailure=.*\r?\n/m, ''], [/^\[Service\]$/m, '[Service]\nNice=5']]) {
    const changed = reworded.replace(was, now);
    assert.notEqual(changed, reworded);
    writeFileSync(file, changed);
    assert.deepEqual(unitDrift(src, dest), ['pexi-backup.service'], String(was));
  }
});

const ageHours = (file, h) => { const t = Date.now() / 1000 - h * 3600; utimesSync(file, t, t); };
const BOTH = { SHIN_HC_PING_KEY: 'K', SHIN_ALERT_URL: 'https://ntfy.sh/t' };
const tails = (calls) => calls.map((c) => (c.url.includes('ntfy') ? 'phone' : c.url.replace(/^.*pexi-/, '')));

test('a recovered check is kept green on Healthchecks only (its auto-made check goes red 25 h after the last ping)', async () => {
  const env = mkEnv(BOTH);
  const calls = [];
  await sendAlert({ job: 'offsite', ok: false, detail: 'd', env, fetchFn: okFetch(calls) });
  await sendAlert({ job: 'offsite', ok: true, env, fetchFn: okFetch(calls) });
  calls.length = 0;
  await alerts.keepGreen({ env, fetchFn: okFetch(calls) });
  assert.deepEqual(tails(calls), [], 'pinged minutes ago: nothing to do');
  ageHours(join(env.SHIN_HEALTH_DIR, 'offsite.seen'), 7);
  await alerts.keepGreen({ env, fetchFn: okFetch(calls) });
  await alerts.keepGreen({ env, fetchFn: okFetch(calls) });
  assert.deepEqual(tails(calls), ['offsite?create=1'], 'one ping, never to the phone');
});

test('a check whose job is still failing is left red', async () => {
  const env = mkEnv(BOTH);
  const calls = [];
  await sendAlert({ job: 'offsite', ok: false, detail: 'd', env, fetchFn: okFetch([]) });
  for (const f of ['offsite.seen', 'offsite.alerted']) ageHours(join(env.SHIN_HEALTH_DIR, f), 48);
  await alerts.keepGreen({ env, fetchFn: okFetch(calls) });
  assert.deepEqual(tails(calls), []);
});

test('a drill check is not kept alive, and with no ping key nothing is sent', async () => {
  const env = mkEnv({ SHIN_HC_PING_KEY: 'K' });
  for (const job of ['alert-test', 'rollback-test']) {
    await sendAlert({ job, ok: false, detail: 'd', env, fetchFn: okFetch([]) });
    await sendAlert({ job, ok: true, env, fetchFn: okFetch([]) });
    assert.ok(!existsSync(join(env.SHIN_HEALTH_DIR, `${job}.seen`)), job);
  }
  writeFileSync(join(env.SHIN_HEALTH_DIR, 'hammer.seen'), '');
  ageHours(join(env.SHIN_HEALTH_DIR, 'hammer.seen'), 48);
  const r = await alerts.keepGreen({ env: { SHIN_HEALTH_DIR: env.SHIN_HEALTH_DIR }, fetchFn: async () => assert.fail('no key, no network') });
  assert.equal(r.code, 0);
});

test('a keep-green ping that does not arrive is reported, and tried again next time', async () => {
  const env = mkEnv({ SHIN_HC_PING_KEY: 'K' });
  writeFileSync(join(env.SHIN_HEALTH_DIR, 'hammer.seen'), '');
  ageHours(join(env.SHIN_HEALTH_DIR, 'hammer.seen'), 48);
  const bad = await alerts.keepGreen({ env, retryMs: 0, fetchFn: async () => ({ status: 500 }) });
  assert.equal(bad.code, 1);
  assert.match(bad.message, /hammer.*HTTP 500/);
  const calls = [];
  await alerts.keepGreen({ env, fetchFn: okFetch(calls) });
  assert.deepEqual(tails(calls), ['hammer?create=1']);
});

test('a server crash clears itself after six quiet hours (nothing else reports its recovery), not before', async () => {
  const env = mkEnv(BOTH);
  const calls = [];
  await sendAlert({ job: 'server-crash', ok: false, detail: 'd', env, fetchFn: okFetch([]) });
  const flag = join(env.SHIN_HEALTH_DIR, 'server-crash.alerted');
  ageHours(flag, 5);
  await alerts.keepGreen({ env, fetchFn: okFetch(calls) });
  assert.deepEqual(tails(calls), []);
  ageHours(flag, 7);
  await alerts.keepGreen({ env, fetchFn: okFetch(calls) });
  assert.deepEqual(tails(calls), ['server-crash?create=1', 'phone']);
  assert.ok(!existsSync(flag));
});

test('a crash loop sends one phone message, not one per crash (2026-12-02: 124 sent, then the quota refused every alert)', async () => {
  const env = mkEnv(BOTH);
  const calls = [];
  const crash = () => sendAlert({ job: 'server-crash', ok: false, detail: 'd', env, fetchFn: okFetch(calls) });
  for (let i = 0; i < 3; i++) assert.equal((await crash()).code, 0);
  assert.equal(tails(calls).filter((t) => t === 'phone').length, 1);
  assert.equal(tails(calls).filter((t) => t === 'server-crash/fail?create=1').length, 3, 'Healthchecks hears every one');
  ageHours(join(env.SHIN_HEALTH_DIR, 'server-crash.phoned'), 7);
  await crash();
  assert.equal(tails(calls).filter((t) => t === 'phone').length, 2, 'still failing six hours on: told again');
  await sendAlert({ job: 'server-crash', ok: true, env, fetchFn: okFetch(calls) });
  await crash();
  assert.equal(tails(calls).filter((t) => t === 'phone').length, 4, 'the recovery, then the new failure at once');
});

test('a phone message that was refused is tried again at the next failure, and its recovery is still sent', async () => {
  const env = mkEnv(BOTH);
  const refusing = async (url) => ({ status: url.includes('ntfy') ? 429 : 200 });
  const r = await sendAlert({ job: 'usage', ok: false, detail: 'd', env, retryMs: 0, fetchFn: refusing });
  assert.equal(r.code, 1);
  assert.match(r.message, /HTTP 429/);
  const calls = [];
  await sendAlert({ job: 'usage', ok: false, detail: 'd', env, fetchFn: okFetch(calls) });
  assert.ok(tails(calls).includes('phone'));
  calls.length = 0;
  const env2 = mkEnv(BOTH);
  await sendAlert({ job: 'usage', ok: false, detail: 'd', env: env2, retryMs: 0, fetchFn: refusing });
  await sendAlert({ job: 'usage', ok: true, env: env2, fetchFn: okFetch(calls) });
  assert.ok(tails(calls).includes('usage?create=1'), 'Healthchecks was turned red, so it must be turned green');
});

test('a recovery the phone refuses is sent once, not at every later run (2026-12-02: retried every minute while ntfy answered 429)', async () => {
  const env = mkEnv(BOTH);
  await sendAlert({ job: 'server-crash', ok: false, detail: 'd', env, fetchFn: okFetch([]) });
  ageHours(join(env.SHIN_HEALTH_DIR, 'server-crash.alerted'), 7);
  let asked = 0;
  const refusing = async (url) => { asked++; return { status: url.includes('ntfy') ? 429 : 200 }; };
  const first = await alerts.keepGreen({ env, retryMs: 0, fetchFn: refusing });
  assert.equal(first.code, 1, 'the refusal is reported');
  asked = 0;
  await alerts.keepGreen({ env, retryMs: 0, fetchFn: refusing });
  await sendAlert({ job: 'server-crash', ok: true, env, retryMs: 0, fetchFn: refusing });
  assert.equal(asked, 0, 'Healthchecks took the recovery, so nothing is left to clear');
  const calls = [];
  await sendAlert({ job: 'server-crash', ok: false, detail: 'd', env, fetchFn: okFetch(calls) });
  assert.ok(tails(calls).includes('phone'), 'a new failure still reaches the phone');
});

/* ---------------- crash loop: three crashes in 15 minutes make the next start a safe one (D-295, 2026-12-02) */

const SH = spawnSync('sh', ['-c', 'exit 0']).status === 0;
const fwd = (p) => p.split('\\').join('/');
/** run-server.sh with a stand-in node that prints what it was started with. */
function startWith(times) {
  const dir = mkdtempSync(join(tmpdir(), 'pexi-start-'));
  mkdirSync(join(dir, 'app'));
  writeFileSync(join(dir, 'app', 'server.ts'), '');
  writeFileSync(join(dir, 'node'), '#!/bin/sh\necho "$1 warm=${SHIN_WARM_CACHES:-on}"\n', { mode: 0o755 });
  if (times !== null) writeFileSync(join(dir, 'server-crash.times'), times);
  const r = spawnSync('sh', [fwd(join(REPO, 'linux', 'run-server.sh'))], { encoding: 'utf8', env: { ...process.env, SHIN_REPO_DIR: fwd(dir), NODE_BIN: fwd(join(dir, 'node')), SHIN_HEALTH_DIR: fwd(dir), SHIN_WARM_CACHES: '' } });
  rmSync(dir, { recursive: true, force: true });
  return { out: r.stdout.trim(), err: r.stderr, status: r.status };
}

test('server start: a normal start has 6 GB and warms its caches; a missing or broken times file is a normal start', { skip: !SH && 'no sh' }, () => {
  const now = Math.floor(Date.now() / 1000);
  for (const times of [null, '', 'junk\n\nx y z\n', `${now - 5}\n${now - 9}\n`, `${now - 1000}\n${now - 2000}\n${now - 3000}\n${now - 4}\n`]) {
    const r = startWith(times);
    assert.equal(r.status, 0, r.err);
    assert.equal(r.out, '--max-old-space-size=6144 warm=on', JSON.stringify(times));
  }
});

test('server start: after three crashes in 15 minutes it has 8 GB and warms nothing, and says so', { skip: !SH && 'no sh' }, () => {
  const now = Math.floor(Date.now() / 1000);
  const r = startWith(`${now - 60}\n${now - 40}\n${now - 20}\n`);
  assert.equal(r.out, '--max-old-space-size=8192 warm=off');
  assert.match(r.err, /3 crashes in 15 minutes: safe start/);
});

test('server stop: a crash is timed, a normal stop is not, twenty are kept, and a folder it cannot write stops nothing', { skip: !SH && 'no sh' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'pexi-stop-'));
  const run = (result, health = dir) => spawnSync('sh', [fwd(join(REPO, 'linux', 'notify-stop.sh'))], { encoding: 'utf8', env: { ...process.env, SERVICE_RESULT: result, SHIN_REPO_DIR: fwd(dir), NODE_BIN: 'true', SHIN_HEALTH_DIR: fwd(health) } }).status;
  const times = () => (existsSync(join(dir, 'server-crash.times')) ? readFileSync(join(dir, 'server-crash.times'), 'utf8').trim().split('\n') : []);
  assert.equal(run('success'), 0);
  assert.equal(times().length, 0);
  assert.equal(run('core-dump'), 0);
  assert.equal(times().length, 1);
  assert.ok(Math.abs(Number(times()[0]) - Date.now() / 1000) < 60);
  writeFileSync(join(dir, 'server-crash.times'), Array.from({ length: 30 }, (_, i) => i + 1).join('\n') + '\n');
  assert.equal(run('signal'), 0);
  assert.equal(times().length, 20);
  assert.equal(run('signal', join(dir, 'no', 'such')), 0);
  rmSync(dir, { recursive: true, force: true });
});

test('what the gate leaves in its temp folder is gone after it, when it passes, throws, or was killed the time before', async () => {
  const base = mkdtempSync(join(tmpdir(), 'pexi-alert-'));
  mkdirSync(join(base, 'pexi-gate-killed', 'x'), { recursive: true });
  mkdirSync(join(base, 'someone-elses'));
  const put = (dir) => { writeFileSync(join(dir, 'left.txt'), 'x'); return dir; };
  const dir = await inGateTmp(put, base);
  assert.equal(existsSync(dir), false);
  await assert.rejects(inGateTmp((d) => { put(d); throw new Error('red'); }, base), /red/);
  assert.deepEqual(readdirSync(base), ['someone-elses']);
  rmSync(base, { recursive: true });
});
