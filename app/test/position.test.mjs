/** D-298: the iPhone app asks for location as Pexi, never as "localhost". */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { askPosition, canAskPosition } from '../public/js/lib/position.js';

const ROOT = join(import.meta.dirname, '..', '..');
const read = (...p) => readFileSync(join(ROOT, ...p), 'utf8');
const HERE = { coords: { latitude: 44.2, longitude: -76.5, accuracy: 40 } };
const OPTS = { maximumAge: 1000, timeout: 500 };

/** A window with a web view geolocation that counts its calls, and the iPhone plugin when given. */
function phone({ platform = 'ios', status = 'granted', afterAsk = 'granted', has = true, fail = null, servicesOff = false } = {}) {
  const calls = { web: 0, asked: 0, got: 0 };
  const win = {
    navigator: { geolocation: { getCurrentPosition(ok) { calls.web++; ok(HERE); } } },
    Capacitor: {
      getPlatform: () => platform,
      isPluginAvailable: (n) => has && n === 'Geolocation',
      Plugins: {
        Geolocation: {
          checkPermissions: async () => { if (servicesOff) throw new Error('off'); return { location: status }; },
          requestPermissions: async () => { calls.asked++; return { location: afterAsk }; },
          getCurrentPosition: async () => { calls.got++; if (fail) throw fail; return HERE; },
        },
      },
    },
  };
  return { win, calls };
}

test('iPhone: the phone is asked through the plugin and the web view is never asked', async () => {
  const first = phone({ status: 'prompt' });
  assert.deepEqual(await askPosition(OPTS, first.win), HERE);
  assert.deepEqual(first.calls, { web: 0, asked: 1, got: 1 });
  const later = phone();
  await askPosition(OPTS, later.win);
  assert.deepEqual(later.calls, { web: 0, asked: 0, got: 1 }, 'already allowed: nothing is asked again');
});

test('iPhone: a refusal is code 1; location services off, or a slow fix, is not a refusal; the web view is not tried instead', async () => {
  for (const [p, code] of [
    [phone({ status: 'denied' }), 1],
    [phone({ status: 'prompt', afterAsk: 'denied' }), 1],
    [phone({ fail: { code: 'OS-PLUG-GLOC-0003' } }), 1],
    [phone({ fail: { code: 'OS-PLUG-GLOC-0010' } }), 2],
    [phone({ servicesOff: true }), 2],
  ]) {
    await assert.rejects(askPosition(OPTS, p.win), (e) => e.code === code);
    assert.equal(p.calls.web, 0);
  }
});

test('a browser, Android and an iPhone build without the plugin use the page as before', async () => {
  for (const p of [phone({ platform: 'web' }), phone({ platform: 'android' }), phone({ has: false })]) {
    assert.deepEqual(await askPosition(OPTS, p.win), HERE);
    assert.deepEqual(p.calls, { web: 1, asked: 0, got: 0 });
  }
  assert.equal(canAskPosition({ navigator: {} }), false);
  await assert.rejects(askPosition(OPTS, { navigator: {} }), (e) => e.code === 2);
});

test('no other file in the app calls the web view location directly', () => {
  const walk = (d) => readdirSync(d).flatMap((n) => {
    const f = join(d, n);
    if (statSync(f).isDirectory()) return n === 'vendor' ? [] : walk(f);
    return /\.(js|mjs)$/.test(n) ? [f] : [];
  });
  const bad = walk(join(ROOT, 'app', 'public', 'js')).filter((f) => !f.endsWith('position.js') && /geolocation\s*[?.]*\.\s*(getCurrentPosition|watchPosition)|\bgeo\??\.getCurrentPosition/.test(readFileSync(f, 'utf8')));
  assert.deepEqual(bad, []);
});

test('the iPhone build has the plugin; Android, which needs none, leaves it out and keeps every other one', () => {
  const deps = Object.keys(JSON.parse(read('native', 'package.json')).dependencies);
  assert.ok(deps.includes('@capacitor/geolocation'));
  assert.match(read('native', 'ios', 'App', 'Podfile'), /pod 'CapacitorGeolocation', :path => '\.\.\/\.\.\/node_modules\/@capacitor\/geolocation'/);
  const not = new Set(['@capacitor/android', '@capacitor/ios', '@capacitor/cli', '@capacitor/core', '@capacitor/geolocation']);
  const android = JSON.parse(read('native', 'capacitor.config.json')).android.includePlugins;
  assert.deepEqual([...android].sort(), deps.filter((d) => !not.has(d)).sort());
  assert.ok(existsSync(join(ROOT, 'native', 'package-lock.json')));
  assert.match(read('native', 'package-lock.json'), /node_modules\/@capacitor\/geolocation/);
});
