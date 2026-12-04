#!/usr/bin/env node
// Pexi weekly numbers (routine R1; also routine R0 after the in-store sessions via --window).
//
//   node scripts/distribution/weekly.mjs [--from D] [--to D|now] [--window START/END | --window 6h]
//                                        [--out FILE] [--asc FILE] [--local-dir DIR]
//
// Default: the last full Monday-to-Monday week (UTC). Dates are UTC; a bare date means 00:00Z; --to is exclusive.
// Server half: scripts/distribution/weekly-query.mjs, sent over ssh on stdin, run as root with every database
// opened read-only. Only aggregates come back. --local-dir runs the same query on a local directory (tests).
// Exit codes: 0 all measured; 1 a query or table failed (report says which); 2 the server could not be reached.

import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { collect, LAUNCH_CUTOFF, HEARD_OPTIONS } from './weekly-query.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..', '..');
const HOST = 'ubuntu@147.224.210.176';
const DATA_DIR = '/var/lib/pexi';
const DAY = 86400000;

/* ------------------------------------------------------------------ dates */

export function parseInstant(text, what) {
  if (text === 'now') return new Date().toISOString();
  let s = String(text);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) s += 'T00:00:00.000Z';
  else if (!/(Z|[+-]\d{2}:?\d{2})$/.test(s)) throw new Error(`${what} "${text}" needs a date (2026-12-02) or a UTC time ending in Z`);
  const t = Date.parse(s);
  if (Number.isNaN(t)) throw new Error(`${what} "${text}" is not a date`);
  return new Date(t).toISOString();
}

/** The last full Monday-to-Monday UTC week that ended on or before `now`. */
export function lastFullWeek(now = new Date()) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const sinceMonday = (d.getUTCDay() + 6) % 7;
  const to = new Date(d.getTime() - sinceMonday * DAY);
  return { from: new Date(to.getTime() - 7 * DAY).toISOString(), to: to.toISOString() };
}

export function parseArgs(argv, now = new Date()) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) throw new Error(`unexpected argument ${a}`);
    const k = a.slice(2);
    if (!['from', 'to', 'out', 'asc', 'window', 'local-dir'].includes(k)) throw new Error(`unknown option ${a}`);
    if (argv[i + 1] === undefined) throw new Error(`${a} needs a value`);
    o[k] = argv[++i];
  }
  let from; let to; let session = false;
  if (o.window) {
    session = true;
    const hours = /^(\d+(?:\.\d+)?)h$/.exec(o.window);
    if (hours) { to = now.toISOString(); from = new Date(now.getTime() - Number(hours[1]) * 3600000).toISOString(); }
    else {
      const [a, b] = o.window.split('/');
      if (!a || !b) throw new Error('--window is START/END (UTC times ending in Z) or a number of hours like 6h');
      from = parseInstant(a, 'window start'); to = parseInstant(b, 'window end');
    }
  } else {
    const wk = lastFullWeek(now);
    from = o.from ? parseInstant(o.from, '--from') : wk.from;
    to = o.to ? parseInstant(o.to, '--to') : (o.from ? now.toISOString() : wk.to);
  }
  if (!(from < to)) throw new Error(`the window is empty or backwards: ${from} to ${to}`);
  const stamp = from.slice(0, 10) + (session ? 'T' + from.slice(11, 16).replace(':', '') : '');
  const out = o.out ? resolve(o.out) : resolve(REPO, 'docs', 'distribution', 'weekly', `${session ? 'session-' : ''}${stamp}.md`);
  return { from, to, session, out, asc: o.asc ? resolve(o.asc) : null, localDir: o['local-dir'] ? resolve(o['local-dir']) : null, now: now.toISOString() };
}

/* ------------------------------------------------------------------ server */

/**
 * The key is under git-bash's HOME on this PC (%APPDATA%\SPB_Data), which is not the Windows profile, and a scheduled
 * task runs without that HOME; PEXI_SSH_KEY overrides.
 */
