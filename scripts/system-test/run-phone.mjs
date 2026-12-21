#!/usr/bin/env node
/**
 * The phone lane of the system test: the real iPhone app, installed in the simulator, driven screen by screen and
 * button by button (2026-12-03, Mac only). It reuses the installed-iPhone gate (scripts/iphone-run) for the build, the
 * simulator, the private test server and the first-run walk, then drives the app through phone-driver.js, which a
 * throwaway copy of the built app loads ahead of main.js. The shipped app is never changed.
 *
 *   node scripts/system-test/run-phone.mjs --commit <sha> [--phases screens,buttons,plugins,update] [--break] [--out <dir>]
 *
 * This script stands on the port the build talks to (8899) and passes calls on to the test server (8898), so it can
 * make the server down, slow or garbage. A box is written to evidence-phone.json only from a run; anything that could
 * not be made to fail is written to phone-not-proven.json with one reason.
 *
 * --break proves the checks can fail: the throwaway copy gets a Savings screen that throws and a Savings button nothing
 * can touch. Exit 0 only if BOTH are reported as failures. Nothing is written to the evidence file on that run.
 *
 * NOT RUN by this lane: a finger (presses are made inside the web view, after checking nothing covers the button),
 * the App Store, real purchases (Subscribe and Restore are only pressed with the Purchases plugin replaced), ML Kit
 * (no simulator slice), Android.
 */
import { spawn, spawnSync } from 'node:child_process';
import http from 'node:http';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { parseArgs } from 'node:util';
import { boxes } from './inventory.mjs';
import { abPass } from './phone-ab.mjs';
import { rangesPass } from './phone-ranges.mjs';
import { sixPass } from './phone-six.mjs';
import { sharePass, shareProbe } from './phone-share.mjs';
import { answersPass, usPass, piecesPass, photoAddNote } from './phone-answers.mjs';

const { values: args } = parseArgs({ options: {
  commit: { type: 'string' }, phases: { type: 'string', default: 'screens,buttons,plugins,update' }, break: { type: 'boolean', default: false },
  out: { type: 'string' }, prev: { type: 'string', default: 'b7cd94c' }, merge: { type: 'boolean', default: false }, breakperm: { type: 'boolean', default: false }, breakans: { type: 'boolean', default: false },
  breakshare: { type: 'boolean', default: false },
} });
const HERE = import.meta.dirname;
const ROOT = join(HERE, '..', '..');
const GATE = join(ROOT, 'scripts', 'iphone-run');
const WORK = join(homedir(), '.cache', 'pexi-iphone-gate');
const SHA = spawnSync('git', ['-C', ROOT, 'rev-parse', '--short', `${args.commit ?? 'HEAD'}^{commit}`], { encoding: 'utf8' }).stdout.trim();
const OUT = args.out ?? join(WORK, 'results', `${SHA}-phone${args.break ? '-break' : ''}`);
const BUNDLE = 'com.getpexi.app';
const PORT = 8899, BACK = 8898;
const HOW = 'installed app in a simulator';
const die = (m) => { console.error(`COULD NOT RUN: ${m}`); process.exit(2); };
const sh = (cmd, opts = {}) => spawnSync('bash', ['-c', cmd], { encoding: 'utf8', ...opts });
const say = (m) => { const line = `${new Date().toTimeString().slice(0, 8)} ${m}`; console.log(line); appendFileSync(join(OUT, 'status'), line + '\n'); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });

// ---- the double: the app's only way out ------------------------------------------------------------------
let rules = [];             // answers replaced on purpose: { match, method?, status?, body?, drop? }
let backPort = 0;           // the made-up-data server's port once it is up (answers phases)
let mode = 'up';            // up | down | slow | garbage
let waiting = null;         // the driver's open poll
let order = null;           // the order being worked
let nextId = 1;
const seenCalls = [];       // METHOD path, for the double-press check
const plusHeaders = [];     // the Plus mark on each call the app made, for the Plus states
const cors = { 'access-control-allow-origin': '*', 'cache-control': 'no-store' };
const double = http.createServer((req, res) => {
  if (req.url.startsWith('/__systest/poll')) {
    const give = () => { if (order && !order.sent) { order.sent = true; res.writeHead(200, cors); res.end(JSON.stringify(order.body)); return true; } return false; };
    if (give()) return;
    waiting = { give };
    const t = setTimeout(() => { if (waiting?.give === give) waiting = null; if (!res.writableEnded) { res.writeHead(200, cors); res.end('{}'); } }, 8000);
    res.on('close', () => clearTimeout(t));
    return;
  }
  if (req.url.startsWith('/__systest/done')) {
    let body = ''; req.on('data', (c) => { body += c; });
    req.on('end', () => { res.writeHead(200, cors); res.end('{}'); try { const m = JSON.parse(body); if (order && m.id === order.body.id) { const o = order; order = null; o.resolve(m.answer); } } catch { /* a torn answer is a timeout */ } });
    return;
  }
  if (req.method !== 'OPTIONS') plusHeaders.push(String(req.headers['x-shin-plus'] ?? ''));
  if (req.method !== 'OPTIONS') seenCalls.push(`${req.method} ${req.url.split('?')[0]}`);
  const rule = rules.find((x) => x.match.test(req.url) && (!x.method || x.method === req.method) && req.method !== 'OPTIONS');
  if (rule) { if (rule.drop) { req.socket.destroy(); return; } req.resume(); res.writeHead(rule.status ?? 200, { 'access-control-allow-origin': req.headers.origin ?? '*', 'content-type': 'application/json' }); res.end(JSON.stringify(rule.body ?? {})); return; }
  if (mode === 'down') { req.socket.destroy(); return; }
  if (mode === 'garbage' && req.method !== 'OPTIONS') { res.writeHead(200, { 'access-control-allow-origin': req.headers.origin ?? '*', 'content-type': 'application/json' }); res.end('<<<not json at all>>>'); return; }
  const pass = () => {
    const up = http.request({ host: '127.0.0.1', port: backPort || BACK, path: req.url, method: req.method, headers: req.headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
    up.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end(); });
    req.pipe(up);
  };
  if (mode === 'slow') setTimeout(pass, 4000); else pass();
});

