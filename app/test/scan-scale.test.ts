/**
 * A scan may not get slower because Pexi holds more prices. D-295, D-308 and the 2026-12-02 load test were all one
 * bug: a query on the scan path that read the whole price table, invisible with a small one and 120 to 480 ms of the
 * server's only thread with two million rows. So the same server is asked the same scans over a small table and over
 * a large one whose extra rows have nothing to do with the product. A stopwatch limit would move with the machine;
 * the difference between the two does not.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer, type AddressInfo } from 'node:net';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { openPrices } from '../../price/src/store.ts';
import { openCatalogue, rebuildFts } from '../../catalogue/src/schema.ts';

const APP = fileURLToPath(new URL('..', import.meta.url));
const SMALL = 2_000;
const LARGE = 400_000;
/**
 * How many times longer the large table may make it, so the machine's own speed does not count. Measured 2026-12-03 on
 * the PC: preview 1.6 times now, 22 on 6a7c45a; scan 2 times now (10 before D-315),
 * 56 on 6a7c45a. Never raise one to let a change through.
 */
const MAY_GROW = { preview: 6, scan: 5 } as const;
const today = new Date().toISOString().slice(0, 10);

function withCheck(body: string): string {
  let sum = 0;
  for (let i = 0; i < body.length; i += 1) sum += Number(body[body.length - 1 - i]) * (i % 2 === 0 ? 3 : 1);
  return body + String((10 - (sum % 10)) % 10);
}
const CODES = Array.from({ length: 12 }, (_, i) => withCheck(`0068100${String(90000 + i)}`));

function makePrices(path: string, rows: number): void {
  const db = openPrices(path);
  // Only products without a shop price are scanned: a price found early would end the search the defect was in. A third of
  // the filler has a barcode, a third only the seller's page barcode, a third none.
  db.exec('PRAGMA synchronous = OFF');
  db.prepare(`WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i + 1 < ?)
    INSERT INTO observation (code, seller, seller_sku, seller_name, price_cents, kind, currency, country, region, join_method, seen_on, store_name, page_gtin)
    SELECT CASE i % 3 WHEN 0 THEN printf('07%011d', i) END, 'filler', 's' || i, 'Item ' || i, 499, 'regular', 'CAD', 'CA', 'ON',
      CASE i % 3 WHEN 0 THEN 'gtin' ELSE 'unjoined' END, ?, 'A shop', CASE i % 3 WHEN 1 THEN printf('08%011d', i) END FROM n`).run(rows, today);
  db.close();
}

function makeCatalogue(path: string): void {
  const db = openCatalogue(path);
  const insert = db.prepare(`INSERT INTO product (code, name, name_en, name_fr, brands, quantity, size_value,
      size_unit, category_path, leaf_category, allergens, sold_in_canada, source) VALUES (?,?,?,NULL,?,?,?,?,?,?,'[]',1,'test')`);
  for (const [i, c] of CODES.entries()) insert.run(c, `Peanut Butter ${i}`, `Peanut Butter ${i}`, 'Kraft', '1 kg', 1000, 'g', '["en:spreads","en:peanut-butters"]', 'en:peanut-butters');
  rebuildFts(db);
  db.close();
}

const freePort = () => new Promise<number>((resolve, reject) => {
  const s = createServer();
  s.on('error', reject);
  s.listen(0, '127.0.0.1', () => { const { port } = s.address() as AddressInfo; s.close(() => resolve(port)); });
});

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;