function sshKey() {
  const names = [process.env.PEXI_SSH_KEY, process.env.HOME && resolve(process.env.HOME, '.ssh', 'pexi_ovh'),
    process.env.APPDATA && resolve(process.env.APPDATA, 'SPB_Data', '.ssh', 'pexi_ovh'), resolve(homedir(), '.ssh', 'pexi_ovh')];
  return names.find((f) => f && existsSync(f)) ?? names[names.length - 1];
}

/**
 * The server's host key is trusted in the known_hosts beside the key (git-bash's), not in Windows ssh's own file, so
 * that file is named; strict checking stays on (2026-12-04: the first scheduled-style run failed "Host key verification
 * failed" without this).
 */
function knownHostsArgs(key) {
  const f = resolve(dirname(key), 'known_hosts');
  return existsSync(f) ? ['-o', `UserKnownHostsFile=${f}`] : [];
}

export function runOnServer(params, { localDir } = {}) {
  const p = { dir: localDir ?? DATA_DIR, from: params.from, to: params.to, now: params.now, cutoff: LAUNCH_CUTOFF };
  if (localDir) return { ok: true, result: collect(p) };
  const src = readFileSync(resolve(HERE, 'weekly-query.mjs'), 'utf8')
    + `\nconsole.log('PEXI_WEEKLY_JSON:' + JSON.stringify(collect(JSON.parse(Buffer.from(process.argv[2], 'base64').toString()))));\n`;
  const arg = Buffer.from(JSON.stringify(p)).toString('base64');
  const key = sshKey();
  const r = spawnSync(sshProgram(), ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=20', ...knownHostsArgs(key), '-i', key, HOST,
    `sudo -n node --disable-warning=ExperimentalWarning --input-type=module - ${arg}`],
  { input: src, encoding: 'utf8', timeout: 120000 });
  if (r.status !== 0) return { ok: false, error: `ssh or the server script failed (exit ${r.status}): ${(r.stderr || r.error?.message || '').trim().slice(0, 300)}` };
  const line = r.stdout.split('\n').find((l) => l.startsWith('PEXI_WEEKLY_JSON:'));
  if (!line) return { ok: false, error: 'the server script printed no result' };
  return { ok: true, result: JSON.parse(line.slice('PEXI_WEEKLY_JSON:'.length)) };
}

/**
 * Git's ssh on Windows: Windows' own ssh refuses this key for its file permissions ("Bad permissions", seen
 * 2026-12-04 from the scheduled-task shell), and git-bash's ssh is the one the key was set up with. Elsewhere, ssh.
 */
function sshProgram() {
  const git = 'C:/Program Files/Git/usr/bin/ssh.exe';
  return process.platform === 'win32' && existsSync(git) ? git : 'ssh';
}

/* ------------------------------------------------------------------ app store */

const ASC_FIELDS = ['impressions', 'pageViews', 'installs', 'units', 'redownloads'];
const ASC_MAPS = ['bySource', 'byCampaign'];

/** Each field is "missing" unless the file has a real value for it. Never 0 from nothing. */
export function readAsc(file) {
  const out = { fileState: 'not given', fields: {} };
  let data = null;
  if (file) {
    if (!existsSync(file)) out.fileState = `file not found: ${file}`;
    else {
      try { data = JSON.parse(readFileSync(file, 'utf8')); out.fileState = 'read'; } catch (e) { out.fileState = `unreadable: ${e.message}`; }
    }
  }
  for (const f of ASC_FIELDS) out.fields[f] = Number.isFinite(data?.[f]) ? { status: 'measured', value: data[f] } : { status: 'missing' };
  for (const f of ASC_MAPS) {
    const v = data?.[f];
    const ok = v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length > 0 && Object.values(v).every(Number.isFinite);
    out.fields[f] = ok ? { status: 'measured', value: v } : { status: 'missing' };
  }
  return out;
}

/* ------------------------------------------------------------------ report */

const pct = (n, d) => (d > 0 ? ` (${Math.round((100 * n) / d)}%)` : '');
const OUT_NAMES = { observed: 'observed prices', aiEstimate: 'AI estimate', typicalOnly: 'typical price only', unrecorded: 'answered, source not recorded', notFound: 'not found (refused)' };
const outcomeText = (o) => {
  const total = Object.values(o).reduce((a, b) => a + b, 0);
  if (total === 0) return '0 scans';
  return Object.entries(OUT_NAMES).map(([k, name]) => `${name} ${o[k]}`).join(', ') + ` of ${total}`;
};
const mapText = (m) => Object.entries(m).map(([k, v]) => `${k}: ${v}`).join(', ');

