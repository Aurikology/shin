/** A press with no price: the frame check, the endings, the examples, and what the camera does with each (2026-12-26). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lightOf, edgesOf, judgeFrame, frameFault, wordsTooSmall } from '../public/js/frame-quality.js';
import { MISS_LINES, MISS_LINE_MS, MISS_HOLD_MS, createMissRun, missExamplesSheet } from '../public/js/screens/camera/misses.js';
import { say, assertMascotLine } from '../public/js/voice.js';
import { LINES_FR } from '../public/js/voice-fr.js';

const CAMERA = readFileSync(new URL('../public/js/screens/camera.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const cut = (from, to) => { const a = CAMERA.indexOf(from); const b = CAMERA.indexOf(to, a); assert.ok(a >= 0 && b > a, `camera.js moved: ${from}`); return CAMERA.slice(a, b); };

/** A frame of `f(x, y)` brightnesses. */
function frame(f, width = 160, height = 120) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) { const i = (y * width + x) * 4; data[i] = data[i + 1] = data[i + 2] = f(x, y); data[i + 3] = 255; }
  return { data, width, height };
}
const judge = (f) => judgeFrame({ light: lightOf(f), ...edgesOf(f) });

test('sharp print is not called blurry or dark', () => {
  assert.equal(judge(frame((x) => (Math.floor(x / 4) % 2 ? 230 : 20))), null);
});

test('the same light and shade with soft edges is blurry', () => {
  assert.equal(judge(frame((x) => 125 + 105 * Math.sin(x / 12))), 'blurry');
});

test('a dark frame is dark, and a plain bright wall is neither', () => {
  assert.equal(judge(frame((x) => (Math.floor(x / 4) % 2 ? 30 : 5))), 'dark');
  assert.equal(judge(frame(() => 200)), null);
});

test('no picture, or one that cannot be read back, says nothing and never throws', () => {
  assert.equal(frameFault(null), null);
  assert.equal(frameFault({ videoWidth: 0, videoHeight: 0 }), null);
  assert.equal(frameFault({ videoWidth: 640, videoHeight: 480 }, { createElement: () => { throw new Error('no canvas'); } }), null);
});

test('small letters mean too far; a result with no sizes does not', () => {
  const of = (...tall) => ({ blocks: [{ lines: tall.map((h) => ({ boundingBox: { top: 10, bottom: 10 + h } })) }] });
  assert.equal(wordsTooSmall(of(9, 10, 40)), true);
  assert.equal(wordsTooSmall(of(9, 40, 40)), false);
  for (const r of [null, {}, { blocks: [{ lines: [{}] }] }]) assert.equal(wordsTooSmall(r), false);
});

test('two in a row ask for the examples, once, and a price starts again', () => {
  const run = createMissRun();
  assert.deepEqual([run.miss().examples, run.miss().examples, run.miss().examples], [false, true, false]);
  run.priced();
  assert.deepEqual([run.miss().examples, run.miss().examples], [false, true]);
  const named = createMissRun();
  assert.equal(named.miss(false).examples, false);
  assert.equal(named.miss(false).examples, false, 'the name field was replaced by the examples');
  assert.equal(named.miss().examples, true);
});

test('every ending has its line in both languages, short, with a next step', () => {
  for (const key of Object.values(MISS_LINES)) {
    for (const attitude of ['deadpan', 'warm', 'blunt']) {
      assert.ok(say(key, {}, attitude), key); // throws on a missing or a long line
      const fr = LINES_FR[key]?.[attitude]?.({});
      assert.ok(fr, `${key} has no ${attitude} in French`);
      assertMascotLine(fr, key);
    }
  }
  assert.ok(MISS_LINE_MS >= 6000 && MISS_HOLD_MS < MISS_LINE_MS);
});

test('the examples sheet carries the true line, three examples and one way back', () => {
  const html = missExamplesSheet('several');
  assert.equal((html.match(/<li>/g) ?? []).length, 3);
  assert.equal((html.match(/class="pill solid wide" data-act="cancel-scan"/g) ?? []).length, 1);
  assert.match(html, /data-miss="several"/);
  assert.match(html, /things/);
});

