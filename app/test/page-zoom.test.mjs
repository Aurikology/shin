/**
 * Jamin, 2026-12-25: "sometimes the ui zooms in and gets scaled weirdly". Inside the phone app the page is
 * held at scale 1; in a browser it stays zoomable. NOT verified here: a pinch on a real iPhone.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lockPageZoom } from '../public/js/lib/page-zoom.js';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const shipped = /<meta name="viewport" content="([^"]+)">/.exec(read('../public/index.html'))[1];

function windowWith(native) {
  let content = shipped;
  const tag = { getAttribute: () => content, setAttribute: (_, v) => { content = v; } };
  return {
    win: { Capacitor: native === null ? undefined : { isNativePlatform: () => native }, document: { querySelector: (s) => (s === 'meta[name="viewport"]' ? tag : null) } },
    content: () => content,
  };
}

test('inside the phone app the page cannot zoom, and the rest of the tag is kept', () => {
  const w = windowWith(true);
  assert.equal(lockPageZoom(w.win), true);
  assert.match(w.content(), /maximum-scale=1/);
  assert.match(w.content(), /user-scalable=no/);
  assert.ok(w.content().startsWith(shipped));
  lockPageZoom(w.win);
  assert.equal(w.content().match(/maximum-scale/g).length, 1, 'a second call added the limit twice');
});

test('in a browser the tag is untouched, so a person can still zoom', () => {
  for (const native of [null, false]) {
    const w = windowWith(native);
    assert.equal(lockPageZoom(w.win), false);
    assert.equal(w.content(), shipped);
  }
});

test('the app calls it at start, and the name field is not under the 16 px that makes iOS zoom', () => {
  assert.match(read('../public/js/main.js'), /^lockPageZoom\(\);/m);
  const rule = /\.textroute-form input \{[^}]*font-size: (\d+)px/.exec(read('../public/css/screens/camera.css'));
  assert.ok(Number(rule[1]) >= 16, `the name field is ${rule[1]} px`);
});
