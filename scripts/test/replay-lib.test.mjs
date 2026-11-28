import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  bodyHash, canonicalUrl, classify, dedupe, diffPaths, faultAnswer, faultFor, lostContent, parseFaults, parseLog,
  redactBody, redactJson, requestKey, routeOf, scrubText, secretValuesFrom, stratify, stripNoise,
} from '../replay/lib.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const FAKE_KEY = 'sk-ant-FAKE-0123456789abcdef';

/* ---------------------------------------------------------------- redaction and keys */

test('redaction strips a fake key from a URL, a JSON answer and free text', () => {
  const url = `https://api.bestbuy.com/v1/products?apiKey=${FAKE_KEY}&q=milk&keyword=oat`;
  const canon = canonicalUrl(url);
  assert.ok(!canon.includes(FAKE_KEY), canon);
  assert.match(canon, /q=milk/);
  assert.match(canon, /keyword=oat/, 'keyword is data, not a credential');
  const json = redactBody(JSON.stringify({ access_token: FAKE_KEY, nested: { client_secret: 'x'.repeat(12) }, name: 'milk' }), 'application/json', []);
  assert.ok(!json.includes(FAKE_KEY));
  assert.equal(JSON.parse(json).name, 'milk');
  const scrubbed = scrubText(`echo of ${FAKE_KEY} in a sentence`, secretValuesFrom({ ANTHROPIC_API_KEY: FAKE_KEY, PORT: '4173' }));
  assert.ok(!scrubbed.includes(FAKE_KEY));
  assert.deepEqual(redactJson({ a: [{ token: 't' }] }), { a: [{ token: 'REDACTED' }] });
});

test('a key that changes does not change the recording key, and different data does', () => {
  const a = requestKey({ method: 'get', url: 'https://x.test/v1?apiKey=AAA&q=milk' });
  const b = requestKey({ method: 'GET', url: 'https://x.test/v1?q=milk&apiKey=BBB' });
  const c = requestKey({ method: 'GET', url: 'https://x.test/v1?q=eggs&apiKey=AAA' });
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.notEqual(requestKey({ method: 'POST', url: 'https://x.test/v1', body: '{"a":1}' }), requestKey({ method: 'POST', url: 'https://x.test/v1', body: '{"a":2}' }));
  assert.equal(bodyHash('{"b":1,"a":2}'), bodyHash('{"a":2,"b":1}'), 'JSON key order does not matter');
  assert.equal(bodyHash(null), 'none');
});

/* ---------------------------------------------------------------- faults */

test('fault kinds parse, match hosts and subdomains, and answer', () => {
  const f = parseFaults('api.anthropic.com:error500, overpass-api.de:timeout');
  assert.equal(f.length, 2);
  assert.equal(faultFor(f, 'api.anthropic.com').kind, 'error500');
  assert.equal(faultFor(f, 'z.overpass-api.de').kind, 'timeout');
  assert.equal(faultFor(f, 'example.com'), null);
  assert.equal(faultFor(parseFaults('*:garbage'), 'anything.test').kind, 'garbage');
  assert.throws(() => parseFaults('host:explode'), /must look like/);
  assert.equal(faultAnswer('error500').status, 500);
  assert.equal(faultAnswer('garbage').status, 200);
  assert.throws(() => JSON.parse(faultAnswer('garbage').body));
  assert.equal(faultAnswer('timeout'), null, 'timeout and slow take time, so the hook does them');
});

/* ---------------------------------------------------------------- log, dedupe, sample */

const line = (o) => JSON.stringify({ at: 'x', ms: 3, ip: '1.1.1.1', ...o });
const LOG = [
  line({ method: 'GET', url: '/api/search?q=milk&limit=5', status: 200 }),
  line({ method: 'GET', url: '/api/search?limit=5&q=milk', status: 200 }),
  line({ method: 'GET', url: '/api/search?q=milk&limit=5', status: 200 }),
  line({ method: 'GET', url: '/api/search?q=eggs', status: 429 }),
  line({ method: 'GET', url: '/api/health', status: 200 }),
  line({ method: 'POST', url: '/api/identify', status: 200 }),
  line({ method: 'GET', url: '/index.html', status: 200 }),
  line({ method: 'GET', url: '/api/scan/12/outcome', status: 200 }),
  line({ method: 'GET', url: '/api/scan/99/outcome', status: 200 }),
  'not json at all',
].join('\n');

test('the log is parsed, unreadable lines are counted, and requests are deduped to unique GET /api/ ones', () => {
  const { entries, bad } = parseLog(LOG);
  assert.equal(entries.length, 9);
  assert.equal(bad, 1);
  const u = dedupe(entries);
  const milk = u.find((r) => r.url === '/api/search?limit=5&q=milk');
  assert.equal(milk.count, 3, 'same query in a different parameter order is one request');
  assert.ok(!u.some((r) => r.url.includes('eggs')), '429 answers are skipped');
  assert.ok(!u.some((r) => r.url.startsWith('/api/health')));
  assert.ok(!u.some((r) => r.url === '/index.html'));
  assert.equal(u.filter((r) => r.route === '/api/scan/:n/outcome').length, 2);
  assert.equal(routeOf('/api/pack/abc.br'), '/api/pack/:file');
});

