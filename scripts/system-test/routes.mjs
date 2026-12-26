/**
 * One good request per route, and what may come back. A route in inventory.mjs with no row here stays "never run", so a
 * new route cannot be forgotten. `d` is the device the test owns, `scan` a scan it made.
 *   device  where the device id travels, when the route acts for one phone: another phone's request must be refused
 */
const FRAME = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const get = (path, ok = [200]) => ({ method: 'GET', path, ok });
const post = (path, body, ok = [200], device = 'body') => ({ method: 'POST', path, body, ok, device });

export const ROUTES = Object.freeze({
  '/api/app-status': () => get('/api/app-status'),
  '/api/attribution': () => get('/api/attribution'),
  '/api/catalogue': () => get('/api/catalogue'),
  '/api/categories': () => get('/api/categories'),
  '/api/scenarios': () => get('/api/scenarios'),
  '/api/health': () => get('/api/health'),
  '/api/latency': () => get('/api/latency', [404]),
  '/api/pack': () => get('/api/pack?scope=grocery', [200, 204, 304, 404, 503]),
  '/api/pack-version': () => get('/api/pack-version?scope=grocery', [200, 404, 503]),
  '/api/search': () => get('/api/search?q=milk&limit=3'),
  '/api/store-chains': () => get('/api/store-chains?country=CA', [200, 400]),
  '/api/stores': () => get('/api/stores?cell=43.65,-79.38'),
  '/api/quota': (c) => ({ ...get(`/api/quota?deviceId=${c.d}`), device: 'query' }),
  '/api/referral': (c) => ({ ...get(`/api/referral?deviceId=${c.d}`), device: 'query' }),
  // The code of a second phone, made for this request (run-routes.mjs friend): using it is the one good request.
  '/api/referral/redeem': (c) => post('/api/referral/redeem', { deviceId: c.d, code: c.friend }),
  '/api/scans': (c) => ({ ...get(`/api/scans?deviceId=${c.d}`), device: 'query' }),
  '/api/consent': (c) => post('/api/consent', { deviceId: c.d, accepted: true }),
  '/api/client-error': () => post('/api/client-error', { message: 'test error', build: 'test', kind: 'error' }, [200], null),
  '/api/event': (c) => post('/api/event', { deviceId: c.d, type: 'system_test', payload: { n: 1 } }),
  '/api/events/batch': (c) => ({ ...post('/api/events/batch', { events: [{ deviceId: c.d, type: 'system_test', payload: {} }] }), dropsInstead: true }),
  '/api/correction': (c) => post('/api/correction', { clientId: `c${c.n}`, deviceId: c.d, scanId: c.scan, name: 'Milk 2 L' }),
  '/api/identify': (c) => post('/api/identify', { deviceId: c.d, gtin: c.gtin }, [200, 402]),
  '/api/identify/demo': (c) => post('/api/identify/demo', { deviceId: c.d }),
  '/api/identify/pack': (c) => post('/api/identify/pack', { deviceId: c.d, frame: FRAME }, [403]),
  // It answers without reading the body: photographs are not sent to a model.
  '/api/identify/photo': (c) => ({ ...post('/api/identify/photo', { deviceId: c.d, frame: FRAME }, [200], null), ignoresBody: true }),
  '/api/match-text': (c) => post('/api/match-text', { deviceId: c.d, lines: ['Kraft Dinner', '225 g'] }, [200, 404]),
  '/api/price': (c) => post('/api/price', { deviceId: c.d, gtin: c.gtin }, [200, 402]),
  '/api/words': (c) => post('/api/words', { deviceId: c.d, lines: ['KETTLE', '1.7 L', `row ${c.n}`, '$24.99'], countryCode: 'CA', region: 'Ontario' }),
  '/api/scan-call': (c) => post('/api/scan-call', { deviceId: c.d, scanId: c.scan, call: 'fair', beforeVerdict: true }),
  '/api/scan-pick': (c) => post('/api/scan-pick', { deviceId: c.d, scanId: c.scan, code: c.gtin, source: 'list' }),
  '/api/scan-price': (c) => post('/api/scan-price', { deviceId: c.d, scanId: c.scan, priceCents: 499 }),
  '/api/scan-rating': (c) => post('/api/scan-rating', { deviceId: c.d, scanId: c.scan, rating: 'up' }, [200, 400]),
  '/api/scan-rating/delete': (c) => post('/api/scan-rating/delete', { deviceId: c.d, scanId: c.scan }),
  '/api/scan/ID/outcome': (c) => post(`/api/scan/${c.scan}/outcome`, { deviceId: c.d, outcome: 'bought_here' }, [200]),
  '/api/shelf/frame': (c) => post('/api/shelf/frame', { deviceId: c.d, frame: FRAME }, [204, 400, 403, 404]),
  '/api/shutter/frame': () => post('/api/shutter/frame', { frame: FRAME }, [204, 404], null),
  '/api/admin/': () => get('/api/admin/devices', [401, 403, 404]),
});

