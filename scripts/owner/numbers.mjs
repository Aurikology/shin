// What shoppers actually did, shown to Claude at the start of every session (.claude/settings.json).
// Runs the funnel report on the live server, read only, over ssh; without the server key it uses the admin route when
// SHIN_ADMIN_TOKEN is set. It always prints something: a silent gap would read as "nothing to know".
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const LAUNCH = '2026-12-02';
const root = resolve(import.meta.dirname, '../..');
const key = process.env.PEXI_SSH_KEY ?? [process.env.HOME, homedir(), process.env.APPDATA && join(process.env.APPDATA, 'SPB_Data')]
  .filter(Boolean).map((h) => join(h, '.ssh', 'pexi_ovh')).find((k) => existsSync(k));
const store = (async () => {
  try {
    const r = await fetch('https://itunes.apple.com/lookup?id=6821190920&country=ca', { signal: AbortSignal.timeout(6000) });
    const a = (await r.json()).results?.[0];
    return a ? `App Store Canada: version ${a.version}, ${a.userRatingCount} ratings, average ${a.averageUserRating}.` : 'App Store Canada: not listed.';
  } catch { return 'App Store Canada: could not be read.'; }
})();

const opts = { encoding: 'utf8', timeout: 14000, windowsHide: true };
const good = (r) => (r.status === 0 && /new phones/.test(r.stdout) ? r.stdout.trim() : '');
let out = '';
let why = 'no server key or admin token on this computer';
if (key) {
  out = good(spawnSync('ssh', ['-i', key, '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=6', process.env.PEXI_SSH ?? 'ubuntu@147.224.210.176',
    `sudo -n node --no-warnings /opt/pexi/live/scripts/funnel-report.mjs --db /var/lib/pexi/scans.db --from ${LAUNCH}`], opts));
  if (!out) why = 'the server did not answer';
}
if (!out && process.env.SHIN_ADMIN_TOKEN) {
  out = good(spawnSync(process.execPath, ['--no-warnings', join(root, 'scripts/funnel-report.mjs'), '--live', '--from', LAUNCH], opts));
  if (!out) why = 'the server did not answer';
}
if (out) console.log(`REAL CUSTOMER NUMBERS since the store launch on ${LAUNCH}, read ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC from the live server. The founders' own phones may be included.\n${out}\n${await store}\nThese say whether the product is winning. Weigh what you are asked, and what you propose, against them.`);
else console.log(`REAL CUSTOMER NUMBERS: could not be read (${why}). Do not guess them; run node scripts/owner/numbers.mjs before judging what matters most.\n${await store}`);
