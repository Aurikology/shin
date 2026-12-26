/**
 * The phone app's page never zooms (Jamin, 2026-12-25: "sometimes the ui zooms in and gets scaled weirdly";
 * his screenshot measures 1.03 times, panned up 26 px, the logo under the Dynamic Island).
 *
 * Two things zoom the page inside the iPhone wrapper, and neither can be undone by the shopper:
 *   - Capacitor switches the pinch recogniser off the moment a pinch BEGINS (WebViewDelegationHandler.swift,
 *     `scrollViewWillBeginZooming`), so two fingers brushing the glass leave the page a few percent large,
 *     with no pinch left to bring it back;
 *   - iOS zooms the page when a field under 16 px takes focus.
 * A maximum scale of 1 in the viewport tag stops both, and takes a page already zoomed back to 1.
 *
 * Only inside the wrapper. In a browser the page stays zoomable (R-18, test/ux/ux-b7-type.test.mjs), and in
 * the app larger text comes from the phone's own text size (lib/text-size.js).
 */
export function lockPageZoom(win = globalThis.window) {
  if (win?.Capacitor?.isNativePlatform?.() !== true) return false;
  const tag = win.document.querySelector('meta[name="viewport"]');
  if (!tag) return false;
  const content = tag.getAttribute('content') ?? '';
  if (!/maximum-scale/.test(content)) tag.setAttribute('content', `${content}, maximum-scale=1, user-scalable=no`);
  return true;
}
