// The phone's status bar icons follow the screen under them (AND-8, 2026-11-29).
// Android emulator walk 2026-11-23: "The status bar over the camera is a light strip with white
// icons, so the clock and battery cannot be read there." Nothing told Capacitor's SystemBars which
// icons to draw, so they followed the phone's own light/dark setting, not the screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { systemBarStyle, syncSystemBars } from '../public/js/lib/system-bars.js';

test('the camera is black in both themes, so its status bar icons are light (style DARK)', () => {
  assert.equal(systemBarStyle('camera', 'light'), 'DARK');
  assert.equal(systemBarStyle('camera', 'dark'), 'DARK');
});

test('every other screen follows the theme in force: light ground, dark icons', () => {
  assert.equal(systemBarStyle('you', 'light'), 'LIGHT');
  assert.equal(systemBarStyle('you', 'dark'), 'DARK');
  assert.equal(systemBarStyle(undefined, 'light'), 'LIGHT');
});

/* Receipt design 2026-12-20: Progress opens on the violet field, pastel in both themes, so its icons stay dark. */
test('Progress opens on a pastel field in both themes, so its status bar icons are dark (style LIGHT)', () => {
  assert.equal(systemBarStyle('progress', 'light'), 'LIGHT');
  assert.equal(systemBarStyle('progress', 'dark'), 'LIGHT');
});

function fakeWin(platform, { available = true } = {}) {
  const calls = [];
  const plugin = { setStyle: async (o) => { calls.push(o); } };
  return {
    calls,
    Capacitor: {
      getPlatform: () => platform,
      isPluginAvailable: () => available,
      Plugins: { SystemBars: plugin },
    },
  };
}

test('in the native app it tells SystemBars, and only when the style changes', async () => {
  const win = fakeWin('android');
  await syncSystemBars(win, 'camera', 'light');
  await syncSystemBars(win, 'camera', 'light');
  await syncSystemBars(win, 'progress', 'light');
  assert.deepEqual(win.calls, [{ style: 'DARK' }, { style: 'LIGHT' }]);
});

test('in a browser, or a wrapper without the plugin, it does nothing and never throws', async () => {
  const web = fakeWin('web');
  await syncSystemBars(web, 'camera', 'light');
  assert.deepEqual(web.calls, []);
  const none = fakeWin('ios', { available: false });
  await syncSystemBars(none, 'camera', 'light');
  assert.deepEqual(none.calls, []);
  await syncSystemBars(undefined, 'camera', 'light');
});

test('a plugin that rejects is reported, not thrown', async () => {
  const win = fakeWin('android');
  win.Capacitor.Plugins.SystemBars.setStyle = async () => { throw new Error('boom'); };
  const errors = [];
  const orig = console.error;
  console.error = (...a) => errors.push(a.join(' '));
  try {
    await syncSystemBars(win, 'camera', 'dark');
  } finally {
    console.error = orig;
  }
  assert.equal(errors.length, 1);
});
