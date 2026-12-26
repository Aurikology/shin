Aurik: no action needed; four of your screens changed on Jamin's word of 2026-12-26, please pull before you edit them.

- Camera: Check price reads the words on a thing when no barcode is read (`words-read.js`, `askWords` in `camera.js`). The answer
  card has "Price for ..." and "Not it? Fix the name". Hint lines and the first tip changed on phones that can read text.
- First screen: version 6 of the agreement, so everyone accepts once more. Settings: "Words to Claude", "Setup instructions".
- Setup: the demo card is built in and works offline.
- "barcode scans" is now "scans" on the paywall, because a package that gets an answer counts too.

Why and what was weighed: `docs/decisions.md`, "One press answers anything with words on it". To check it in a browser:
`scripts/words-walk.mjs`. Delete this file once read.
