/**
 * Pure parts of the end-to-end replay (scripts/replay/): no network, no server, so
 * scripts/test/replay-lib.test.mjs can check every one of them.
 *
 * WHY THIS EXISTS. Jamin's worst two outcomes for Pexi are "no result" and "bad result". The cheapest
 * way to see either before a customer does is to ask a candidate server the questions real shoppers
 * already asked and compare its answers with the answers the current server gives to the same
 * questions, with every outside service (Claude, eBay, Open Food Facts, ...) answered from recordings
 * so the run is repeatable, fast and free.
 *
 * Three groups of helpers:
 *   - outside-call keys, redaction and fault kinds (used by outside-hook.mjs),
 *   - the access log: parse, dedupe to unique requests, stratified sample,
 *   - answers: normalise, find noise, classify identical / changed / worse.
 */
import { createHash } from 'node:crypto';

/* ------------------------------------------------------------ redaction and keys */

/** Query-parameter names that carry a credential. Exact names (case-insensitive), not substrings: "keyword" is data. */
const SECRET_PARAMS = new Set([
  'key', 'apikey', 'api_key', 'api-key', 'token', 'access_token', 'refresh_token', 'id_token', 'secret',
  'client_secret', 'client_id', 'password', 'passwd', 'appid', 'app_id', 'auth', 'authorization', 'signature', 'sig',
]);

/** JSON field names whose value is a credential in a recorded answer (an OAuth token answer, for example). */
const SECRET_FIELDS = new Set([
  'access_token', 'refresh_token', 'id_token', 'token', 'secret', 'client_secret', 'api_key', 'apikey', 'password', 'authorization',
]);

export const REDACTED = 'REDACTED';

/** The URL with every credential parameter blanked and the parameters sorted, so the same call has the same key. */
export function canonicalUrl(raw) {
  let u;
  try { u = new URL(String(raw)); } catch { return String(raw); }
  const pairs = [...u.searchParams.entries()].map(([k, v]) => [k, SECRET_PARAMS.has(k.toLowerCase()) ? REDACTED : v]);
  pairs.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
  const q = new URLSearchParams(pairs).toString();
  return `${u.protocol}//${u.host}${u.pathname}${q ? `?${q}` : ''}`;
}

/** A credential-free form of the URL for an event log: no query at all (a query can hold a shopper's words or a key). */
export function urlForLog(raw) {
  try { const u = new URL(String(raw)); return { host: u.hostname, path: u.pathname }; } catch { return { host: '?', path: '?' }; }
}

function stableStringify(v) {
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stableStringify(v[k])}`).join(',')}}`;
  return JSON.stringify(v);
}

/** Hash of a request body (string, bytes, or null). JSON is hashed in a key-sorted form so key order cannot change it. */
export function bodyHash(body) {
  if (body === null || body === undefined || body === '') return 'none';
  let text = null;
  let bytes = null;
  if (typeof body === 'string') text = body;
  else if (body instanceof URLSearchParams) text = body.toString();
  else if (ArrayBuffer.isView(body)) bytes = Buffer.from(body.buffer, body.byteOffset, body.byteLength);
  else if (body instanceof ArrayBuffer) bytes = Buffer.from(body);
  else return `opaque:${Object.prototype.toString.call(body)}`;
  if (text !== null) {
    try { text = stableStringify(JSON.parse(text)); } catch { /* not JSON: hash as written */ }
    return createHash('sha256').update(text).digest('hex').slice(0, 16);
  }
  return createHash('sha256').update(bytes).digest('hex').slice(0, 16);
}

/** The recording key: method + credential-free canonical URL + body hash. Headers are never part of it. */
export function requestKey({ method, url, body }) {
  const text = `${String(method || 'GET').toUpperCase()} ${canonicalUrl(url)} ${bodyHash(body)}`;
  return createHash('sha256').update(text).digest('hex').slice(0, 32);
}

