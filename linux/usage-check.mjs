#!/usr/bin/env node
// linux/usage-check.mjs -- warn long before the server outgrows what Oracle gives free, or its own disk.
//
//   node linux/usage-check.mjs           one sample: record, judge, exit 1 with a reason when a line is crossed
//   node linux/usage-check.mjs --status  print the recorded state and the forecast, change nothing
//
// WHY (Jamin, 2026-11-27, after the Oracle upgrade to pay-as-you-go): "We should also be constantly compressing
// and making efficiency gains so we don't surpass the limit. Anything we build in the future has to be checked
// and considered for future trouble." Pay-as-you-go bills anything above the Always Free allowance, so growth
// has to be seen weeks ahead, not on the invoice.
//
// What this box can see for itself (the tenancy-wide limits, such as a second server or extra volumes, are
// checked from the PC by linux/oracle-usage.py, and the Oracle budget alert is the last net under both):
//   1. Outbound data this calendar month (UTC) against the free 10 TB. Oracle counts what leaves the box, and
//      every answer leaves through the Cloudflare tunnel, so the interface's sent bytes are the right meter.
//      Counters reset on reboot; deltas are summed across runs, so run it often (the timer runs it hourly).
//   2. Disk: days until free space falls below SHIN_DISK_MIN_GB at the last 14 days' growth rate.
//   3. Whether Anthropic still accepts the server's key. It was refused some time after 2026-12-11 and nothing said so
//      until Jamin asked on 12-20: a scan with no price simply got no estimate. Listing models costs nothing.
// Lines (FAIL = exit 1, which the unit's OnFailure= turns into an alert):
//   outbound month-to-date above 25% of the allowance, or on pace to pass 50% by month end;
//   disk on pace to reach the floor within 30 days.
// Sources: Oracle "Always Free Resources" (docs.oracle.com .../freetier_topic-Always_Free_Resources.htm, read
// 2026-11-27): "10 TB per month of outbound data"; "200 GB total of combined boot volume and block volume".
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statfsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const FREE_EGRESS_BYTES = 10 * 1e12;
export const EGRESS_NOW_LINE = 0.25;
export const EGRESS_PACE_LINE = 0.5;
export const DISK_DAYS_LINE = 30;
const DAY = 86400e3;

/** The interface that carries the default route, from /proc/net/route (destination 00000000). */
export function defaultIface(routeText) {
  for (const line of routeText.split('\n').slice(1)) {
    const f = line.trim().split(/\s+/);
    if (f[1] === '00000000') return f[0];
  }
  return null;
}

/** Fold one counter reading into the state. A reading below the last one means the counter reset (reboot). */
export function addEgress(state, txBytes, at) {
  const month = new Date(at).toISOString().slice(0, 7);
  const s = { ...state };
  const delta = s.lastTx == null ? 0 : txBytes >= s.lastTx ? txBytes - s.lastTx : txBytes;
  if (s.month !== month) {
    s.month = month;
    s.monthTx = 0;
    s.monthStart = at;
  }
  s.monthTx = (s.monthTx || 0) + delta;
  s.lastTx = txBytes;
  return s;
}

/** Days until free space reaches the floor, from samples [{at, free}] over the last 14 days; null = not shrinking. */
export function diskDaysLeft(samples, floorBytes) {
  const recent = samples.filter((p) => p.at >= samples.at(-1).at - 14 * DAY);
  if (recent.length < 2) return null;
  const a = recent[0];
  const b = recent.at(-1);
  const days = (b.at - a.at) / DAY;
  if (days < 3) return null; // too little history to call a trend
  const perDay = (a.free - b.free) / days;
  if (perDay <= 0) return null;
  return Math.max(0, (b.free - floorBytes) / perDay);
}

