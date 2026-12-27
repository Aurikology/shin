/**
 * The live camera loop. Decisions 1, 6, 9, 11 and 14.
 *
 * This is the piece that makes the viewfinder feel like it is paying attention
 * rather than waiting to be told. It starts scanning the instant the stream is
 * live (decision 1), keeps a box on whatever it can find (decision 5, in
 * `detector.ts`), fires the shutter itself when the scene settles (decision 6),
 * and turns the torch on by itself in a dim aisle (decision 11).
 *
 * The barcode reader and the detector run at different rates on purpose. Barcode
 * decoding is the cheap one and the one that ends the session fastest, so once
 * it has been asked for it gets every frame it can have. Detection is heavier
 * and only feeds a box the user looks at, so it runs slower and nobody notices.
 *
 * BARCODES, 2026-09-17 (his notes, superseding the 2026-09-15 "asked for" gate):
 * every frame is decoded while the screen is in barcode mode, every code in
 * view is tracked and drawn, and the frames vote in a sliding window
 * (`votes.ts`). Nothing is ever emitted as a read on its own. When a majority
 * of the last second or two agree, `onBarcodeReady` fires so the screen can show
 * its "Scan barcode" button; only `scanBarcode()`, the button's press, sends
 * the digits onward through `onBarcode`. In photo mode zxing is handed nothing.
 *
 * THE GUIDANCE SYSTEM, added on top of that loop and ordered by cost to the
 * user. Everything the camera can do about a bad shot, it does silently, and it
 * only speaks once it has run out of its own moves:
 *
 *   1. It reads every frame while in barcode mode, and reports every code in
 *      view while the vote is still open, so the marks on screen appear before
 *      the button does (`onBarcodes`), and coaches the framing meanwhile.
 *   2. It keeps every object it found rather than the best one, so the user can
 *      tap the one they meant (`select`). Decision 9 promised that tap; this is
 *      where it becomes reachable.
 *   3. It lights the shelf itself, and it puts the torch back out when the
 *      torch is the thing blowing the label out.
 *   4. It zooms itself toward a small object rather than asking anybody to walk
 *      into a shelf.
 *   5. Only then does it say one sentence, gated on a measurement, in
 *      `framing.ts`.
 */

import { BarcodeScanner, type StableRead } from './barcode.ts';
import { BarcodeVote, type VoteBox } from './votes.ts';
import { UnreadableWatch } from './unreadable.ts';
import { TorchDriver } from './torch-driver.ts';
import {
  ObjectDetector,
  salientBox,
  mergeDetections,
  centreFallback,
  type Detection,
  type Box,
} from './detector.ts';
import {
  StabilityGate,
  sharpnessOf,
  burst,
  releaseAllBut,
  cropTo,
  forcedCaptureDue,
  type CropResult,
  type ScoredFrame,
} from './capture.ts';
import { Coach, glareIn, zoomFor, type CoachKey } from './framing.ts';
import { signatureOf, signatureDistance, SHELF_MIN_CHANGE } from './shelf.ts';

/** One barcode in view, in source frame coordinates. */
export interface BarcodeMark {
  readonly value: string;
  readonly box: VoteBox;
  /** Frames of the window that saw it, out of `total`. */
  readonly frames: number;
  readonly total: number;
  /** The one the button will send. Drawn differently. */
  readonly focused: boolean;
  /** Focused and holding a majority: the button is showing for this one. */
  readonly confirmed: boolean;
}

export interface CameraEvents {
  /** The button was pressed and here are the digits. Fires only from `scanBarcode()`. */
  onBarcode(read: StableRead): void;
  /** Boxes to draw, the one that would be captured first. Called often; keep the handler cheap. */
  onBoxes(boxes: Detection[], frameWidth: number, frameHeight: number): void;
  /** The shutter fired, by itself or by hand, and here is the crop. */
  onCapture(crop: CropResult, detection: Detection): void;
  /** Torch state changed, so the toggle can reflect what actually happened. */
  onTorch?(on: boolean): void;
  /** Something the user should be told, in their words, not ours. */
  onTrouble?(message: string): void;
  /** The phone took the camera away and refused to give it back. The next return to the app asks again. */
  onCameraLost?(err: Error): void;
  /** The camera is running again after the phone took it away. */
  onCameraBack?(): void;
  /**
   * Every barcode in view right now, the focused one first. Empty when there is
   * none. Fires only on a change, so it can drive the DOM directly.
   */
  onBarcodes?(marks: BarcodeMark[], frameWidth: number, frameHeight: number): void;
  /**
   * The vote has a winner (a majority of the recent frames agree) or has lost
   * it. Fires only when that changes. The screen shows its button for a
   * non-null value and hides it for null; nothing is sent until it is pressed.
   */
  onBarcodeReady?(ready: StableRead | null): void;
  /**
   * D-232: a barcode has stayed in view for a few seconds and zxing can locate
   * it but not read it (a failed check digit, a scuffed bar). Once per run.
   * `value` is the digits zxing made of it, possibly empty. Never a reading:
   * nothing is looked up; the screen decides what to say and offer.
   */
  onUnreadable?(read: StableRead): void;
  /**
   * The one coaching line the frame has earned, or null for silence. Fires only
   * on a change. See `framing.ts` for why these four and not the obvious ones.
   */
  onCoach?(key: CoachKey | null): void;
}