/* The real `askWords`, with everything around it stubbed. */
const source = `${cut('    async function askWords(', '    function keepLateWords(')}`;
async function ask(lines, answer, opts = {}) {
  const log = [];
  const slot = { set innerHTML(v) { log.push(`sheet:${v}`); } };
  const { privateCard } = await import('../public/js/private-card.js');
  const env = {
    ctx: { api: { newRequestId: () => 'r', words: async () => { log.push('sent'); if (answer instanceof Error) throw answer; return answer; } } },
    privateCard, wordsTooSmall, slot, mainLines: (l) => l,
    sayMiss: (e) => log.push(`miss:${e}`),
    missRun: createMissRun(),
    track: () => {}, setState: () => {}, mounted: () => {}, playRefusalLanding: () => {}, packName: () => 'guess', t: (k) => k,
    workingSheet: () => 'working', serverFaultSheet: () => 'our_fault', busySheet: () => 'busy', needsConnectionSheet: () => 'offline',
    isBusy: () => false, isServerFault: () => false, openPaywall: () => {}, fileShelfPrice: () => {},
    textRouteSheet: (v, o) => `name:${v}:${o.dontKnow ? 'dontKnow' : 'plain'}`,
    showOwnData: () => log.push('priced'), store: { rememberName: () => {} }, runTypedSearch: async () => log.push('search'), paintDistribution: () => {},
  };
  const fn = new Function(...Object.keys(env), `let gen = 0, scanThumb = 'pic', wordsFor = null, scanShelfCents = null, dead = false, last = null, lastLookup = null, lastScanId = null, dist = null, unknownCode = null, typedAfterPad = null, manualSearch = false, typedSearchPending = false;\n${source}\nreturn async (l, o) => { await askWords(l, o); return { scanThumb, lastLookup }; };`)(...Object.values(env));
  const state = await fn(lines, opts);
  return { log: log.filter((l) => l !== 'sheet:working'), ...state };
}
const unclear = (why, prefill = '') => ({ outcome: 'unclear', why, prefill });

test('a bank card is never sent, and its picture is dropped', async () => {
  const r = await ask(['SCOTIABANK', '4539 1488 0343 6467', 'VALID THRU 09/28'], unclear('unknown'));
  assert.deepEqual(r.log, ['miss:private_card']);
  assert.equal(r.scanThumb, null);
});

test('each reason ends its own way', async () => {
  const L = ['SOME', 'WORDS'];
  const small = { blocks: [{ lines: [{ boundingBox: { top: 0, bottom: 8 } }] }] };
  assert.deepEqual((await ask(L, unclear('not_for_sale'))).log, ['sent', 'miss:not_for_sale']);
  assert.deepEqual((await ask(L, unclear('several'))).log, ['sent', 'miss:several']);
  assert.deepEqual((await ask(L, unclear('unreadable'))).log, ['sent', 'miss:unreadable']);
  assert.deepEqual((await ask(L, unclear('unreadable'), { fault: 'dark' })).log, ['sent', 'miss:dark']);
  assert.deepEqual((await ask(L, unclear('unreadable'), { result: small })).log, ['sent', 'miss:far']);
  assert.deepEqual((await ask(L, unclear('unknown', 'Yamaha'))).log, ['sent', 'sheet:name:Yamaha:dontKnow']);
  assert.deepEqual((await ask(L, unclear(undefined, 'Yamaha'))).log, ['sent', 'sheet:name:Yamaha:dontKnow'], 'a server that gives no reason');
  assert.deepEqual((await ask(L, { outcome: 'answered', label: 'x' })).log, ['sent', 'priced']);
});

test('a barcode nobody knows still gets its name asked, whatever its words said', async () => {
  assert.deepEqual((await ask(['A', 'B'], unclear('several', 'Tea'), { code: '0688888888882' })).log, ['sent', 'sheet:name:Tea:dontKnow'.replace('dontKnow', 'plain')]);
});

test('trouble on our side says so and can be tried again; a limit asks for the name', async () => {
  for (const reason of ['model_error', 'circuit_open', 'invalid_json', 'cap_store_error']) {
    const r = await ask(['A', 'B'], { outcome: 'not_asked', reason });
    assert.deepEqual(r.log, ['sent', 'sheet:our_fault']);
    assert.deepEqual(r.lastLookup.words.lines, ['A', 'B']);
  }
  assert.deepEqual((await ask(['A', 'B'], { outcome: 'not_asked', reason: 'monthly_cap_reached' })).log, ['sent', 'sheet:name:guess:plain']);
  assert.deepEqual((await ask(['A', 'B'], new Error('offline'))).log, ['sent', 'sheet:offline']);
});
