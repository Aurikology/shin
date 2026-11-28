/**
 * Outside-service hook: node --import scripts/replay/outside-hook.mjs app/server.ts
 *
 * Every call the server makes to an outside service (Claude, eBay, Best Buy, Open Food Facts, Overpass,
 * Voyage, ...) goes through globalThis.fetch, and this wraps it (checked 2026-11-28: no https.request,
 * no undici import, no websocket anywhere on the request path; the Anthropic SDK takes the global fetch
 * when its client is built, which is after this preload). One environment variable picks the mode:
 *
 *   E2E_MODE=record   pass the call through to the real service and save the answer
 *   E2E_MODE=replay   answer ONLY from saved answers; a call with no recording is a MISS: it is logged and
 *                     fails like a dead network, and nothing is ever sent to a real service (the default)
 *   E2E_FAULT=host:kind[,host:kind]   break an outside host on purpose, in either mode:
 *        error500 (it answers 500), timeout (it never answers; honours the caller's abort signal),
 *        slow (the real or recorded answer after E2E_SLOW_MS, default 6000), garbage (200 with junk)
 *
 *   E2E_TIME_SCALE=<n>   run the server clock n times faster (Date.now and every setTimeout/setInterval), so
 *                     waits built into the server (Open Food Facts is asked at most once per 5 s) do not make a replay
 *                     take hours. Both servers get the same scale. Default 1 (off); the runner uses 25. In record mode the
 *                     clock speeds up only once a host's live-call cap is reached, so real services are never hit faster.
 *   E2E_RECORDINGS=<dir>      where answers live (one file per call)
 *   E2E_EVENT_LOG=<file>      one JSON line per outside call: host, path (never the query), outcome
 *   E2E_MAX_BYTES=<n>         record mode stops saving past this many bytes in the folder (default 300 MB)
 *   E2E_MAX_LIVE_PER_HOST=<n> record mode: at most n real calls to any one host (default 100)
 *   E2E_MAX_CLAUDE_CALLS=<n>  record mode: at most n real calls to api.anthropic.com (default 50)
 *   E2E_MAX_CLAUDE_USD=<x>    ...and stop once the estimated Anthropic spend reaches x dollars (default 1.5)
 *
 * What is never stored: request headers (so no Authorization, x-api-key), request bodies (only their hash),
 * and credentials: query parameters named key/token/secret/apikey/... are blanked in the recording's URL,
 * credential-named JSON fields in answers are blanked, and any value of an environment variable whose name
 * holds KEY/TOKEN/SECRET/PASSWORD is scrubbed from everything written.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  canonicalUrl, faultAnswer, faultFor, parseFaults, redactBody, requestKey, secretValuesFrom, urlForLog, bodyHash,
} from './lib.mjs';

const MODE = (process.env.E2E_MODE || 'replay').toLowerCase();
if (MODE !== 'record' && MODE !== 'replay') throw new Error(`E2E_MODE must be record or replay, got "${MODE}"`);
const DIR = process.env.E2E_RECORDINGS || '';
if (!DIR) throw new Error('E2E_RECORDINGS must name the recordings folder');
mkdirSync(DIR, { recursive: true });
const EVENT_LOG = process.env.E2E_EVENT_LOG || '';
const FAULTS = parseFaults(process.env.E2E_FAULT);
const SLOW_MS = Number(process.env.E2E_SLOW_MS || 6000);
const TIMEOUT_MS = Number(process.env.E2E_TIMEOUT_MS || 12000);
const MAX_BYTES = Number(process.env.E2E_MAX_BYTES || 300 * 1024 * 1024);
const MAX_PER_HOST = Number(process.env.E2E_MAX_LIVE_PER_HOST || 100);
const MAX_CLAUDE = Number(process.env.E2E_MAX_CLAUDE_CALLS || 50);
const MAX_CLAUDE_USD = Number(process.env.E2E_MAX_CLAUDE_USD || 1.5);
const MAX_ONE_ANSWER = 2 * 1024 * 1024;
const SECRETS = secretValuesFrom(process.env);
const realFetch = globalThis.fetch;

/* Time dilation: one consistent faster clock for Date.now and the global timers. Replay uses it from the start;
   record switches it on only after a host's live-call cap is reached (nothing real is left to be polite to). */
