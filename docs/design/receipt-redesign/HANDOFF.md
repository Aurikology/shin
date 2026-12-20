# Where the receipt redesign stands (2026-12-20)

The session that started it hit its usage limit. NO SCREEN IS CONVERTED YET. Read BRIEF.md first, then this, then MAP.md.

## ON HOLD: the receipt-face logo and mascot (Jamin, 2026-12-20, mail of 18:47 UTC)
"that's not the logo chatgpt designed, check the newest version, the current one is the avatar". The kit was an old copy.
The new logo is a P that is also a price tag with a checkmark, lime, with bold lowercase lettering, and the newest round says
to drop the mascot entirely. The files come in a later mail from the PC. Until then: no work on the receipt-face icon, the
wordmark or the 39 moods, and no new screen is laid out around a mascot picture. Colours, type and layout carry on.
Already on the branch from the old copy, to be replaced: bb350660, 6453ec5d, c6bd9c24, and in aa116ed0 the `face-art.js`,
`public/faces` and `public/img/pexi` parts.

## Done
- The receipt-face logo, now on hold (above).
- The shared base: `tokens.css`, `shell.css`, `components.css`, `lib/icons.js`, the dock, the fonts with their licences, the
  receipt mascot in 13 moods and 3 voices (`face-art.js`, `public/faces`), the five full-body pictures in `public/img/pexi/`.
  Light is the design; dark is ours. Seen on screen: Settings, Progress, Saved (empty) and the camera, light, English, 390 wide.
- The start-up reset of the voice to Deadpan is gone from `main.js`.

## Half done: the late shelf price (server)
`app/src/shopper-contribution.ts` and `price/src/shopper-prices.ts` now share one filing function (`fileShopperPrice`), and a
second price for the same scan replaces the first. `/api/scan-price` in `server.ts` does NOT call it yet, and there is NO test for
any of it. The brief wants the failing test first: scan with no price, send it through `/api/scan-price`, and a second shopper's
scan must count it exactly as a price that rode in the scan request. Also needed: the same price twice files once, another
device's scan is refused, and the answer carries `contributed` and `pricesAdded` as `/api/identify` does.
`img/sample-can.svg` is a first drawing of the unbranded can, not yet seen on a screen.

## The plan for the camera and the verdict (decided, not built)
1. A tap on a barcode sends the scan at once, with no price. The feed stays live. A pill says "Good at $X or less"
   (`zoneCuts(centre, thresholds).good`); while the answer is out, the pill is the waiting state. A range with no verdict
   (`fixed_prior`) has no crossing point, so its pill says the usual range and no colour.
2. "Check price" opens the pad. The verdict is then worked out on the phone (`shopperFor`) and the price is filed late
   (`fileShelfPrice`). Not in the catalogue: the name is asked at once, before any price. Limit, busy, offline and fault sheets stay.
3. The verdict is a full page as in the kit, scrolling, with no grabber. Below the first screen: correct it, share, confidence and
   where the price comes from, notes, thumbs. The bookmark is Save; the black button is Mark as bought (`store.setBought`).
4. Ruler: 55 bars coloured by `zoneCuts`, so the bar under the marker always agrees with the word; the axis must reach past the
   great and pricey cuts or a pinned marker would sit on the wrong colour. Low confidence is hollow, not full colour.
5. Compare stores lists only `verdict.dots`. Product photos are camera frames, not cut-outs: show them as a tilted card.
6. Tap counts: a priced verdict is 6 taps from the camera, so first launch may spend 2 (Agree, Skip) to stay within 8. For that the
   How Pexi works walkthrough stops opening by itself; it stays in Settings. This is our reading, not a ruling: log it in decisions.md.

## Still to do, in order
- Camera, pad, verdict, all camera sheets (`camera.js`, `camera/trouble.js`, `camera.css`). `camera.css` still needs the glass
  styles that were in the deleted `depth.css`, and loses its old pink.
- Activity, Past scans, Saved, Recently removed. Onboarding, setup, permissions, guide, agreement, paywall. Settings, deal rules,
  market, correction, share card (its colour tables must match `tokens.css`), notices.
- About 50 uses of `var(--brand)` as text or a line, mostly camera and onboarding: lime cannot be read on paper.
- Status bar icons must be dark over a pastel field (`lib/system-bars.js`).
- Tests that pin the old look, where the pin is a colour, size, font or icon only: ux-b7-lists, ux-b7-motion, ux-b7-touch,
  ux-b7-type, ux-b2-paywall, cheaper-rings, share-tokens, camera-icons, camera-glass-ink, design-doc, snapshots/answer-sheets.json.
- `SCREENS.md` with every tag; the test that fails on a screen still in the old look, seen failing first; a picture of every
  reachable tag, EN and FR, light and dark.
- decisions.md, RULINGS.md (bell replaced by the ruler), DESIGN.md, AVATAR.md.
- Then `scripts/full-test.mjs` (on GitLab main once the December release is live), and a weekly unattended run of it.
- Real phone, by hand: a real barcode, buying and restoring Plus, airplane mode, vibration.

## Screen counts
118 tags, 9 retired. Reachable, in the kit and ours to design are not counted yet. Done: 0.
