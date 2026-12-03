/**
 * One place Pexi asks the phone where it is (D-298, 2026-12-02).
 *
 * In the iPhone app the page's own `navigator.geolocation` makes iOS ask twice: once as Pexi, and then
 * `"localhost" would like to use your current location`, the web view's address, again in later sessions. So
 * there the phone is asked through Capacitor's Geolocation plugin, which asks once, as Pexi, with the words in
 * Info.plist. Everywhere else (a browser, Android, an iPhone build made before the plugin) it is
 * `navigator.geolocation`, as before. The answer has the same shape either way, and a refusal is
 * `{ code: 1 }` either way (PERMISSION_DENIED).
 */

/** The native plugin on an iPhone, else null. Same lookup as haptics.js. */
function iphonePlugin(win) {
  const cap = win?.Capacitor;
  if (!cap || typeof cap.getPlatform !== 'function' || cap.getPlatform() !== 'ios') return null;
  if (typeof cap.isPluginAvailable === 'function' && !cap.isPluginAvailable('Geolocation')) return null;
  if (cap.Plugins?.Geolocation) return cap.Plugins.Geolocation;
  return typeof cap.registerPlugin === 'function' ? cap.registerPlugin('Geolocation') : null;
}

async function askIphone(plugin, options) {
  // Never rejects with anything but { code }, so a caller reads one shape.
  let allowed;
  try {
    allowed = await plugin.checkPermissions();
    if (allowed.location === 'prompt' || allowed.location === 'prompt-with-rationale') allowed = await plugin.requestPermissions();
  } catch {
    throw { code: 2 }; // the phone's location services are off altogether: not a refusal of Pexi
  }
  if (allowed.location !== 'granted') throw { code: 1 };
  try {
    return await plugin.getCurrentPosition({ enableHighAccuracy: false, timeout: options.timeout, maximumAge: options.maximumAge });
  } catch (err) {
    throw { code: err?.code === 'OS-PLUG-GLOC-0003' ? 1 : 2 };
  }
}

/** True when there is anything to ask. */
export function canAskPosition(win = globalThis) {
  return iphonePlugin(win) !== null || Boolean(win?.navigator?.geolocation?.getCurrentPosition);
}

/** A position, or a rejection with `code` (1 is a refusal). Never throws synchronously. */
export function askPosition(options, win = globalThis) {
  const plugin = iphonePlugin(win);
  if (plugin) return askIphone(plugin, options);
  return new Promise((resolve, reject) => {
    const geo = win?.navigator?.geolocation;
    if (!geo?.getCurrentPosition) reject({ code: 2 });
    else geo.getCurrentPosition(resolve, reject, options);
  });
}
