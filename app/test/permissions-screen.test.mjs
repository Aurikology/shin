/**
 * The permission ask standing on its own (screens/permissions.js).
 *
 * WHAT WENT WRONG THAT THIS HOLDS. `docs/mvp-plan.md` (Jamin, 2026-09-21)
 * switches the welcome flow off and keeps the permission ask, and those two
 * could not both be true: the ask was step 24 INSIDE the flow, markup and
 * handlers in onboarding's own render, so switching the flow off took it with
 * it. It is now a panel (permissions-panel.js) drawn from two places, and the
 * screen below is the second one.
 *
 * WHAT EACH TEST IS FOR, each written to go red if the extraction is undone:
 *
 *   1. There is one panel, not two. The welcome flow's step 24 and this screen
 *      draw the same switches from the same function, so a change to one is a
 *      change to both. A copy would pass every other test in this file.
 *   2. Switching the flow off puts the ask in front of a first launch, before
 *      consent, which is where step 24 sits inside the flow.
 *   3. The flag is off, which is the state that routes here. Jamin shipped it
 *      false on 2026-09-22 with no permission ask behind it; this is the half
 *      that was missing.
 *   4. The two screens write the camera answer to one place, so the switch
 *      shows the same thing whichever one asked.
 *   5. Nothing here blocks: Continue works with both switches untouched.
 *
 * NOT A BROWSER, the same caveat onboarding.test.mjs carries: this is the
 * hand-built DOM that stores innerHTML without parsing it, so layout and the
 * look of any of this were seen by nobody here.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { makeDocument, makeStorage, installBrowser } from './mini-dom.mjs';

const storage = makeStorage();
const doc = makeDocument();
installBrowser({ doc, storage });

const store = await import('../public/js/store.js');
const screen = (await import('../public/js/screens/permissions.js')).default;
const onboarding = (await import('../public/js/screens/onboarding.js')).default;
const panel = await import('../public/js/permissions-panel.js');
const { firstScreen } = await import('../public/js/onboarding-flow.js');
const { FLAGS } = await import('../public/js/flags.js');

const readJs = (rel) => readFileSync(fileURLToPath(new URL(`../public/js/${rel}`, import.meta.url)), 'utf8');

function resetStore() {
  const queue = storage.getItem('shin.track.queue');
  storage.clear();
  if (queue !== null) storage.setItem('shin.track.queue', queue);
  store.reset();
}

/** Renders the standalone screen and hands back what a test needs to click. */
function render({ identifyDemo } = {}) {
  const root = doc.createElement('div');
  const calls = [];
  const cleanup = screen.render(root, {
    params: {},
    api: { postConsent() {}, postEvent() {}, identifyDemo },
    go: (...a) => calls.push(['go', ...a]),
    replace: (...a) => calls.push(['replace', ...a]),
  });
  const html = root.innerHTML;
  // This DOM does not parse innerHTML. paintPanel() no-ops on a selector that
  // resolves to null, which is what the real switches would be here.
  root.querySelector = () => null;
  const listener = root.listeners.find((l) => l.type === 'click')?.fn;
  return {
    root,
    html,
    calls,
    cleanup,
    async click(hits) {
      await listener({ target: { closest: (sel) => hits[sel] ?? null } });
    },
  };
}

const CONTINUE = { '[data-act]': { dataset: { act: 'go' } } };
const CAMERA_SWITCH = { '[data-perm-row]': { dataset: { permRow: 'camera' } } };

/* ------------------------------------------------- 1. one panel, not two */

test('the welcome flow and the screen draw the SAME panel, from one function', () => {
  const r = render();
  r.cleanup();
  const fromPanel = panel.panelHtml();
  assert.ok(r.html.includes(fromPanel), 'the screen does not draw permissions-panel.js output: it has its own copy');

  // And step 24 draws it too, so the two cannot drift apart.
  const onbRoot = doc.createElement('div');
  const onbCleanup = onboarding.render(onbRoot, {
    params: { step: 'permissions' },
    api: { postConsent() {}, postEvent() {} },
    go: () => {},
    replace: () => {},
  });
  const onbHtml = onbRoot.innerHTML;
  onbCleanup();
  assert.ok(onbHtml.includes(fromPanel), 'the welcome flow no longer draws the shared panel');
});

test('the screen file holds no markup of its own for the switches or the demo', () => {
  const src = readJs('screens/permissions.js');
  for (const marker of ['data-perm=', 'onb-switch', 'data-demo-slot', 'onb-demo-link']) {
    assert.ok(!src.includes(`"${marker}`) && !src.includes(`${marker}"`),
      `screens/permissions.js writes ${marker} itself instead of asking the panel for it`);
  }
});