/** Values of environment variables that look like credentials and are long enough to be real. */
export function secretValuesFrom(env) {
  const out = [];
  for (const [k, v] of Object.entries(env)) {
    if (typeof v === 'string' && v.length >= 8 && /(KEY|TOKEN|SECRET|PASSWORD|PASSWD)/i.test(k)) out.push(v);
  }
  return out;
}

/** Blank every known secret value inside a string. */
export function scrubText(text, secrets) {
  let out = text;
  for (const s of secrets) if (s && out.includes(s)) out = out.split(s).join(REDACTED);
  return out;
}

/** Blank credential-named JSON fields anywhere in a value; returns a new value. */
export function redactJson(value) {
  if (Array.isArray(value)) return value.map(redactJson);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = SECRET_FIELDS.has(k.toLowerCase()) && typeof v === 'string' ? REDACTED : redactJson(v);
    return out;
  }
  return value;
}

/** A response body made safe to store: JSON gets credential fields blanked, then every known secret value is scrubbed. */
export function redactBody(text, contentType, secrets) {
  let out = text;
  if (/json/i.test(contentType || '')) {
    try { out = JSON.stringify(redactJson(JSON.parse(text))); } catch { /* keep text, scrub below */ }
  }
  return scrubText(out, secrets);
}

/* ------------------------------------------------------------ faults */

export const FAULT_KINDS = ['error500', 'timeout', 'slow', 'garbage'];

/** "api.anthropic.com:error500,overpass-api.de:timeout" -> [{host, kind}]. Throws on a kind it does not know. */
export function parseFaults(spec) {
  if (!spec) return [];
  return String(spec).split(',').map((s) => s.trim()).filter(Boolean).map((part) => {
    const i = part.lastIndexOf(':');
    const host = i > 0 ? part.slice(0, i) : '';
    const kind = i > 0 ? part.slice(i + 1) : '';
    if (!host || !FAULT_KINDS.includes(kind)) throw new Error(`fault "${part}" must look like <host>:<${FAULT_KINDS.join('|')}>`);
    return { host: host.toLowerCase(), kind };
  });
}

/** The fault that applies to a host (exact host, a subdomain of it, or "*"), or null. */
export function faultFor(faults, hostname) {
  const h = String(hostname).toLowerCase();
  return faults.find((f) => f.host === '*' || h === f.host || h.endsWith(`.${f.host}`)) ?? null;
}

/** The canned answer for the kinds that answer at once. timeout and slow are handled by the hook (they take time). */
export function faultAnswer(kind) {
  if (kind === 'error500') return { status: 500, contentType: 'application/json', body: '{"error":"e2e injected fault: outside service returned 500"}' };
  if (kind === 'garbage') return { status: 200, contentType: 'text/html', body: '<html><body>e2e injected fault \u0000 {"truncated":' };
  return null;
}

/* ------------------------------------------------------------ the access log */

/** Parse access.log text into entries; lines that are not JSON objects with a method and url are counted, not guessed at. */
export function parseLog(text) {
  const entries = [];
  let bad = 0;
  for (const line of String(text).split('\n')) {
    if (!line.trim()) continue;
    try {
      const o = JSON.parse(line);
      if (o && typeof o.method === 'string' && typeof o.url === 'string') entries.push(o);
      else bad += 1;
    } catch { bad += 1; }
  }
  return { entries, bad };
}

/** The route a path belongs to: ids and numbers collapsed so /api/scan/12/outcome and /api/scan/99/outcome are one route. */
export function routeOf(pathname) {
  if (pathname.startsWith('/api/pack/')) return '/api/pack/:file';
  return pathname.replace(/\/\d+(?=\/|$)/g, '/:n');
}

const DEFAULT_SKIP_PREFIXES = ['/api/health', '/api/latency', '/api/admin/', '/api/shutter/', '/api/shelf/', '/api/events', '/api/attribution'];

/**
 * Unique GET requests under /api/ from log entries: one row per (path + sorted query), with how many times the
 * log saw it and the status most often seen. Routes that answer with time-dependent or operator-only content
 * (health, latency, admin) are skipped; so are answers the log shows were refused for volume (429).
 */
