/**
 * Preloaded into a server copy (--import): every call to the outside goes here instead, in the state named by
 * SYSTEM_TEST_NET, and the host is written to SYSTEM_TEST_NET_LOG. Nothing leaves the machine, so nothing is spent.
 *   empty      404 with {}                     down      the connection fails
 *   slow       no answer for 120 s             garbage   200 with bytes that are not JSON
 *   dead       the real call, for a run whose network is blocked: the only mode that shows what slow names and sockets do
 *   limited    429                             rejected  401
 */
import { appendFileSync } from 'node:fs';

const MODE = process.env.SYSTEM_TEST_NET ?? 'down';
const LOG = process.env.SYSTEM_TEST_NET_LOG;

function answer(signal) {
  const json = (status, body) => new Response(body, { status, headers: { 'content-type': 'application/json' } });
  switch (MODE) {
    case 'empty': return json(404, '{}');
    case 'garbage': return json(200, '<html>\u0000� not json {{{');
    case 'limited': return json(429, '{"type":"error","error":{"type":"rate_limit_error","message":"slow down"}}');
    case 'rejected': return json(401, '{"type":"error","error":{"type":"authentication_error","message":"invalid x-api-key"}}');
    case 'slow': return new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new TypeError('fetch failed')), 120_000);
      t.unref?.();
      signal?.addEventListener('abort', () => { clearTimeout(t); reject(signal.reason ?? new DOMException('aborted', 'AbortError')); }, { once: true });
    });
    default: throw new TypeError('fetch failed');
  }
}

const real = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' ? input : (input.url ?? String(input)));
  if (url.hostname === '127.0.0.1' || url.hostname === 'localhost') return real(input, init);
  if (LOG) try { appendFileSync(LOG, `${MODE} ${url.hostname}\n`); } catch { /* the log is a courtesy */ }
  // A dead network, not a faked answer: only under a block on leaving the machine (names and connections then fail or hang as they really do).
  if (MODE === 'dead') return real(input, init);
  return answer(init?.signal ?? input?.signal);
};
