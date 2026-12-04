/**
 * What there is to test, read out of the product instead of remembered (Jamin, 2026-12-02: "every time you end up missing
 * more things"). Every list here is extracted from the code or the files that run, so a new route, screen, button, setting,
 * job, stored table, permission, plugin or outside service appears by itself, and starts as "never run" (ledger.mjs).
 *
 * A thing this cannot see is listed in NOT_EXTRACTED, so the blind spots are written down rather than left out.
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const read = (root, p) => (existsSync(join(root, p)) ? readFileSync(join(root, p), 'utf8') : '');
const uniq = (a) => [...new Set(a)].sort();
const all = (text, re) => [...text.matchAll(re)].map((m) => m[1]);

/** Every file under `dir` (relative to root) whose name matches. */
function files(root, dir, re, skip = /node_modules|[\\/]test[\\/]/) {
  const out = [];
  const walk = (d) => {
    if (!existsSync(join(root, d))) return;
    for (const e of readdirSync(join(root, d), { withFileTypes: true })) {
      const p = `${d}/${e.name}`;
      if (skip.test(p)) continue;
      if (e.isDirectory()) walk(p);
      else if (re.test(e.name)) out.push(p);
    }
  };
  walk(dir);
  return out.sort();
}

/** The services the live system calls. Kept by hand: the code also names hosts it only links to or no longer calls
 * (www.bcliquorstores.com and api.cloudflare.com: only linux/probe-collectors.sh, run by hand, names them; 2026-12-03). */
export const LIVE_SERVICES = Object.freeze({
  'api.anthropic.com': 'price estimates',
  'api.revenuecat.com': 'Plus subscriptions',
  'world.openfoodfacts.org': 'product names',
  'overpass-api.de': 'nearby shops',
  'api.kroger.com': 'daily US prices',
  'prices.openfoodfacts.org': 'open prices',
  'ntfy.sh': 'phone alerts',
  'hc-ping.com': 'dead-man alerts',
  'relay.anjiawenda.com': 'the public address (Cloudflare tunnel)',
  'jacobfilipp.com': 'weekly Canadian prices',
  'catalogue.data.gov.bc.ca': 'BC liquor prices',
  'github.com': 'deploys',
  'r2.cloudflarestorage.com': 'off-site backups',
});

/** What no extractor sees. Each is a section of its own in the report, never counted as covered. */
export const NOT_EXTRACTED = Object.freeze([
  'Apple, Google and RevenueCat changing something on their side',
  'iPhone and Android models and system versions nobody here has',
  'law: whether a text or a data use is allowed (a person decides)',
  'App Store Connect, RevenueCat, Cloudflare, Oracle, GitHub and domain console settings (read by hand, with a date)',
  'whether an answer is the true shelf price (needs real shelves)',
]);