export function dedupe(entries, { skipPrefixes = DEFAULT_SKIP_PREFIXES } = {}) {
  const byKey = new Map();
  for (const e of entries) {
    if (e.method !== 'GET' || !e.url.startsWith('/api/')) continue;
    let u;
    try { u = new URL(e.url, 'http://x'); } catch { continue; }
    if (skipPrefixes.some((p) => u.pathname === p || u.pathname.startsWith(p))) continue;
    if (e.status === 429) continue;
    const pairs = [...u.searchParams.entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
    const q = new URLSearchParams(pairs).toString();
    const key = `${u.pathname}${q ? `?${q}` : ''}`;
    let row = byKey.get(key);
    if (!row) { row = { key, url: key, route: routeOf(u.pathname), count: 0, statuses: new Map() }; byKey.set(key, row); }
    row.count += 1;
    row.statuses.set(e.status, (row.statuses.get(e.status) ?? 0) + 1);
  }
  return [...byKey.values()].map((r) => {
    let top = null; let topN = -1;
    for (const [s, n] of r.statuses) if (n > topN) { top = s; topN = n; }
    return { key: r.key, url: r.url, route: r.route, count: r.count, liveStatus: top };
  });
}

function seededOrder(items, seed) {
  const h = (s) => createHash('sha256').update(`${seed}|${s}`).digest().readUInt32BE(0);
  return [...items].sort((a, b) => h(a.key) - h(b.key) || (a.key < b.key ? -1 : 1));
}

/**
 * A sample of n unique requests that keeps every route represented: each route first gets up to minPerRoute
 * (fewer when n is small), the rest is shared in proportion to how many unique requests each route has.
 * Deterministic for a given seed.
 */
export function stratify(unique, n, { seed = 1, minPerRoute = 10 } = {}) {
  if (!Number.isFinite(n) || n >= unique.length) return seededOrder(unique, seed);
  const groups = new Map();
  for (const r of unique) { if (!groups.has(r.route)) groups.set(r.route, []); groups.get(r.route).push(r); }
  const routes = [...groups.keys()].sort();
  const floor = Math.max(1, Math.min(minPerRoute, Math.floor(n / routes.length)));
  const alloc = new Map(routes.map((r) => [r, Math.min(groups.get(r).length, floor)]));
  let left = n - [...alloc.values()].reduce((a, b) => a + b, 0);
  const room = (r) => groups.get(r).length - alloc.get(r);
  while (left > 0) {
    const open = routes.filter((r) => room(r) > 0);
    if (open.length === 0) break;
    const totalRoom = open.reduce((a, r) => a + room(r), 0);
    let gave = 0;
    const shares = open.map((r) => { const exact = (left * room(r)) / totalRoom; return { r, whole: Math.floor(exact), frac: exact - Math.floor(exact) }; });
    for (const s of shares) { const g = Math.min(s.whole, room(s.r)); alloc.set(s.r, alloc.get(s.r) + g); gave += g; }
    let rest = left - gave;
    for (const s of shares.sort((a, b) => b.frac - a.frac || (a.r < b.r ? -1 : 1))) {
      if (rest <= 0) break;
      if (room(s.r) > 0) { alloc.set(s.r, alloc.get(s.r) + 1); rest -= 1; gave += 1; }
    }
    if (gave === 0) break;
    left -= gave;
  }
  const out = [];
  for (const r of routes) out.push(...seededOrder(groups.get(r), seed).slice(0, alloc.get(r)));
  return out;
}

/* ------------------------------------------------------------ answers */

/** Field names that are timing or clock noise in any answer, or a per-request id (scanId is the scan's new row number). */
const NOISE_KEY = /^(ms|took|tookMs|elapsed|elapsedMs|latencyMs|serverMs|durationMs|at|ts|time|timestamp|now|scanId)$|(At|Ms)$/;

/** Remove noise fields (recursively); returns a new value. */
export function stripNoise(value) {
  if (Array.isArray(value)) return value.map(stripNoise);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) if (!NOISE_KEY.test(k)) out[k] = stripNoise(v);
    return out;
  }
  return value;
}

