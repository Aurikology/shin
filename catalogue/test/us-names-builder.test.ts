/**
 * `src/fetch_us_names.py`: the builder of the US names index. Run against a made-up stand-in for
 * food.parquet (fixtures/us-names-source.parquet, made by fixtures/make_us_names_source.py), and
 * nothing is subtracted from it (Jamin, 2026-12-26: "if it doesn't work for us, make it work"). It needs Python with duckdb, the same as fetch_canada.py;
 * on a machine without it the build test is skipped and says so, and the committed fixture index is still
 * checked for shape (the app tests read it).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const here = fileURLToPath(new URL('.', import.meta.url));
const BUILDER = join(here, '..', 'src', 'fetch_us_names.py');
const SOURCE = join(here, 'fixtures', 'us-names-source.parquet');
const FIXTURE_INDEX = join(here, 'fixtures', 'us-names-index.db');

/** A Python that can import duckdb, or null. SHIN_PYTHON first, then the usual names, then the Windows per-user install. */
function findPython(): string | null {
  const candidates = [
    process.env.SHIN_PYTHON,
    'python3',
    'python',
    'py',
    process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'Python', 'bin', 'python.exe') : undefined,
  ].filter((c): c is string => Boolean(c));
  for (const py of candidates) {
    const r = spawnSync(py, ['-I', '-c', 'import duckdb, sqlite3'], { encoding: 'utf8' });
    if (r.status === 0) return py;
  }
  return null;
}

function rows(path: string): Array<Record<string, unknown>> {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    return db.prepare('SELECT key, code, name, brand, quantity, categories FROM us_name ORDER BY key').all() as Array<Record<string, unknown>>;
  } finally {
    db.close();
  }
}

const EXPECTED = [
  { key: '41000000011', code: '0041000000011', name: 'Biscuits au chocolat', brand: null, quantity: null, categories: null },
  { key: '49000028911', code: '0049000028911', name: 'Cola Test', brand: 'Fizzco', quantity: '355 ml', categories: 'en:colas,en:beverages' },
  { key: '6104696', code: '06104696', name: 'Fixture Mint Candy', brand: 'Fixtureco', quantity: '50 g', categories: 'en:snacks' },
  { key: '68100084245', code: '0068100084245', name: 'Kraft Dinner Original', brand: 'Kraft', quantity: '225 g', categories: 'en:pastas' },
  {
    key: '75720000814',
    code: '0075720000814',
    name: 'Poland Spring Natural Spring Water',
    brand: 'Poland Spring',
    quantity: '1 L',
    categories: 'en:non-sparkling-waters,en:spring-waters,en:waters',
  },
];

test('the committed fixture index has the layout the server reads and the rows the builder makes', () => {
  assert.ok(existsSync(FIXTURE_INDEX), 'the fixture index is missing');
  assert.deepEqual(rows(FIXTURE_INDEX).map((r) => ({ ...r })), EXPECTED);
});

test('the builder keeps every named US product, also sold in Canada or not, and leaves out non-US, nameless and junk codes', (t) => {
  const py = findPython();
  if (!py) {
    t.skip('no Python with duckdb on this machine (set SHIN_PYTHON); the builder was not run');
    return;
  }
  const dir = mkdtempSync(join(tmpdir(), 'shin-us-builder-'));
  try {
    const out = join(dir, 'us-names.db');
    const r = spawnSync(py, ['-I', BUILDER, out, SOURCE], { encoding: 'utf8' });
    assert.equal(r.status, 0, `the builder failed: ${r.stderr}`);
    assert.match(r.stdout, /wrote 5 US names/);
    assert.deepEqual(rows(out).map((x) => ({ ...x })), EXPECTED);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/** The U.S. fixture index with `--world` run on it `times` times. */
function addWorld(py: string, source = SOURCE, times = 1) {
  const dir = mkdtempSync(join(tmpdir(), 'shin-world-names-'));
  try {
    const index = join(dir, 'us-names.db');
    copyFileSync(FIXTURE_INDEX, index);
    let was = readFileSync(index);
    let r = { status: null as number | null, stderr: '' };
    for (let i = 0; i < times; i++) {
      was = readFileSync(index);
      r = spawnSync(py, ['-I', BUILDER, '--world', index, source], { encoding: 'utf8' });
    }
    return { status: r.status, stderr: r.stderr, by: new Map(rows(index).map((x) => [String(x.key), { ...x }])), same: readFileSync(index).equals(was), left: readdirSync(dir) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('--world adds a real product from anywhere, in English, else French, else its own language, and keeps every U.S. row', (t) => {
  const py = findPython();
  if (!py) return t.skip('no Python with duckdb on this machine (set SHIN_PYTHON); the builder was not run');
  const { status, stderr, by } = addWorld(py);
  assert.equal(status, 0, stderr);
  for (const row of EXPECTED) assert.deepEqual(by.get(row.key), row, 'a U.S. row was changed');
  assert.deepEqual(by.get('6900000000014'), { key: '6900000000014', code: '6900000000014', name: 'Chili Crisp Oil', brand: 'Lao Gan Ma', quantity: '210 g', categories: null });
  assert.equal(by.get('3010000000037')?.name, 'Biscuits');
  assert.equal(by.get('4900000000023')?.name, '\u304a\u8336');
  assert.equal(by.get('4900000000023')?.quantity, null, 'a size with no number in it is no size');
  assert.equal(by.get('4710000000080')?.name, 'Salt & Pepper Nuts');
  assert.equal(by.get('3017620422003')?.name, 'Nutella');
  const refused = { '6900000000046': 'bad check digit', '2001234000000': 'in-store code', '0201234000006': 'in-store code', '20000011': 'in-store EAN-8', '1234567890128': 'a made-up barcode', '3010000000105': 'a test row', '9901234000006': 'coupon', '6900000000052': 'empty name', '6900000000069': 'test row', '6900000000076': 'a number for a name' };
  for (const [code, why] of Object.entries(refused)) assert.equal(by.has(code.replace(/^0+/, '')), false, why);
  assert.equal(by.size, EXPECTED.length + 5);
});

test('--world that adds nothing, or cannot read its source, leaves the file as it was', (t) => {
  const py = findPython();
  if (!py) return t.skip('no Python with duckdb on this machine (set SHIN_PYTHON); the builder was not run');
  for (const got of [addWorld(py, SOURCE, 2), addWorld(py, join(here, 'no-such.parquet'))]) {
    assert.notEqual(got.status, 0);
    assert.equal(got.same, true);
    assert.deepEqual(got.left, ['us-names.db']);
  }
});