/** One order to the app. Null when the app did not answer in time. */
function ask(op, more = {}, ms = 30000) {
  return new Promise((resolve) => {
    const id = nextId++;
    const t = setTimeout(() => { if (order?.body.id === id) order = null; resolve(null); }, ms);
    order = { body: { id, op, ...more }, sent: false, resolve: (a) => { clearTimeout(t); resolve(a); } };
    if (waiting) { const w = waiting; waiting = null; w.give(); }
  });
}

// ---- the simulator, the app copy, the test server ---------------------------------------------------------
// PHONE_SIM: another simulator by name (the ML Kit x86_64 one under Rosetta, pexi-phonetest-10); pexi-iphone-gate otherwise.
const SIMNAME = process.env.PHONE_SIM || 'pexi-iphone-gate';
const UD = sh(`xcrun simctl list devices available | sed -n "s/^ *${SIMNAME} (\\([0-9A-F-]*\\)).*/\\1/p" | head -1`).stdout.trim() || die('no simulator named pexi-iphone-gate (run scripts/iphone-run/run.sh once)');
const builtApp = (sha) => join(WORK, sha, 'dd', 'Build', 'Products', 'Debug-iphonesimulator', 'App.app');
/* run.sh names a build's folder by `git rev-parse --short` in its own clone, and a short name grows with the clone (b7cd94c
   was built as b7cd94cf), so the update phase died "not built" on a built commit (full test, 2026-12-21). The folder is the
   one whose name the commit's full id starts with. */
function builtName(ref) {
  const full = spawnSync('git', ['-C', ROOT, 'rev-parse', `${ref}^{commit}`], { encoding: 'utf8' }).stdout.trim();
  if (!full) return ref;
  const names = existsSync(WORK) ? readdirSync(WORK).filter((n) => /^[0-9a-f]{7,40}$/.test(n) && full.startsWith(n) && existsSync(join(WORK, n, 'built'))) : [];
  return names.sort((a, b) => b.length - a.length)[0] ?? ref;
}
function appCopy(ref, broken) {
  const sha = builtName(ref);
  // PHONE_APP: another build of this same commit (the ML Kit x86_64 try, pexi-phonetest-9).
  const from = ref === SHA && process.env.PHONE_APP ? process.env.PHONE_APP : builtApp(sha);
  if (!existsSync(from) || !existsSync(join(WORK, sha, 'built'))) die(`commit ${sha} is not built: scripts/iphone-run/run.sh build ${sha}`);
  const to = join(OUT, `App-${sha}.app`);
  cpSync(from, to, { recursive: true });
  cpSync(join(HERE, 'phone-driver.js'), join(to, 'public', 'js', 'systest-driver.js'));
  const index = join(to, 'public', 'index.html');
  const html = readFileSync(index, 'utf8');
  const tag = '<script type="module" src="/js/main.js">';
  if (!html.includes(tag)) die('index.html has no main.js tag to load the driver ahead of');
  // The driver's `js` order runs short bodies with new Function, which the app's own policy (no 'unsafe-eval') refuses:
  // the third pass's first probe failed on exactly that (2026-12-03). Only this throwaway copy's policy is widened.
  const csp = "script-src 'self'";
  if (!html.includes(csp)) die('index.html has no script-src policy to widen for the driver');
  writeFileSync(index, html.replace(csp, "script-src 'unsafe-eval' 'self'").replace(tag, `<script src="/js/systest-driver.js"></script>\n  ${tag}`));
  if (broken) {
    writeFileSync(join(to, 'public', 'js', 'screens', 'savings.js'), "export default { id: 'savings', title: 'Savings', render() { throw new Error('systest planted break'); } };\n");
    const main = join(to, 'public', 'js', 'main.js');
    writeFileSync(main, readFileSync(main, 'utf8') + "\ndocument.head.appendChild(Object.assign(document.createElement('style'), { textContent: '[data-act=\"guide\"]{pointer-events:none}' }));\n");
  }
  return to;
}
let server = null;
async function startServer() {
  if (sh(`curl -s -m2 http://127.0.0.1:${BACK}/api/health`).status === 0) die(`port ${BACK} is already taken`);
  server = spawn('env', ['-i', `HOME=${homedir()}`, `PATH=${process.env.PATH}`, `PORT=${BACK}`, 'node', 'server.ts'], { cwd: join(WORK, SHA, 'src', 'app'), stdio: ['ignore', 'ignore', 'ignore'] });
  for (let i = 0; i < 60; i++) { if (sh(`curl -s -m2 http://127.0.0.1:${BACK}/api/health`).status === 0) return; await sleep(500); }
  die('the test server did not start');
}
/** The same server code from the same commit, holding only made-up products and prices; no outside network. */
let seeded = null; let CODES = null;
async function startSeeded() {
  const log = join(OUT, 'seeded-server.log');
  seeded = spawn('bash', ['-c', `exec sandbox-exec -p '(version 1)(allow default)(deny network-outbound)(allow network-outbound (remote ip "localhost:*"))(allow network-outbound (remote unix-socket))' env -i HOME="$HOME" PATH="$PATH" PHONE_FREE_SCANS="${process.env.PHONE_FREE_SCANS ?? ''}" node --no-warnings "${join(HERE, 'phone-server.mjs')}" "${join(WORK, SHA, 'src', 'app')}" > "${log}" 2>&1`], { stdio: 'ignore' });
  for (let i = 0; i < 90; i++) { await sleep(500); const t = existsSync(log) ? readFileSync(log, 'utf8') : ''; const m = /PORT=([0-9]+)/.exec(t); if (m) { backPort = Number(m[1]); CODES = JSON.parse(/CODES (.*)/.exec(t)[1]); return; } }
  die('the made-up-data server did not start');
}
const sim = (c) => sh(`xcrun simctl ${c}`);
function cleanInstall(app) {
  sim(`boot ${UD}`); if (sim(`bootstatus ${UD} -b`).status !== 0) die('the simulator will not boot');
  sim(`terminate ${UD} ${BUNDLE}`); sim(`uninstall ${UD} ${BUNDLE}`);
  for (const c of [`keychain ${UD} reset`, `privacy ${UD} reset all`, `location ${UD} set 43.2557,-79.8711`, `ui ${UD} content_size large`, `install ${UD} "${app}"`]) if (sim(c).status !== 0) die(`simctl ${c}`);
}
/** The gate's own first-run walk (XCUITest): answers the system prompts and ends on the camera after a reopen. */
function walk(tag) {
  const gems = sh('echo /opt/homebrew/Cellar/cocoapods/*/libexec').stdout.trim();
  if (sh(`rm -rf "${WORK}/gate-project"; GEM_PATH=${gems} /opt/homebrew/opt/ruby/bin/ruby "${GATE}/make-project.rb" "${WORK}/gate-project" "${GATE}"`).status !== 0) die('cannot write the gate test project');
  const dir = join(OUT, `walk-${tag}`); mkdirSync(dir, { recursive: true });
  const r = sh(`TEST_RUNNER_GATE_OUT="${dir}" TEST_RUNNER_GATE_ANSWER=allow nice xcodebuild test -project "${WORK}/gate-project/Gate.xcodeproj" -scheme Gate -destination "id=${UD}" -derivedDataPath "${WORK}/gate-dd" -only-testing:GateTests/GateTests/testFirstAndSecondLaunch > "${dir}/xcodebuild.log" 2>&1`);
  if (r.status !== 0) die(`the first-run walk did not complete, see ${dir}/xcodebuild.log`);
}
async function relaunch(extra = '') {
  sim(`terminate ${UD} ${BUNDLE}`); await sleep(1500);
  sim(`launch ${UD} ${BUNDLE} ${extra}`);
  for (let i = 0; i < 10; i++) { const s = await ask('state', {}, 6000); if (s && s.screen) { await sleep(2500); return ask('state', {}, 8000); } await sleep(1000); }
  return null;
}