const SCALE_ASKED = Math.max(1, Number(process.env.E2E_TIME_SCALE || 1));
let scale = MODE === 'replay' ? SCALE_ASKED : 1;
const realNow = Date.now.bind(Date);
let realAt = realNow();
let virtualAt = realAt;
Date.now = () => virtualAt + (realNow() - realAt) * scale;
function setScale(n) { virtualAt = Date.now(); realAt = realNow(); scale = n; }
const shrink = (ms) => (scale > 1 && Number(ms) > 20 ? Number(ms) / scale : ms);
const realSetTimeout = globalThis.setTimeout;
const realSetInterval = globalThis.setInterval;
globalThis.setTimeout = (fn, ms, ...args) => realSetTimeout(fn, shrink(ms), ...args);
globalThis.setInterval = (fn, ms, ...args) => realSetInterval(fn, shrink(ms), ...args);

const liveCalls = new Map();
let claudeUsd = 0;
let folderBytes = 0;
for (const f of readdirSync(DIR)) { try { folderBytes += statSync(join(DIR, f)).size; } catch { /* raced */ } }

/** USD per million tokens [input, output]; a model this table does not know is priced as the dearest one here. */
function claudePrice(model) {
  if (/haiku/i.test(model || '')) return [1, 5];
  if (/opus/i.test(model || '')) return [15, 75];
  return [3, 15];
}

function note(ev) {
  if (!EVENT_LOG) return;
  try { appendFileSync(EVENT_LOG, `${JSON.stringify({ t: Date.now(), mode: MODE, ...ev })}\n`); } catch { /* the log is a report, not a dependency */ }
}

async function describeCall(input, init) {
  let method = 'GET';
  let url;
  let body = init?.body ?? null;
  if (typeof Request !== 'undefined' && input instanceof Request) {
    url = input.url;
    method = input.method;
    if (body === null && method !== 'GET' && method !== 'HEAD') body = await input.clone().text();
  } else {
    url = input instanceof URL ? input.href : String(input);
  }
  if (init?.method) method = String(init.method);
  return { method: method.toUpperCase(), url, body, signal: init?.signal ?? (typeof Request !== 'undefined' && input instanceof Request ? input.signal : undefined) };
}

function respond({ status, contentType, body, statusText }) {
  return new Response(body, { status, statusText: statusText ?? '', headers: contentType ? { 'content-type': contentType } : {} });
}

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    if (signal) {
      const onAbort = () => { clearTimeout(t); reject(signal.reason ?? new DOMException('aborted', 'AbortError')); };
      if (signal.aborted) onAbort(); else signal.addEventListener('abort', onAbort, { once: true });
    }
  });
}

function networkError(message) {
  const e = new TypeError('fetch failed');
  e.cause = Object.assign(new Error(message), { code: 'E2E_NETWORK' });
  return e;
}

function recordingFile(key) { return join(DIR, `${key}.json`); }

function savedAnswer(key) {
  const f = recordingFile(key);
  if (!existsSync(f)) return null;
  try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; }
}

async function saveAnswer(key, call, res) {
  const ctype = res.headers.get('content-type') || '';
  if (/event-stream/i.test(ctype)) return { saved: false, why: 'stream' };
  const buf = Buffer.from(await res.clone().arrayBuffer());
  if (buf.length > MAX_ONE_ANSWER) return { saved: false, why: 'answer over 2 MB' };
  if (folderBytes + buf.length > MAX_BYTES) return { saved: false, why: 'recordings folder at its size cap' };
  const textual = /json|text|xml|javascript|csv/i.test(ctype);
  const rec = {
    key,
    method: call.method,
    url: canonicalUrl(call.url),
    bodyHash: bodyHash(call.body),
    recordedAt: new Date().toISOString(),
    status: res.status,
    statusText: res.statusText,
    contentType: ctype,
    encoding: textual ? 'utf8' : 'base64',
    body: textual ? redactBody(buf.toString('utf8'), ctype, SECRETS) : buf.toString('base64'),
  };
  const out = JSON.stringify(rec);
  writeFileSync(recordingFile(key), out);
  folderBytes += out.length;
  return { saved: true, bytes: out.length, model: textual && /anthropic/.test(call.url) ? (() => { try { return JSON.parse(buf.toString('utf8')); } catch { return null; } })() : null };
}

