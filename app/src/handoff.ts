/**
 * D-313, approved 2026-12-04 ("go ahead"): no shopper waits for a cold server after a deploy.
 *
 * A restart empties the price caches, and building them again takes about 90 s; a scan in that time waited up to
 * about 20 s. The deploy (linux/deploy.mjs) now starts a BRIDGE first: a second copy of the same server
 * (pexi-bridge.service, SHIN_BRIDGE=1) that builds its caches before it opens the port, then shares the port with
 * the live server (SO_REUSEPORT, so the kernel hands each new connection to one of the two). Then the live server
 * restarts; while the bridge is answering, the new process also builds its caches before it opens the port. Then
 * the bridge stops. Every new connection in that time meets a warm server.
 *
 * Port sharing is on only where the unit file says so (SHIN_REUSE_PORT=1 in pexi-server.service and
 * pexi-bridge.service, never in pexi.env): a test server started by the deploy gate on the same port must still
 * fail to bind, not quietly take half the live traffic. Linux only; elsewhere Node refuses the option.
 */
import * as settings from '../../settings/src/index.ts';

/** This process is the bridge: warm before listening, run no background jobs (sweeps, folding, freeze watch). */
export function isBridge(env: NodeJS.ProcessEnv = process.env): boolean {
  return settings.SHIN_BRIDGE(env) === '1';
}

/** Whether this process binds with SO_REUSEPORT: only a unit file that asks, and only on Linux. */
export function reusePortHere(env: NodeJS.ProcessEnv = process.env, platform: string = process.platform): boolean {
  return platform === 'linux' && settings.SHIN_REUSE_PORT(env) === '1';
}

/**
 * The longest a server waits for its caches before opening the port anyway. A warm-up that hangs must not keep the
 * new server shut: the bridge's own unit stops it after ten minutes, so the port must be open well before.
 */
export const HANDOFF_WARM_CAP_MS = 240_000;

/** Is a bridge already answering on this port? Any failure is no: then this server opens at once, as before. */
export async function bridgeServing(
  port: number,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 1_500,
): Promise<boolean> {
  try {
    const res = await fetchImpl(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) return false;
    const body = (await res.json()) as { bridge?: unknown } | null;
    return body?.bridge === true;
  } catch {
    return false;
  }
}

/**
 * Should this server build its caches before opening the port? The bridge always does. The live server does only
 * when port sharing is on and a bridge is answering, so a crash restart with no bridge opens at once (a cold
 * answer beats no answer).
 */
export async function warmBeforeListening(
  port: number,
  env: NodeJS.ProcessEnv = process.env,
  platform: string = process.platform,
  probe: (port: number) => Promise<boolean> = bridgeServing,
): Promise<boolean> {
  if (isBridge(env)) return true;
  if (!reusePortHere(env, platform)) return false;
  return probe(port);
}