test('onboarding.js no longer builds the permission step itself', () => {
  const src = readJs('screens/onboarding.js');
  assert.ok(!src.includes('function permissionsBody'), 'step 24 still has its own body function');
  assert.ok(!src.includes('async function askCamera'), 'step 24 still has its own copy of the camera prompt');
  assert.match(src, /from '\.\.\/permissions-panel\.js'/);
});

/* ------------------------------------- 2. the flow off puts the ask first */

test('with the welcome flow off, a first launch lands on the permission ask', () => {
  const off = { ...FLAGS, onboarding: false };
  assert.equal(firstScreen({}, off), 'permissions');
  /* Setup goes off with the flow. With photo identification off too (the shipped flags) consent has no
     switch and drops out (2026-11-21), so the ask is followed by the camera; with photos on, by consent. */
  assert.equal(firstScreen({ permissionsSeen: true }, { ...off, photoId: false }), 'camera');
  assert.equal(firstScreen({ permissionsSeen: true }, { ...off, photoId: true }), 'camera', '2026-11-25: no consent screen, photos or not');
  assert.equal(firstScreen({ permissionsSeen: true, consentSeen: true }, off), 'camera');
  // `seenIntro` is not consulted at all on this path.
  assert.equal(firstScreen({ permissionsSeen: true, seenIntro: false, consentSeen: true }, off), 'camera');
});

test('the ask comes BEFORE consent, which is where step 24 sits inside the flow', () => {
  const off = { ...FLAGS, onboarding: false };
  assert.equal(firstScreen({}, off), 'permissions', 'consent first would leave the ask behind it');
  assert.equal(firstScreen({ consentSeen: true }, off), 'permissions',
    'answering consent must not excuse the permission ask');
});

// Amended 2026-11-22: Aurik switched the welcome flow back on as five screens (onboarding-flow.js FLOW): the flow's last step is the ask, and only a flow skipped before it lands here.
test('with the flow on, the ask stays inside it, and a flow skipped before the ask lands here', () => {
  const on = { ...FLAGS, onboarding: true };
  assert.equal(firstScreen({}, on), 'onboarding');
  assert.equal(firstScreen({ onboarding: { doneAt: 'x' } }, on), 'permissions');
  // Never sent to the standalone screen while the flow is the one asking.
  assert.notEqual(firstScreen({ onboarding: { doneAt: 'x' }, permissionsSeen: true, consentSeen: true }, on), 'permissions');
});

test('main.js registers the screen, and the flow module is what reads the flags', () => {
  const main = readJs('main.js');
  assert.match(main, /import permissions from '\.\/screens\/permissions\.js'/);
  assert.match(main, /for \(const s of \[[^\]]*\bpermissions\b[^\]]*\]\)/);
  assert.match(main, /firstScreen\(store\.get\(\)\)/);
  assert.equal(screen.id, 'permissions');
});

/* ------------------------ 3. the flag that makes this screen the live one */

// Amended 2026-11-22: Aurik switched the welcome flow back on as five screens (onboarding-flow.js FLOW): this screen is now the fallback for a flow skipped before its permission step.
test('the welcome flow is ON, and this screen is routed to only when the flow was skipped before the ask', () => {
  /* Shipped false on 2026-09-22 with no permission ask behind it, which is
     the hole this screen fills. Back to true and the screen is simply not
     routed to, while step 24 asks again from inside the flow. */
  assert.equal(FLAGS.onboarding, true);
  assert.equal(firstScreen({ onboarding: { doneAt: 'x' } }), 'permissions');
});

/* --------------------------------------- 4. one place for the camera answer */

test('the camera switch is recorded where the welcome flow records it, so both screens agree', async () => {
  resetStore();
  // No mediaDevices in this DOM, so the prompt answers "unavailable", which is
  // still an answer and still goes on record.
  const r = render();
  await r.click(CAMERA_SWITCH);
  r.cleanup();
  const answers = store.get().onboarding?.answers ?? {};
  assert.equal(answers.cameraPermission, 'unavailable');
  // And that is the field the shared panel reads back for the switch.
  assert.equal(panel.panelStates().camera, false);
});

test('the panel shows granted only when the record says granted', () => {
  resetStore();
  store.update((s) => ({ ...s, onboarding: { ...(s.onboarding ?? {}), answers: { cameraPermission: 'granted' } } }));
  assert.equal(panel.panelStates().camera, true);
  resetStore();
});

/*
 * D-277, 2026-11-23, seen on the Android emulator walk: the phone said no to
 * location and the Location switch still showed ON, because the switch wrote
 * Pexi's consent and never heard the phone's answer. The camera switch always
 * listened. These hold the location switch to the same rule.
 */