test('the sample is stratified: every route is represented, the size is met, and the seed is stable', () => {
  const unique = [];
  for (let i = 0; i < 500; i += 1) unique.push({ key: `/api/search?q=${i}`, url: `/api/search?q=${i}`, route: '/api/search', count: 1 });
  for (let i = 0; i < 30; i += 1) unique.push({ key: `/api/app-status?v=${i}`, url: `/api/app-status?v=${i}`, route: '/api/app-status', count: 1 });
  for (let i = 0; i < 3; i += 1) unique.push({ key: `/api/stores?z=${i}`, url: `/api/stores?z=${i}`, route: '/api/stores', count: 1 });
  const s = stratify(unique, 100, { seed: 7, minPerRoute: 10 });
  assert.equal(s.length, 100);
  assert.equal(new Set(s.map((r) => r.key)).size, 100, 'no request twice');
  assert.equal(s.filter((r) => r.route === '/api/stores').length, 3, 'a small route is fully covered');
  assert.ok(s.filter((r) => r.route === '/api/app-status').length >= 10);
  assert.deepEqual(stratify(unique, 100, { seed: 7 }).map((r) => r.key), s.map((r) => r.key));
  assert.notDeepEqual(stratify(unique, 100, { seed: 8 }).map((r) => r.key), s.map((r) => r.key));
  assert.equal(stratify(unique, 10000).length, unique.length);
});

/* ---------------------------------------------------------------- answers */

const ok = (json, ms = 20) => ({ status: 200, ctype: 'application/json', json, ms, hash: JSON.stringify(json) });

test('noise: timings are dropped, and a field that differs between two baseline answers is ignored', () => {
  assert.deepEqual(stripNoise({ ms: 5, a: 1, createdAt: 'x', nested: { tookMs: 3, b: 2 } }), { a: 1, nested: { b: 2 } });
  const base = ok({ cached: false, candidates: [{ n: 'milk' }] });
  const repeat = ok({ cached: true, candidates: [{ n: 'milk' }] });
  assert.equal(classify(base, ok({ cached: true, candidates: [{ n: 'milk' }] }), repeat).cls, 'identical');
  assert.equal(classify(base, ok({ cached: true, candidates: [{ n: 'milk' }] }), null).cls, 'changed', 'without the repeat the same difference is a change');
});

test('classification: identical, changed, worse by 5xx, by lost results, by failure, by slowness', () => {
  const base = ok({ band: 'high', candidates: [{ n: 'milk' }, { n: 'oat milk' }] });
  assert.equal(classify(base, ok({ band: 'high', candidates: [{ n: 'milk' }, { n: 'oat milk' }] })).cls, 'identical');
  assert.equal(classify(base, ok({ band: 'high', candidates: [{ n: 'milk' }, { n: 'soy milk' }] })).cls, 'changed');
  const lost = classify(base, ok({ band: 'miss', candidates: [] }));
  assert.equal(lost.cls, 'worse');
  assert.match(lost.reasons.join(), /lost content at candidates/);
  const five = classify(base, { status: 500, ctype: 'application/json', json: { error: 'x' }, ms: 20 });
  assert.equal(five.cls, 'worse');
  assert.equal(classify(base, { error: 'fetch failed', ms: 5 }).cls, 'worse');
  assert.equal(classify(base, { status: 404, json: {}, ms: 20 }).cls, 'worse');
  assert.equal(classify(base, ok(base.json, 900)).cls, 'worse', 'more than 3 times slower and over 150 ms more');
  assert.equal(classify(ok(base.json, 5), ok(base.json, 40)).cls, 'identical', 'a small absolute slowdown is not worse');
  assert.equal(classify({ status: 500, json: {}, ms: 5 }, { status: 500, json: {}, ms: 5 }).cls, 'identical', 'a baseline 5xx the candidate shares is not a regression');
});

test('diffPaths and lostContent name where answers differ', () => {
  assert.deepEqual(diffPaths({ a: [1, 2], b: 1 }, { a: [1, 3], b: 1 }), ['a[1]']);
  assert.deepEqual(diffPaths({ a: [1] }, { a: [1, 2] }), ['a.length']);
  assert.deepEqual(lostContent({ x: { items: [1] }, keep: [] }, { x: { items: [] }, keep: [] }), ['x.items']);
  assert.deepEqual(lostContent({ items: [1] }, {}), ['items']);
});

/* ---------------------------------------------------------------- the hook itself, end to end, no network */