export interface CameraOptions {
  readonly video: HTMLVideoElement;
  readonly events: CameraEvents;
  readonly wasmUrl?: string;
  readonly mediapipeWasmBase?: string;
  readonly detectorModelUrl?: string;
  /** Off for users who would rather press the button themselves. */
  readonly autoCapture?: boolean;
  /** The camera closing the distance itself instead of asking. On unless told otherwise. */
  readonly autoZoom?: boolean;
  /** The user's torch setting (torch.ts). Absent means auto at Shin's default threshold. */
  readonly torch?: { mode?: unknown; threshold?: unknown };
  /** Decode barcodes from the first frame. Off means photo mode. On unless told otherwise. */
  readonly barcodeMode?: boolean;
  /**
   * Where the stream comes from and where it goes back to (R-11): the app's one
   * camera session (public/js/camera-session.js). The eye never asks the phone
   * for a camera itself, so leaving the screen suspends the stream rather than
   * stopping it, and coming back does not ask again.
   */
  readonly source: StreamSource;
}

/** The app's camera session, as the eye sees it. */
export interface StreamSource {
  acquire(): Promise<{ stream: MediaStream }>;
  suspend(): void;
}

const DETECT_EVERY_MS = 180;

/**
 * How many animation frames `start()` waits for `videoWidth`/`videoHeight` to
 * become real before giving up and starting the loop anyway. Copied from
 * sugar-no-scanner-demo's own wait for its video ref (scanner-app.tsx:997):
 * ten tries at one frame each, generous next to how fast a phone actually
 * reports its first frame.
 */
const VIDEO_READY_TRIES = 10;

/** Whether a video element has actually started producing frames. Item 13. */
export function videoIsReady(video: { videoWidth: number; videoHeight: number }): boolean {
  return video.videoWidth > 0 && video.videoHeight > 0;
}

/**
 * Whether a track's own capabilities advertise continuous autofocus at all.
 * Item 13, same "ask, do not assume" pattern as the zoom capability check
 * below (`#readZoomCapability`).
 */
export function supportsContinuousFocus(caps: { focusMode?: readonly string[] } | null | undefined): boolean {
  return !!caps?.focusMode?.includes('continuous');
}

/**
 * Consecutive signature mismatches (against the burst's own first frame)
 * needed before item 21 declares a scene change. Copied from sugar-no-
 * scanner-demo's own debounce: one bad match alone is tolerated, so a single
 * blurred frame mid-burst is not read as the shopper having moved on
 * (scanner-app.tsx:869).
 */
const SCENE_CHANGE_STRIKES = 2;

/**
 * Whether a burst's frames show the shopper moved on before the shot was
 * assembled. `signatures[0]` is the anchor (the scene the burst started in);
 * each later signature is compared against IT, not against its neighbour, so
 * a slow drift back toward the anchor still counts as having left it rather
 * than resetting the streak by accident.
 *
 * Reuses `shelf.ts`'s own `signatureOf`/`signatureDistance` and its
 * `SHELF_MIN_CHANGE` bar for "different enough to count as a new view",
 * rather than a second threshold for the same question answered in the
 * opposite direction (shelf.ts sends a new photo on change; this cancels one
 * that has not gone out yet). Item 21.
 */
export function sceneChanged(
  signatures: readonly (readonly number[])[],
  threshold = SHELF_MIN_CHANGE,
  strikesNeeded = SCENE_CHANGE_STRIKES,
): boolean {
  if (signatures.length < 2) return false;
  const anchor = signatures[0];
  let strikes = 0;
  for (let i = 1; i < signatures.length; i += 1) {
    if (signatureDistance(anchor, signatures[i]) >= threshold) {
      strikes += 1;
      if (strikes >= strikesNeeded) return true;
    } else {
      strikes = 0;
    }
  }
  return false;
}

/**
 * How long a small object has to sit still before the camera zooms toward it.
 *
 * Long enough that a sweep across a shelf does not drag the lens along behind
 * it, short enough that somebody who has stopped and aimed gets the help while
 * they are still aiming.
 */
const ZOOM_DWELL_MS = 900;
/** Minimum gap between zoom changes. A lens that keeps adjusting reads as a fault. */
const ZOOM_COOLDOWN_MS = 1200;

/**
 * How long a tapped object stays chosen once the detectors stop finding it.
 *
 * A pick has to survive a hand tremor and a frame or two of the detector losing
 * the object, or tapping would feel like it did not take. It must not survive
 * the user turning to a different shelf, which is what the re-association by
 * overlap below is for.
 */