// ---- judging ----------------------------------------------------------------------------------------------
const ALL = boxes(ROOT).filter((b) => ['screen', 'button', 'permission', 'plugin'].includes(b.kind));
const evidence = {}; const notProven = {};
// --merge: start from the committed results, so a run of some phases replaces only the boxes it drives.
if (args.merge) { Object.assign(evidence, JSON.parse(readFileSync(join(HERE, 'evidence-phone.json'), 'utf8'))); Object.assign(notProven, JSON.parse(readFileSync(join(HERE, 'phone-not-proven.json'), 'utf8'))); }
const put = (key, ok, saw) => { evidence[key] = { how: HOW, commit: SHA, ok, saw: saw.slice(0, 300), at: new Date().toISOString() }; delete notProven[key]; if (!ok) say(`FAIL ${key}: ${saw.slice(0, 200)}`); };
const unproven = (key, why) => { if (!evidence[key]) notProven[key] = why; };
const SCREENS = [...new Set(ALL.filter((b) => b.kind === 'screen').map((b) => b.id))];
const BUTTONS = [...new Set(ALL.filter((b) => b.kind === 'button').map((b) => b.id))];
const fault = (s) => (!s ? 'the app stopped answering' : s.errScreen ? 'the app showed its "this screen failed" page' : s.errors?.length ? `JavaScript error: ${s.errors[0]}` : s.bodyLen < 10 ? 'the screen is empty' : s.busyStuck ? 'still busy after 15 s' : null);

/** Open every screen under one condition. `extra(state)` adds a condition-specific requirement. */
async function screensPass(condition, extra = () => null) {
  let n = 0;
  for (const id of SCREENS) {
    const key = `screen:${id}:${condition}`;
    let s = await ask('open', { id });
    if (!s) { s = await relaunch(); unproven(key, 'the app stopped answering when this screen was asked for'); continue; }
    const bad = fault(s) ?? extra(s);
    if (bad) put(key, false, `opening ${id}: ${bad}`);
    else if (s.screen !== id) unproven(key, `asking for it shows "${s.screen}" instead (not a screen with its own address, or it needs data this run has not made)`);
    else { put(key, true, `opened ${id}: ${s.textLen} characters, ${s.acts.length} buttons, no error, language ${s.lang}, text ${s.fontPx}px`); n++; }
  }
  say(`screens under "${condition}": ${n} of ${SCREENS.length} proven`);
}

const LAST = new Set(['back', 'close', 'close-detail', 'cancel-scan', 'correct-cancel', 'notthis-back', 'skip', 'notnow', 'pad-skip', 'screen-error-home']);
const MOVES = new Set(['camera', 'you', 'progress', 'watchlist', 'market', 'savings', 'pastscans', 'guide', 'removed', 'plus', 'welcome', 'legal', 'report', 'share-sheet']);
const STORE = new Set(['subscribe', 'restore']);   // only pressed with the Purchases plugin replaced
const rank = (a) => (LAST.has(a) ? 1 : MOVES.has(a) ? 2 : 0);