/** The judgement: a list of crossed lines (empty = fine) and the numbers behind it. */
export function judge(state, at, { diskFloorBytes }) {
  const problems = [];
  const used = (state.monthTx || 0) / FREE_EGRESS_BYTES;
  const monthEnd = Date.UTC(new Date(at).getUTCFullYear(), new Date(at).getUTCMonth() + 1, 1);
  const elapsed = Math.max(at - (state.monthStart ?? at), 1);
  const pace = ((state.monthTx || 0) / elapsed) * (monthEnd - (state.monthStart ?? at)) / FREE_EGRESS_BYTES;
  const pct = (x) => `${(x * 100).toFixed(2)}%`;
  if (used > EGRESS_NOW_LINE) problems.push(`outbound data ${pct(used)} of the free 10 TB this month (line ${pct(EGRESS_NOW_LINE)})`);
  else if (elapsed >= 3 * DAY && pace > EGRESS_PACE_LINE) problems.push(`outbound data on pace for ${pct(pace)} of the free 10 TB by month end (line ${pct(EGRESS_PACE_LINE)})`);
  const days = diskDaysLeft(state.disk || [], diskFloorBytes);
  if (days != null && days < DISK_DAYS_LINE) problems.push(`disk reaches its ${(diskFloorBytes / 1e9).toFixed(0)} GB floor in about ${days.toFixed(0)} days at the last 14 days' rate`);
  return { problems, used, pace, diskDays: days };
}

/** The key's fault in words, or null. Only a refusal counts: a network fault or a busy Anthropic says nothing about the key. */
export async function claudeKeyFault(key, ask = fetch) {
  if (!key) return null; // no key set is a choice (the estimate is off), not a fault
  try {
    const r = await ask('https://api.anthropic.com/v1/models?limit=1', {
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      signal: AbortSignal.timeout(15e3),
    });
    return r.status === 401 || r.status === 403 ? `Anthropic refuses the server's Claude key (${r.status}): no price estimates until it is replaced in /etc/pexi/pexi.env` : null;
  } catch {
    return null;
  }
}

async function main() {
  const env = process.env;
  const dir = env.SHIN_HEALTH_DIR || join(env.SHIN_DATA_DIR || '/var/lib/pexi', 'health');
  const file = join(dir, 'usage-state.json');
  const statusOnly = process.argv.includes('--status');
  let state = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  const at = Date.now();
  const diskFloorBytes = Number(env.SHIN_DISK_MIN_GB ?? 10) * 1e9;
  if (!statusOnly) {
    const iface = defaultIface(readFileSync('/proc/net/route', 'utf8'));
    if (!iface || !readdirSync('/sys/class/net').includes(iface)) {
      console.error('usage-check: FAILED no default-route interface found in /proc/net/route');
      process.exit(1);
    }
    const tx = Number(readFileSync(`/sys/class/net/${iface}/statistics/tx_bytes`, 'utf8'));
    state = addEgress(state, tx, at);
    const fs = statfsSync(env.SHIN_DATA_DIR || '/');
    const free = fs.bavail * fs.bsize;
    const last = (state.disk || []).at(-1);
    if (!last || at - last.at >= DAY / 2) state.disk = [...(state.disk || []), { at, free }].slice(-60);
    mkdirSync(dir, { recursive: true });
    // Beside it, then moved over it: a run killed inside the write left half a record, and every later run failed on it (D-321).
    writeFileSync(`${file}.new`, JSON.stringify(state, null, 2));
    renameSync(`${file}.new`, file);
  }
  // Judged on the disk as it is now: the last kept reading is up to 12 h old, so a disk just cleared stayed in alarm half a day.
  const now = statfsSync(env.SHIN_DATA_DIR || '/');
  const r = judge({ ...state, disk: [...(state.disk || []), { at, free: now.bavail * now.bsize }] }, at, { diskFloorBytes });
  console.log(`usage-check: outbound ${(state.monthTx / 1e9 || 0).toFixed(2)} GB this month (${(r.used * 100).toFixed(3)}% of free 10 TB, pace ${(r.pace * 100).toFixed(3)}%); disk days to floor: ${r.diskDays == null ? 'not shrinking / too little history' : r.diskDays.toFixed(0)}`);
  const key = await claudeKeyFault(env.ANTHROPIC_API_KEY);
  if (key) r.problems.push(key);
  if (r.problems.length) {
    for (const p of r.problems) console.error(`usage-check: FAILED ${p}`);
    process.exit(1);
  }
}

if (import.meta.main) await main();
