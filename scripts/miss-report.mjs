#!/usr/bin/env node
/**
 * WHERE A PRESS ENDS WITH NO PRICE (Jamin 2026-12-26, RULINGS "What people expect of Pexi matches what it does, and a
 * press with no answer is planned for"). READ-ONLY. Run weekly: the products on top are the next ones to add.
 *
 *   node scripts/miss-report.mjs --db <copy of scans.db> [--from 2026-12-20] [--to 2026-12-26] [--json]
 *   SHIN_ADMIN_TOKEN=... node scripts/miss-report.mjs --live [--from ...] [--to ...]
 *
 * Same phones left out as scripts/funnel-report.mjs: `probe-*`, our own test phones, demo scans. Default: the last 7 days.
 *
 *   endings      every press that ended with no price, by what the shopper was told (event miss_shown, build 22 on)
 *   press again  after such a press, the share who pressed Check price again within 2 minutes. The number to watch: the
 *                rest gave up on it
 *   products     what was scanned or read, for something for sale Pexi could not name or price, most phones first
 */
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveRange, fileQuery, liveQuery, TEST_DEVICES, SYNTHETIC_QUERIES } from './funnel-report.mjs';

const list = (xs) => xs.map((x) => `'${x}'`).join(', ');
const real = `device_id NOT LIKE 'probe-%' AND device_id NOT IN (${list(TEST_DEVICES)}) AND device_id NOT IN (SELECT device_id FROM scan WHERE kind = 'text' AND lower(trim(query_text)) IN (${list(SYNTHETIC_QUERIES)}))`;

/** The dates are checked by `resolveRange`, so nothing free-typed reaches the SQL. */
export const endingsSql = ({ from, toExclusive }) => `
SELECT CASE WHEN json_valid(m.payload) THEN json_extract(m.payload, '$.ending') END AS ending,
       COUNT(*) AS n, COUNT(DISTINCT m.device_id) AS phones,
       SUM(EXISTS (SELECT 1 FROM event e WHERE e.device_id = m.device_id AND e.type = 'barcode_scan_pressed'
                   AND julianday(e.created_at) > julianday(m.created_at) AND julianday(e.created_at) <= julianday(m.created_at) + 2.0 / 1440)) AS again
FROM event m WHERE m.type = 'miss_shown' AND m.${real} AND m.created_at >= '${from}' AND m.created_at < '${toExclusive}'
GROUP BY 1 ORDER BY n DESC, ending`;

export const productsSql = ({ from, toExclusive }) => `
SELECT replace(COALESCE(NULLIF(trim(query_text), ''), resolved_code), char(10), ' / ') AS what, failure_class AS why,
       COUNT(*) AS n, COUNT(DISTINCT device_id) AS phones
FROM scan WHERE ${real} AND is_demo = 0 AND outcome = 'refused' AND failure_class IN ('not_in_catalogue', 'no_price')
  AND scanned_at >= '${from}' AND scanned_at < '${toExclusive}'
  AND COALESCE(NULLIF(trim(query_text), ''), resolved_code) IS NOT NULL
GROUP BY lower(what), why ORDER BY phones DESC, n DESC, what LIMIT 25`;

export async function missReport(query, { from, to, now = new Date() } = {}) {
  const end = to ?? now.toISOString().slice(0, 10);
  const range = resolveRange({ from: from ?? new Date(Date.parse(`${end}T00:00:00Z`) - 6 * 86_400_000).toISOString().slice(0, 10), to: end, now });
  try {
    return { range, endings: await query(endingsSql(range)), products: await query(productsSql(range)) };
  } finally {
    query.close?.();
  }
}

export function formatMisses({ range, endings, products }) {
  const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : 'none');
  const total = endings.reduce((a, e) => a + e.n, 0);
  const again = endings.reduce((a, e) => a + e.again, 0);
  return [
    `Presses with no price, ${range.from} to ${range.to} (UTC days). Our own test phones are left out.`,
    `  ${total} in all; pressed again within 2 minutes: ${pct(again, total)} (${again} of ${total})`,
    ...endings.map((e) => `  ${String(e.ending ?? 'unknown').padEnd(14)}${String(e.n).padStart(5)}  on ${e.phones} phone(s), pressed again ${pct(e.again, e.n)}`),
    '',
    'Products to add first (for sale, and Pexi had no name or no price):',
    ...(products.length ? products.map((p) => `  ${String(p.phones).padStart(3)} phone(s) ${String(p.n).padStart(4)}x  ${p.why === 'no_price' ? 'no price' : 'no name '}  ${String(p.what).slice(0, 100)}`) : ['  none']),
  ].join('\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try {
    const argv = process.argv.slice(2);
    const val = (k) => { const i = argv.indexOf(k); return i < 0 ? undefined : argv[i + 1]; };
    const token = process.env.SHIN_ADMIN_TOKEN?.trim();
    let query;
    if (argv.includes('--live')) {
      if (!token) throw new Error('--live needs SHIN_ADMIN_TOKEN in your shell');
      query = liveQuery({ origin: val('--origin') ?? 'https://relay.anjiawenda.com', token });
    } else if (val('--db')) query = fileQuery(val('--db'));
    else throw new Error('give --db <scans.db> (a read-only copy) or --live');
    const report = await missReport(query, { from: val('--from'), to: val('--to') });
    console.log(argv.includes('--json') ? JSON.stringify(report) : formatMisses(report));
  } catch (e) {
    console.error(`miss-report: ${e.message}`);
    process.exit(1);
  }
}
