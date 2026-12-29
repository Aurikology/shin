/**
 * A store's own shelf tags, held up to the camera (Btrust, 26 photos from Jamin, 2026-12-27): the number under the kumquats
 * is the shop's, so a press reads the words; and the price per pound on the tag is offered for a thing sold by the pound.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launchReturning, pressScan, tapOutline, identifyRoute, verdictAt, KD, CODE } from './ux-b5-harness.test.mjs';

const KUMQUAT = [['Kumquat', 66, 10], ['Save $1.01/lb', 37, 260, 900], ['$3.98', 211, 400, 300], ['/lb', 52, 440, 850], ['Weekly:$8.77/kg', 26, 640, 900]];
const TAG_OF_A_BOX = [['Kraft Dinner', 66, 10], ['$1.99', 211, 400, 300]];
const OWN = '00000000006044';
const PLU = '000000040112'; // bananas, as the phone passes on the sticker's bars

/** The phone's own text reader, seeing `lines` in every frame. */
async function phone(lines, server = {}) {
  const app = await launchReturning({ server });
  const block = { lines: lines.map(([text, h, y, x = 0]) => ({ text, boundingBox: { left: x, top: y, right: x + h * text.length * 0.5, bottom: y + h } })) };
  const plugins = {
    TextRecognition: { processImage: async () => ({ text: '', blocks: [block] }) },
    Filesystem: { writeFile: async () => ({ uri: 'file:///f.jpg' }), deleteFile: async () => {} },
  };
  globalThis.window.Capacitor = { getPlatform: () => 'ios', isPluginAvailable: (n) => n in plugins, Plugins: plugins };
  const video = app.root.querySelector('video.feed-video');
  for (const [k, value] of Object.entries({ videoWidth: 640, videoHeight: 480, readyState: 4 })) Object.defineProperty(video, k, { value });
  const create = globalThis.document.createElement.bind(globalThis.document);
  globalThis.document.createElement = (n) => (n !== 'canvas' ? create(n)
    : { getContext: () => ({ drawImage() {}, getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }) }), toDataURL: () => 'data:image/jpeg;base64,AA==' });
  app.cam.dataset.camera = 'live';
  return app;
}
const KUMQUATS = async () => ({
  outcome: 'answered', label: 'Kumquats', scanId: 7, identity: null, verdict: await verdictAt(null),
  words: { range: { per: 'lb', unit: null }, tag: null },
});
const offer = (app) => app.root.querySelector('[data-act="pad-tag"]')?.textContent ?? null;

for (const [how, press] of [['the button', pressScan], ['the outline', tapOutline]]) {
  test(`a store's own number, pressed by ${how}, reads the words on the tag`, async () => {
    const app = await phone(KUMQUAT, { '/api/words': KUMQUATS });
    await press(app, OWN);
    await app.wait(2600);
    assert.equal(app.server.callsTo('/api/identify').length, 0, 'the shop\'s own number was looked up as a product');
    const asked = app.server.callsTo('/api/words');
    assert.equal(asked.length, 1, `the words were asked ${asked.length} times (state=${app.state})`);
    assert.ok(asked[0].body.lines.includes('Kumquat'));
    assert.ok(app.atVerdict(), `no answer on screen (state=${app.state})`);
    app.stop();
  });
}

test('the tag\'s price per pound is offered, as per pound, for a thing sold by the pound', async () => {
  const app = await phone(KUMQUAT, { '/api/identify': identifyRoute({ identity: { ...KD, name: 'Bananas', unit: 'lb' } }) });
  await pressScan(app, PLU);
  await app.wait(2500);
  assert.match(offer(app) ?? 'nothing offered', /\$3\.98 per lb/);
  app.stop();
});

test('a price per pound is not offered for a box, whose own price still is', async () => {
  const loose = await phone(KUMQUAT);
  await pressScan(loose, CODE);
  await loose.wait(2500);
  assert.equal(offer(loose), null);
  loose.stop();
  const box = await phone(TAG_OF_A_BOX);
  await pressScan(box, CODE);
  await box.wait(2500);
  assert.match(offer(box) ?? 'nothing offered', /\$1\.99/);
  assert.doesNotMatch(offer(box), /per lb/);
  box.stop();
});

/* Jamin in a shoe shop, 2026-12-28: the label had the name and the price on it, and Pexi asked for the name to be typed. */
const HOKA = [['CLIFTON 11', 40, 10], ['$ 185', 40, 90], ['MS-01', 40, 250], ['HOKA-0056-00-0', 40, 310]];
const SHOE = async () => ({ outcome: 'answered', label: 'Hoka Clifton 11', scanId: 8, identity: null, verdict: await verdictAt(null), words: { range: { per: null, unit: null }, tag: null } });
test('a shoe label with the shop\'s square code is priced from its words', async () => {
  const app = await phone(HOKA, { '/api/words': SHOE });
  await pressScan(app, 'HOKA-0056-00-0');
  await app.wait(2600);
  assert.ok(app.server.callsTo('/api/words')[0]?.body.lines.includes('CLIFTON 11'), `the words were not asked (state=${app.state})`);
  assert.equal(app.root.querySelector('[data-act="unreadable-typeit"]'), null);
  app.stop();
});

test('Scan text reads the words even with a barcode in view', async () => {
  const app = await phone(TAG_OF_A_BOX, { '/api/words': SHOE });
  app.hub.ready(CODE);
  app.root.querySelector('[data-act="scan-text"]').click();
  await app.wait(2600);
  assert.equal(app.server.callsTo('/api/identify').length, 0, 'the barcode was looked up');
  assert.equal(app.server.callsTo('/api/words').length, 1);
  app.stop();
});