/** Press every button that can be reached, under one condition. Returns the ids pressed. */
async function buttonsPass(condition, { twice = false, record = true, allowStore = false } = {}) {
  const tried = new Set(); const filled = new Set();
  const result = (act, r, callsBefore) => {
    if (!record) return;
    const key = `button:${act}:${condition}`;
    const bad = fault(r) ?? (!r.tappable ? `something else is on top of it (${r.top})` : !r.changed ? 'pressing it changed nothing: no screen change, no call, nothing' : r.hidden ? 'the app left the screen' : null);
    const calls = seenCalls.slice(callsBefore).filter((c) => !c.startsWith('GET'));
    const dup = twice && calls.length > 1 && new Set(calls).size < calls.length ? `; the double press sent ${calls.join(', ')}` : '';
    put(key, !bad, bad ? `pressing ${act}: ${bad}` : `pressed ${act}${twice ? ' twice' : ''} on ${r.screen}: it responded (${r.fetches} calls, ${r.pluginCalls} native calls), no error${dup}`);
  };
  for (const start of ['camera', ...SCREENS.filter((s) => s !== 'camera')]) {
    for (let round = 0; round < 12; round++) {
      let s = await ask('open', { id: start });
      if (!s) { s = await relaunch(); if (!s) break; continue; }
      if (s.screen !== start) break;
      let pressedHere = 0;
      for (let step = 0; step < 60; step++) {
        const open = s.acts.filter((a) => !tried.has(a) && !s.disabled.includes(a) && (allowStore || !STORE.has(a))).sort((a, b) => rank(a) - rank(b));
        if (!open.length) {
          const sig = `${s.screen}|${s.acts.join(',')}`;
          if (filled.has(sig)) break;
          filled.add(sig);
          const f = await ask('fill', { text: 'kraft dinner original 225g' });
          if (!f) { s = await relaunch(); break; }
          if (!f.filled) { const d = await ask('tapText', { text: '2' }); if (d?.tapped) { await ask('tapText', { text: '0' }); s = await ask('tapText', { text: '0' }) ?? s; continue; } break; }
          s = f; continue;
        }
        const act = open[0]; tried.add(act); pressedHere++;
        const before = seenCalls.length;
        const r = await ask('press', { act, twice });
        if (!r || r.hidden) { if (record) put(`button:${act}:${condition}`, false, `pressing ${act}: ${r ? 'the app left the screen' : 'the app stopped answering within 30 s'}`); s = await relaunch(); if (!s) return tried; break; }
        if (r.missing) { tried.delete(act); s = r; break; }
        result(act, r, before);
        s = r;
      }
      if (!pressedHere) break;
    }
  }
  if (record) for (const b of BUTTONS) if (!tried.has(b)) unproven(`button:${b}:${condition}`, STORE.has(b) ? 'a real store button: only pressed with the Purchases plugin replaced' : 'never on screen in any state this run reached');
  say(`buttons under "${condition}": ${[...tried].length} of ${BUTTONS.length} pressed`);
  return tried;
}

const PLUGINS = {
  '@capacitor-community/in-app-review': ['InAppReview'], '@capacitor-mlkit/barcode-scanning': ['BarcodeScanner'], '@capacitor-mlkit/text-recognition': ['TextRecognition'],
  '@capacitor/camera': ['Camera', 'checkPermissions'], '@capacitor/filesystem': ['Filesystem', 'checkPermissions'], '@capacitor/geolocation': ['Geolocation', 'checkPermissions'],
  '@capacitor/haptics': ['Haptics', 'selectionStart'], '@capacitor/text-zoom': ['TextZoom', 'getPreferred'], '@revenuecat/purchases-capacitor': ['Purchases', 'isConfigured'], 'capacitor-secure-storage-plugin': ['SecureStoragePlugin', 'keys'],
};
async function pluginsPass() {
  for (const [pkg, [name, method]] of Object.entries(PLUGINS)) {
    const p = await ask('plugin', { name, method });
    const key = `plugin:${pkg}:present`;
    if (!p) { unproven(key, 'the app stopped answering'); await relaunch(); continue; }
    if (/mlkit/.test(pkg)) {
      unproven(key, 'not in the simulator build (Google ships no simulator slice); real phone only');
      if (p.available) say(`NOTE ${name} reports available in a build that should not have it`);
      else say(`seen failing on purpose: ${name} is absent from this build and the present check says so (available=false)`);
      continue;
    }
    if (!p.available) put(key, false, `${name} is not registered in the installed app (registered: ${p.headers.join(', ')})`);
    else if (method && p.threw) put(key, false, `${name}.${method} failed: ${p.threw}`);
    else put(key, true, `${name} is registered in the installed app${method ? ` and ${name}.${method}() answered ${p.result}` : ''}`);
  }
  // Absent and throwing: replace one plugin at a time, reload, then open every screen and press every button.
  for (const [pkg, [name]] of Object.entries(PLUGINS)) {
    for (const [condition, how] of [['missing', 'missing'], ['throws', 'throws']]) {
      const key = `plugin:${pkg}:${condition}`;
      await ask('stub', { name, mode: how }, 8000); await sleep(4000);
      const s = await ask('state', {}, 15000);
      if (!s || s.stub?.name !== name) { unproven(key, 'the replaced plugin did not take hold after a reload'); await relaunch(); continue; }
      const bad = [];
      for (const id of SCREENS) { const o = await ask('open', { id }); const f = fault(o); if (f) bad.push(`${id}: ${f}`); if (!o) await relaunch(); }
      const before = Object.keys(evidence).length;
      const pressed = await buttonsPass(`with ${name} ${how}`, { record: false, allowStore: name === 'Purchases' });
      const st = await ask('state', {}, 15000);
      const f = fault(st); if (f) bad.push(`after pressing ${pressed.size} buttons: ${f}`);
      void before;
      put(key, bad.length === 0, bad.length ? `with ${name} ${how}: ${bad.slice(0, 3).join('; ')}` : `with every ${name} call ${how === 'missing' ? 'answering "not implemented"' : 'throwing'}: all ${SCREENS.length} screens opened and ${pressed.size} buttons were pressed with no JavaScript error, no failed-screen page and no empty screen`);
    }
  }
  await ask('stub', {}, 8000); await sleep(4000);
}