const PICK_GRACE_MS = 1600;
/** How much a new detection has to overlap the picked box to count as the same thing. */
const PICK_IOU = 0.3;

export class Camera {
  readonly #video: HTMLVideoElement;
  readonly #source: StreamSource;
  readonly #events: CameraEvents;
  readonly #scanner: BarcodeScanner;
  readonly #detector: ObjectDetector | null;
  readonly #gate = new StabilityGate();
  /** Item 5: when the current single candidate first showed up. See `#tick()`. */
  #gateOpenedAt: number | null = null;
  readonly #coach = new Coach();
  readonly #autoCapture: boolean;
  readonly #autoZoom: boolean;

  #stream: MediaStream | null = null;
  #running = false;
  /** Set once the readiness wait in `start()` has seen a real frame. Item 13. */
  #ready = false;
  #lastDetect = 0;
  #boxes: Detection[] = [];
  /**
   * Item 16. True while a capture (manual or auto) is assembling the burst
   * and the crop. `#loop()`/`#tick()` already cannot run two ticks at once
   * (the next `requestAnimationFrame` is only scheduled inside `.finally()`
   * after `#tick()` fully resolves, camera.md A16.5), so the one real overlap
   * this flag guards is the manual shutter (`capture()`), called from outside
   * that chain entirely: a tick already in flight when it fires would
   * otherwise still run a full decode/detect pass on a frame nobody wants.
   */
  #busy = false;
  /** How many ticks item 16's busy flag has dropped. Telemetry for item 20. */
  #framesDropped = 0;
  /** How many captures item 21's scene-change check has cancelled before send. */
  #capturesCancelled = 0;
  #scanCanvas: OffscreenCanvas | null = null;
  /** Source pixels per scan-frame pixel, so a barcode box can be reported in source space. */
  #scanScale = 1;

  #pinned: Box | null = null;
  #pinnedAt = 0;

  #zoomCaps: { min: number; max: number; step: number } | null = null;
  #zoom = 1;
  #zoomAt = 0;
  #smallSince: number | null = null;

  #lastCoach: CoachKey | null = null;
  #lastCodeKey = '';
  #lastReady = '';
  /** The torch hardware and every rule about it (torch-driver.ts). */
  readonly #torch: TorchDriver;
  /** Listeners that keep the torch honest when the OS takes the camera away; removed in `stop()`. */
  #torchWatch: { track: MediaStreamTrack; unmute: () => void; ended: () => void; visible: () => void } | null = null;
  /**
   * The vote over the last second or two of frames (votes.ts). Fed by every
   * decode pass while `#decoding`, read by `#emitBarcodes` and by the press.
   */
  readonly #vote = new BarcodeVote();
  /** D-232: a barcode in view that zxing keeps locating and cannot read (unreadable.ts). Fed beside the vote. */
  readonly #unreadable = new UnreadableWatch();
  /** True while a camera the phone took away is being asked for again, so two signals ask once. */
  #reviving = false;
  /**
   * Whether frames are handed to zxing at all: true in barcode mode, false in
   * photo mode, where the decoder is never run. Not a gate on RESULTS: a code
   * in view is tracked and drawn regardless, and nothing is sent until the
   * screen's button calls `scanBarcode()`.
   */
  #decoding: boolean;

