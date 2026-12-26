/**
 * Why a camera frame could not be read: too dark, or too blurry. Measured on the phone, from the picture on screen,
 * only after a press that found nothing; nothing is kept or sent.
 *
 * Set on 40 real package photos blurred by known amounts and read by a text reader (2026-12-26): `edge` under 0.5
 * catches about half of the frames too blurred to read, and calls about 6 in 100 readable ones blurry. A plain wall has
 * no edges either, so a frame with little light and shade in it is never called blurry.
 */
const EDGE_MIN = 0.5;
const CONTRAST_MIN = 30;
/** Below the eye's own 52, which puts the flash on: a black box in good light is not a dark aisle. */
const LIGHT_MIN = 40;
/** The long edge the middle half of the frame is drawn at: half the size the text reader sees it. */
const SIDE = 320;

const luma = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];

/** `light`: the average brightness, 0 to 255. */
export function lightOf({ data }) {
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) sum += luma(data, i);
  return data.length ? sum / (data.length / 4) : 0;
}

/** `contrast`: how much light and shade there is. `edge`: how sharp the sharpest one in a hundred edges is beside that. */
export function edgesOf({ data, width, height }) {
  const g = new Float32Array(width * height);
  let sum = 0;
  let sq = 0;
  for (let i = 0; i < g.length; i += 1) { g[i] = luma(data, i * 4); sum += g[i]; sq += g[i] * g[i]; }
  const contrast = Math.sqrt(Math.max(0, sq / g.length - (sum / g.length) ** 2));
  const laps = [];
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = y * width + x;
      laps.push(Math.abs(4 * g[i] - g[i - 1] - g[i + 1] - g[i - width] - g[i + width]));
    }
  }
  laps.sort((a, b) => a - b);
  return { contrast, edge: contrast > 0 ? (laps[Math.floor(laps.length * 0.99)] ?? 0) / contrast : 0 };
}

/** 'dark', 'blurry', or null when neither can be said for certain. */
export function judgeFrame({ light, contrast, edge }) {
  if (light < LIGHT_MIN) return 'dark';
  return contrast >= CONTRAST_MIN && edge < EDGE_MIN ? 'blurry' : null;
}

/** The same for what the camera shows now. Null with no picture, or one that cannot be read back. Never throws. */
export function frameFault(video, doc = globalThis.document) {
  try {
    const w = video?.videoWidth;
    const h = video?.videoHeight;
    if (!w || !h) return null;
    const draw = (sx, sy, sw, sh, long) => {
      const c = doc.createElement('canvas');
      const s = long / Math.max(sw, sh);
      c.width = Math.max(3, Math.round(sw * s));
      c.height = Math.max(3, Math.round(sh * s));
      const cx = c.getContext('2d', { willReadFrequently: true });
      cx.imageSmoothingQuality = 'high';
      cx.drawImage(video, sx, sy, sw, sh, 0, 0, c.width, c.height);
      return cx.getImageData(0, 0, c.width, c.height);
    };
    return judgeFrame({ light: lightOf(draw(0, 0, w, h, 64)), ...edgesOf(draw(w / 4, h / 4, w / 2, h / 2, SIDE)) });
  } catch {
    return null;
  }
}

/** Letters the text reader itself needs to be about this tall, in the frame it is given (native-text-reader.js MAX_EDGE). */
const SMALL_PX = 16;
/** Whether what was read is so small in the picture that moving closer is the fix. */
export function wordsTooSmall(result) {
  const tall = (result?.blocks ?? []).flatMap((b) => b?.lines ?? []).map((l) => l?.boundingBox).filter((b) => Number.isFinite(b?.bottom - b?.top)).map((b) => b.bottom - b.top).sort((a, b) => a - b);
  return tall.length > 0 && tall[Math.floor(tall.length / 2)] < SMALL_PX;
}
