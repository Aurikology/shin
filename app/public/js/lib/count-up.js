/**
 * Count a number up from zero when a screen opens (Cal AI ledger C8, 2026-12-09: Cal AI's big numbers
 * roll up to their value; a still number reads as a label, a moving one as a result).
 *
 * The final text is in the page from the start (screen readers, tests and a page with no animation
 * frame all get the real value); the roll only rewrites it during the frames and always lands on the
 * exact final text. Skipped when the phone asks for reduced motion.
 */

const DURATION = 600;

/** Ease out: fast start, slow landing. */
function ease(p) { return 1 - (1 - p) ** 3; }

/**
 * @param {Element} el     the element whose text is the number
 * @param {number} target  the final value: a count, never money (DESIGN.md section 6)
 * @param {(n: number) => string} format  value to text; format(target) is the final text
 * @param {{ raf?: Function, now?: () => number, reduced?: boolean }} [env]  injected in tests
 */
export function countUp(el, target, format, env = {}) {
  if (!el) return;
  const final = format(target);
  const raf = env.raf ?? globalThis.requestAnimationFrame;
  const now = env.now ?? (() => globalThis.performance?.now?.() ?? Date.now());
  const reduced = env.reduced ?? globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
  if (!raf || reduced || !(target > 0)) { el.textContent = final; return; }
  const t0 = now();
  const step = () => {
    const p = Math.min(1, (now() - t0) / DURATION);
    el.textContent = p >= 1 ? final : format(Math.round(target * ease(p)));
    if (p < 1) raf(step);
  };
  el.textContent = format(0);
  raf(step);
}
