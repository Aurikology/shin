/**
 * The second tap of a double tap on a switch is the same wish, not its opposite (2026-12-26): "Mark as bought" tapped twice in a
 * hurry was on and off again. One guard per screen; `again(key)` is true for a repeat on the same switch within DOUBLE_TAP_MS.
 * Not for the number pad or steppers, where two quick taps are two.
 */
export const DOUBLE_TAP_MS = 350;

export function createDoubleTap({ ms = DOUBLE_TAP_MS, now = () => Date.now() } = {}) {
  let last = null;
  return {
    again(key) {
      const at = now();
      const repeat = last !== null && last.key === key && at - last.at >= 0 && at - last.at < ms;
      last = { key, at }; // a third and fourth quick tap are the same wish too
      return repeat;
    },
  };
}
