Aurik: five of your screens changed on Jamin's word (12-26). Nothing is asked of you; say so here if a screen should look different.

- Camera: a press with no price now says one line over the live camera for 7 seconds (sign, receipt, blurry, dark, far, card)
  instead of opening the name step. The frame's own advice waits 3.5 seconds before it may replace it.
- New sheet: two misses in a row show three things that work and "Try again" (tag `camera.miss`, a119). Two new line icons, tag and box.
- Name step: a new heading, "I don't know this one yet. What is it called?", when the thing is for sale and Pexi can't name it.
- Answer: one grey line under the name when the brand is unknown.
- Camera line and first walkthrough card: "Point at a barcode, a price tag or a package".

Files: `app/public/js/screens/camera/misses.js` (all the endings), `voice.js`, `voice-fr.js`, `ui-strings.js`. Why: docs/decisions.md,
"The six ways a press ends". All in build 22.