/** A barcode with a right check digit that no catalogue holds, a new one each time. */
export function unknownGtin(n) {
  const twelve = `8999${String(Date.now() % 1e6).padStart(6, '0')}${String(n % 100).padStart(2, '0')}`;
  const sum = [...twelve].reduce((a, ch, i) => a + Number(ch) * (i % 2 ? 3 : 1), 0);
  return twelve + String((10 - (sum % 10)) % 10);
}

/**
 * The routes that call an outside service: the requests that make them do it, and the services that must be SEEN called in
 * each broken state. Every other route must be seen calling nothing.
 */
const CA = { market: 'Canada', countryCode: 'CA', currency: 'CAD' };
export const CALLERS = Object.freeze({
  '/api/identify': { hosts: ['api.anthropic.com', 'api.revenuecat.com', 'world.openfoodfacts.org'], requests: (c) => [
    post('/api/identify', { deviceId: c.d, gtin: '0068100058611', ...CA }),
    post('/api/identify', { deviceId: c.d, gtin: unknownGtin(c.n), ...CA }),
    post('/api/identify', { deviceId: c.d, text: `Zwilling espresso machine ${c.n}`, ...CA }),
  ] },
  '/api/price': { hosts: ['api.anthropic.com'], requests: (c) => [post('/api/price', { deviceId: c.d, text: `Zwilling espresso machine ${c.n}`, ...CA })] },
  '/api/words': { hosts: ['api.anthropic.com'], requests: (c) => [post('/api/words', { deviceId: c.d, lines: ['ZWILLING', 'ESPRESSO MACHINE', `row ${c.n}`], ...CA })] },
  '/api/quota': { hosts: ['api.revenuecat.com'], requests: (c) => [get(`/api/quota?deviceId=${c.d}`)] },
  '/api/stores': { hosts: ['overpass-api.de'], requests: (c) => [get(`/api/stores?cell=${(43 + (c.n % 90) / 10).toFixed(2)},${(-79 - (c.n % 7) / 10).toFixed(2)}`)] },
});

/** Values that break parsers, queries and renderers. Put in every field of a route's body and every query value. */
export const HOSTILE = Object.freeze([
  '', ' ', '\u0000', '�\ud800', "' OR 1=1 --", '"; DROP TABLE scan; --', '<script>alert(1)</script>', '../../../../etc/passwd', '%00', '%s%n', '${7*7}',
  '__proto__', 'constructor', '‮evil', 'a'.repeat(10_000), '👩‍👩‍👧‍👦'.repeat(50), '0', '-1', '9'.repeat(400), '1e999', 'NaN', 'null',
]);
export const HOSTILE_VALUES = Object.freeze([null, true, 0, -1, 1e308, 2 ** 53, [], {}, [[[[]]]], { __proto__: { x: 1 } }, ['a', 1, null], { toString: 1, length: -1 }]);

/** Text no answer may carry: a stack, a path on our machine, a query, or a key. */
export const LEAK = /\bat [^\n]{1,80}\.(?:ts|js|mjs):\d+|\/opt\/pexi|\/var\/lib\/pexi|\/etc\/pexi|[A-Z]:\\\\|SQLITE_|no such (?:table|column)|sk-ant-|syntax error near|node_modules/;
