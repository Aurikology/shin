/**
 * The only place the client talks to the server.
 *
 * A refusal comes back as a normal 200 with `kind: "refusal"`, because it is a
 * correct answer. Nothing here may turn one into a thrown error: the moment a
 * refusal looks like a failure, every caller starts retrying around the one
 * safety mechanism in the product.
 */

import { getDeviceId, getDeviceSecret } from './device.js';
import { APP_VERSION } from './version.js';
import { currentCell } from './geocell.js';
import { consent, get as storeState, market as storeMarket } from './store.js';
import { plusActive } from './purchases.js';
import { locale, localeTag } from './lib/locale.js';
import { thresholdsFrom, shelfPriceOf, scanContextFrom } from './lib/scan-body.js';
import { createOutbox } from './lib/outbox.js';

/**
 * The shop the user has picked, held by shops.js. It registers a getter here at
 * load (shops.js already imports this file, so this direction adds no import
 * cycle). Absent, no shop rides on the scan and the server reads the store type
 * as unknown.
 */
let shopProvider = null;
export function setScanShopProvider(fn) {
  shopProvider = typeof fn === 'function' ? fn : null;
}

/**
 * What THIS scan is for, set by the camera when a scan goes out and cleared when
 * it ends: the user's validation or switching choice and, in Price Tag mode, the
 * hint that the picture is a shelf tag. Rides in `scanContext()` below, so the
 * identify, photo and price calls all carry it. See lib/scan-body.js.
 */
let scanIntent = {};
export function setScanIntent(intent) {
  scanIntent = intent && typeof intent === 'object' ? { ...intent } : {};
}

/** Where and how the user shops, for the one Gemini call: see lib/scan-body.js. */
function scanContext() {
  let shop = null;
  try {
    shop = shopProvider ? shopProvider() : null;
  } catch {
    shop = null;
  }
  // `storeMarket()`, not the raw stored field: with FLAGS.market off it is
  // Canada, and the request has to say what the screen says.
  // `knows`: answer sources this build can word beyond the ones every build knows (server.ts). With
  // `national_average` the server may price a staple from Statistics Canada's average before asking Claude.
  return { ...scanContextFrom({ market: storeMarket(), language: localeTag(), shop, intent: scanIntent }), knows: 'national_average' };
}

/**
 * The server puts `nationalAverage` beside the verdict, not inside it. It is copied onto the verdict
 * (and onto the range) so every screen that draws one (and the Saved list) can word its Statistics Canada source line.
 */
export function liftNationalAverage(answer) {
  if (answer && typeof answer === 'object' && answer.nationalAverage && answer.verdict && typeof answer.verdict === 'object') {
    answer.verdict.nationalAverage = answer.nationalAverage;
  }
  if (answer && typeof answer === 'object' && answer.nationalAverage && answer.range && typeof answer.range === 'object') {
    answer.range.nationalAverage = answer.nationalAverage;
  }
  return answer;
}

/**
 * The three facts every identify body carries, per the fixed contract: an
 * app version and platform always, and a coarse cell only when location
 * consent is actually on right now. Read at call time, not at module load,
 * because consent can flip mid-session on the You screen and the very next
 * scan has to reflect it -- sending last session's cell after consent was
 * withdrawn would be exactly the leak withdrawal exists to stop.
 *
 * `platform` reads a wrapper-set global with the same naming convention as
 * `SHIN_API_BASE` and `SHIN_INVITE_CODE`; nothing here has been told what the
 * wrapper actually calls it, so this is this file's own assumption, named as
 * one. Absent, it is `'web'`, which is true for every build that exists today.
 *
 * The exact reading never leaves the phone. For one push on 2026-09-14 the
 * `lat`/`lon`/`accuracy`/`locatedAt` behind the cell rode along with it; Aurik
 * ruled the same day for the design he approved on 2026-09-13, the coarse
 * cell only, so `geocell.js` keeps the exact point for snapping and nothing
 * here reads it. `server.ts`'s `locationFor` writes null into the exact
 * columns whatever arrives, so the two halves agree even against an old
 * client.
 */
function identifyExtras() {
  const extras = {
    appVersion: APP_VERSION,
    platform: globalThis.window?.SHIN_PLATFORM ?? 'web',
    /* On the body and the query string as well as in the header, alongside
       appVersion and platform, which are the same kind of fact: a condition
       the answer was produced under. The server drops an unknown parameter
       today, so this costs nothing and is there the day a scan row wants a
       column for it. A header is not written to a scan row; this can be. */
    locale: locale(),
  };
  if (consent().location) {
    const cell = currentCell();
    if (cell) extras.cell = cell;
  }
  return extras;
}

/**
 * Item 2a. Read once, at module load, never again: `window.SHIN_API_BASE` is
 * set by the wrapper lane before this module is first imported (its own
 * contract, not this file's), so a value that changed after this line ran
 * would mean two different callers on the same page talking to two different
 * hosts, which is worse than the wrapper forgetting to set it at all. In the
 * browser the global is absent, `??` falls through to `''`, and every path
 * below is unchanged from before this item existed: a relative fetch against
 * whatever origin served the page.
 */
const BASE = globalThis.window?.SHIN_API_BASE ?? '';

/**
 * The beta invite code (plan item 1j), a header rather than a query param or
 * body field so it rides on every request from one place instead of being
 * added to every function below by hand and forgotten on the next one. Read
 * once for the same reason `BASE` is: the wrapper sets it before this module
 * loads and it does not change under a running page.
 *
 * The browser beta has no wrapper, so the family link carries the code
 * instead: https://<host>/#invite=<code>. The first visit stores it on the
 * phone and wipes it from the address bar; later visits read it back.
 * Added 2026-09-13 for the family beta on the Mac.
 */
const INVITE_CODE = globalThis.window?.SHIN_INVITE_CODE ?? inviteFromLink();