/** Everything, as `{ kind, id, risk }`. `risk` orders the work: money, data, crash, then the rest. */
export function inventory(root) {
  const server = read(root, 'app/server.ts');
  const out = [];
  const add = (kind, ids, risk) => { for (const id of uniq(ids)) out.push({ kind, id, risk: typeof risk === 'function' ? risk(id) : risk }); };

  // `/api/scan/<id>/outcome` is matched by a pattern in the code, so it is named here; '/api/' alone is a prefix, not a route.
  const paths = [...all(server, /'(\/(?:api|admin|internal|\.well-known)[^'?]*)'/g).filter((p) => p !== '/api/'), ...(server.includes('\\/outcome') ? ['/api/scan/ID/outcome'] : [])];
  add('route', paths, (id) => (/consent|quota|plus|scan-rating\/delete|admin/.test(id) ? 'money-or-data' : 'crash'));
  add('server', ['start', 'freeze', 'crash', 'day change', 'overload'], 'crash');
  add('setting', all(read(root, 'settings/src/index.ts'), /\{ env: '([A-Z0-9_]+)'/g), 'crash');
  add('screen', files(root, 'app/public/js/screens', /\.js$/).map((f) => f.split('/').pop().replace('.js', '')), 'experience');
  const web = files(root, 'app/public/js', /\.js$/).map((f) => read(root, f)).join('\n');
  add('button', all(web, /data-act="([a-z0-9-]+)"/g), (id) => (/buy|plus|restore|delete|consent|agree|subscribe/.test(id) ? 'money-or-data' : 'experience'));
  // The after-answer question card (follow-up.js, 1.0.2) marks its buttons data-fu-act and its answers class fu-opt,
  // which the data-act pattern above cannot see (found 2026-12-04, distribution plan build).
  add('button', all(web, /data-fu-act="([a-z0-9-]+)"/g).map((a) => `follow-up-${a}`), 'experience');
  if (/class="fu-opt"/.test(web)) add('button', ['follow-up-option'], 'experience');
  add('job', files(root, 'linux/systemd', /\.service$/).map((f) => f.split('/').pop().replace('.service', '')), 'crash');
  add('permission', all(read(root, 'native/ios/App/App/Info.plist'), /<key>(NS[A-Za-z]+UsageDescription)<\/key>/g), 'money-or-data');
  add('permission', all(read(root, 'native/android/app/src/main/AndroidManifest.xml'), /uses-permission[^>]*android:name="([^"]+)"/g), 'money-or-data');
  const deps = JSON.parse(read(root, 'native/package.json') || '{}').dependencies ?? {};
  add('plugin', Object.keys(deps).filter((d) => !/\/(core|cli|ios|android)$/.test(d)), 'crash');
  add('service', Object.keys(LIVE_SERVICES), 'crash');
  const sql = [...files(root, 'app/src', /\.ts$/), ...files(root, 'price/src', /\.ts$/), ...files(root, 'catalogue/src', /\.ts$/)].map((f) => read(root, f)).join('\n');
  add('table', all(sql, /CREATE TABLE (?:IF NOT EXISTS )?([a-z_]+)\s*\(/g), (id) => (/scan|event|consent|device|user|person|plus|correction/.test(id) ? 'money-or-data' : 'crash'));
  return out;
}

/** The conditions each kind is run under. "Once each" unless the thing is money or data, which takes every pair. */
export const CONDITIONS = Object.freeze({
  route: ['normal', 'no device id', "someone else's phone", 'hostile input', 'oversized body', 'wrong method', 'outside service down', 'outside service slow', 'outside service garbage', 'outside service limited', 'outside service rejected', 'database locked', '50 at once'],
  server: ['answers while warming up'],
  setting: ['unset', 'valid', 'garbage value'],
  screen: ['first launch', 'after an update', 'offline', 'slow network', 'French', 'largest text', 'US phone'],
  button: ['normal', 'tapped twice fast', 'offline'],
  job: ['runs', 'fails loudly', 'killed half way', 'run twice at once'],
  permission: ['allowed', 'refused', 'refused then allowed in Settings', 'names Pexi in the prompt'],
  plugin: ['present', 'missing', 'throws'],
  service: ['up', 'down', 'slow', 'garbage answer', 'rate limited', 'key rejected'],
  table: ['written', 'full disk', 'backed up and restored', 'deleted on request'],
});

/** The server process itself: its own list for each event. */
const SERVER = Object.freeze({ start: ['answers while warming up'], freeze: ['restarted'], crash: ['restarted'], 'day change': ['answers through it'], overload: ['500 phones', '2000 phones', 'refuses cleanly past its limit'] });

/** Every box: one thing under one condition. */
export function boxes(root) {
  return inventory(root).flatMap((t) => (SERVER[t.kind === 'server' ? t.id : ''] ?? CONDITIONS[t.kind] ?? ['runs']).map((condition) => ({ ...t, condition, key: `${t.kind}:${t.id}:${condition}` })));
}
