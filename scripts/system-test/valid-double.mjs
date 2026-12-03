/**
 * The outside world answering WITH VALID DATA (the previous double only ever failed, so a job killed "half way" was killed while it
 * waited, before any write). Preloaded with --import. Hosts: api.kroger.com (token, locations, products), prices.openfoodfacts.org
 * (pages of prices), hc-ping.com / ntfy.sh (accepted). Every other host and every other mode go to net-double-keep.mjs, which
 * answers in the failing mode named by VD_MODE (down, slow, garbage, limited, rejected). The host is written to VD_LOG.
 *   VD_MODE=ok (default)   VD_OP_PAGES pages per currency for openprices (default 60)
 */
import { appendFileSync } from 'node:fs';

process.env.SYSTEM_TEST_NET = process.env.VD_MODE && process.env.VD_MODE !== 'ok' ? process.env.VD_MODE : 'down';
process.env.SYSTEM_TEST_NET_LOG = process.env.VD_LOG ?? '';
await import('./net-double-keep.mjs');
const faulty = globalThis.fetch;
const MODE = process.env.VD_MODE ?? 'ok';
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });

function valid(u, init) {
  if (u.hostname === 'api.kroger.com') {
    if (u.pathname.endsWith('/token')) return json({ access_token: 'made-up-token', expires_in: 1800, token_type: 'bearer' });
    if (u.pathname.endsWith('/locations')) {
      const zip = u.searchParams.get('filter.zipCode.near') ?? '00000';
      return json({ data: [1, 2, 3].map((n) => ({ locationId: `${zip}${n}`.padStart(8, '0'), chain: 'KROGER', name: `Made up store ${n}`, address: { addressLine1: '1 Test St', city: 'Testville', state: 'OH', zipCode: zip } })) });
    }
    if (u.pathname.endsWith('/products')) {
      let ids = (u.searchParams.get('filter.productId') ?? '').split(',').filter(Boolean);
      if (!ids.length && typeof init?.body === 'string') { try { ids = JSON.parse(init.body).productIds ?? []; } catch { /* none */ } }
      return json({ data: ids.map((id, i) => ({ productId: id, upc: id, brand: 'Made up', description: `Item ${id}`, items: [{ itemId: id, price: { regular: 2.49 + (i % 7), promo: 0 }, size: '1 ea', soldBy: 'unit' }] })) });
    }
  }
  if (u.hostname === 'prices.openfoodfacts.org') {
    const page = Number(u.searchParams.get('page') ?? 1); const cur = u.searchParams.get('currency') ?? 'CAD'; const pages = Number(process.env.VD_OP_PAGES ?? 60);
    const items = Array.from({ length: 100 }, (_, i) => ({
      id: (cur === 'CAD' ? 50_000_000 : 60_000_000) + page * 1000 + i, product_code: String(5_000_000_000_000 + page * 1000 + i), product_name: `Made up ${page}-${i}`,
      product: { product_name: 'Made up', brands: 'B', image_url: null }, price: 1 + (i % 9) + 0.25, price_is_discounted: i % 10 === 0, price_without_discount: i % 10 === 0 ? 11.5 : null,
      price_per: null, currency: cur, date: '2026-11-30', location_id: null, location_osm_id: null, location: null,
    }));
    return json({ items, page, pages, total: pages * 100 });
  }
  if (u.hostname === 'catalogue.data.gov.bc.ca') {
    return json({ result: { resources: [{ format: 'CSV', url: 'https://catalogue.data.gov.bc.ca/files/bc_liquor_store_product_price_list_june_2026.csv', last_modified: '2026-06-15' }] } });
  }
  if (u.hostname === 'hc-ping.com' || u.hostname === 'ntfy.sh') return new Response('OK', { status: 200 });
  return null;
}

globalThis.fetch = async (input, init) => {
  const u = new URL(typeof input === 'string' ? input : (input.url ?? String(input)));
  if (MODE === 'ok' && u.hostname !== '127.0.0.1' && u.hostname !== 'localhost') {
    if (process.env.VD_LOG) try { appendFileSync(process.env.VD_LOG, `ok ${u.hostname}\n`); } catch { /* courtesy */ }
    if (process.env.VD_LOG && (u.hostname === 'hc-ping.com' || u.hostname === 'ntfy.sh') && typeof init?.body === 'string') { try { appendFileSync(process.env.VD_LOG, `body ${init.body.replace(/\n/g, ' ')}\n`); } catch { /* courtesy */ } }
    const a = valid(u, init);
    if (a) return a;
  }
  return faulty(input, init);
};
