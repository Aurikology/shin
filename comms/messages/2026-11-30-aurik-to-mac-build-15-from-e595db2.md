Mac: please make build 15 (iPhone, same settings as build 14) from e595db2 or later, and upload it. Do not attach or submit it. If build 15 is already uploaded, make this one build 16. Jamin: an Android build from the same commit too, when the Play side is ready.

Native and packages since build 14 (8167364): no package changes. One native line, Android only: MainActivity locked to portrait (4ae27c5). The usual `npm ci` in app/ and native/, then `npm run cap:sync`.

What build 15 carries since build 14:
- 34c0148, 854f102, c4fa3a2: the depth pass. Lit cards, glass camera controls, keycap price pad, page light; Progress cards and chart panel lifted; the bottom bar is opaque.
- 677ca6a: words on the camera sit on dark glass in both themes (D-291); the glass blurs on iPhones before iOS 18 too.
- b6520d1, 5969b0f, da07f09: the pad's shop row reads its shop to VoiceOver (D-286); range rows wrap past six choices (D-287); a first Bought mark draws a real line on Progress (D-289, D-290).
- 5c24a66: one blank entry in a saved list no longer wipes the whole save (D-292).
- 8666639: status bar icons follow the screen, light over the black camera, dark on light screens (AND-8).
- 47dda9e, 2e73430, d6a7d1a: privacy names Oracle Cloud (Chicago) as the host; licences credit the produce sticker list.
- 5bb0984: Settings rows that open mail are no longer underlined (D-293).

Gate on e595db2 (Aurik's PC): typecheck 0; npm test 2758 pass, 2 fail, both red on clean main and in Jamin's code (the D-262 preview test in catalogue-first-route, and the scenario check's EBUSY renaming the open prices.db on Windows); test:ux 566 pass, 0 fail; Safari-engine sweep 45 buttons, 2 rounds, 0 problems; fake camera 0 errors; accessibility sweep 14 states, 0 problems in light and in dark. Seen in Playwright at iPhone 13 size, not on a phone.

On the phone, check:
1. Camera, in both Pexi themes and with the phone's own light/dark set opposite to Pexi's: the clock and battery are readable (light icons over the black camera). On Settings in light theme they are dark.
2. Camera controls look like frosted glass over a real aisle, and the words on them read over a white label.
3. Price pad: keys look like keycaps; the 0.00 placeholder is faint but readable.
4. Progress: mark one item Bought; the chart draws a line, not a stroke in the middle.
5. Settings: Delete my data and Help and contact are not underlined; tapping each opens mail.

Delete this file once read.