/** Paths (like "candidates[2].name") where two values differ, at most `cap`. Array length differences report "path.length". */
export function diffPaths(a, b, path = '', out = [], cap = 60) {
  if (out.length >= cap) return out;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) out.push(`${path}.length`);
    for (let i = 0; i < Math.min(a.length, b.length); i += 1) diffPaths(a[i], b[i], `${path}[${i}]`, out, cap);
    return out;
  }
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (!(k in a) || !(k in b)) out.push(path ? `${path}.${k}` : k);
      else diffPaths(a[k], b[k], path ? `${path}.${k}` : k, out, cap);
    }
    return out;
  }
  if (!Object.is(a, b)) out.push(path || '(root)');
  return out;
}

/** Non-empty arrays in `base` that are empty, null or missing in `cand` at the same path: content that was lost. */
export function lostContent(base, cand, path = '', out = []) {
  if (Array.isArray(base)) {
    if (base.length > 0 && (!Array.isArray(cand) || cand.length === 0)) { out.push(path || '(root)'); return out; }
    if (Array.isArray(cand)) for (let i = 0; i < Math.min(base.length, cand.length); i += 1) lostContent(base[i], cand[i], `${path}[${i}]`, out);
    return out;
  }
  if (base && typeof base === 'object') {
    for (const k of Object.keys(base)) lostContent(base[k], cand && typeof cand === 'object' ? cand[k] : undefined, path ? `${path}.${k}` : k, out);
  }
  return out;
}

/**
 * Compare one request's answers. `base` and `cand` are { status, ctype, hash, json, ms, error }; `baseRepeat` is the
 * same baseline asked a second time (or null): whatever differs between the two baseline answers is noise and is
 * ignored when comparing with the candidate.
 *
 * worse = a 5xx where the baseline did not 5xx; a failure where the baseline answered; content (a non-empty list)
 * that the baseline had and the candidate lost; or slower than slowFactor times the baseline by more than slowFloorMs (1 s).
 */
export function classify(base, cand, baseRepeat = null, { slowFactor = 3, slowFloorMs = 1000 } = {}) {
  const reasons = [];
  const diffs = [];
  const noise = new Set();
  if (baseRepeat && base.json !== undefined && baseRepeat.json !== undefined) {
    for (const p of diffPaths(stripNoise(base.json), stripNoise(baseRepeat.json))) noise.add(p);
  }
  const baseOk = !base.error && base.status >= 200 && base.status < 300;
  if (cand.error && !base.error) reasons.push(`candidate failed (${cand.error}) where the baseline answered`);
  else if (!cand.error && cand.status >= 500 && !(base.status >= 500)) reasons.push(`candidate answered ${cand.status}, baseline ${base.status}`);
  else if (baseOk && !cand.error && !(cand.status >= 200 && cand.status < 300)) reasons.push(`candidate answered ${cand.status}, baseline ${base.status}`);
  let bodyChanged = false;
  if (!cand.error && !base.error) {
    if (base.status !== cand.status) bodyChanged = true;
    if (base.json !== undefined && cand.json !== undefined) {
      const b = stripNoise(base.json);
      const c = stripNoise(cand.json);
      for (const p of diffPaths(b, c)) if (!noise.has(p)) diffs.push(p);
      for (const p of lostContent(b, c)) if (!noise.has(p) && !noise.has(`${p}.length`)) reasons.push(`lost content at ${p}`);
    } else if (base.hash !== cand.hash && !(baseRepeat && baseRepeat.hash !== base.hash)) {
      diffs.push('(body)');
    }
    if (diffs.length > 0) bodyChanged = true;
    const slow = Number.isFinite(base.ms) && Number.isFinite(cand.ms) && cand.ms > slowFactor * base.ms && cand.ms - base.ms > slowFloorMs;
    if (slow) reasons.push(`slower: ${Math.round(cand.ms)} ms against ${Math.round(base.ms)} ms`);
  }
  const cls = reasons.length ? 'worse' : bodyChanged ? 'changed' : 'identical';
  return { cls, reasons, diffs: diffs.slice(0, 12), noiseCount: noise.size };
}