const LOCATION_SWITCH = { '[data-perm-row]': { dataset: { permRow: 'location' } } };

function withGeolocation(answer, fn) {
  const before = globalThis.navigator;
  const geolocation = {
    getCurrentPosition(ok, fail) {
      if (answer === 'granted') ok({ coords: { latitude: 44.23, longitude: -76.49, accuracy: 50 } });
      else fail({ code: answer === 'denied' ? 1 : 3 });
    },
  };
  Object.defineProperty(globalThis, 'navigator', { value: { ...before, geolocation }, configurable: true });
  return fn().finally(() => Object.defineProperty(globalThis, 'navigator', { value: before, configurable: true }));
}

test('D-277: the phone says no to location, and the switch stays off', async () => {
  resetStore();
  await withGeolocation('denied', async () => {
    const r = render();
    await r.click(LOCATION_SWITCH);
    r.cleanup();
  });
  assert.equal(store.consent().location === true, false, 'location consent went on after the phone said no');
  assert.equal(panel.panelStates().location, false);
  assert.equal(store.get().onboarding?.answers?.locationAllowed, false);
});

test('D-277: the phone says yes, the switch goes on; a slow fix (timeout) is not a refusal', async () => {
  for (const answer of ['granted', 'timeout']) {
    resetStore();
    await withGeolocation(answer, async () => {
      const r = render();
      await r.click(LOCATION_SWITCH);
      r.cleanup();
    });
    assert.equal(panel.panelStates().location, true, `${answer}: the switch did not go on`);
  }
  resetStore();
});

test('D-277: the panel has a location refusal note in both languages', () => {
  assert.match(panel.panelHtml(), /onb-perm-note-location/);
  const strings = readJs('onboarding-strings.js');
  assert.equal((strings.match(/onb_perm_location_denied:/g) ?? []).length, 2);
});

/* ------------------------------------------------------ 5. nothing blocks */

test('Continue works with both switches untouched, and marks the screen seen once', async () => {
  resetStore();
  assert.equal(store.permissionsSeen(), false);
  const r = render();
  await r.click(CONTINUE);
  r.cleanup();
  assert.equal(store.permissionsSeen(), true, 'Continue did not put the screen on record');
  // Amended 2026-11-22: a fresh install meets the new-user walkthrough in front of the camera (guide-state.js landing).
  assert.deepEqual(r.calls.at(-1), ['replace', 'guide'], 'Continue must land where the launch order says next (the walkthrough, then the camera)');
});

test('Continue never bounces back into the welcome flow, whatever the flag says', async () => {
  resetStore();
  const r = render();
  await r.click(CONTINUE);
  r.cleanup();
  assert.notEqual(r.calls.at(-1)[1], 'onboarding');
});

test('the demo scan is reachable here too, and degrades honestly with no route', async () => {
  resetStore();
  let slotHtml = '';
  const r = render({ identifyDemo: async () => null });
  r.root.querySelector = (sel) => (sel === '[data-demo-slot]'
    ? { get innerHTML() { return slotHtml; }, set innerHTML(v) { slotHtml = v; } }
    : null);
  await r.click({ '[data-act]': { dataset: { act: 'see-demo' } } });
  r.cleanup();
  assert.ok(!slotHtml.includes('onb-demo-badge'), 'a missing route painted a demo card anyway');
  assert.ok(slotHtml.length > 0, 'the demo link did nothing at all');
});

/* Jamin, 2026-12-25: "when setting up, somethings should be asked before we enter the app, for example, if the
   flash turns on automatically". */
test('setup asks whether the flash turns on by itself, and the switch is the Settings value itself', async () => {
  resetStore();
  assert.match(panel.panelHtml(), /data-perm-row="flash"/);
  assert.equal(panel.panelStates().flash, false, 'a new install starts with the flash off, so the switch must too');
  const seen = [];
  const record = (k, v) => seen.push([k, v]);
  await panel.tapPermission({ querySelector: () => null }, {}, 'flash', record);
  assert.equal(store.get().torchMode, 'auto');
  assert.equal(panel.panelStates().flash, true);
  await panel.tapPermission({ querySelector: () => null }, {}, 'flash', record);
  assert.equal(store.get().torchMode, 'off');
  assert.deepEqual(seen, [['autoFlash', true], ['autoFlash', false]]);
});

test('Continue works with the flash switch untouched, and leaves the flash off', () => {
  resetStore();
  const r = render();
  r.click({ '[data-act]': { dataset: { act: 'go' } } });
  assert.equal(store.get().torchMode, 'off');
  assert.equal(store.get().permissionsSeen, true);
});