export function buildReport({ args, server, asc }) {
  const L = [];
  const g = server.result?.groups ?? null;
  const errors = [...(server.ok ? (server.result.errors ?? []) : [{ section: 'server', message: server.error }])];
  const S = g?.strangers; const T = g?.testers;
  const row = (metric, fn, source, section) => {
    // a section that errored is "missing", never a number
    const failed = !g || (section && errors.some((e) => e.section === section));
    if (failed) { L.push(`| ${metric} | missing | missing | ${source} | missing |`); return; }
    L.push(`| ${metric} | ${fn(S)} | ${fn(T)} | ${source} | measured |`);
  };
  const dRate = (key) => (x) => `${x[key]}${pct(x[key], x.devices)}`;

  L.push(`# Pexi weekly numbers, ${args.session ? 'session window' : 'week'} ${args.from} to ${args.to}`, '');
  L.push(`Generated ${args.now}. Window is UTC, end exclusive. Devices counted are those FIRST SEEN in the window. Strangers vs testers: a device first seen before ${LAUNCH_CUTOFF}, or listed as a tester on the server (people.db labels, plus a server-side id list if one exists), is a tester. Every number below comes from a read-only query on the live server unless the Source column says App Store Connect.`, '');
  if (errors.length) {
    L.push('## FAILED: this report is incomplete', '');
    for (const e of errors) L.push(`- ${e.section}: ${e.message}`);
    L.push('', 'Numbers whose section failed are shown as missing, not as zero.', '');
  }
  for (const n of server.result?.notes ?? []) L.push(`- Note: ${n}`);
  if (server.result?.notes?.length) L.push('');

  L.push('## Funnel (server)', '', '| Number | Strangers | Testers | Source | Status |', '|---|---|---|---|---|');
  row('New devices', (x) => x.devices, 'scans.db: earliest row across scan, event, consent, scan_rating', 'cohort');
  row('Agreed to the terms', dRate('consent'), 'event agreement (the Agree tap)', 'events');
  row('Reached the camera', dRate('camera'), 'event screen_view, screen=camera', 'events');
  row('Camera went live (permission given)', dRate('cameraLive'), 'event camera_live', 'events');
  row('First scan (real, not demo)', dRate('firstScan'), 'scan table, is_demo=0', 'scans');
  row('First verdict (a scan answered)', dRate('firstVerdict'), 'scan.outcome answered or corrected', 'scans');
  row('First scan, how it was answered', (x) => outcomeText(x.firstScanOutcome), 'scan.outcome + range_source of each device\'s first scan; shin_prices=observed, claude/gemini_typical=AI estimate, none=typical only', 'scans');
  row('All scans, how answered', (x) => outcomeText(x.allScanOutcome), 'same split over every real scan in the window', 'scans');
  row('Not found, by failure class', (x) => mapText(x.notFoundByFailure) || 'none', 'scan.failure_class of refused scans', 'scans');
  row('Typed searches (devices / events)', (x) => `${x.typedSearchDevices} / ${x.typedSearchEvents}`, 'event typed_search', 'events');
  row('Came back on another day within 7 days', (x) => `${x.back7.returned} of ${x.back7.eligible} old enough${pct(x.back7.returned, x.back7.eligible)}`, 'app_open event or real scan on a different UTC day; only devices a full 7 days old are counted', 'day-7 return');
  row('Barcode scans per device in window: any / 5+ / 10+ (10 = free weekly limit)', (x) => `${x.barcode.devicesWithAny} / ${x.barcode.ge5} / ${x.barcode.ge10} (${x.barcode.scans} scans)`, 'scan table, kind=barcode, per device inside the window', 'scans');
  row('Plus confirmed (RevenueCat, seen by server)', (x) => x.plusSeen, 'plus_seen table (no revenue figure on the server)', 'plus_seen');
  row('Paywall: devices that opened / buy taps / restore taps / faults', (x) => `${x.paywall.viewDevices} / ${x.paywall.buyTaps} / ${x.paywall.restoreTaps} / ${x.paywall.faults}`, 'screen_view paywall; events paywall_buy, paywall_restore, paywall_fault', 'events');
  row('Review asked (devices / events)', (x) => `${x.reviewAsked.devices} / ${x.reviewAsked.events}`, 'event review_asked', 'events');
  const shareBasis = S?.share.basis ?? 'screen_view_share_opens';
  row(shareBasis === 'share_done' ? 'Shares completed (devices / events)' : 'Share screen OPENS, not shares (devices / events)',
    (x) => `${x.share.devices} / ${x.share.events}`, shareBasis === 'share_done' ? 'event share_done' : 'event screen_view, screen=share (share_done is not written by the app)', 'events');

  L.push('', '## "Where did you hear about Pexi" (onboarding answer, server)', '', '| Channel | Strangers | Testers | Source | Status |', '|---|---|---|---|---|');
  row('Asked after an answer: devices shown / times shown / "Not now" / answered there', (x) => `${x.followUp.shownDevices} / ${x.followUp.shown} / ${x.followUp.declined} / ${x.followUp.answeredAfter}`, 'events follow_up_shown, follow_up_declined; onboarding_answer where=after_answer (1.0.2 and later)', 'heard answers');
  const chans = [...HEARD_OPTIONS, 'other', 'noAnswer'];
  for (const c of chans) row(c === 'noAnswer' ? 'no answer yet' : c, (x) => x.heard[c], 'event onboarding_answer, step=heard, key=heardFrom (first live answer per device)', 'heard answers');

  L.push('', '## App Store Connect (written by the Mac)', '', `File: ${args.asc ?? 'none given'} (${asc.fileState}).`, '', '| Number | Value | Source | Status |', '|---|---|---|---|');
  const names = { impressions: 'Impressions', pageViews: 'Product page views', installs: 'Installs', units: 'Units (sales report)', redownloads: 'Redownloads', bySource: 'Installs by source', byCampaign: 'Installs by campaign link' };
  for (const [k, name] of Object.entries(names)) {
    const f = asc.fields[k];
    const v = f.status === 'measured' ? (typeof f.value === 'object' ? mapText(f.value) : f.value) : 'missing';
    L.push(`| ${name} | ${v} | App Store Connect JSON | ${f.status} |`);
  }
  L.push('', '## Not on the server, so missing here', '', '| Number | Value | Source | Status |', '|---|---|---|---|',
    '| Installs by source from the server | missing | the server records no install source | missing |',
    '| Revenue, trials, kept subscribers | missing | RevenueCat dashboard | missing |', '');
  L.push('Caveats: first seen is the earliest sign of life, so a phone that reinstalls counts as a new device. A device whose first sign is inside the window but which never reaches the server is invisible. Deleted devices (removed:) and test phones (probe-) are left out. Not found counts every refused scan, whatever the reason. range_source none is read as typical price only: that mapping is an assumption (some such rows have estimate_basis own_prices). A tester who reinstalls, or a founder on a fresh phone, shows as a stranger until the id is put on the tester list on the server.', '');
  return { text: L.join('\n'), errors };
}

/* ------------------------------------------------------------------ main */

export function main(argv, now = new Date()) {
  let args;
  try { args = parseArgs(argv, now); } catch (e) { console.error(`weekly: ${e.message}`); return 2; }
  const server = runOnServer(args, { localDir: args.localDir });
  const asc = readAsc(args.asc);
  const { text, errors } = buildReport({ args, server, asc });
  mkdirSync(dirname(args.out), { recursive: true });
  writeFileSync(args.out, text, 'utf8');
  if (!process.env.WEEKLY_QUIET) console.log(text);
  if (!process.env.WEEKLY_QUIET) console.error(`weekly: wrote ${args.out}`);
  if (!server.ok) { console.error(`weekly: FAILED, ${server.error}`); return 2; }
  if (errors.length) { console.error(`weekly: FAILED, ${errors.length} section(s) errored: ${errors.map((e) => e.section).join('; ')}`); return 1; }
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