// ---- the second pass (2026-12-03): text size measured, the camera's own buttons, permissions, Plus --------
/** The largest text, judged by what the first pass could not see: the style the app sets and the height of real text. */
async function textSizePass() {
  sim(`ui ${UD} content_size large`); await relaunch();
  const base = {};
  for (const id of SCREENS) { const o = await ask('open', { id }); if (!o) { await relaunch(); continue; } if (o.screen === id) base[id] = await ask('measure'); }
  sim(`ui ${UD} content_size accessibility-extra-extra-extra-large`); await relaunch();
  const pref = await ask('plugin', { name: 'TextZoom', method: 'getPreferred' });
  say(`largest text: the phone's preferred size, as the app's own plugin reads it: ${pref?.result ?? pref?.threw ?? 'no answer'}`);
  let n = 0;
  for (const id of SCREENS) {
    const key = `screen:${id}:largest text`;
    const o = await ask('open', { id });
    if (!o) { await relaunch(); delete evidence[key]; unproven(key, 'the app stopped answering when this screen was asked for'); continue; }
    const bad = fault(o);
    if (bad) { put(key, false, `opening ${id}: ${bad}`); continue; }
    if (o.screen !== id) { delete evidence[key]; unproven(key, `asking for it shows "${o.screen}" instead (not a screen with its own address, or it needs data this run has not made)`); continue; }
    const m = await ask('measure'); const b = base[id];
    if (!m || !b) { delete evidence[key]; unproven(key, 'could not be measured at both text sizes'); continue; }
    const grew = m.probeH > b.probeH * 1.2;
    const realGrew = m.realH != null && b.realH != null && m.realText === b.realText ? m.realH > b.realH * 1.2 : null;
    const saw = `style on the page ${m.tsa || 'not set'} (normal: ${b.tsa || 'not set'}); a one-line 16px text box is ${m.probeH}px tall (normal ${b.probeH}px); the screen's own "${m.realText}" is ${m.realH}px tall (normal "${b.realText}" ${b.realH}px)`;
    if (m.tsa !== '150%') put(key, false, `opening ${id}: the app did not set the larger size: ${saw}`);
    else if (!grew || realGrew === false) put(key, false, `opening ${id}: the size is set but text did not grow: ${saw}`);
    else { put(key, true, `opened ${id} at the largest text: ${saw}; no error`); n++; }
  }
  say(`screens under "largest text" (measured): ${n} of ${SCREENS.length} proven`);
  sim(`ui ${UD} content_size large`); await relaunch();
}

/** torch, scan-barcode and chip-barcode, each pressed on a freshly opened camera with no sheet over it. */
async function camButtonsPass() {
  for (const [condition, twice, net] of [['normal', false, 'up'], ['tapped twice fast', true, 'up'], ['offline', false, 'down']]) {
    for (const act of ['torch', 'scan-barcode', 'chip-barcode']) {
      const key = `button:${act}:${condition}`;
      mode = net; const st = await relaunch(); const m = st ? await ask('measure') : null;
      if (!st || !m || st.screen !== 'camera' || m.sheets.length) { delete evidence[key]; unproven(key, `the bare camera could not be reached after a reopen (on ${st?.screen ?? 'nothing'}, sheets open: ${m?.sheets.join(', ') || 'none'})`); continue; }
      const r = await ask('press', { act, twice });
      if (!r || r.missing) { delete evidence[key]; unproven(key, r ? 'not on the bare camera screen' : 'the app stopped answering'); continue; }
      const where = `on the bare camera, no sheet open, aria-pressed ${r.ariaBefore} -> ${r.ariaAfter}`;
      const bad = fault(r) ?? (!r.tappable ? `something is on top of it with no sheet open (${r.top})` : null);
      if (bad) put(key, false, `pressing ${act} ${where}: ${bad}`);
      else if (act === 'chip-barcode' && r.ariaBefore === 'true' && r.ariaAfter === 'true') { delete evidence[key]; unproven(key, 'it is the mode already selected on the bare camera (aria-pressed true before and after), so pressing it is meant to change nothing and this press cannot fail; the other mode opens a sheet over it'); say(`EXPLAINED ${key}: already selected, nothing to change; touchable=${r.tappable}`); }
      else {
        // The camera screen changes on its own while idle, so "something changed" proves nothing here: the button itself must change.
        const moved = r.ariaBefore !== r.ariaAfter || r.own !== r.ownBefore || r.screen !== 'camera' || r.fetches > 0 || r.pluginCalls > 0;
        if (!moved) put(key, false, `pressing ${act} ${where}: the button itself did not change (${r.own}), no call, no screen change`);
        else put(key, true, `pressed ${act}${twice ? ' twice' : ''} ${where}: the button went from ${r.ownBefore} to ${r.own} (${r.fetches} calls, ${r.pluginCalls} native calls), no error`);
      }
    }
  }
  mode = 'up'; await relaunch();
}

/** The two plugin checks the first pass got wrong on its own side. */
async function plugFixPass() {
  for (const pkg of ['@capacitor/haptics', '@capacitor/text-zoom']) {
    const [name, method] = PLUGINS[pkg]; const key = `plugin:${pkg}:present`;
    const p = await ask('plugin', { name, method });
    if (!p) { unproven(key, 'the app stopped answering'); await relaunch(); continue; }
    if (!p.available) put(key, false, `${name} is not registered in the installed app`);
    else if (p.threw) put(key, false, `${name}.${method} failed: ${p.threw}`);
    else put(key, true, `${name} is registered in the installed app and ${name}.${method}() answered ${p.result}`);
  }
}

