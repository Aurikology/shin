// scripts/price-split-popular.mts: where the shown price range comes from, on the most-scanned barcode lists.
//
// PC mail 20261127033416-pc-82eb10 job 1. Reads the lists from the coverage note's full table
// (notes/launch-readiness-2026-11-26/coverage-popular-2026-11-27.md: U = US raw, C = CA raw, u = US UPC, c = CA UPC)
// and asks each barcode through the live answer code (app/src/catalogue-first.ts) against the live databases,
// opened READ-ONLY. Nothing is written: no scan rows, no counts, no Claude call (no shopper or model deps are passed),
// and no live Open Food Facts lookup, so a code the catalogue lacks is answered only from price rows.
//
//   node scripts/price-split-popular.mts <coverage-note.md> <prices.db> <catalogue.db> [outdir]
//
// Per list: % of the shown range by basis group (own store prices, split by seller; cross_border; other_size;
// category estimate = category/department/fixed priors; no answer = no range in the shopper's currency).
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const [notePath, pricesPath, cataloguePath, outDir] = process.argv.slice(2);
if (!notePath || !pricesPath || !cataloguePath) {
  console.error('usage: node scripts/price-split-popular.mts <coverage-note.md> <prices.db> <catalogue.db> [outdir]');
  process.exit(2);
}
// The code measured: this checkout, or PEXI_CODE_ROOT (for example the live server's folder) when set.
const root = process.env.PEXI_CODE_ROOT ?? resolve(import.meta.dirname, '..');
const { answerBarcodeFromCatalogue } = await import(join(root, 'app/src/catalogue-first.ts'));
const { Catalogue } = await import(join(root, 'catalogue/src/search.ts'));
const { defaultEmbedder } = await import(join(root, 'catalogue/src/embed.ts'));

const prices = new DatabaseSync(pricesPath, { readOnly: true });
const catalogue = new DatabaseSync(cataloguePath, { readOnly: true });
const lookup = new Catalogue(catalogue as never, defaultEmbedder());
const asOf = new Date().toISOString().slice(0, 10);

const LISTS = [
  { key: 'U', name: 'US raw', country: 'US', currency: 'USD' },
  { key: 'C', name: 'CA raw', country: 'CA', currency: 'CAD' },
  { key: 'u', name: 'US UPC', country: 'US', currency: 'USD' },
  { key: 'c', name: 'CA UPC', country: 'CA', currency: 'CAD' },
] as const;

// The full table: | barcode | lists | ...
const members = new Map<string, string[]>(LISTS.map((l) => [l.key, []]));
let inTable = false;
for (const line of readFileSync(notePath, 'utf8').split('\n')) {
  if (line.startsWith('## Full table')) { inTable = true; continue; }
  if (inTable && line.startsWith('## ')) break;
  const m = inTable ? /^\|\s*(\d{8,14})\s*\|\s*([UCuc]+)\s*\|/.exec(line) : null;
  if (!m) continue;
  for (const k of m[2]!) members.get(k)!.push(m[1]!);
}

const OWN = new Set(['own_prices', 'this_product']);
const CATEGORY = new Set(['category_prior', 'department_prior', 'fixed_prior']);
const group = (basis: string | null): string =>
  basis === null ? 'no answer' : OWN.has(basis) ? 'own store prices' : basis === 'cross_border' ? 'cross_border'
    : basis === 'other_size' ? 'other_size' : CATEGORY.has(basis) ? 'category estimate' : `other (${basis})`;
const sellersOf = prices.prepare(
  `SELECT DISTINCT seller FROM observation WHERE code = ? AND currency = ? AND kind = 'regular' AND price_cents > 0`,
);

const out: string[] = [`# Price source split on the most-scanned lists (${asOf}, live code, read-only)`, ''];
const rows: string[] = [];
for (const l of LISTS) {
  const codes = members.get(l.key)!;
  const groups: Record<string, number> = {};
  const sellers: Record<string, number> = {};
  for (const code of codes) {
    let basis: string | null = null;
    let outcome = 'error';
    try {
      const { answer } = await answerBarcodeFromCatalogue(
        { gtin: code, how: 'as_read', variableMeasure: null } as never,
        { lookup, prices, catalogue, country: l.country, currency: l.currency, asOf } as never,
      );
      outcome = String(answer.outcome);
      const g = answer.range;
      basis = g && g.currency === l.currency ? String(g.basis) : null;
    } catch (e) {
      basis = null;
      outcome = `error: ${String(e).slice(0, 120)}`;
    }
    const grp = group(basis);
    groups[grp] = (groups[grp] ?? 0) + 1;
    let who: string[] = [];
    if (grp === 'own store prices') {
      who = (sellersOf.all(code, l.currency) as { seller: string }[]).map((r) => r.seller).sort();
      for (const s of who.length ? who : ['(seller not found)']) sellers[s] = (sellers[s] ?? 0) + 1;
    }
    rows.push(JSON.stringify({ list: l.name, code, outcome, basis, group: grp, sellers: who }));
  }
  const n = codes.length;
  const pct = (x: number) => `${x} (${((100 * x) / Math.max(n, 1)).toFixed(1)}%)`;
  out.push(`## ${l.name} (${n} barcodes, asked as ${l.country}/${l.currency})`);
  for (const k of ['own store prices', 'cross_border', 'other_size', 'category estimate', 'no answer']) out.push(`- ${k}: ${pct(groups[k] ?? 0)}`);
  for (const [k, v] of Object.entries(groups)) if (k.startsWith('other (')) out.push(`- ${k}: ${pct(v)}`);
  out.push(`- own store prices by seller (a barcode can have several): ${Object.entries(sellers).sort((a, b) => b[1] - a[1]).map(([s, v]) => `${s} ${v}`).join(', ') || 'none'}`, '');
  console.log(out.slice(-8).join('\n'));
}
if (outDir) {
  writeFileSync(join(outDir, 'price-split.md'), out.join('\n') + '\n');
  writeFileSync(join(outDir, 'price-split.jsonl'), rows.join('\n') + '\n');
}
