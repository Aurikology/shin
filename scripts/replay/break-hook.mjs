/**
 * The planted fault for the replay's negative control: node --import scripts/replay/break-hook.mjs app/server.ts
 *
 * It makes /api/search answer "no result" (the candidates list emptied, band "miss"), the exact regression the
 * replay exists to catch. The replay starts a control server with this loaded and requires the comparison to call
 * those answers worse; if it does not, the run exits 3 and a pass from this tool would mean nothing.
 * Loaded only by scripts/replay/replay.mjs for the control server, never for a real candidate.
 */
import http from 'node:http';

const realEnd = http.ServerResponse.prototype.end;
http.ServerResponse.prototype.end = function patchedEnd(chunk, ...rest) {
  try {
    const url = this.req?.url ?? '';
    // the server answers with writeHead(status, {...}) then end(string), so the content type is not readable here: parse and see
    if (url.startsWith('/api/search') && typeof chunk === 'string') {
      const body = JSON.parse(chunk);
      if (body && Array.isArray(body.candidates)) {
        body.candidates = [];
        if ('band' in body) body.band = 'miss';
        chunk = JSON.stringify(body);
      }
    }
  } catch { /* not the answer to break: pass it on unchanged */ }
  return realEnd.call(this, chunk, ...rest);
};
