/**
 * The phone's status bar icons follow the screen under them.
 *
 * AND-8, Android emulator walk 2026-11-23: "The status bar over the camera is a light strip with
 * white icons, so the clock and battery cannot be read there." Nothing told Capacitor's SystemBars
 * plugin which icons to draw, so it drew them for the PHONE's light or dark setting. The camera is
 * black in both of Pexi's themes, and an explicit theme choice on Settings can differ from the
 * phone's, so the icons were wrong whenever the two disagreed.
 *
 * Capacitor's words, not ours: style 'DARK' means a dark background, so LIGHT icons; 'LIGHT' means
 * dark icons. On iOS the same call sets the status bar text colour.
 *
 * Old Android WebViews (under 140) also get the page padded below the status bar by Capacitor, and
 * that strip shows the window's own colour; this file cannot reach that, and current phones update
 * their WebView past it.
 */

const PLUGIN = 'SystemBars';
/** Screens whose top is dark whatever the theme. */
const ALWAYS_DARK = new Set(['camera']);
/** A pastel field is light in both themes: a verdict's ('field'), and the one Progress opens on. */
const ALWAYS_LIGHT = new Set(['field', 'progress']);
/** Last style sent, per window, so a theme or screen change sends one call and a repaint sends none. */
const lastSent = new WeakMap();

/** 'DARK' (light icons) or 'LIGHT' (dark icons) for this screen in this theme. */
export function systemBarStyle(screenId, theme) {
  if (ALWAYS_DARK.has(screenId)) return 'DARK';
  if (ALWAYS_LIGHT.has(screenId)) return 'LIGHT';
  return theme === 'light' ? 'LIGHT' : 'DARK';
}

function pluginOf(win) {
  try {
    const cap = win?.Capacitor;
    if (!cap || typeof cap.getPlatform !== 'function') return null;
    const platform = cap.getPlatform();
    if (platform !== 'ios' && platform !== 'android') return null;
    if (typeof cap.isPluginAvailable === 'function' && !cap.isPluginAvailable(PLUGIN)) return null;
    if (cap.Plugins?.[PLUGIN]) return cap.Plugins[PLUGIN];
    if (typeof cap.registerPlugin === 'function') return cap.registerPlugin(PLUGIN);
  } catch {
    /* no plugin */
  }
  return null;
}

/** Tells the native status bar which icons to draw. Never throws; a no-op in a browser. */
export async function syncSystemBars(win, screenId, theme) {
  const plugin = pluginOf(win);
  if (!plugin || typeof plugin.setStyle !== 'function') return;
  const style = systemBarStyle(screenId, theme);
  if (lastSent.get(win) === style) return;
  lastSent.set(win, style);
  try {
    await plugin.setStyle({ style });
  } catch (err) {
    lastSent.delete(win);
    console.error('status bar style fault:', err);
  }
}