/** The four iOS permissions, switched with simctl privacy and read back from inside the installed app. */
const PERMS = {
  NSCameraUsageDescription: ['camera', (p) => p.cam?.camera], NSLocationWhenInUseUsageDescription: ['location', (p) => p.geo?.location],
  NSPhotoLibraryUsageDescription: ['photos', (p) => p.cam?.photos], NSPhotoLibraryAddUsageDescription: ['photos-add', (p) => p.cam?.photos],
};
async function permsPass(breakIt) {
  const read = async (verb, svc, get) => {
    const done = sim(`privacy ${UD} ${verb} ${svc} ${BUNDLE}`).status === 0;
    const st = await relaunch(); const p = st ? await ask('perm', { pos: svc === 'location', gum: svc === 'camera' }, 40000) : null;
    return { p, done, got: p ? String(get(p)) : 'no answer', bad: fault(p) };
  };
  const near = (p) => Boolean(p?.pos && typeof p.pos.lat === 'number' && Math.abs(p.pos.lat - 43.26) < 0.05 && Math.abs(p.pos.lon + 79.87) < 0.05);
  const more = (svc, x) => (svc === 'location' ? `; asking for a position answered ${JSON.stringify(x.p?.pos ?? null).slice(0, 80)}` : svc === 'camera' ? `; the page's own camera request answered ${x.p?.gum}` : '');
  if (breakIt) {
    const a = await read('revoke', 'location', PERMS.NSLocationWhenInUseUsageDescription[1]);
    const ok = a.got === 'granted' && near(a.p);
    say(`BREAK permission location "allowed", with location switched OFF instead: ${ok ? 'MISSED' : 'CAUGHT'} (reports ${a.got}${more('location', a)})`);
    return !ok;
  }
  let prompts = [];
  try { prompts = readFileSync(join(OUT, 'walk-new', 'events.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((e) => e.type === 'prompt' && e.source === 'system'); } catch { /* no walk file: every prompt box stays not proven */ }
  for (const [id, [svc, get]] of Object.entries(PERMS)) {
    const K = (c) => `permission:${id}:${c}`;
    const a = await read('grant', svc, get); const r = await read('revoke', svc, get); const g = await read('grant', svc, get);
    if (a.got === r.got) {
      for (const c of ['allowed', 'refused', 'refused then allowed in Settings']) { delete evidence[K(c)]; unproven(K(c), `switching ${svc} on and off did not move what the installed app reads (${a.got} both ways), so this check could not fail`); }
      say(`NOT PROVEN ${id}: reading stayed "${a.got}" with ${svc} on and off`);
    } else {
      const aOk = a.got === 'granted' && !a.bad && (svc !== 'location' || near(a.p));
      const rOk = r.got === 'denied' && !r.bad && (svc !== 'location' || !near(r.p));
      const gOk = rOk && g.got === 'granted' && !g.bad && (svc !== 'location' || near(g.p));
      put(K('allowed'), aOk, `${svc} switched on, app reopened on ${a.p?.screen}: the installed app reports "${a.got}"${more(svc, a)}${a.bad ? '; ' + a.bad : '; no error'}`);
      put(K('refused'), rOk, `${svc} switched off, app reopened on ${r.p?.screen}: the installed app reports "${r.got}"${more(svc, r)}${r.bad ? '; ' + r.bad : '; no error, screen not empty'}`);
      put(K('refused then allowed in Settings'), gOk, `refused ("${r.got}"), then switched back on (by simctl, the switch Settings flips; the Settings screen itself was not tapped), app reopened: reports "${g.got}"${more(svc, g)}${g.bad ? '; ' + g.bad : ''}`);
    }
    const word = svc === 'location' ? 'location' : svc === 'camera' ? 'camera' : 'photo';
    const pr = prompts.find((e) => String(e.title).toLowerCase().includes(word));
    if (!pr) { delete evidence[K('names Pexi in the prompt')]; unproven(K('names Pexi in the prompt'), `iOS did not raise this prompt during the first-run walk in the simulator (prompts seen: ${prompts.map((e) => e.title).join(' | ') || 'none'})`); }
    else { const body = (pr.texts ?? []).filter((x) => x !== pr.title).join(' '); put(K('names Pexi in the prompt'), /Pexi/.test(pr.title) && /Pexi/.test(body), `the system prompt read: ${pr.title} / ${body}`); }
  }
  return true;
}

/** Plus states against the fake store in phone-driver.js. The real store and RevenueCat are never called here. */
async function plusPass() {
  const store = async (scenario) => {
    await ask('stub', { name: 'Purchases', mode: 'store', scenario }, 8000); await sleep(2500);
    let st = await relaunch();
    for (let i = 0; i < 8 && st && !(st.stub?.scenario === scenario && st.storeCalls.includes('getCustomerInfo')); i++) { await sleep(1000); st = await ask('state'); }
    await sleep(1000); return ask('state');
  };
  const paywall = async () => {
    let p = await ask('open', { id: 'paywall' });
    if (p && p.screen !== 'paywall') { await ask('open', { id: 'you' }); await ask('press', { act: 'plus' }); await sleep(1500); p = await ask('state'); }
    for (let i = 0; i < 8 && p && (p.pwState === 'loading' || p.pwState === null); i++) { await sleep(700); p = await ask('state'); }
    return p;
  };
  const has = (p, ...acts) => acts.every((a) => p?.acts.includes(a));
  const P = (name, ok, saw) => put(`plus:${name}:fake store`, ok, saw);
  const told = (st) => `the store was asked (${st?.storeCalls.join(', ') || 'no calls'})`;

  let st = await store('free'); let p = await paywall();
  const freeOk = (s2, p2) => s2?.plusSetting === '0' && p2?.screen === 'paywall' && p2.pwState === 'plans' && has(p2, 'subscribe', 'restore') && !fault(p2);
  P('free', freeOk(st, p), `store says no Plus: ${told(st)}; the app holds Plus=${st?.plusSetting}; the Plus screen is on "${p?.screen}" in state "${p?.pwState}" with buttons ${p?.acts.join(', ')}${fault(p) ? '; ' + fault(p) : '; no error'}`);
  const r = p?.screen === 'paywall' ? await ask('press', { act: 'restore' }) : null; await sleep(1500); const ra = await ask('state');
  P('restore with none bought', Boolean(r && r.tappable && ra && ra.pwState === 'plans' && ra.pwMsg && ra.plusSetting === '0' && !fault(r) && !fault(ra)), `Restore pressed with nothing bought: ${told(ra)}; the screen went back to "${ra?.pwState}" and said "${ra?.pwMsg}"; Plus=${ra?.plusSetting}${fault(ra) ? '; ' + fault(ra) : '; no error'}`);

  plusHeaders.length = 0; st = await store('subscribed'); p = await paywall(); await ask('open', { id: 'camera' }); await ask('open', { id: 'market' }); await sleep(1500);
  say(`BREAK Plus "free" check run against a subscribed store: ${freeOk(st, p) ? 'MISSED' : 'CAUGHT'} (Plus=${st?.plusSetting})`);
  const sent = plusHeaders.filter((h) => h === '1').length;
  P('subscribed', st?.plusSetting === '1' && !fault(st) && !fault(p) && (plusHeaders.length === 0 || sent > 0), `store says Plus is active: ${told(st)}; the app holds Plus=${st?.plusSetting}; ${sent} of ${plusHeaders.length} server calls carried the Plus mark; the Plus screen shows state "${p?.pwState}" on "${p?.screen}"${fault(p) ? '; ' + fault(p) : '; no error'}`);
  const wasPlus = st?.plusSetting === '1';

  plusHeaders.length = 0; st = await store('free'); await ask('open', { id: 'market' }); await sleep(1500);
  const still = plusHeaders.filter((h) => h === '1').length;
  P('lapsed', wasPlus && st?.plusSetting === '0' && !fault(st), `Plus was active, then the store stopped reporting it: ${told(st)}; after a reopen the app holds Plus=${st?.plusSetting}; ${still} of ${plusHeaders.length} server calls after that still carried the Plus mark${fault(st) ? '; ' + fault(st) : '; no error'}`);

  st = await store('unreachable'); p = await paywall();
  const rr = p?.screen === 'paywall' ? await ask('press', { act: 'restore' }) : null; await sleep(1500); const ua = await ask('state');
  const rt = ua?.acts.includes('retry') ? await ask('press', { act: 'retry' }) : null; await sleep(1500); const ub = await ask('state');
  P('RevenueCat unreachable', st?.plusSetting === '0' && p?.pwState === 'failed' && has(p, 'retry', 'restore') && Boolean(rr?.tappable) && Boolean(ua?.pwMsg) && Boolean(rt?.tappable) && ub?.pwState === 'failed' && ![st, p, rr, ua, rt, ub].some((x) => fault(x)),
    `every store call failing: the app kept Plus=${st?.plusSetting}; the Plus screen showed state "${p?.pwState}" with buttons ${p?.acts.join(', ')}; Restore then said "${ua?.pwMsg}"; Try again left it in "${ub?.pwState}"; ${[st, p, rr, ua, rt, ub].map((x) => fault(x)).filter(Boolean)[0] ?? 'no error'}`);
  await store('subscribed'); st = await store('unreachable');
  say(`NOTE Plus, store unreachable after Plus was active: the app holds Plus=${st?.plusSetting} (purchases.js keeps the last known answer)`);
  await ask('stub', {}, 8000); await sleep(3000); await relaunch();
  const keys = Object.keys(evidence).filter((k) => k.startsWith('plus:'));
  say(`Plus states against the fake store: ${keys.filter((k) => evidence[k].ok).length} of 5 proven`);
}

// ---- the run ----------------------------------------------------------------------------------------------
function save() {
  if (args.break || args.breakperm || args.breakans || args.breakshare) return;
  for (const b of ALL) if (!evidence[b.key] && !notProven[b.key]) notProven[b.key] = b.kind === 'permission' ? (b.id.startsWith('android') ? 'Android: not run on this Mac' : 'not driven by this script (see the installed-iPhone gate for location)') : 'not reached by this run';
  writeFileSync(join(OUT, 'evidence-phone.json'), JSON.stringify(evidence, null, 1));
  writeFileSync(join(OUT, 'phone-not-proven.json'), JSON.stringify(notProven, null, 1));
  const by = {}; for (const b of ALL) { const k = (by[b.kind] ??= { total: 0, proven: 0, failing: 0 }); k.total++; if (evidence[b.key]?.ok) k.proven++; if (evidence[b.key]?.ok === false) k.failing++; }
  writeFileSync(join(OUT, 'summary.json'), JSON.stringify(by));
  say(`SUMMARY ${JSON.stringify(by)}`);
}
const phases = new Set(args.phases.split(','));
process.on('exit', () => { server?.kill(); seeded?.kill(); });
await new Promise((r) => double.listen(PORT, '127.0.0.1', r).on('error', () => die(`port ${PORT} is already taken`)));
await startServer();
const app = appCopy(SHA, args.break);
cleanInstall(app);
// PHONE_NO_WALK: the gate's XCUITest walk is built for the arm64 simulator; the x86_64 ML Kit check skips it.
if (process.env.PHONE_NO_WALK) say('first-run walk skipped (PHONE_NO_WALK)'); else { say('first-run walk started'); walk('new'); say('first-run walk ended'); }
let s = await relaunch();
if (!s) die('the driver inside the app never answered');
const baseFont = s.fontPx;
say(`driver answering on ${s.screen}; text ${baseFont}px, language ${s.lang}`);

if (args.break) {
  const sv = await ask('open', { id: 'savings' });
  const you = await ask('open', { id: 'you' });
  const pr = await ask('press', { act: 'guide' });
  const screenCaught = Boolean(fault(sv)); const buttonCaught = Boolean(pr && !pr.missing && !pr.tappable);
  say(`BREAK screen savings: ${screenCaught ? 'CAUGHT' : 'MISSED'} (${fault(sv) ?? 'no fault seen'})`);
  say(`BREAK button guide: ${buttonCaught ? 'CAUGHT' : 'MISSED'} (${pr ? (pr.missing ? 'button not on You' : `tappable=${pr.tappable}, top=${pr.top}`) : 'no answer'})`);
  say(`BREAK control, You screen itself: ${fault(you) ? 'FAULT ' + fault(you) : 'fine'}`);
  process.exit(screenCaught && buttonCaught && !fault(you) ? 0 : 1);
}

if (phases.has('screens')) {
  await screensPass('first launch');
  mode = 'slow'; await relaunch(); await screensPass('slow network'); mode = 'up';
  mode = 'down'; await relaunch(); await screensPass('offline'); mode = 'up';
  await relaunch('-AppleLanguages "(fr-CA)" -AppleLocale fr_CA'); await screensPass('French', (st) => (/^fr/.test(st.lang) ? null : `the app's language is "${st.lang}", not French`));
  // The largest text is the textsize phase: the page's root size read here stays 16 px by design, so this pass failed every screen.
  for (const id of SCREENS) unproven(`screen:${id}:US phone`, 'the simulator has no App Store country to set');
  mode = 'garbage'; await relaunch(); let g = 0; for (const id of SCREENS) { const o = await ask('open', { id }); const f = fault(o); if (f) { g++; say(`GARBAGE SERVER ${id}: ${f}`); } if (!o) await relaunch(); } say(`server answering garbage: ${g} of ${SCREENS.length} screens faulted`); mode = 'up'; await relaunch();
  save();
}
if (phases.has('buttons')) {
  await buttonsPass('normal'); save();
  await relaunch(); await buttonsPass('tapped twice fast', { twice: true }); save();
  mode = 'down'; await relaunch(); await buttonsPass('offline'); mode = 'up'; await relaunch(); save();
}
if (phases.has('plugins')) { await pluginsPass(); save(); }
// ML Kit on an x86_64 build under Rosetta (pexi-phonetest-10): the plugins phase's present check, plus one real call each
// on a still image copied into the app's Documents. PHONE_MLKIT_IMG: a folder holding barcode.png and pricetag.png.
if (phases.has('mlkit')) {
  const docs = join(sh(`xcrun simctl get_app_container ${UD} ${BUNDLE} data`).stdout.trim(), 'Documents');
  mkdirSync(docs, { recursive: true });
  for (const f of ['barcode.png', 'pricetag.png']) cpSync(join(process.env.PHONE_MLKIT_IMG ?? '', f), join(docs, f));
  const calls = { '@capacitor-mlkit/barcode-scanning': ['readBarcodesFromImage', 'barcode.png'], '@capacitor-mlkit/text-recognition': ['processImage', 'pricetag.png'] };
  for (const [pkg, [method, file]] of Object.entries(calls)) {
    const [name] = PLUGINS[pkg]; const key = `plugin:${pkg}:present`;
    const p = await ask('plugin', { name });
    if (!p) { unproven(key, 'the app stopped answering'); await relaunch(); continue; }
    say(`MLKIT present ${name}: available=${p.available}; registered ${p.headers.join(', ')}`);
    const seen = [];
    for (const path of [join(docs, file), `file://${join(docs, file)}`]) {
      const r = await ask('plugin', { name, method, arg: { path } }, 20000);
      const line = `${method}(${file}, ${path.startsWith('file') ? 'file URL' : 'plain path'}): ${r?.threw ? 'threw ' + r.threw : r?.result ?? 'no answer'}`;
      say(`MLKIT ${name}.${line}`); seen.push(line);
    }
    put(key, p.available, p.available ? `${name} is registered in the installed x86_64 build on a Rosetta simulator; ${seen.join('; ')}` : `${name} is not registered in the installed app (registered: ${p.headers.join(', ')})`);
  }
  save();
}
if (args.breakperm) { const caught = await permsPass(true); sim(`privacy ${UD} grant location ${BUNDLE}`); process.exit(caught ? 0 : 1); }
if (phases.has('plugfix')) { await plugFixPass(); save(); }
if (phases.has('cambuttons')) { await camButtonsPass(); save(); }
if (phases.has('perms')) { await permsPass(false); save(); }
if (phases.has('plus')) { await plusPass(); save(); }
if (phases.has('textsize')) { await textSizePass(); save(); }
const ctx = () => ({ out: OUT, ask, put, unproven, relaunch, say, sleep, fault, sim, UD, SCREENS, evidence, notProven, seenCalls, codes: CODES, broken: args.breakans, setMode: (m) => { mode = m; }, setRules: (r) => { rules = r; } });
if (phases.has('ab') || phases.has('answers') || phases.has('pieces') || phases.has('us') || phases.has('share') || phases.has('six') || args.breakans) { await startSeeded(); say(`made-up-data server up (${CODES.taters}, priced ${CODES.fries[0]})`); }
if (args.breakans) { const caught = await answersPass(ctx()); process.exit(caught ? 0 : 1); }
// The probe: share with nothing saved. Alone, it exits after saying what the driver reports (no evidence written).
if (phases.has('shareprobe')) { const p = await shareProbe(ctx()); if (phases.size === 1) { say(`PROBE done: ${p}`); process.exit(0); } }
if (phases.has('ab')) { await abPass(ctx()); save(); }
if (phases.has('ranges')) { await rangesPass(ctx(), SHA); save(); }
if (phases.has('share')) {
  // After an update: the previous build installed clean, `before` (the history) made on it, this build installed over it.
  const update = async (before) => {
    const old = appCopy(args.prev, false);
    cleanInstall(old); say(`share: walk on the previous version ${args.prev} started`); walk('prev-share'); say('share: walk on the previous version ended');
    if (!(await relaunch())) { say('share: the previous version did not answer'); return null; }
    await before(); sim(`terminate ${UD} ${BUNDLE}`);
    if (sim(`install ${UD} "${app}"`).status !== 0) die('install over the previous version');
    return relaunch();
  };
  const r = await sharePass(ctx(), { breakIt: args.breakshare, update });
  if (args.breakshare) { const n = Object.keys(r).length, red = Object.values(r).filter((v) => !v).length; say(`BREAK share: ${red} of ${n} conditions red`); process.exit(n === 7 && red === 7 ? 0 : 1); }
  save();
}
if (phases.has('answers')) { await answersPass(ctx()); save(); }
if (phases.has('pieces')) { await piecesPass(ctx()); save(); }
if (phases.has('us')) { await usPass(ctx()); save(); }
if (phases.has('photoadd')) { photoAddNote(ctx()); save(); }
if (phases.has('six')) { await sixPass(ctx(), SHA); save(); }
backPort = 0; rules = [];
if (phases.has('update')) {
  const old = appCopy(args.prev, false);
  cleanInstall(old); say('walk on the previous version started'); walk('prev'); say('walk on the previous version ended');
  sim(`terminate ${UD} ${BUNDLE}`);
  if (sim(`install ${UD} "${app}"`).status !== 0) die('install over the previous version');
  if (await relaunch()) await screensPass('after an update'); else say('the app did not answer after the update');
  save();
}
save();
say('ALL DONE');
process.exit(0);