function inviteFromLink() {
  const w = globalThis.window;
  if (!w?.location) return null;
  const KEY = 'shin-invite';
  const match = /(?:^#|&)invite=([^&]+)/.exec(w.location.hash ?? '');
  try {
    if (match) {
      const code = decodeURIComponent(match[1]);
      w.localStorage?.setItem(KEY, code);
      w.history?.replaceState?.(null, '', w.location.pathname + w.location.search);
      return code;
    }
    return w.localStorage?.getItem(KEY) ?? null;
  } catch {
    return match ? decodeURIComponent(match[1]) : null;
  }
}

/**
 * What language the person on the other end of this request is reading.
 *
 * A HEADER, on every request, rather than a field added to each body: it is
 * true of the whole client and not of any one call, which is the same argument
 * `x-shin-invite` above is here on. Read at call time, never cached, because
 * the You screen's language row can flip it under a running page and the very
 * next request has to carry the new one.
 *
 * THE SERVER DOES NOT READ THIS YET AND THAT IS THE POINT. Every sentence a
 * verdict carries today (`lines`, `because`, `detail`) is written in English
 * by the engine, and the client cannot translate them: they are assembled from
 * facts the client does not have. The fix is line codes plus facts, which the
 * spine lane is adding, and the server will need to know which language to
 * resolve them in. Sending it now costs one header and means the day the
 * server can answer in French, no client has to ship first.
 *
 * `x-shin-locale` carries the BCP 47 tag (fr-CA), which is what an
 * Accept-Language-shaped consumer expects; `x-shin-lang` carries the bare id
 * (fr), which is what a table lookup wants. Two headers rather than making the
 * server parse one, because a parse is a place to be wrong.
 */
/**
 * The shutter log. Each shutter press gets an id; the whole camera frame is
 * sent to the server at the press, and every request after it carries the id
 * until the next press, so the server keeps what the camera saw next to
 * exactly what it answered (app/src/shutter-log.ts). Added 2026-09-13.
 */
let shutterId = null;

function newShutterId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const hex = [...Array(32)].map(() => Math.floor(Math.random() * 16).toString(16)).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20)}`;
}

let shutterFramesOff = false;

/** Call at the shutter press with the live video element. Never throws. */
export function beginShutter(video) {
  shutterId = newShutterId();
  const id = shutterId;
  const takenAt = new Date().toISOString();
  if (shutterFramesOff) return id;
  try {
    const width = video?.videoWidth ?? 0;
    const height = video?.videoHeight ?? 0;
    if (!width || !height || !globalThis.document) return id;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d').drawImage(video, 0, 0, width, height);
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      try {
        const frame = await blobToBase64(blob);
        const res = await edgeFetch(`${BASE}/api/shutter/frame`, {
          method: 'POST',
          headers: headers({ 'content-type': 'application/json' }),
          body: JSON.stringify({ id, frame, width, height, takenAt }),
        });
        // 404 is the server saying the shutter log is off: stop paying to upload frames.
        if (res?.status === 404) shutterFramesOff = true;
      } catch (err) {
        console.error('shutter frame not sent:', err);
      }
    }, 'image/jpeg', 0.92);
  } catch (err) {
    console.error('shutter frame not captured:', err);
  }
  return id;
}

/**
 * R17. Every call to Pexi's own server goes through this instead of a bare `fetch`.
 *
 * Something in front of the server (Cloudflare's bot protection, a "site is down" page, a hotel
 * login page) can answer an API call with a web page. The app cannot solve a challenge, and before
 * this the page was read as a status number ("Pexi hit a problem on its side"), failed to parse as
 * JSON, or, worst, a 200 page counted as a write that had been sent. It is now one named error,
 * `PexiBusy`, with `busy: true`: the camera shows "Pexi is busy, try again" and tries once more by
 * itself, and the outbox keeps whatever was being sent, exactly as it does for no signal.
 *
 * What is NOT busy and passes through untouched: a normal JSON answer of any status, a 429, and a
 * dead network (fetch's own TypeError, which means "no connection").
 */
export class PexiBusyError extends Error {
  constructor(url, status) {
    super(`${String(url).split('?')[0]} was answered by a web page, not by Pexi (status ${status})`);
    this.name = 'PexiBusy';
    this.busy = true;
    this.status = status;
  }
}

function isEdgePage(res) {
  const get = (h) => res?.headers?.get?.(h) ?? null;
  // Cloudflare marks a challenge it served with this header.
  if (get('cf-mitigated')) return true;
  return /text\/html/i.test(get('content-type') ?? '');
}

/*
 * A DEADLINE ON EVERY CALL (2026-11-21 review, ops 12). A server that took the call and never answered
 * left a spinner until the phone's own network limit (about a minute, never measured). Now the call
 * ends, after the deadline below, in the same error a dead network gives (fetch's own TypeError), which
 * every screen already treats as "no connection" and which the outbox treats as "keep it and try again".
 *
 * WHY THESE NUMBERS. They are set against what the server itself is allowed to take, so a slow but
 * working answer is never cut off: a typed search answers in about 2 s (p95, measured 2026-11-21) but may
 * wait on the one Claude price-range call, which the server gives up on at 30 s (identify/src/range-ask.ts);
 * a scan or a typed price can add the catalogue and the 20 s price scan (app/src/own-prices.ts) before
 * that. 45 s covers the longest single wait the server permits plus the ordinary steps around it, and is
 * still shorter than the wait a shopper gets today. A picture upload adds the upload itself on a weak
 * cell connection and the pack read (20 s), so it gets 75 s. The small background calls (the quota
 * check, event batches, the crash report, the shop lists) are answered from memory or a table in
 * milliseconds, so 15 s is already generous and keeps them from piling up behind a stuck server.
 * The clock stops when the answer's head arrives; reading its body is not on it.
 */
const DEADLINE_QUICK_MS = 15_000;
const DEADLINE_DEFAULT_MS = 45_000;
const DEADLINE_UPLOAD_MS = 75_000;
/* 2026-12-03 (Aurik, "If i search up water, it just loads forever"): /api/search is quick too. The server gives the
   catalogue 5 s and then answers `error`, so a search still unanswered at 15 s is not coming. */
const QUICK_PATHS = new Set(['/api/search', '/api/quota', '/api/events/batch', '/api/event', '/api/client-error', '/api/stores', '/api/store-chains', '/api/attribution', '/api/app-status', '/api/consent', '/api/scan-rating']);
const UPLOAD_PATHS = new Set(['/api/identify/photo', '/api/identify/pack', '/api/shutter/frame', '/api/shelf/frame']);

function deadlineFor(url) {
  const path = String(url).replace(/^[a-z]+:\/\/[^/]+/i, '').split('?')[0];
  if (UPLOAD_PATHS.has(path)) return DEADLINE_UPLOAD_MS;
  if (QUICK_PATHS.has(path)) return DEADLINE_QUICK_MS;
  return DEADLINE_DEFAULT_MS;
}

async function edgeFetch(url, init = {}) {
  const ms = deadlineFor(url);
  const controller = new AbortController();
  const outer = init.signal;
  const forward = () => controller.abort(outer.reason);
  if (outer) {
    if (outer.aborted) controller.abort(outer.reason);
    else outer.addEventListener('abort', forward, { once: true });
  }
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, ms);
  let res;
  try {
    res = await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    // The deadline passing is "no connection", the error the screens already handle. Anything else is passed on as it was.
    if (timedOut) throw new TypeError(`Pexi did not answer within ${ms / 1000} s`);
    throw err;
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener?.('abort', forward);
  }
  if (isEdgePage(res)) throw new PexiBusyError(url, res.status);
  return res;
}

function headers(extra = {}) {
  const h = { ...extra };
  if (INVITE_CODE) h['x-shin-invite'] = INVITE_CODE;
  if (shutterId) h['x-shin-shutter'] = shutterId;
  h['x-shin-locale'] = localeTag();
  h['x-shin-lang'] = locale();
  /* The device on every request, as a header too (2026-09-21, the scan limit).
     `deviceId` still rides in the query or body where it always has; the
     server counts the weekly limit per device and accepts either. It is the
     same id RevenueCat is configured with (purchases.js), so the server can
     check a subscription against the device that asked. */
  const device = getDeviceId()?.id;
  if (device) h['x-shin-device'] = device;
  /* The secret beside it (device.js): the server answers about this device
     only to requests that carry it, so knowing the id is not enough. */
  if (device) h['x-shin-device-key'] = getDeviceSecret();
  /* The shopper's yes to product names going to Claude (screens/agree.js). No
     header, no call: the server answers with a broad-guess range instead. */
  if (storeState()?.agreement?.claude === true) h['x-shin-claude'] = '1';
  /* Beta seam: a device whose store entitlement is active says so, and the
     server skips the weekly limit for it. The server is meant to verify this
     with RevenueCat by the device id above; until it does, this is trust. */
  if (plusActive()) h['x-shin-plus'] = '1';
  return h;
}

async function post(path, body, { refusalIsAnswer = false } = {}) {
  const res = await edgeFetch(`${BASE}${path}`, {
    method: 'POST',
    headers: headers({ 'content-type': 'application/json' }),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    /* A 4xx from a caller that can act on one is an answer, not a failure. The
       server read this and declined it; retrying an unchanged body against an
       unchanged rule cannot ever succeed. Only sendCorrection asks for this,
       and its own header says why. A 5xx still throws for everybody: a server
       that fell over has not looked at anything, so the request is still live. */
    if (refusalIsAnswer && res.status >= 400 && res.status < 500) {
      const why = await res.json().then((b) => b?.error).catch(() => null);
      /* 408 and 429 are "not now", not "no" (2026-12-27): a typed price refused for the crowd was thrown away for good. */
      if (res.status === 408 || res.status === 429) throw Object.assign(new Error(`${path} returned ${res.status}`), { why });
      return { stored: false, why: why ?? `the server declined it (${res.status})` };
    }
    throw new Error(`${path} returned ${res.status}`);
  }
  return res.json();
}

async function get(path) {
  const res = await edgeFetch(`${BASE}${path}`, { headers: headers() });
  if (!res.ok) throw new Error(`${path} returned ${res.status}`);
  return res.json();
}

/**
 * Best-effort variants for the routes in the "API CONTRACTS" list that a scan
 * must never depend on to still work: consent, rating, events, the store
 * picker. All four "may not exist yet" while the server lane builds them, and
 * a 404 (or any other failure) from one of these must degrade quietly rather
 * than throwing into a screen that has nothing to do with it -- the exact
 * rule sendCorrection's own comment states for a 4xx, widened here to cover a
 * route that is not there at all yet, not just one that looked at a body and
 * said no.
 */
async function postSoft(path, body, fallback) {
  try {
    const res = await edgeFetch(`${BASE}${path}`, {
      method: 'POST',
      headers: headers({ 'content-type': 'application/json' }),
      body: JSON.stringify(body),
    });
    if (!res.ok) return fallback;
    return await res.json();
  } catch {
    return fallback; // Offline, or the route is not there yet. Same outcome either way.
  }
}

/*
 * D-268 A3 (Jamin, 2026-11-12): ratings, their undo and single events go through the outbox
 * (lib/outbox.js), so a post made while the server restarts on a deploy, or with no signal in an
 * aisle, is kept and retried instead of dropped. Drained on a timer, when the network comes back and
 * when the app is shown again.
 */
const outbox = createOutbox({
  post: async (path, body) => {
    const res = await edgeFetch(`${BASE}${path}`, {
      method: 'POST',
      headers: headers({ 'content-type': 'application/json' }),
      body: JSON.stringify(body),
    });
    const ra = Number(res.headers?.get?.('retry-after'));
    return { ok: res.ok, status: res.status, retryAfter: Number.isFinite(ra) ? ra : undefined, json: () => res.json() };
  },
  storage: globalThis.localStorage,
});
setInterval(() => { void outbox.drain(); }, 5_000)?.unref?.();
globalThis.window?.addEventListener?.('online', () => { void outbox.drain(); });
globalThis.document?.addEventListener?.('visibilitychange', () => {
  if (globalThis.document.visibilityState === 'visible') void outbox.drain();
});

/** The outbox's answer in the shape the old soft posts gave: `{ ...json }` when sent, `{ [flag]: false, queued: true }` when kept. */
async function postKept(path, body, flag) {
  const r = await outbox.send(path, body);
  if (r.sent) return r.json ?? { [flag]: true };
  return r.queued ? { [flag]: false, queued: true } : { [flag]: false };
}

async function getSoft(path, fallback) {
  try {
    const res = await edgeFetch(`${BASE}${path}`, { headers: headers() });
    if (!res.ok) return fallback;
    return await res.json();
  } catch {
    return fallback;
  }
}

/**
 * Returns a Verdict or a Refusal. Both are success.
 *
 * THE DEVICE ID IS ATTACHED HERE, NOT BY THE CALLER, 2026-09-15.
 *
 * `identify`, `identifyPhoto`, `scans` and `search` all send it and this one
 * did not, which read as a privacy nicety and was a bug: `/api/identify` and
 * `/api/identify/photo` start the price search in the background filed under
 * the device that asked, and `/api/price` picks that search up by the same
 * key. A price body with no device is a different owner every time, so the
 * started search was never the one collected -- every scan paid for two
 * searches instead of one, and the second one made the shopper wait.
 *
 * In here rather than in each screen for the reason `identify` gives: a screen
 * that forgets is a screen that silently doubles the bill, and there is no
 * outward sign of it on any glass.
 *
 * The caller still wins. A body that names its own `deviceId` (the catalogue
 * screen pricing something nobody scanned) keeps it.
 */
export function price(query) {
  const device = getDeviceId()?.id;
  // The user's own lines ride on every scan request (2026-09-17), the price
  // call included. Nothing is sent when they have none set; the caller wins.
  const thresholds = thresholdsFrom(storeState());
  const withLines = { ...scanContext(), ...(thresholds ? { thresholds } : {}), ...query };
  return post('/api/price', device ? { deviceId: device, ...withLines } : withLines);
}

/**
 * What is this thing, asked of the real catalogue: 5,182,591 products, 618,364
 * of them sold in Canada.
 *
 * A barcode answers in about 2 ms and never counts against anything, which is
 * why the scan loop fires this the instant a code is read rather than waiting
 * for a shutter press. Text answers in tens of milliseconds.
 *
 * Three outcomes, and the screen has to tell them apart:
 *   product set                 we know what it is
 *   product null, catalogueUp   read fine, we have never seen it
 *   catalogueUp false           the catalogue is not attached, we did not look
 *
 * `category` null is a fourth state and not a failure: we know the product and
 * have no fair way to price that kind of thing. `categoryWhy` is the sentence
 * for it, already written in words a person can read.
 *
 * Item 9: a fourth outcome, `failure: 'rate_limited'` (with `retryAfterSeconds`
 * when the server sent one), for the server's own throttle. Before this, any
 * non-2xx here threw through `get()`'s generic handling and was caught by
 * `catalogueLookup`'s own bare `catch` in camera.js, which cannot tell a real
 * throttle from a dead connection -- a barcode-route rate limit was shown as
 * "no connection" (failure.md D9.1/D9.5). No 413 branch: this is a GET with no
 * body, so the server has nothing to reject as too large.
 */
export async function identify({ gtin, text, brand, sizeValue, sizeUnit, shelfPriceCents, preview, canSendFrame } = {}) {
  const params = new URLSearchParams();
  if (gtin) params.set('gtin', gtin);
  /* RULINGS.md "A scan never ends with no result": the camera holds the frame of
     this scan, so when nothing names the barcode the server answers
     `frame_wanted` and the frame goes to `identifyPack`. The frame itself never
     rides here: digits only, unless the catalogue and Open Food Facts both miss. */
  if (canSendFrame) params.set('canSendFrame', '1');
  /* UX build 5, R-36: `preview` asks for the item's NAME alone, at capture, before
     any price is typed. The server writes no scan row for it, counts no free scan
     and asks the model for no range; the priced request that follows is the scan. */
  if (preview) params.set('preview', '1');
  /* The shelf price, asked at scan time so it rides in the one call
     (2026-09-17). Absent when the shopper skipped it: skipping still gets an
     answer. `thresholds` is the user's own lines, exactly as the store holds
     them; this is a GET, so the object travels as JSON in one parameter. */
  const shelf = shelfPriceOf(shelfPriceCents);
  if (shelf !== undefined) params.set('shelfPriceCents', String(shelf));
  const thresholds = thresholdsFrom(storeState());
  if (thresholds) params.set('thresholds', JSON.stringify(thresholds));
  for (const [k, v] of Object.entries(scanContext())) params.set(k, String(v));
  if (text) params.set('text', text);
  if (brand) params.set('brand', brand);
  if (sizeValue) params.set('sizeValue', String(sizeValue));
  if (sizeUnit) params.set('sizeUnit', sizeUnit);
  // The device's own random id rides along so the scan can be written down
  // against somebody rather than against nobody. It is the same coin-flip id
  // corrections already send: no name, no email, no account, and nothing
  // derived from the phone. A scan that arrives without it is still recorded,
  // filed under "unattributed", which counts in the answer rate and in nothing
  // about people.
  const device = getDeviceId();
  if (device?.id) params.set('deviceId', device.id);
  for (const [k, v] of Object.entries(identifyExtras())) params.set(k, String(v));

  // A network failure still throws unhandled here, exactly as `get()` leaves
  // it: `catalogueLookup`'s own `catch` in camera.js is what turns that into
  // "no connection", and that path is unchanged by this function's own 429
  // branch below.
  const res = await edgeFetch(`${BASE}/api/identify?${params.toString()}`, { headers: headers() });
  if (res.status === 429) {
    const respBody = await res.json().catch(() => null);
    const out = {
      product: null,
      failure: 'rate_limited',
      says: respBody?.error ?? respBody?.says ?? null,
    };
    if (typeof respBody?.retryAfterSeconds === 'number') out.retryAfterSeconds = respBody.retryAfterSeconds;
    return out;
  }
  if (res.status === 402) return scanLimitFrom(await res.json().catch(() => null));
  if (!res.ok) throw new Error(`/api/identify returned ${res.status}`);
  const answer = liftNationalAverage(await res.json());
  if (gtin && !preview) announceCountedScan();
  return answer;
}

/**
 * A priced barcode scan was answered: the kind the weekly free limit counts (a preview and a typed name are
 * not). `scans-left.js` listens and asks `/api/quota` how many are left (2026-11-21, business rank 7).
 * Nothing listens outside a browser, so this is a no-op in Node.
 */
function announceCountedScan() {
  try { globalThis.dispatchEvent?.(new CustomEvent('pexi:scan-counted')); } catch { /* no window, nobody listening */ }
}

/**
 * The camera frame of a barcode nothing named (RULINGS.md "A scan never ends
 * with no result"): `POST /api/identify/pack`, where Claude reads the name,
 * brand and size off the pack and the server prices that name. Sent only after
 * `identify` answered `frame_wanted`, or for a reading whose check digit kept
 * failing (`gtin` is then the misread digits). `frame` is bare base64 JPEG.
 * Answers the same `kind: 'catalogue'` shape `identify` does; a throttle and
 * the weekly limit are shapes, as there; anything else non-2xx throws.
 */
export async function identifyPack({ gtin, frame, shelfPriceCents } = {}) {
  if (typeof frame !== 'string' || frame === '') throw new Error('identifyPack needs a frame (bare base64); none was given');
  const shelf = shelfPriceOf(shelfPriceCents);
  const thresholds = thresholdsFrom(storeState());
  const device = getDeviceId();
  const body = {
    ...scanContext(),
    ...identifyExtras(),
    ...(gtin ? { gtin } : {}),
    frame,
    ...(shelf !== undefined ? { shelfPriceCents: shelf } : {}),
    ...(thresholds ? { thresholds } : {}),
    ...(device?.id ? { deviceId: device.id } : {}),
  };
  const res = await edgeFetch(`${BASE}/api/identify/pack`, {
    method: 'POST',
    headers: headers({ 'content-type': 'application/json' }),
    body: JSON.stringify(body),
  });
  if (res.status === 429) {
    const respBody = await res.json().catch(() => null);
    return { product: null, failure: 'rate_limited', ...(typeof respBody?.retryAfterSeconds === 'number' ? { retryAfterSeconds: respBody.retryAfterSeconds } : {}) };
  }
  if (res.status === 402) return scanLimitFrom(await res.json().catch(() => null));
  /* The pack read is developer-only (2026-10-10) and the server decides who a developer is: a refusal
     is a shape the camera turns into typing the name, never a thrown "no connection". */
  if (res.status === 403) {
    const respBody = await res.json().catch(() => null);
    return { product: null, failure: respBody?.failure ?? 'pack_read_developer_only' };
  }
  if (!res.ok) throw new Error(`/api/identify/pack returned ${res.status}`);
  return liftNationalAverage(await res.json());
}

/**
 * Lines of text read off a pack or a shelf tag, matched against Pexi's own
 * catalogue: `POST /api/match-text` (app/src/catalogue-first.ts, `matchText`).
 * Answers `{ kind: 'text_match', candidates (0 to 3), shelfPrice }`.
 *
 * Three shapes a caller has to tell apart, none of them a throw:
 *   `{ disabled: true }`     404: the route is off (SHIN_CATALOGUE_FIRST unset),
 *                            so the caller stops asking for the session.
 *   `{ rateLimited: true }`  429: the server's own throttle; try later.
 *   the answer               200.
 * Anything else (a 5xx, no connection) throws, as `post()` does.
 */
export async function matchText(lines) {
  const device = getDeviceId()?.id;
  const body = { ...scanContext(), lines, ...(device ? { deviceId: device } : {}) };
  const res = await edgeFetch(`${BASE}/api/match-text`, {
    method: 'POST',
    headers: headers({ 'content-type': 'application/json' }),
    body: JSON.stringify(body),
  });
  if (res.status === 404) return { disabled: true };
  if (res.status === 429) return { rateLimited: true };
  if (!res.ok) throw new Error(`/api/match-text returned ${res.status}`);
  return liftNationalAverage(await res.json());
}

/**
 * The words the phone read off whatever the camera sees, or a name the shopper typed, for a price: `POST /api/words`.
 * `requestId` makes a repeat of the same press the same scan. A shape for every no: `{ outcome: 'not_asked', reason }`
 * when it was not asked (the caller goes to the name field), the scan limit as in `identify`. Anything else throws.
 */
export async function words(lines, { requestId = newRequestId(), shelfPriceCents, fixScanId, typed = false } = {}) {
  const device = getDeviceId()?.id;
  const shelf = shelfPriceOf(shelfPriceCents);
  const thresholds = thresholdsFrom(storeState());
  const res = await edgeFetch(`${BASE}/api/words`, {
    method: 'POST',
    headers: headers({ 'content-type': 'application/json' }),
    body: JSON.stringify({
      ...scanContext(),
      ...identifyExtras(),
      // The server takes at most 60 lines of 200 characters; a page of print is more, and the first lines name the thing.
      lines: lines.slice(0, 60).map((l) => String(l).slice(0, 200)),
      requestId,
      ...(shelf !== undefined ? { shelfPriceCents: shelf } : {}),
      ...(thresholds ? { thresholds } : {}),
      ...(Number.isInteger(fixScanId) ? { fixScanId } : {}),
      ...(typed ? { typed: true } : {}),
      ...(device ? { deviceId: device } : {}),
    }),
  });
  if (res.status === 402) return scanLimitFrom(await res.json().catch(() => null));
  if (res.status === 404) return { outcome: 'not_asked', reason: 'off' };
  if (res.status === 429) return { outcome: 'not_asked', reason: 'rate_limited' };
  if (!res.ok) throw new Error(`/api/words returned ${res.status}`);
  const answer = await res.json();
  if (answer?.outcome === 'answered' && !typed && fixScanId === undefined) announceCountedScan();
  return answer;
}

/** One press, one id. */
export function newRequestId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/**
 * The weekly free scans are used up (2026-09-21, docs/mvp-plan.md
 * "Subscription"). The server answers `/api/identify` with 402
 * `{ error: "scan_limit", limit, used, resetsAt }`, and the camera opens the
 * subscription screen on it. For a Plus subscriber at the Plus cap (100 a
 * week) the body also says `plus: true` and the camera opens the used-this-week
 * screen, which has no plans on it. A shape, not a throw: this is the server saying
 * no on purpose, and a throw here would be read as "no connection".
 */
export function scanLimitFrom(body) {
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  return {
    product: null,
    failure: 'scan_limit',
    limit: num(body?.limit),
    used: num(body?.used),
    resetsAt: typeof body?.resetsAt === 'string' ? body.resetsAt : null,
    // A Plus subscriber at the Plus cap: the used-this-week screen, never the subscribe paywall.
    ...(body?.plus === true ? { plus: true } : {}),
  };
}

/**
 * This device's weekly scans: `{ limit, used, remaining, resetsAt, plus }`,
 * or null when the route cannot be reached. `limit` and `remaining` are null
 * when the server sets no limit, and a screen then shows nothing about it.
 */
export function quota() {
  return getSoft('/api/quota', null);
}

/**
 * Gap 104, referrals (2026-12-04): this phone's invite code, free scans left from invites, and how
 * many phones used the code (server.ts /api/referral). Null when offline.
 */
export function referral() {
  return getSoft('/api/referral', null);
}

/**
 * Uses a friend's code. Resolves `{ ok: true, credits, reward, state }`, or `{ ok: false, reason }`
 * with the server's reason (bad_code, unknown_code, own_code, already_used, mutual) or `offline`.
 */
export async function redeemReferral(code) {
  try {
    const res = await edgeFetch(`${BASE}/api/referral/redeem`, {
      method: 'POST',
      headers: headers({ 'content-type': 'application/json' }),
      body: JSON.stringify({ code, deviceId: getDeviceId()?.id }),
    });
    const body = await res.json().catch(() => null);
    if (res.ok && body?.ok) return body;
    return { ok: false, reason: typeof body?.reason === 'string' ? body.reason : 'offline' };
  } catch {
    return { ok: false, reason: 'offline' };
  }
}

/**
 * The one-tap "What did you do?" after an answer that found it cheaper
 * elsewhere (docs/mvp-plan.md, "Acts on it"). Quiet on failure for the reason
 * the rating is: it is feedback about an answer already on screen.
 */
export const OUTCOMES = Object.freeze(['bought_elsewhere', 'price_matched', 'bought_here', 'not_bought']);

export function postScanOutcome({ scanId, outcome }) {
  if (!Number.isInteger(scanId) || !OUTCOMES.includes(outcome)) return Promise.resolve({ stored: false });
  const deviceId = getDeviceId()?.id;
  return postSoft(`/api/scan/${scanId}/outcome`, { outcome, deviceId }, { stored: false });
}

/**
 * What the scan log says, for the profile screen.
 *
 * Every rate in the reply is either a number or null, and null means the
 * denominator was empty. A screen must print those differently: a week with no
 * scans in it is unknown, not zero percent, and this product's first priority
 * is that the difference survives all the way to the glass.
 */
export function scans() {
  const device = getDeviceId();
  const params = new URLSearchParams();
  if (device?.id) params.set('deviceId', device.id);
  return get(`/api/scans?${params.toString()}`);
}

/**
 * The ranked list behind identify's single pick, for "not this?".
 *
 * `identify` answers with the one product it will price; this is the rest of
 * what the same search found. A screen asks for it only when identify came back
 * `ambiguous`, because that is the band that means there was genuinely more
 * than one plausible row. Asking after a `confident` answer would be offering a
 * choice that does not exist, which reads as Pexi hedging rather than as Pexi
 * being careful.
 *
 * Text only, and that is the endpoint's shape rather than an omission here: a
 * barcode either resolves to one row or to none, so there is no second
 * candidate for a code to offer.
 */
export function search({ text, limit = 5 }) {
  const params = new URLSearchParams({ q: text, limit: String(limit) });
  /*
   * The same device id identify sends, for the same reason it sends one: the
   * server routes both by this device's own scan history, and a list fetched
   * without it would be narrowed differently from the pick it is offering
   * alternatives to.
   */
  const device = getDeviceId();
  if (device?.id) params.set('deviceId', device.id);
  return get(`/api/search?${params.toString()}`);
}

export function catalogue() {
  return get('/api/catalogue');
}

export function categories() {
  return get('/api/categories');
}

/**
 * What Pexi can plausibly be pointed at, with the asking price the hand pilot
 * actually recorded. `observed` false means the asking price is a stated
 * stand-in and the screen must label it as one.
 */
export function scenarios() {
  return get('/api/scenarios');
}

/**
 * The open datasets this app is built on, with each one's licence.
 *
 * Fetched rather than written into the client, because the list is a legal
 * statement and a second copy of one drifts. The server holds the single fixed
 * list; this is the only way the screen gets it, so an empty result means the
 * fetch failed rather than that there is nothing to credit.
 */
export function attribution() {
  return get('/api/attribution');
}

/**
 * Sends one correction: a price a person read off a tag, with the shop it was
 * read in.
 *
 * Three outcomes and the caller has to tell them apart, because the right
 * response to each is different and two of them are not failures:
 *
 *   { stored: true }             kept. Drop it from the queue.
 *   { stored: false, why }       the server looked at it and will never take it
 *                                (no shop, price not a number). Drop it too, and
 *                                a queue that keeps retrying this is a queue
 *                                that never empties.
 *   { stored: false, why }       ALSO how a 4xx comes back, as of 2026-09-07.
 *                                See below: a server that has looked at this and
 *                                refused it is the same outcome whether it says
 *                                so in a 200 body or in a status code.
 *   throws                       the network did not reach the server. KEEP it.
 *                                This is the aisle-with-no-signal case and it is
 *                                the normal one, not the exception.
 *
 * This is the only function here that is allowed to fail into a retry, which is
 * why it is the only one that says so out loud.
 *
 * WHY A 4xx IS NOT A THROW HERE. `post` throws on any non-2xx, and a throw means
 * KEEP by the contract above, so any status the server uses to say no would make
 * this queue retry that item forever. The server gained a 413 on 2026-09-07 when
 * the request reader got a size cap (D-032), which made that reachable for the
 * first time: not with today's fields, which cannot approach 8 KB, but certainly
 * the day the photo route lands. A queue that never empties is the exact failure
 * the second outcome above was written to prevent, so the rule is the same one
 * stated in different words: **the server having looked at it and said no is a
 * drop, whatever shape the no arrives in.** A 5xx still throws, because a server
 * that fell over has not looked at anything.
 */
export function sendCorrection(correction) {
  return post('/api/correction', correction, { refusalIsAnswer: true });
}

/**
 * A blob, as the base64 the photo route wants. No `data:` prefix: the route
 * takes a bare base64 PNG (docs/the-photo-path.md section 3).
 *
 * `btoa`, not `Buffer`: both the browser and the Node this repo's tests run
 * under carry it as a global, and `Buffer` does not exist in the first of
 * those. Chunked so a multi-megabyte crop does not blow `String.fromCharCode`'s
 * argument limit.
 */
/**
 * Item 10: shrink an oversized capture instead of letting it fail outright.
 *
 * The eye's own crop (app/src/eye/capture.ts, out of this session's scope)
 * resizes to a fixed pixel edge and always encodes losslessly -- a pixel
 * target, not a byte-size one -- so a busy or large-format capture can still
 * land here over the server's `MAX_PHOTO_BODY_BYTES` (app/server.ts, 3 MiB),
 * and today that is a dead-end 413 (docs/scanner-build-order-2026-09-19.md
 * item 10). `PHOTO_TARGET_BYTES` sits comfortably under that cap because the
 * request also carries the base64 encoding (about 4/3 the blob's own bytes)
 * plus the rest of the JSON body, so the blob itself has to land well under
 * the wire cap, not right up against it.
 */
export const PHOTO_TARGET_BYTES = 2 * 1024 * 1024;
/** The reference client's own ratio (docs/scanner-build-order-2026-09-19.md
    item 10, "sugar-no-scanner-demo"): redraw at 0.8x and re-check. */
export const PHOTO_SHRINK_FACTOR = 0.8;
/** Below this scale a smaller photo would no longer show the product; give up
    and let the existing 413 handling below be the honest last resort. */
export const PHOTO_MIN_SCALE = 0.25;

/** Pure: whether `bytes` needs another shrink pass. Exported so this is
    checked without a canvas. */
export function needsShrinking(bytes, targetBytes = PHOTO_TARGET_BYTES) {
  return typeof bytes === 'number' && bytes > targetBytes;
}

/** Pure: the next scale to redraw at. Exported for the same reason. */
export function nextShrinkScale(scale) {
  return Math.round(scale * PHOTO_SHRINK_FACTOR * 1000) / 1000;
}

/**
 * The one DOM-dependent step: redraw `blob` at `scale` and re-encode it.
 * `captureThumb` in screens/camera.js takes the same `document.createElement
 * ('canvas')` route and, by this app's own zero-runtime-dependency decision
 * (test/photo-screen.test.mjs's header), is never exercised by a real canvas
 * in this repo's test suite either -- only the pure arithmetic above is.
 */
async function redrawAtScale(blob, scale) {
  const bitmap = await createImageBitmap(blob);
  try {
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext('2d');
    g.drawImage(bitmap, 0, 0, w, h);
    return await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
  } finally {
    bitmap.close?.();
  }
}

/**
 * Shrinks `blob` until it clears `targetBytes` or hits `PHOTO_MIN_SCALE`,
 * whichever comes first. Never called on a blob that already fits (the
 * caller checks `needsShrinking` first). Skips itself, and answers with the
 * original blob, on a wrapper or an environment with no canvas -- hard rule
 * 1, always an answer, over a scan lost to a missing browser API.
 */
async function shrinkPhotoBlob(blob, targetBytes = PHOTO_TARGET_BYTES) {
  if (typeof createImageBitmap !== 'function' || typeof document?.createElement !== 'function') {
    return blob;
  }
  let scale = 1;
  let current = blob;
  while (needsShrinking(current.size, targetBytes) && scale > PHOTO_MIN_SCALE) {
    scale = nextShrinkScale(scale);
    try {
      const next = await redrawAtScale(blob, scale);
      if (!next) break;
      current = next;
    } catch (err) {
      console.error('could not shrink an oversized photo:', err);
      break;
    }
  }
  return current;
}

async function blobToBase64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

/**
 * The picture the eye captured, sent to be read. docs/the-photo-path.md
 * section 3 is the contract this talks to.
 *
 * Four outcomes, and the caller has to tell them apart without a throw hiding
 * one of them -- the same discipline `identify` and `sendCorrection` already
 * keep:
 *
 *   product set              an identity, the same shape `identify` returns.
 *   candidates set            unsure: a short list to offer as a pick.
 *   failure set               the route declined it or the model could not:
 *                             'too_large' | 'rate_limited' | 'unreadable_photo'
 *                             | 'model_timeout' | 'model_outage' |
 *                             'model_rate_limited' | 'spend_cap_reached'.
 *   failure: 'offline'        the request never reached the server, or came
 *                             back in a shape this function was not told to
 *                             expect. The crop is still good either way, and
 *                             this is the signal the capture queue keeps it
 *                             on rather than losing the one thing the shopper
 *                             cannot retake.
 *
 * 413 and 429 are answers here, never throws, for the reason `sendCorrection`'s
 * own comment gives: a caller building a queue on this has to tell "the server
 * looked and said no" from "the request never arrived", and only the second is
 * worth trying again. A 429 also carries `retryAfterSeconds` when the server
 * sent one (`tooManyCalls`, app/server.ts), so a caller can show a real
 * countdown instead of a bare refusal (item 9).
 *
 * Item 10: `blob` is shrunk here, before it is ever sent, when it is already
 * over `PHOTO_TARGET_BYTES` -- comfortably under the server's own cap -- so an
 * oversized capture gets a smaller re-encode instead of a wasted round trip
 * that ends in 413. `failure: 'too_large'` below is what is left for the rare
 * capture still too big once the shrink has hit its own floor.
 */
export async function identifyPhoto(blob, { sharpness, deviceId, tier, shelfPriceCents } = {}) {
  const body = {};
  try {
    const toSend = needsShrinking(blob?.size) ? await shrinkPhotoBlob(blob) : blob;
    body.image = await blobToBase64(toSend);
  } catch (err) {
    console.error('photo could not be read for sending:', err);
    return { product: null, failure: 'offline' };
  }
  if (typeof sharpness === 'number') body.sharpness = sharpness;
  // Same two facts every scan request carries; see lib/scan-body.js.
  const shelf = shelfPriceOf(shelfPriceCents);
  if (shelf !== undefined) body.shelfPriceCents = shelf;
  const thresholds = thresholdsFrom(storeState());
  if (thresholds) body.thresholds = thresholds;
  Object.assign(body, scanContext());
  if (tier) body.tier = tier;
  const device = deviceId ?? getDeviceId()?.id;
  if (device) body.deviceId = device;
  Object.assign(body, identifyExtras());

  let res;
  try {
    res = await edgeFetch(`${BASE}/api/identify/photo`, {
      method: 'POST',
      headers: headers({ 'content-type': 'application/json' }),
      body: JSON.stringify(body),
    });
  } catch {
    // The aisle with no signal. Ordinary, and the crop is still good.
    return { product: null, failure: 'offline' };
  }

  if (res.status === 413 || res.status === 429) {
    const respBody = await res.json().catch(() => null);
    const says = respBody?.error ?? respBody?.says ?? null;
    const out = { product: null, failure: res.status === 413 ? 'too_large' : 'rate_limited', says };
    // Only a 429 carries a countdown; a 413 has nothing to wait out.
    if (res.status === 429 && typeof respBody?.retryAfterSeconds === 'number') {
      out.retryAfterSeconds = respBody.retryAfterSeconds;
    }
    return out;
  }
  if (!res.ok) {
    // A status this function was not built against. The crop is real and the
    // aisle it was taken in may already be gone, so it is kept rather than
    // thrown away on an error nobody named.
    console.error(`/api/identify/photo returned ${res.status}`);
    return { product: null, failure: 'offline' };
  }
  return res.json();
}

/* ------------------------------------------------------------- item 8: rating */

/**
 * Posts one thumbs rating for a scan. `{ stored: true }` on success; on any
 * failure (offline, the route not shipped yet, a refusal because the scan id
 * was missing server-side) this resolves to `{ stored: false }` rather than
 * throwing, because a rating is feedback about an answer already on screen --
 * losing the network here must never take the verdict down with it.
 */
export function postScanRating({ deviceId, scanId, rating, reason }) {
  const body = { deviceId, scanId, rating };
  if (reason) body.reason = reason;
  return postKept('/api/scan-rating', body, 'stored');
}

/** The undo: deletes the rating just posted. Same quiet-failure rule as the post. */
export function deleteScanRating({ deviceId, scanId }) {
  return postKept('/api/scan-rating/delete', { deviceId, scanId }, 'deleted');
}

/* ------------------------------------------------------------ item 6: consent */

/**
 * The server's record of this device's consent, so a screen can show what is
 * actually on file rather than only what this phone last wrote (a reinstall,
 * or a second device under the same beta invite, could disagree). Both flags
 * default to the route's own default on any failure (photos kept, location
 * off, `app/src/consent.ts` DEFAULT_CONSENT), so a screen that cannot reach the
 * server shows the same state the server would.
 */
export function getConsent(deviceId) {
  const params = new URLSearchParams({ deviceId });
  return getSoft(`/api/consent?${params.toString()}`, { photos: true, location: false, updatedAt: null });
}

/**
 * Writes this device's consent. Since 2026-11-25 the only caller is Accept and continue on the Terms,
 * Privacy and Data document (screens/agree.js), which sends `accepted: true`: the server reads that as yes
 * to photos and rough location. Quiet on failure; agree.js retries on a later launch until it is stored.
 */
export function postConsent({ deviceId, photos, location, accepted, improve, aiText }) {
  /* 2026-11-26: `improve` (Help improve Pexi) and `aiText` (typed words may go to Claude) are the two optional
     choices; a field left out leaves the server's stored answer as it was. */
  return postSoft('/api/consent', { deviceId, photos, location, accepted, improve, aiText }, { stored: false });
}

/* -------------------------------------------------------------- item 10: event */

/** The record of a choice itself: sent whatever the choice was. The same list as `CHOICE_EVENT_TYPES` in src/consent.ts. */
export const CHOICE_EVENTS = Object.freeze(['agreement', 'consent_change', 'choice_change']);

/**
 * May this usage event leave the phone (D-354)? Only with "Help improve Pexi" on, and only when it was written down after
 * that yes. The server refuses the rest anyway; this is what keeps them from being sent at all.
 */
export function mayLeavePhone({ type, createdAt = null }) {
  if (CHOICE_EVENTS.includes(type)) return true;
  const a = storeState()?.agreement;
  if (a?.improve !== true) return false;
  return !(createdAt && a.improveAt && createdAt < a.improveAt);
}

/**
 * One client event. Never awaited by a caller and never allowed to affect
 * one: an event log with an opinion about whether the thing it is logging is
 * allowed to happen is a contradiction, so this always resolves and never
 * throws, and every call site here is `void`.
 */
export function postEvent({ deviceId, type, payload }) {
  if (!mayLeavePhone({ type })) return Promise.resolve({ stored: false });
  return postKept('/api/event', { deviceId, type, payload: payload ?? {} }, 'stored');
}

/**
 * Flushes a batch of `track.js` events. `keepalive: true` is the whole reason
 * this is not `postSoft` calling `/api/events/batch`: keeping the request
 * alive past a page being hidden or unloaded is exactly what `track.js`'s own
 * header explains it needs `sendBeacon` cannot give it (no custom header, so
 * no `x-shin-invite`, so a beacon is refused 401 on every gated beta build).
 * Resolves to whether the server took the batch; never throws, matching every
 * other function on this file that a background queue depends on.
 */
export function postEventsBatch(events) {
  return edgeFetch(`${BASE}/api/events/batch`, {
    method: 'POST',
    headers: headers({ 'content-type': 'application/json' }),
    keepalive: true,
    body: JSON.stringify({ events }),
  })
    .then((res) => res.ok)
    .catch(() => false);
}

/**
 * R09: one uncaught-error report to Pexi's own server (`/api/client-error`, src/client-errors.ts).
 * Deliberately NOT built on `headers()`: that helper puts the device id and its key on every request,
 * and a crash report carries neither. Only the invite goes with it, the same as any write. Resolves to
 * whether the server took it; never throws.
 */
export function postClientError(report) {
  const h = { 'content-type': 'application/json' };
  if (INVITE_CODE) h['x-shin-invite'] = INVITE_CODE;
  return edgeFetch(`${BASE}/api/client-error`, { method: 'POST', headers: h, keepalive: true, body: JSON.stringify(report) })
    .then((res) => res.ok)
    .catch(() => false);
}

/* -------------------------------------------------------------- item 11: stores */

/** The nearest few stores for a cell, at most three, per the fixed contract. Empty on any failure, never a throw a picker would have to guard against. */
export function stores(cell) {
  const params = new URLSearchParams({ cell });
  return getSoft(`/api/stores?${params.toString()}`, { stores: [] });
}

/**
 * The chains Pexi's own price data names, fresher than the list bundled in
 * `chains.js`. Soft: the picker already has the bundled list on screen, so a
 * failure here changes nothing the shopper sees.
 */
export function storeChains() {
  return getSoft('/api/store-chains', { chains: [] });
}

/**
 * The shelf price typed on the pad, filed against its scan (D05, requirements
 * 5.1 and 5.2). `stored` true means the scan row has the number; `report` says
 * whether it also became an observed shopper report, and why not when it did
 * not (no shop named, or the scan resolved no product). Soft: the answer is
 * already on screen, so a failure is returned as `stored: false` for the caller
 * to retry once and never thrown at a screen.
 */
export function postScanPrice({ deviceId, scanId, priceCents, storeName, code, seenOn }) {
  const body = { deviceId, scanId, priceCents };
  if (storeName) body.storeName = storeName;
  if (code) body.code = code;
  if (seenOn) body.seenOn = seenOn;
  // Where the price was seen, as the scan request says it: the server files it for shoppers in the same region.
  const { countryCode, region } = scanContext();
  if (countryCode) body.countryCode = countryCode;
  if (region) body.region = region;
  return postSoft('/api/scan-price', body, { stored: false });
}

/**
 * The shopper's own call on a scan (requirement 5.1): 'great', 'good',
 * 'reasonable' or 'bad', and whether it was given before the verdict was shown
 * (requirement 5.8 counts only those). Kept once; a second call is refused.
 * Soft, like `postScanPrice`. No screen asks for it yet (5.8's one-in-twenty
 * prompt is not built); this is the door it will use.
 */
export function postScanCall({ deviceId, scanId, call, beforeVerdict }) {
  return postSoft('/api/scan-call', { deviceId, scanId, call, beforeVerdict: beforeVerdict === true }, { stored: false });
}

/**
 * A pick from a list a scan offered (requirement 5.1, "picks"): which code the
 * shopper chose and from which list. Soft and fire-and-forget: the pick has
 * already moved the screen on, and a lost pick never blocks an answer.
 */
export function postScanPick({ deviceId, scanId, code, source }) {
  return postSoft('/api/scan-pick', { deviceId, scanId, code, source }, { stored: false });
}

/* --------------------------------------------------- item 16: shelf capture */

/**
 * One picture of what the camera sees, sent to be stored. Nothing is asked of
 * the server but a place to keep it: no model runs on it, and nothing on the
 * screen waits for or shows the outcome.
 *
 * Resolves to whether the server kept it; never throws, like every other
 * background sender here. The caller (eye-shelf.js) has already checked the
 * photo consent and the server checks it again.
 */
export function uploadShelfFrame({ frame, width, height, takenAt }) {
  const device = getDeviceId()?.id;
  if (!device || !frame) return Promise.resolve(false);
  const extras = identifyExtras();
  return edgeFetch(`${BASE}/api/shelf/frame`, {
    method: 'POST',
    headers: headers({ 'content-type': 'application/json' }),
    body: JSON.stringify({
      deviceId: device,
      frame,
      width,
      height,
      takenAt,
      appVersion: extras.appVersion,
      ...(extras.cell ? { cell: extras.cell } : {}),
    }),
  })
    .then((res) => res.status === 204 || res.ok)
    .catch(() => false);
}
