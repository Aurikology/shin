# Phone app performance findings (read only, 2026-12-25)

Nothing was run except a small size script. No timings were measured, so every millisecond figure is an estimate. Paths are under `app/`.

## Ranked hypotheses

### P1. The camera copies a full frame 60 times a second while an answer or price pad is on screen
- Claim: when decoding is off, the loop still does `drawImage` plus `getImageData` of a 960 x 540 frame (about 2 MB) on every animation frame, only to sample one pixel in 64 for the light level.
- Evidence: `src/eye/camera.ts:601-606` (rAF loop with no pacing), `#tick` grabs the frame before testing `#decoding` (`#frameToImageData`, 960 wide, then `#checkLight`, `camera.ts:637` and `:820`). `public/js/screens/camera.js:3371-3374` turns decoding off outside idle but leaves the loop running. With no decode to await, it runs at display rate: about 120 MB/s of allocation.
- Effect: smoother typing on the pad and sheet drags, less heat and battery drain. Confidence high that the work is there, medium that a shopper feels it (stronger on cheap Android).
- Risk: low. Torch light sampling drops from 60 to about 6 per second; `torch-driver.ts` takes timestamps, but its dwell logic should be checked. `test/back-to-camera.test.mjs:181` reads `#tick()` source.
- Size: about 3 lines. When not decoding and under `DETECT_EVERY_MS` (180 ms) since the last pass, return before grabbing.
- Test: fake video and canvas, count `getImageData` calls over one simulated second with barcode mode off.

### P2. Idle decoding saturates the main thread
- Claim: at idle the next tick starts on the next animation frame after the previous decode, so decoding runs back to back. The decode is on the main thread (no Worker in `src/eye`) with `tryHarder`, `tryRotate`, `tryInvert`, `tryDownscale` and 19 formats (`barcode.ts`, `FIRST_PASS_OPTIONS`). Every fifth miss adds two 2 MB buffers and a second denoise decode.
- Also: if a decode takes under 33 ms, the same camera frame is decoded twice and counted as two votes.
- Effect: a floor of about 80 to 100 ms between decodes would leave room for taps and animation and cut battery. Confirmation needs 5 frames AND a 1000 ms span (`votes.ts` `VOTE_DEFAULTS`), so 10 to 12 per second should not delay the button. Confidence medium: it depends on decode time on a real phone.
- Risk: medium. A marginal barcode gets fewer tries per second.
- Size: 5 to 8 lines.
- Test: time `readBarcodes` on stored 960 wide frames; replay a frame sequence with hit rates through `BarcodeVote` at 30, 15, 10 fps and compare time to confirm. Then one phone check.

### P3. Nothing is looked up until the press, then the pad waits for it
- Claim: from press to price pad: 150 ms hold (`lib/haptics.js:134`), then up to 1500 ms waiting on `/api/identify?preview=1` (`screens/camera.js:210`, `onBarcode` at `:3895`, `nameCapturedCode`), described in the code as about 0.5 s. The button has usually been lit, with the code known, before the press.
- Full order: press; thumbnail JPEG (96 px); haptic; `beginHeld` sends the full unpriced `/api/identify` (`resolveBarcode`, `catalogueLookup`, `:4480`) and `nameCapturedCode` sends the preview, both already in parallel; 150 ms; wait for preview; pad. On confirm, if the full answer is in, the verdict is drawn locally and the price is posted after (`submitHeld`), with no wait. That part is good.
- Change: send only the preview when the button lights (`onBarcodeReady`, `:3397`) and reuse it on press. A preview writes no scan row and counts no free scan (`api.js` `identify`).
- Effect: pad opens roughly 0.3 to 0.8 s sooner on mobile data. Confidence medium-high.
- Risk: barcodes merely seen would be sent to the server. The code states nothing is sent until the press, so ASK A FOUNDER. Server load rises; check whether preview triggers any paid work before building.
- Size: about 15 lines.
- Test: add a fixed 500 ms to identify in the existing camera test harness and compare time to `openPad`.

### P4. The reader starts loading only after the camera is playing
- Claim: `Camera.start()` awaits `getUserMedia`, then `play()`, and only then calls `#scanner.warm()` (`camera.ts`, `start`). The 1,093,289 byte wasm could compile while the camera opens.
- Effect: first scan after a cold start up to 0.1 to 0.5 s sooner. Confidence medium-low.
- Risk: very low. Size: move 1 line.
- Test: phone timing of the existing `msSinceCameraStart` on `barcode_read`, or order assertion with a fake source.