function playback(rec) {
  const body = rec.encoding === 'base64' ? Buffer.from(rec.body, 'base64') : rec.body;
  return respond({ status: rec.status, statusText: rec.statusText, contentType: rec.contentType, body });
}

async function wrapped(input, init) {
  const call = await describeCall(input, init);
  const { host, path } = urlForLog(call.url);
  const base = { host, path, method: call.method };
  const started = Date.now();
  const fault = faultFor(FAULTS, host);

  if (fault) {
    if (fault.kind === 'timeout') {
      note({ ...base, outcome: 'fault:timeout' });
      await sleep(TIMEOUT_MS, call.signal);
      throw networkError(`e2e injected fault: ${host} timed out`);
    }
    const canned = faultAnswer(fault.kind);
    if (canned) { note({ ...base, outcome: `fault:${fault.kind}` }); return respond(canned); }
    if (fault.kind === 'slow') { note({ ...base, outcome: 'fault:slow' }); await sleep(SLOW_MS, call.signal); }
  }

  const key = requestKey(call);

  if (MODE === 'replay') {
    const rec = savedAnswer(key);
    if (!rec) {
      note({ ...base, outcome: 'miss', key });
      throw networkError(`e2e replay: no recording for ${call.method} ${host}${path} (a live call was NOT made)`);
    }
    note({ ...base, outcome: 'hit', key, status: rec.status });
    return playback(rec);
  }

  /* record: a recording already on disk is reused, so a second record run costs nothing */
  const known = savedAnswer(key);
  if (known) { note({ ...base, outcome: 'reused', key, status: known.status }); return playback(known); }

  const isClaude = host === 'api.anthropic.com';
  const used = liveCalls.get(host) ?? 0;
  const hostCap = isClaude ? Math.min(MAX_PER_HOST, MAX_CLAUDE) : MAX_PER_HOST;
  if (used >= hostCap || (isClaude && claudeUsd >= MAX_CLAUDE_USD)) {
    note({ ...base, outcome: 'cap', key });
    if (MODE === 'record' && scale === 1 && SCALE_ASKED > 1) setScale(SCALE_ASKED);
    throw networkError(`e2e record: live-call cap reached for ${host} (${used} calls${isClaude ? `, about $${claudeUsd.toFixed(3)}` : ''}); no call made`);
  }
  liveCalls.set(host, used + 1);
  let res;
  try {
    res = await realFetch(input, init);
  } catch (err) {
    note({ ...base, outcome: 'live-error', key, ms: Date.now() - started });
    throw err;
  }
  const saved = await saveAnswer(key, call, res).catch((e) => ({ saved: false, why: String(e?.message ?? e) }));
  let usd;
  if (isClaude && saved.model && saved.model.usage) {
    const [pin, pout] = claudePrice(saved.model.model);
    usd = ((saved.model.usage.input_tokens ?? 0) * pin + (saved.model.usage.output_tokens ?? 0) * pout) / 1e6;
    claudeUsd += usd;
  } else if (isClaude) {
    claudeUsd += 0.02; /* an answer with no usage block is counted at a flat 2 cents so the cap still bites */
  }
  note({ ...base, outcome: 'live', key, status: res.status, ms: Date.now() - started, saved: saved.saved, why: saved.why, bytes: saved.bytes, ...(isClaude ? { usd: usd ?? 0.02, totalUsd: claudeUsd } : {}) });
  return res;
}

Object.defineProperty(wrapped, 'name', { value: 'fetch' });
globalThis.fetch = wrapped;
if (process.env.E2E_QUIET !== '1') {
  console.error(`[e2e] outside-service hook on: mode=${MODE}, recordings=${DIR} (${(folderBytes / 1e6).toFixed(1)} MB, cap ${(MAX_BYTES / 1e6).toFixed(0)} MB)${FAULTS.length ? `, faults=${process.env.E2E_FAULT}` : ''}`);
}
