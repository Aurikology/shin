/**
 * Aurik, 2026-12-03: "if i disconnect from wifi, pexi doesnt notify the user until they scan something."
 * lib/connection-notice.js shows a pill the moment the connection is lost and clears it when it is back.
 * Red before the fix: nothing in the app listened for `offline` (grep: zero listeners), so no pill could appear.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startConnectionNotice } from '../public/js/lib/connection-notice.js';
import { TABLES } from '../public/js/ui-strings.js';

function fakeDoc() {
  const doc = new EventTarget();
  doc.visibilityState = 'visible';
  const kids = [];
  doc.body = {
    appendChild(el) { el.parentNode = doc.body; kids.push(el); return el; },
    kids,
  };
  doc.createElement = (tag) => {
    const el = {
      tagName: tag, className: '', textContent: '', dataset: {}, attrs: {},
      setAttribute(k, v) { this.attrs[k] = v; },
      remove() { const i = kids.indexOf(this); if (i >= 0) kids.splice(i, 1); },
    };
    return el;
  };
  return doc;
}

function fakeTimers() {
  let next = 1;
  const live = new Map();
  return {
    setTimer: (fn, ms) => { const id = next++; live.set(id, { fn, ms }); return id; },
    clearTimer: (id) => { live.delete(id); },
    /** Fire every timer of this length that is pending now. */
    fire(ms) { for (const [id, t] of [...live]) if (t.ms === ms) { live.delete(id); t.fn(); } },
    count: () => live.size,
  };
}

const settle = () => new Promise((r) => setImmediate(r));
const pills = (doc) => doc.body.kids.filter((k) => k.className === 'connection-notice');

test('losing the connection shows the pill at once, without a scan; getting it back clears it', async () => {
  const doc = fakeDoc(); const win = new EventTarget(); const nav = { onLine: true }; const tm = fakeTimers();
  let up = true;
  const n = startConnectionNotice({ doc, win, nav, text: 'No connection', probe: () => (up ? Promise.resolve() : Promise.reject(new Error('net'))), ...tm });
  await settle();
  assert.equal(pills(doc).length, 0, 'connected at start: no pill');

  nav.onLine = false; up = false;
  win.dispatchEvent(new Event('offline'));
  assert.equal(pills(doc).length, 1, 'the offline event alone shows it');
  assert.equal(pills(doc)[0].textContent, 'No connection');
  assert.equal(pills(doc)[0].attrs.role, 'status');

  nav.onLine = true; up = true;
  win.dispatchEvent(new Event('online'));
  await settle();
  assert.equal(pills(doc).length, 0, 'back online and the server answers: cleared');
  n.stop();
});

test('Wi-Fi with no internet (onLine stays true): the server question finds it, and its answer clears it', async () => {
  const doc = fakeDoc(); const win = new EventTarget(); const nav = { onLine: true }; const tm = fakeTimers();
  let up = true;
  const n = startConnectionNotice({ doc, win, nav, text: () => 'x', probe: () => (up ? Promise.resolve() : Promise.reject(new Error('net'))), probeMs: 60_000, timeoutMs: 8_000, ...tm });
  await settle();
  assert.equal(n.showing, false);

  up = false;
  tm.fire(60_000);
  await settle();
  assert.equal(n.showing, true, 'the minute check saw no answer');

  up = true;
  tm.fire(60_000);
  await settle();
  assert.equal(n.showing, false, 'the next answer clears it');
  n.stop();
});

test('a server that never answers counts as no connection once the wait runs out; a "busy" answer counts as connected', async () => {
  const doc = fakeDoc(); const win = new EventTarget(); const tm = fakeTimers();
  const n = startConnectionNotice({ doc, win, nav: { onLine: true }, text: 'x', probe: () => new Promise(() => {}), timeoutMs: 8_000, ...tm });
  await settle();
  assert.equal(n.showing, false, 'still waiting');
  tm.fire(8_000);
  await settle();
  assert.equal(n.showing, true, 'gave up waiting');
  n.stop();

  const doc2 = fakeDoc(); const tm2 = fakeTimers();
  const busy = startConnectionNotice({ doc: doc2, win: new EventTarget(), nav: { onLine: true }, text: 'x', probe: () => Promise.resolve({ status: 503 }), ...tm2 });
  await settle();
  assert.equal(busy.showing, false);
  busy.stop();
});

test('in the background no minute check runs; stop() removes the pill, the timers and every listener', async () => {
  const doc = fakeDoc(); const win = new EventTarget(); const tm = fakeTimers();
  let asked = 0;
  const n = startConnectionNotice({ doc, win, nav: { onLine: true }, text: 'x', probe: () => { asked++; return Promise.resolve(); }, ...tm });
  await settle();
  assert.equal(asked, 1);
  doc.visibilityState = 'hidden';
  doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(tm.count(), 0, 'no timer while hidden');
  doc.visibilityState = 'visible';
  doc.dispatchEvent(new Event('visibilitychange'));
  await settle();
  assert.equal(asked, 2, 'asks again on coming back to the front');

  win.dispatchEvent(new Event('offline'));
  assert.equal(n.showing, true);
  n.stop();
  assert.equal(pills(doc).length, 0);
  assert.equal(tm.count(), 0);
  win.dispatchEvent(new Event('offline'));
  assert.equal(pills(doc).length, 0, 'no listener left after stop');
});

test('the words exist in English and French', () => {
  assert.match(TABLES.en.offline_notice, /connection/i);
  assert.match(TABLES.fr.offline_notice, /connexion/i);
});