  constructor(options: CameraOptions) {
    this.#video = options.video;
    this.#source = options.source;
    this.#events = options.events;
    this.#autoCapture = options.autoCapture ?? true;
    this.#autoZoom = options.autoZoom ?? true;
    this.#decoding = options.barcodeMode ?? true;
    this.#torch = new TorchDriver({
      track: () => this.#stream?.getVideoTracks()[0],
      onChange: (on) => this.#events.onTorch?.(on),
      setting: options.torch,
    });
    this.#scanner = new BarcodeScanner({ wasmUrl: options.wasmUrl });
    this.#detector =
      options.mediapipeWasmBase && options.detectorModelUrl
        ? new ObjectDetector(options.mediapipeWasmBase, options.detectorModelUrl)
        : null;
  }

  async start(): Promise<void> {
    // The back camera, as high as it will go (the session's constraints):
    // decision 12's fine print has to survive being cropped to a fifth of the
    // frame. A stream already held is handed back turned on, not asked for again.
    this.#stream = (await this.#source.acquire()).stream;
    // Warmed while the first picture comes, not on the first frame: a module load during the first second reads as the
    // camera being broken (decision 1). Not before the camera is allowed: a load that fails is not tried again.
    void this.#scanner.warm();
    this.#video.srcObject = this.#stream;
    await this.#video.play();
    this.#readZoomCapability();
    this.#watchTorch();
    void this.#requestContinuousFocus();

    void this.#detector?.load();

    // Item 13: `play()` resolving does not mean a frame exists yet. Without
    // this wait the loop starts anyway and each tick individually discovers
    // the frame isn't ready (`#frameToImageData()` returns null), which looks
    // identical to a track that died after starting fine. This makes "not
    // ready yet" explicit instead: `ready` stays false until a real frame
    // shows up or the wait gives up.
    await this.#waitUntilReady();
    this.#running = true;
    this.#loop();
  }

  /** Whether the video element has actually started producing frames yet. */
  get ready(): boolean {
    return this.#ready;
  }

  /** Item 16: true while a capture is in flight and a tick would be dropped. */
  get busy(): boolean {
    return this.#busy;
  }

  /** Item 16: how many ticks have been dropped for arriving while busy. */
  get framesDropped(): number {
    return this.#framesDropped;
  }

  /** Item 21: how many captures were cancelled for a scene change before send. */
  get capturesCancelled(): number {
    return this.#capturesCancelled;
  }

  stop(): void {
    this.#running = false;
    this.#ready = false;
    // Frames from this visit must not vote in the next one.
    this.#vote.reset();
    this.#unreadable.reset();
    this.#gate.reset();
    this.#gateOpenedAt = null;
    this.#coach.reset();
    // Zoom is a property of the track, and the track is about to be stopped, so
    // this is belt and braces rather than necessary. It matters on the browsers
    // that hand the same track back on a fast re-entry to the screen.
    void this.#applyZoom(this.#zoomCaps?.min ?? 1);
    this.#unwatchTorch();
    // R-11: suspended, not stopped. The session keeps the stream for the next
    // visit, so coming back is not a second permission ask.
    if (this.#stream) this.#source.suspend();
    this.#stream = null;
    this.#torch.reset();
  }

  /** The manual shutter. Always available; decision 6 keeps it as the override. */
  async capture(): Promise<void> {
    await this.#doCapture();
  }

  /**
   * The user tapped one of the boxes. Decision 9's tap, from the outside.
   *
   * Takes an index into the array last handed to `onBoxes` rather than a box,
   * so the screen never has to hold geometry it does not otherwise care about.
   * The pick is stored as geometry, not as an index, because the next detection
   * pass re-sorts by score and an index would silently come to mean a different
   * object.
   */
  select(index: number): void {
    const chosen = this.#boxes[index];
    if (!chosen) return;
    this.#pinned = chosen.box;
    this.#pinnedAt = Date.now();
    // The pick is a statement about what the user meant, so it takes effect on
    // screen now rather than at the next detection tick up to 180ms away.
    this.#boxes = orderByPin(this.#boxes, this.#pinned);
    this.#events.onBoxes(this.#boxes, this.#video.videoWidth, this.#video.videoHeight);
    this.#gate.reset();
    this.#gateOpenedAt = null;
  }

  /**
   * The button was pressed: send the digits of the code the vote has settled
   * on. The only thing in the eye that ever emits `onBarcode`.
   *
   * Returns false when there is no confirmed code (the button should not have
   * been showing, or the code left the frame in the last few milliseconds), and
   * then sends nothing. The digits only: the event carries the value, format and
   * where it sat, and no image.
   */
  scanBarcode(): boolean {
    const won = this.#vote.confirmed(Date.now());
    if (!won) return false;
    const read: StableRead = {
      value: won.value,
      format: won.format,
      box: won.box ? this.#toSource(won.box) : null,
      frames: won.frames,
    };
    // One press, one read, and the code still in frame must not offer the
    // button again until it has genuinely been voted for afresh.
    this.#vote.reset();
    this.#emitBarcodes();
    this.#emitCoach(null);
    this.#events.onBarcode(read);
    return true;
  }

  /** Photo mode passes false: zxing is then never handed a frame. Barcode mode passes true. */
  setBarcodeMode(on: boolean): void {
    if (on === this.#decoding) return;
    this.#decoding = on;
    this.#vote.reset();
    this.#unreadable.reset();
    this.#emitBarcodes();
  }

  /** A new torch setting, live. The screen normally passes it at construction. */
  setTorchSetting(setting: { mode?: unknown; threshold?: unknown }): void {
    this.#torch.setSetting(setting);
  }

  /** Drops a pick. For leaving the screen or coming back to idle, not for frames. */
  clearSelection(): void {
    this.#pinned = null;
    this.#coach.silence();
    // Coming back to idle starts the vote over, so the button that was showing
    // for the code just answered is not sitting there for the next visit.
    this.#vote.reset();
    this.#unreadable.reset();
    this.#emitBarcodes();
  }

  /**
   * The shopper's torch button. Resolves true only when the hardware is now in
   * the state asked for: a phone with no torch says false (it is read from the
   * track's capabilities, because `applyConstraints` resolves even there), and
   * the tap then stands against the app's own auto and glare rules.
   */
  setTorch(on: boolean): Promise<boolean> {
    return this.#torch.set(on);
  }

  /** Whether this phone has a torch the page can reach: true, false, or null when it cannot be told. */
  get torchSupported(): boolean | null {
    return this.#torch.supported;
  }

  /**
   * The OS takes the camera when the app goes to the background or a call comes
   * in, and a torch does not survive that. Put it back when the camera does, or
   * tell the screen it is off, so the icon never sits lit over a dark LED.
   */
  #watchTorch(): void {
    const track = this.#stream?.getVideoTracks()[0];
    if (!track) return;
    const resync = () => void this.#torch.resync();
    const watch = {
      track,
      unmute: resync,
      ended: () => {
        this.#torch.trackEnded();
        void this.#revive();
      },
      visible: () => {
        if (typeof document === 'undefined' || document.hidden) return;
        resync();
        void this.#revive();
      },
    };
    track.addEventListener?.('unmute', watch.unmute);
    track.addEventListener?.('ended', watch.ended);
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', watch.visible);
    this.#torchWatch = watch;
  }

  /**
   * A track the phone ended (a call, another app that wanted the camera, a long lock) never sends a frame again, so the
   * shopper was left on a frozen or black picture until they left the screen. Ask for a new one: at once when Pexi is in
   * front, else on the way back, because a phone refuses a camera to an app nobody is looking at.
   */
  async #revive(): Promise<void> {
    if (!this.#running || this.#reviving) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    if (this.#stream?.getVideoTracks()[0]?.readyState !== 'ended') return;
    this.#reviving = true;
    try {
      const { stream } = await this.#source.acquire();
      if (!this.#running) {
        // The screen was left while the phone was answering.
        this.#source.suspend();
        return;
      }
      this.#unwatchTorch();
      this.#stream = stream;
      this.#video.srcObject = stream;
      // Frames from before the interruption must not vote with the ones after it.
      this.#vote.reset();
      this.#unreadable.reset();
      this.#zoomCaps = null;
      this.#readZoomCapability();
      this.#watchTorch();
      void this.#requestContinuousFocus();
      await this.#video.play();
      this.#events.onCameraBack?.();
    } catch (err) {
      if (this.#running) this.#events.onCameraLost?.(err instanceof Error ? err : new Error(String(err)));
    } finally {
      this.#reviving = false;
    }
  }

  #unwatchTorch(): void {
    const watch = this.#torchWatch;
    if (!watch) return;
    watch.track.removeEventListener?.('unmute', watch.unmute);
    watch.track.removeEventListener?.('ended', watch.ended);
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', watch.visible);
    this.#torchWatch = null;
  }

  #readZoomCapability(): void {
    const track = this.#stream?.getVideoTracks()[0];
    const caps = (track as unknown as { getCapabilities?: () => { zoom?: { min: number; max: number; step: number } } })
      ?.getCapabilities?.();
    const zoom = caps?.zoom;
    // Absent on desktop, on Safari, and on plenty of Android browsers. Absence
    // is the ordinary case, and it is what makes the "step closer" line able to
    // fire at all: the camera only asks once it cannot do it itself.
    if (!zoom || !(zoom.max > zoom.min)) return;
    this.#zoomCaps = { min: zoom.min, max: zoom.max, step: zoom.step || 0.1 };
    this.#zoom = zoom.min;
  }

  /**
   * Item 13. Best effort, same as `setTorch`/`#applyZoom`: not every device
   * exposes focus control, and a device that reports the capability and then
   * refuses the constraint anyway is not this app's problem to surface, since
   * the user never asked for continuous focus, the app decided it wanted it.
   * Unlike torch/zoom, this runs before the loop, so the try/catch matters
   * more here: a constraint that threw uncaught would stop `start()` and the
   * camera would never come on at all.
   */
  async #requestContinuousFocus(): Promise<void> {
    const track = this.#stream?.getVideoTracks()[0];
    if (!track) return;
    const caps = (track as unknown as { getCapabilities?: () => { focusMode?: string[] } }).getCapabilities?.();
    if (!supportsContinuousFocus(caps)) return;
    try {
      await track.applyConstraints({ advanced: [{ focusMode: 'continuous' } as unknown as MediaTrackConstraintSet] });
    } catch {
      // Reported as capable and refused anyway, the same as zoom above.
    }
  }

  /** Item 13: see `videoIsReady` and the comment in `start()`. */
  async #waitUntilReady(): Promise<void> {
    for (let i = 0; i < VIDEO_READY_TRIES; i += 1) {
      if (videoIsReady(this.#video)) {
        this.#ready = true;
        return;
      }
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    }
    // Never became ready inside the budget. The loop still starts, because a
    // camera that never reports a size should not silently vanish, but
    // `ready` stays false so a caller can tell that apart from a frame that
    // simply came through blank later.
  }

  async #applyZoom(next: number): Promise<void> {
    const track = this.#stream?.getVideoTracks()[0];
    if (!track || !this.#zoomCaps) return;
    if (Math.abs(next - this.#zoom) < this.#zoomCaps.step) return;
    try {
      await track.applyConstraints({ advanced: [{ zoom: next } as unknown as MediaTrackConstraintSet] });
      this.#zoom = next;
      this.#zoomAt = Date.now();
    } catch {
      // Reported as capable and refused anyway, which happens. Stop offering it
      // so the coach line becomes available instead of the camera silently
      // doing nothing on every tick.
      this.#zoomCaps = null;
    }
  }

  /** Whether there is still zoom to spend on getting closer to the current box. */
  #zoomLeft(): boolean {
    if (!this.#zoomCaps) return false;
    return this.#zoom < Math.min(this.#zoomCaps.max, this.#zoomCaps.min * 4) - this.#zoomCaps.step;
  }

  #frameToImageData(): ImageData | null {
    const w = this.#video.videoWidth;
    const h = this.#video.videoHeight;
    if (w === 0 || h === 0) return null;
    // Barcodes decode fine at 960 wide and it is four times less work than 1920.
    const scale = Math.min(1, 960 / w);
    const cw = Math.round(w * scale);
    const ch = Math.round(h * scale);
    this.#scanScale = w / Math.max(cw, 1);
    if (!this.#scanCanvas || this.#scanCanvas.width !== cw || this.#scanCanvas.height !== ch) {
      this.#scanCanvas = new OffscreenCanvas(cw, ch);
    }
    const ctx = this.#scanCanvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(this.#video, 0, 0, cw, ch);
    return ctx.getImageData(0, 0, cw, ch);
  }

  #loop(): void {
    if (!this.#running) return;
    void this.#tick().finally(() => {
      if (this.#running) requestAnimationFrame(() => this.#loop());
    });
  }

  async #tick(): Promise<void> {
    if (this.#busy) {
      this.#framesDropped += 1;
      return;
    }
    // With a price or an answer on screen no code is read, and what is left (the light, the boxes) is looked at every
    // DETECT_EVERY_MS. Copying two megabytes sixty times a second for it took that time from the sheet being dragged.
    if (!this.#decoding && performance.now() - this.#lastDetect < DETECT_EVERY_MS) return;
    const frame = this.#frameToImageData();
    if (!frame) return;

    /*
     * EVERY FRAME, 2026-09-17. In barcode mode each frame is decoded and the
     * result goes into the vote, whether or not it found anything (an empty
     * frame counts against a code that only appears on some of them). Nothing
     * here emits a read: the marks and the "ready" signal are all this loop can
     * say, and only the button's `scanBarcode()` sends digits onward. In photo
     * mode zxing is not run at all.
     */
    if (this.#decoding) {
      const seen = await this.#scanner.read(frame);
      // Null is a frame that was never decoded (module loading or wedged), which
      // says nothing about what is in view, so it does not vote.
      if (seen) {
        this.#vote.push(Date.now(), seen);
        // D-232: a barcode located but never read. Said once per run, after a few seconds of it; never a reading.
        const stuck = this.#unreadable.push(Date.now(), seen.length, this.#scanner.lastUnreadable);
        if (stuck) this.#events.onUnreadable?.({ ...stuck, box: stuck.box ? this.#toSource(stuck.box) : null });
      }
    }
    this.#emitBarcodes();

    this.#checkLight(frame);

    const now = performance.now();
    if (now - this.#lastDetect >= DETECT_EVERY_MS) {
      this.#lastDetect = now;
      const sw = this.#video.videoWidth;
      const sh = this.#video.videoHeight;
      const classes = this.#detector?.detect(this.#video, now) ?? [];
      const salient = salientBox(this.#video, sw, sh);
      const merged = mergeDetections(classes, salient ? [salient] : []);
      const found = merged.length > 0 ? merged : [centreFallback(sw, sh)];
      this.#boxes = orderByPin(found, this.#livePin(found));
      this.#events.onBoxes(this.#boxes, sw, sh);

      const target = this.#boxes[0];
      const glare = glareIn(frame, target.box, sw);
      this.#considerTorchGlare(glare);
      this.#considerZoom(target.box, sw, sh);

      const focus = this.#decoding ? this.#vote.focus(Date.now()) : null;
      const focusBox = focus?.box ? this.#toSource(focus.box) : null;
      this.#emitCoach(
        this.#coach.update(
          {
            // What `cropTo` will actually send, pad included, in source pixels.
            cropWidth: target.box.width * 1.16,
            glare,
            choices: merged.length,
            codeFrames: focus?.frames ?? 0,
            codeConfirmed: focus?.confirmed ?? false,
            codeOffset: focusBox
              ? {
                  dx: (focusBox.x + focusBox.width / 2) / Math.max(sw, 1) - 0.5,
                  dy: (focusBox.y + focusBox.height / 2) / Math.max(sh, 1) - 0.5,
                }
              : undefined,
            tooDark: this.#torch.tooDark,
            canZoom: this.#zoomLeft(),
          },
          Date.now(),
        ),
      );

      if (this.#autoCapture && merged.length === 1) {
        // Decision 9: never auto-fire when there is more than one thing it could
        // be. Two boxes means the user taps, and the gate is held open.
        const sharp = sharpnessOf(frame);
        // Item 5's forced-capture escape hatch. `#gateOpenedAt` marks when a
        // single candidate first showed up, independent of the gate's own
        // history (which resets on every drift or motion rejection): the
        // clock is "how long has SOMETHING been waiting to be captured", not
        // "how long has the gate been happy", so a shaky hand or a dim aisle
        // cannot hold a scan open forever.
        this.#gateOpenedAt ??= Date.now();
        const settled = this.#gate.update(target.box, sharp, sw, frame);
        if (settled || forcedCaptureDue(this.#gateOpenedAt, Date.now())) {
          this.#gateOpenedAt = null;
          await this.#doCapture();
        }
      } else {
        this.#gateOpenedAt = null;
        this.#gate.reset();
      }
    }
  }

  /** The pick, if the detectors are still finding the thing that was picked. */
  #livePin(found: Detection[]): Box | null {
    if (!this.#pinned) return null;
    const again = found.find((d) => iou(d.box, this.#pinned!) > PICK_IOU);
    if (again) {
      // Follow it. A picked jar that the user drifts across the frame is still
      // the picked jar, and re-associating by overlap is what keeps it that way
      // without the pick being an index that quietly comes to mean a neighbour.
      this.#pinned = again.box;
      this.#pinnedAt = Date.now();
      return this.#pinned;
    }
    if (Date.now() - this.#pinnedAt > PICK_GRACE_MS) {
      this.#pinned = null;
      return null;
    }
    return this.#pinned;
  }

  #emitCoach(key: CoachKey | null): void {
    if (key === this.#lastCoach) return;
    this.#lastCoach = key;
    this.#events.onCoach?.(key);
  }

  /** A box read off the downscaled scan frame, in source video pixels. */
  #toSource(box: VoteBox): VoteBox {
    const k = this.#scanScale;
    return { x: box.x * k, y: box.y * k, width: box.width * k, height: box.height * k };
  }

  /**
   * Tells the screen what the vote looks like now: every code in view (item 8)
   * and whether one of them has earned the button (item 7). Both are keyed on a
   * coarse fingerprint so the DOM is only touched on a change.
   *
   * The key rounds each box to whole percent of the frame: a mark that
   * repaints on sub-pixel drift jitters, and a jittering mark on a barcode
   * reads as a failing read rather than a working one.
   */
  #emitBarcodes(): void {
    const w = Math.max(this.#video.videoWidth, 1);
    const now = Date.now();
    const tracks = this.#decoding ? this.#vote.tracks(now) : [];
    const marks: BarcodeMark[] = [];
    for (const t of tracks) {
      if (!t.box) continue;
      marks.push({
        value: t.value,
        box: this.#toSource(t.box),
        frames: t.frames,
        total: t.total,
        focused: t.focused,
        confirmed: t.confirmed,
      });
    }
    const key = marks
      .map(
        (m) =>
          `${m.value}:${m.focused ? 'f' : 'o'}${m.confirmed ? 'c' : ''}:${Math.round((m.box.x / w) * 100)},${Math.round((m.box.y / w) * 100)},${Math.round((m.box.width / w) * 100)}`,
      )
      .join('|');
    if (key !== this.#lastCodeKey) {
      this.#lastCodeKey = key;
      this.#events.onBarcodes?.(marks, this.#video.videoWidth, this.#video.videoHeight);
    }

    const won = tracks.find((t) => t.confirmed) ?? null;
    const readyKey = won ? won.value : '';
    // A winner is reported on EVERY tick it holds, not only when it changes
    // (UX build 5, R-25): the screen fires a code that has been reported twice,
    // 150 ms apart, and cannot tell a steady code from a stale vote if it hears
    // about it once. A loss is still reported once, when it happens.
    if (readyKey !== this.#lastReady || won) {
      this.#lastReady = readyKey;
      this.#events.onBarcodeReady?.(
        won
          ? { value: won.value, format: won.format, box: won.box ? this.#toSource(won.box) : null, frames: won.frames }
          : null,
      );
    }
  }

  /**
   * The torch, and the case where the torch is the problem.
   *
   * A torch fired at a shrink wrapped package or a freezer door comes straight
   * back and takes the label with it, and the user reads that as the app having
   * broken the picture it just fixed. So a blown box while the torch is on puts
   * the torch back out, until the light around it is bright by itself (torch.ts,
   * `brightWithoutTorch`). The coach line for
   * glare still fires afterwards if the ambient light is doing it too, which is
   * the case the user can actually fix by moving.
   */
  #considerTorchGlare(glare: number): void {
    this.#torch.glare(glare);
  }

  #considerZoom(box: Box, sw: number, sh: number): void {
    if (!this.#autoZoom || !this.#zoomCaps || this.#busy) return;
    const now = Date.now();
    if (now - this.#zoomAt < ZOOM_COOLDOWN_MS) return;
    const next = zoomFor(this.#zoom, box, sw, sh, this.#zoomCaps);
    if (next === this.#zoom) {
      this.#smallSince = null;
      return;
    }
    // Zooming out to recover a box that has grown past the frame is immediate:
    // the user has walked in and the shot is being lost right now. Zooming in
    // waits, so a sweep along a shelf does not drag the lens with it.
    if (next > this.#zoom) {
      this.#smallSince ??= now;
      if (now - this.#smallSince < ZOOM_DWELL_MS) return;
    }
    this.#smallSince = null;
    void this.#applyZoom(next);
  }

  #checkLight(frame: ImageData): void {
    let sum = 0;
    const d = frame.data;
    // Every 64th pixel: mean luminance does not need all two million of them.
    for (let i = 0; i < d.length; i += 256) {
      sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    }
    const mean = sum / (d.length / 256);

    // The decision is torch.ts's, and it is the user's setting (2026-09-17):
    // auto lights the shelf below their threshold, off never touches the
    // hardware and instead sets the driver's `tooDark`, which the coach turns into a line.
    this.#torch.light(mean, Date.now());
  }

  async #doCapture(): Promise<void> {
    if (this.#busy) return;
    this.#busy = true;
    this.#gate.reset();
    this.#gateOpenedAt = null;
    this.#coach.silence();
    this.#emitCoach(null);
    /*
     * Held outside the try so the finally can free them on EVERY exit. The
     * closes below cover the two paths that were thought of (the crop
     * lands, the scene changed); a crop that throws went straight past them
     * to the catch with the burst still held, and an `ImageBitmap` is real
     * phone memory (`releaseAllBut`'s own comment). Closing twice is a
     * no-op, so the existing closes stay where they are.
     */
    let frames: ScoredFrame[] = [];
    try {
      const target = this.#boxes[0] ?? centreFallback(this.#video.videoWidth, this.#video.videoHeight);
      frames = await burst(this.#video);

      /*
       * ITEM 21. Signatures of the burst in the order it was actually taken
       * (`burst()` itself returns sharpest-first, so this re-sorts by `at`),
       * checked BEFORE the crop and BEFORE `onCapture` fires. Nothing has
       * gone out yet at this point, so declaring a scene change here is a
       * cancellation, never a discard of an answer already paid for -- the
       * ruling this item follows exactly. `onCapture`'s own contract (never
       * silent, decision 8) is unaffected: this either fires it with a real
       * crop or does not fire it at all, the same as any other failed burst.
       */
      const chronological = [...frames].sort((a, b) => a.at - b.at);
      if (sceneChanged(chronological.map((f) => this.#signatureOfBitmap(f.bitmap)))) {
        for (const f of frames) f.bitmap.close();
        this.#capturesCancelled += 1;
        // Silent about the CROP, never silent to the screen. The shutter
        // handler in `screens/camera.js` is written against "the eye always
        // yields a crop or reports trouble", and it paints the thinking dots
        // the moment it is pressed: a cancellation that fires neither event
        // leaves that press waiting for an answer that is never coming.
        // Nothing has been sent, so this costs no paid call and hides no
        // answer; it only ends the wait.
        this.#events.onTrouble?.('The view changed before that shot was finished. Try once more.');
        return;
      }

      const best = frames[0];
      releaseAllBut(frames, best);
      const crop = await cropTo(best, target.box);
      best.bitmap.close();
      this.#events.onCapture(crop, target);
    } catch (err) {
      this.#events.onTrouble?.('The camera did not manage that shot. Try once more.');
    } finally {
      for (const f of frames) f.bitmap.close();
      this.#busy = false;
    }
  }

  /** A coarse signature of one burst frame, for item 21's scene-change check. */
  #signatureOfBitmap(bitmap: ImageBitmap): number[] {
    const canvas = new OffscreenCanvas(64, 48);
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(bitmap, 0, 0, 64, 48);
    return signatureOf(ctx.getImageData(0, 0, 64, 48));
  }
}

/**
 * Puts the picked object first, everything else behind it in the order the
 * detectors ranked them.
 *
 * First is not a cosmetic position. It is the box the reticle draws, the box
 * the crop is taken from, and the box the stability gate watches, so a pick has
 * to move the object to the front of this array or it would be a highlight that
 * changes nothing about the photograph taken.
 */
function orderByPin(found: Detection[], pin: Box | null): Detection[] {
  if (!pin) return found;
  const i = found.findIndex((d) => iou(d.box, pin) > PICK_IOU);
  if (i <= 0) return found;
  const copy = found.slice();
  const [picked] = copy.splice(i, 1);
  return [picked, ...copy];
}

function iou(a: Box, b: Box): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.width, b.x + b.width);
  const y2 = Math.min(a.y + a.height, b.y + b.height);
  if (x2 <= x1 || y2 <= y1) return 0;
  const inter = (x2 - x1) * (y2 - y1);
  return inter / (a.width * a.height + b.width * b.height - inter);
}