/** The middle time of a name preview and of a full scan over the products, once the server has settled. */
async function timed(rows: number): Promise<{ preview: number; scan: number }> {
  const dir = mkdtempSync(join(tmpdir(), 'shin-scan-scale-'));
  makePrices(join(dir, 'prices.db'), rows);
  makeCatalogue(join(dir, 'catalogue.db'));
  const port = await freePort();
  const env: NodeJS.ProcessEnv = { PATH: process.env.PATH, PORT: String(port), NODE_OPTIONS: '', SystemRoot: process.env.SystemRoot, TEMP: dir, TMP: dir, TMPDIR: dir,
    SHIN_DATA_DIR: dir, SHIN_PRICES: join(dir, 'prices.db'), SHIN_CATALOGUE: join(dir, 'catalogue.db'), SHIN_CATALOGUE_FIRST: '1',
    SHIN_FREE_SCANS_PER_WEEK: '100000', SHIN_FREE_SCANS_PER_IP_DAY: '100000', SHIN_VECTORS: 'off' };
  for (const f of ['SCANS', 'GAPS', 'CORRECTIONS', 'REPEAT_CACHE']) env[`SHIN_${f}`] = join(dir, `${f.toLowerCase()}.db`);
  env.SHIN_PHOTOS = join(dir, 'photos');
  env.SHIN_RANGE_ASK_STORE_PATH = join(dir, 'range-ask.json');
  const child = spawn(process.execPath, ['--no-warnings', 'server.ts'], { cwd: APP, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  child.stdout.on('data', (d) => { out = (out + d).slice(-4000); });
  child.stderr.on('data', (d) => { out = (out + d).slice(-4000); });
  try {
    const base = `http://127.0.0.1:${port}`;
    for (let i = 0; ; i += 1) {
      if (await fetch(`${base}/api/health`).then((r) => r.ok, () => false)) break;
      assert.ok(i < 240 && child.exitCode === null, `the server never answered: ${out.slice(-600)}`);
      await new Promise((r) => setTimeout(r, 250));
    }
    const ask = async (path: string): Promise<number> => {
      const t0 = performance.now();
      const r = await fetch(`${base}${path}`, { headers: { 'x-shin-device': 'scan-scale', 'x-shin-device-key': 'k'.repeat(32) } });
      const text = await r.text();
      assert.equal(r.status, 200, `${path}: ${r.status} ${text.slice(0, 200)}`);
      assert.match(text, /Peanut Butter/, `${path} did not name the product, so it did not reach the prices: ${text.slice(0, 200)}`);
      return performance.now() - t0;
    };
    // The first passes run while the server still builds its price pools. Passes go on until none has been quicker for
    // four in a row, and the quickest counts: what is left is the cost of a scan, not of the start or of a busy machine.
    const best = { preview: Infinity, scan: Infinity };
    for (let pass = 0, stale = 0; pass < 80 && stale < 4; pass += 1) {
      const got = { preview: [] as number[], scan: [] as number[] };
      for (const c of CODES) {
        got.preview.push(await ask(`/api/identify?gtin=${c}&preview=1&countryCode=CA`));
        got.scan.push(await ask(`/api/identify?gtin=${c}&deviceId=scan-scale&countryCode=CA`));
      }
      const now = { preview: median(got.preview), scan: median(got.scan) };
      stale = now.scan < best.scan * 0.9 || now.preview < best.preview * 0.9 ? 0 : stale + 1;
      best.preview = Math.min(best.preview, now.preview);
      best.scan = Math.min(best.scan, now.scan);
    }
    return best;
  } finally {
    child.kill('SIGKILL');
    if (child.exitCode === null && child.signalCode === null) await new Promise((r) => child.once('exit', r));
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* Windows may still hold the file */ }
  }
}

test('a scan over 400,000 prices costs about what it costs over 2,000', { timeout: 480_000 }, async (t) => {
  let small = await timed(SMALL);
  let large = await timed(LARGE);
  // A busy machine can land on one side only (D-327, red twice and green once on one PC). A scan that reads the whole table is slow every time.
  if ((['preview', 'scan'] as const).some((k) => large[k] >= small[k] * MAY_GROW[k])) {
    t.diagnostic(`measured again: preview ${small.preview.toFixed(1)} to ${large.preview.toFixed(1)} ms, scan ${small.scan.toFixed(1)} to ${large.scan.toFixed(1)} ms`);
    small = await timed(SMALL);
    large = await timed(LARGE);
  }
  t.diagnostic(`preview ${small.preview.toFixed(1)} to ${large.preview.toFixed(1)} ms, scan ${small.scan.toFixed(1)} to ${large.scan.toFixed(1)} ms`);
  for (const kind of ['preview', 'scan'] as const) {
    assert.ok(large[kind] < small[kind] * MAY_GROW[kind], `a ${kind} takes ${small[kind].toFixed(1)} ms with ${SMALL} prices and ${large[kind].toFixed(1)} ms with ${LARGE}: something on its path reads the whole table`);
  }
});