### P5. The scan line animates `top`
- Claim: `css/screens/camera.css:283-285` animates `top` forever over live video, so layout and paint run on the same thread that P2 keeps busy.
- Effect: the line stops stuttering and idle battery improves a little. Confidence medium.
- Risk: low if the look is kept: a full-height wrapper moved with `transform`, line in `::after`. Size: about 8 lines of CSS.
- Test: DevTools performance trace, count layouts per second at idle.

### P6. Web only: static files are never cacheable or compressed at the origin
- Claim: `server.ts:4884-4889` reads each file per request, sends no `ETag`, no compression, and `no-store` for everything outside `vendor/`. So each web load refetches about 2.2 MB of JS, HTML and CSS (JS alone 640,655 bytes gzipped), and `sw.js` rewrites every file into CacheStorage.
- Change: `ETag` plus `cache-control: no-cache` answers 304 and still shows the newest code. Cloudflare in front probably compresses for the phone already (not verified).
- Also a correctness fault waiting: `vendor/zxing_reader.wasm` is `immutable` for a year under a fixed name (`server.ts:453-465`). After a zxing upgrade a browser can pair old wasm with new JS. `ETag` fixes that too.
- Effect: repeat web loads much faster; none for the installed app. Confidence high for web. Size: about 15 lines.
- Test: request twice with `If-None-Match`, expect 304 and identical bytes on a changed file.

### P7. Web only: the load is a waterfall
- Claim: main.js statically imports every screen. Depth is 4 module levels (main, camera.js, shin.js, voice.js, voice-fr.js), and `css/screens.css` `@import`s 17 sheets that are only discovered after it arrives.
- Change: `modulepreload` and `preload as=style` hints, ideally as a `Link` header computed by the server so no hand list goes stale. Keeping `screens.css` avoids breaking tests.
- Effect: 2 to 4 round trips saved on first web visit. Confidence medium. Size: about 25 lines.

## Cold start: what loads

- Static module graph: 109 files, 1,862,585 bytes (640,655 gzip). Largest: `screens/camera.js` 392,587 (120,953), `ui-strings.js` 106,910, `voice.js` 89,627, `legal/document.js` 76,808, `api.js` 56,436, `voice-fr.js` 52,589, `screens/you.js` 49,365, `store.js` 45,588.
- Dynamic: only `js/eye.js` (from camera mount).
- HTML plus CSS: 328,526 bytes (104,174 gzip); `camera.css` alone 105,231. All of it blocks first paint. Fonts use `swap` and unicode ranges, so they do not block.
- Could load on open: legal text, you, share, paywall, onboarding, watchlist, past scans, correct, removed, agree, progress, market: about 330 KB raw. Not recommended for the installed app (local files, and the router registers screens synchronously). I expect a small gain for many lines.
- About half of the big JS files is comments (camera.js gzip 120,953 with, about 48,500 without). Stripping would be a build step; do not.

## What ships in the native app but is unused

All small. `faces/*.svg` 91,695 bytes (no runtime reference; `face-art.js` draws them), `sw.js` (not registered in the wrapper, `main.js:212`), web manifests and icons, and the MediaPipe JavaScript chunk that `build-eye.mjs` splits out (never loaded without a model; size unknown, no build output in this worktree). The 37 MB MediaPipe package is already trimmed from the copy by `sync-web.mjs`. Not worth a change for speed.

## Checked and fine

- Leaving the camera screen stops the loop, suspends the tracks and clears timers (`camera.js:7515-7535`, `camera.ts stop`). The loop uses rAF, so it pauses when hidden. Camera stream is reused across screens (`camera-session.js`).
- Auto capture and the burst are off in the shipped path (`eye-attach.js:340`, the camera passes no `autoCapture`). The full-frame pack JPEG is developer only (`packReadOn`). The detector model HEAD request is skipped with photo off.
- Verdict after price confirm needs no network wait when the unpriced lookup has landed.
- Boot calls (flags, consent sync, corrections, Plus, location, remote status) are not awaited. The two awaited ones are Keychain reads capped at 1.5 s.
- History is capped (100 rows plus up to 400 bought, `store.js:477`); thumbnails are 96 px. Server catalogue is memoised.
- Minor, not ranked: `salientBox` creates a new `OffscreenCanvas` every 180 ms (`detector.ts`); scenarios, catalogue and categories are refetched at each camera mount (`camera.js:3259-3272`); `backdrop-filter` glass over live video costs GPU but changing it changes the look; on the web a hidden tab keeps the camera track enabled.

## Not verified

No phone timing, decode time, battery or trace. `eye.js` is not built here, so its bytes are unknown. Cloudflare compression and caching on the live host not checked. No web searches used.
