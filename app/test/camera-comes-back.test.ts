/**
 * The phone can take the camera away for good while Pexi is open: a call, another app that wants it, a long lock.
 * The track then reads 'ended' and never sends a frame again. Until 2026-12-27 only the flash heard about it, so the
 * shopper came back to a frozen or black picture and had to leave the screen to scan.
 */
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { Camera } from '../src/eye/camera.ts';

const real = { document: (globalThis as any).document, raf: (globalThis as any).requestAnimationFrame };
let camera: Camera | null = null;
afterEach(() => {
  camera?.stop();
  camera = null;
  (globalThis as any).document = real.document;
  (globalThis as any).requestAnimationFrame = real.raf;
});

(globalThis as any).ImageData ??= class {
  data: Uint8ClampedArray; width: number; height: number;
  constructor(data: Uint8ClampedArray, width: number, height: number) { this.data = data; this.width = width; this.height = height; }
};
(globalThis as any).OffscreenCanvas ??= class {
  width: number; height: number;
  constructor(width: number, height: number) { this.width = width; this.height = height; }
  getContext() {
    const { width, height } = this;
    return { drawImage() {}, getImageData: () => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }) };
  }
};

const settle = async () => { for (let i = 0; i < 20; i += 1) await new Promise((r) => setImmediate(r)); };

class Track extends EventTarget {
  kind = 'video';
  muted = false;
  enabled = true;
  readyState = 'live';
  getCapabilities() { return {}; }
  async applyConstraints() {}
  stop() { this.readyState = 'ended'; }
  /** The phone's own act: the state changes and the event is sent. */
  taken() { this.readyState = 'ended'; this.dispatchEvent(new Event('ended')); }
}

async function rig(opts: { hidden?: boolean; refuse?: () => Error | null; hold?: () => Promise<void> } = {}) {
  const doc = Object.assign(new EventTarget(), { hidden: opts.hidden ?? false });
  (globalThis as any).document = doc;
  (globalThis as any).requestAnimationFrame = () => 0;
  const tracks: Track[] = [];
  const lost: string[] = [];
  let suspended = 0;
  const video: any = { srcObject: null, videoWidth: 64, videoHeight: 48, plays: 0, async play() { this.plays += 1; } };
  camera = new Camera({
    video,
    barcodeMode: false,
    source: {
      async acquire() {
        if (tracks.length) { await opts.hold?.(); const e = opts.refuse?.(); if (e) throw e; }
        const t = new Track();
        tracks.push(t);
        return { stream: { getVideoTracks: () => [t], getTracks: () => [t] } };
      },
      suspend() { suspended += 1; },
    },
    events: { onBarcode() {}, onBoxes() {}, onCapture() {}, onCoach() {}, onCameraLost: (e: Error) => lost.push(e.name) },
  } as never);
  await camera.start();
  const visible = (hidden: boolean) => { doc.hidden = hidden; doc.dispatchEvent(new Event('visibilitychange')); };
  return { tracks, video, lost, visible, shown: () => video.srcObject?.getVideoTracks()[0], suspended: () => suspended };
}

test('the phone ends the camera while Pexi is on screen: the picture is asked for again', async () => {
  const r = await rig();
  r.tracks[0]!.taken();
  await settle();
  assert.equal(r.tracks.length, 2);
  assert.equal(r.shown(), r.tracks[1]);
  assert.equal(r.video.plays, 2);
});

test('ended behind another app: nothing is asked in the background, and coming back brings the picture', async () => {
  const r = await rig();
  r.visible(true);
  r.tracks[0]!.taken();
  await settle();
  assert.equal(r.tracks.length, 1, 'the camera was asked for while nobody was looking');
  r.visible(false);
  await settle();
  assert.equal(r.shown(), r.tracks[1]);
});

test('it works a second time: the new picture is watched like the first', async () => {
  const r = await rig();
  r.tracks[0]!.taken();
  await settle();
  r.tracks[1]!.taken();
  await settle();
  assert.equal(r.shown(), r.tracks[2]);
});

test('a running camera is left alone when the app comes back, and two signals ask once', async () => {
  const r = await rig();
  r.visible(true); r.visible(false);
  await settle();
  assert.equal(r.tracks.length, 1);
  r.tracks[0]!.taken(); r.visible(false); r.visible(false);
  await settle();
  assert.equal(r.tracks.length, 2);
});

test('leaving the screen while the camera is being asked for leaves no camera running', async () => {
  let go = () => {};
  const r = await rig({ hold: () => new Promise((res) => { go = () => res(); }) });
  r.tracks[0]!.taken();
  await settle();
  camera!.stop();
  const before = r.suspended();
  go();
  await settle();
  assert.equal(r.suspended(), before + 1);
  assert.notEqual(r.shown(), r.tracks[1]);
});

test('a refusal is reported, not swallowed, and the next return tries again', async () => {
  let refusal: Error | null = Object.assign(new Error('no'), { name: 'NotAllowedError' });
  const r = await rig({ refuse: () => refusal });
  r.tracks[0]!.taken();
  await settle();
  assert.deepEqual(r.lost, ['NotAllowedError']);
  refusal = null;
  r.visible(true); r.visible(false);
  await settle();
  assert.equal(r.shown(), r.tracks[1]);
});
