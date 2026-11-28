/**
 * Module-load hook used by outside-hook.mjs in replay mode: it shortens the one wait in the server that would make
 * a replay take hours. app/src/open-food-facts.ts asks Open Food Facts at most once per 5 s (OFF_MIN_GAP_MS); in a
 * replay nothing real is asked, so the wait is only dead time. Nothing else in the server is touched (an earlier
 * try at a faster global clock also shortened real timeouts, such as the catalogue worker's 5 s, and broke searches).
 * If the line is not found (the server's code moved), a warning is printed and the replay is just slower.
 */
export async function load(url, context, nextLoad) {
  const result = await nextLoad(url, context);
  if (!url.endsWith('/app/src/open-food-facts.ts') || result.source == null) return result;
  const gap = Number(process.env.E2E_OFF_GAP_MS || 0);
  if (!gap) return result;
  const text = String(result.source);
  const patched = text.replace(/const OFF_MIN_GAP_MS = [0-9_]+;/, `const OFF_MIN_GAP_MS = ${gap};`);
  if (patched === text) console.error('[e2e] warning: OFF_MIN_GAP_MS not found in open-food-facts.ts; replay keeps its 5 s spacing');
  return { ...result, source: patched };
}
