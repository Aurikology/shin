/** Loaded before the server under test: no call leaves this computer, and a baseline copy finds the lane's libraries. */
import http from 'node:http';
import https from 'node:https';
import { registerHooks } from 'node:module';
const local = (h) => /^(127\.0\.0\.1|localhost|\[?::1\]?)$/.test(String(h ?? 'localhost').replace(/:\d+$/, ''));
const no = (what) => { process.stderr.write(`[bench-guard] blocked ${what}\n`); throw new Error('bench: outside network is off'); };
const realFetch = globalThis.fetch;
globalThis.fetch = async (u, o) => { const h = new URL(typeof u === 'string' ? u : (u.url ?? u.href)).hostname; return local(h) ? realFetch(u, o) : no(h); };
for (const m of [http, https]) for (const f of ['request', 'get']) {
  const real = m[f];
  m[f] = function (o, ...r) { const h = typeof o === 'string' ? new URL(o).hostname : (o.hostname ?? o.host); return local(h) ? real.call(this, o, ...r) : no(h); };
}
process.on('message', (m) => { if (m === 'peak') process.send({ peakMb: Math.round(process.resourceUsage().maxRSS / 1024) }); });
process.channel?.unref();
const [BASE, LIBS] = [process.env.BENCH_ROOT, process.env.BENCH_LIBS];
registerHooks({
  resolve(spec, ctx, next) {
    if (BASE !== LIBS && ctx.parentURL?.startsWith(BASE) && !/^(\.|\/|node:|file:)/.test(spec)) return next(spec, { ...ctx, parentURL: ctx.parentURL.replace(BASE, LIBS) });
    return next(spec, ctx);
  },
});

if (process.env.BENCH_PROF) {
  const { Session } = await import('node:inspector');
  const { writeFileSync } = await import('node:fs');
  const s = new Session();
  s.connect();
  s.post('Profiler.enable');
  s.post('Profiler.setSamplingInterval', { interval: 1000 });
  s.post('Profiler.start');
  process.on('message', (name) => name !== 'peak' && s.post('Profiler.stop', (_e, r) => {
    writeFileSync(`${process.env.BENCH_PROF}-${name}.json`, JSON.stringify(r.profile));
    s.post('Profiler.start');
    process.send('ok');
  }));
  process.channel?.unref();
}