test('the hook records with redaction, replays from the recording, makes no live call in replay, and breaks hosts on purpose', async () => {
  // the recording key holds the host and port, so the probe's server must listen on the same port in every run
  const port = await new Promise((res) => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
  const dir = mkdtempSync(join(tmpdir(), 'e2e-hook-'));
  try {
    const script = join(dir, 'probe.mjs');
    const hook = pathToFileURL(join(HERE, '..', 'replay', 'outside-hook.mjs')).href;
    writeFileSync(script, `
      import http from 'node:http';
      const srv = http.createServer((req, res) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ hello: 'world', access_token: process.env.FAKE_API_KEY, echo: req.url })); });
      await new Promise((r) => srv.listen(Number(process.env.PROBE_PORT), '127.0.0.1', r));
      const base = 'http://127.0.0.1:' + srv.address().port;
      const out = {};
      const mode = process.env.E2E_MODE;
      const get = async (u, init) => { try { const r = await fetch(u, init); return { status: r.status, text: await r.text() }; } catch (e) { return { error: String(e.cause?.message ?? e.message) }; } };
      out.first = await get(base + '/p?apiKey=' + process.env.FAKE_API_KEY + '&q=milk');
      out.again = await get(base + '/p?q=milk&apiKey=' + process.env.FAKE_API_KEY);
      out.unrecorded = await get(base + '/other');
      out.timeout = await (async () => { const t = Date.now(); const r = await get(base + '/p?q=milk', { signal: AbortSignal.timeout(150) }); return { ...r, ms: Date.now() - t }; })();
      srv.closeAllConnections(); srv.close();
      process.stdout.write(JSON.stringify(out));
    `);
    const run = (env) => {
      const r = spawnSync(process.execPath, ['--import', hook, script], { encoding: 'utf8', env: { ...process.env, FAKE_API_KEY: FAKE_KEY, E2E_RECORDINGS: join(dir, 'rec'), E2E_EVENT_LOG: join(dir, 'events.jsonl'), E2E_QUIET: '1', PROBE_PORT: String(port), ...env } });
      assert.equal(r.status, 0, r.stderr);
      return JSON.parse(r.stdout);
    };
    const rec = run({ E2E_MODE: 'record' });
    assert.equal(rec.first.status, 200);
    const files = readdirSync(join(dir, 'rec'));
    assert.equal(files.length, 3, 'p?q=milk, the repeat (same key) and /other: two distinct keys plus the one the timeout probe also made');
    for (const f of files) assert.ok(!readFileSync(join(dir, 'rec', f), 'utf8').includes(FAKE_KEY), 'the fake key reached a recording');
    const rep = run({ E2E_MODE: 'replay' });
    assert.equal(rep.first.status, 200);
    assert.ok(!rep.first.text.includes(FAKE_KEY));
    assert.match(rep.first.text, /REDACTED/);
    assert.equal(rep.again.text, rep.first.text, 'the same call with the key in another position hits the same recording');
    const events = readFileSync(join(dir, 'events.jsonl'), 'utf8');
    assert.ok(!events.includes(FAKE_KEY) && !events.includes('milk'), 'the event log carries no query');
    // replay with the recordings folder emptied: a call with no recording is a miss, never a live call
    const empty = run({ E2E_MODE: 'replay', E2E_RECORDINGS: join(dir, 'empty') });
    assert.match(empty.first.error, /no recording/);
    // faults
    assert.equal(run({ E2E_MODE: 'replay', E2E_FAULT: '127.0.0.1:error500' }).first.status, 500);
    assert.match(run({ E2E_MODE: 'replay', E2E_FAULT: '127.0.0.1:garbage' }).first.text, /injected fault/);
    const t = run({ E2E_MODE: 'replay', E2E_FAULT: '127.0.0.1:timeout', E2E_TIMEOUT_MS: '300' });
    assert.ok(t.first.error && t.timeout.ms < 5000, 'a timeout fault honours the caller abort signal');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('replay time scale: a 1 s server wait takes a fraction of a second and the server clock runs faster', () => {
  const dir = mkdtempSync(join(tmpdir(), 'e2e-clock-'));
  try {
    const script = join(dir, 'clock.mjs');
    writeFileSync(script, `
      const r0 = performance.now(); const d0 = Date.now();
      await new Promise((r) => setTimeout(r, 1000));
      process.stdout.write(JSON.stringify({ realMs: performance.now() - r0, serverMs: Date.now() - d0 }));
    `);
    const hook = pathToFileURL(join(HERE, '..', 'replay', 'outside-hook.mjs')).href;
    const r = spawnSync(process.execPath, ['--import', hook, script], { encoding: 'utf8', env: { ...process.env, E2E_MODE: 'replay', E2E_TIME_SCALE: '10', E2E_RECORDINGS: join(dir, 'rec'), E2E_QUIET: '1' } });
    assert.equal(r.status, 0, r.stderr);
    const out = JSON.parse(r.stdout);
    assert.ok(out.realMs < 500, `waited ${out.realMs} ms for a 1000 ms timer`);
    assert.ok(out.serverMs > 700 && out.serverMs < 1600, `the server clock moved ${out.serverMs} ms across a 1000 ms wait`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
