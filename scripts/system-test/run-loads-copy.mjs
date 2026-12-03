#!/usr/bin/env node
/**
 * The two big price loaders (mac/kroger-refresh.sh, mac/hammer-refresh.sh) killed while they write and started twice, each
 * on its own copy of the prices, the outside world answering with made-up valid data. Linux, a private network:
 *
 *   systemd-run -p User=pexi -p PrivateNetwork=yes node scripts/system-test/run-loads-copy.mjs --prices FILE --commit SHA --out FILE
 *   --break rows    the checker's own proof: forty rows are taken away after the kill; both boxes must go red
 */
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';

const arg = (n, d = '') => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const ROOT = join(import.meta.dirname, '..', '..');
const BREAK = arg('break');
const ONLY = arg('only');
const W = mkdtempSync(join(tmpdir(), 'pexi-loads-'));
const evidence = {};
const rec = (key, ok, saw) => { evidence[key] = { how: 'full copy of the server', commit: arg('commit'), ok, saw: saw.slice(0, 700), at: new Date().toISOString() }; console.log(`${ok ? 'ok  ' : 'FAIL'} ${key} | ${saw}`); writeFileSync(arg('out'), JSON.stringify(evidence, null, 1)); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const { openCatalogue } = await import('../../catalogue/src/schema.ts');

/** A day's Project Hammer download: PRODUCTS barcoded products at eight shops, three days of prices each. */
const PRODUCTS = Number(arg('products', '40000'));
const VENDORS = ['Voila', 'Galleria', 'Loblaws', 'Metro', 'NoFrills', 'SaveOnFoods', 'TandT', 'Walmart'];
const ean = (n) => { const b = String(620000000000 + n); let s = 0; for (let i = 0; i < 12; i++) s += Number(b[i]) * (i % 2 ? 3 : 1); return b + ((10 - (s % 10)) % 10); };
function makeHammer() {
  const d = join(W, 'hammer'); mkdirSync(d);
  const p = ['id,concatted,vendor,product_name,units,brand,detail_url,sku,upc']; const r = ['nowtime,current_price,old_price,price_per_unit,other,product_id'];
  for (let i = 1; i <= PRODUCTS; i++) {
    p.push(`${i},x,${VENDORS[i % 8]},Made up item ${i},500 g,Made up,https://example.invalid/${i},SKU${i},${ean(i)}`);
    for (let back = 2; back >= 0; back--) r.push(`${new Date(Date.now() - back * 86_400_000).toISOString().slice(0, 10).replaceAll('-', '')},${2 + (i % 40)}.99,,,,${i}`);
  }
  writeFileSync(join(d, 'hammer-4-product.csv'), `${p.join('\n')}\n`); writeFileSync(join(d, 'hammer-4-raw.csv'), `${r.join('\n')}\n`);
  const z = spawnSync('python3', ['-I', '-m', 'zipfile', '-c', join(W, 'hammer.zip'), join(d, 'hammer-4-product.csv'), join(d, 'hammer-4-raw.csv')], { encoding: 'utf8' });
  if (z.status !== 0) throw new Error(z.stderr);
}

const CODES = Number(arg('codes', '600'));
function world(name) {
  const dir = join(W, name); for (const d of ['tmp', 'home', 'shim', 'health']) mkdirSync(join(dir, d), { recursive: true });
  const db = join(dir, 'prices.db'); const cat = join(dir, 'catalogue.db');
  copyFileSync(arg('prices'), db);
  const d = new DatabaseSync(db);
  // The loader's own memory of the last real file would refuse a made-up smaller one: that check is not the subject here.
  for (const t of d.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()) {
    const cols = d.prepare(`PRAGMA table_info(${t.name})`).all().map((c) => c.name);
    if (cols.includes('key') && cols.includes('value')) d.exec(`DELETE FROM ${t.name} WHERE key LIKE 'hammer_%'`);
  }
  // Kroger re-prices what it knows: CODES barcodes of it.
  d.exec(`CREATE TEMP TABLE keep AS SELECT DISTINCT COALESCE(code, page_gtin) c FROM observation WHERE seller='Kroger' AND COALESCE(code, page_gtin) IS NOT NULL LIMIT ${CODES}`);
  d.exec("DROP TRIGGER IF EXISTS observation_keep_delete; DROP TRIGGER IF EXISTS observation_keep_everything_delete");
  d.exec("DELETE FROM observation WHERE seller='Kroger' AND COALESCE(code, page_gtin) NOT IN (SELECT c FROM keep)");
  const codes = d.prepare('SELECT c FROM keep').all().map((x) => x.c);
  d.close();
  const c = openCatalogue(cat);
  const ins = c.prepare('INSERT OR IGNORE INTO product (code, name) VALUES (?, ?)');
  for (const x of codes) try { ins.run(x, 'made up'); } catch { /* the row needs more columns: the loader then keeps the barcode beside the row */ }
  c.close();
  // Small batches, so a kill can land between two of them too: "every = 60_000" is the only line changed, in memory.
  writeFileSync(join(dir, 'batch.mjs'), `import { registerHooks } from 'node:module';
registerHooks({ load(url, ctx, next) { const r = next(url, ctx); if (url.endsWith('/kroger-api.ts') && process.env.BATCH) { const s = Buffer.from(r.source).toString(); if (!s.includes('every = 60_000')) throw new Error('batch line not found'); return { ...r, source: s.replace('every = 60_000', 'every = ' + process.env.BATCH) }; } return r; } });
`);
  writeFileSync(join(dir, 'shim', 'curl'), '#!/bin/sh\nout=""; prev=""\nfor a in "$@"; do case "$prev" in -o) out="$a";; esac; prev="$a"; done\n[ -n "$out" ] && cp "$VD_ZIP" "$out"\nexit 0\n'); chmodSync(join(dir, 'shim', 'curl'), 0o755);
  const env = {
    SHIN_DATA_DIR: dir, SHIN_PRICES: db, SHIN_CATALOGUE: cat, SHIN_HEALTH_DIR: join(dir, 'health'), SHIN_HEALTH_MAIL: 'off', TMPDIR: join(dir, 'tmp'), HOME: join(dir, 'home'),
    KROGER_CLIENT_ID: 'fake-id', KROGER_CLIENT_SECRET: 'fake-secret', KROGER_BULK_PATTERN: 'no-such-driver-here', NODE_BIN: process.execPath, NODE_NO_WARNINGS: '1', VD_MODE: 'ok', VD_LOG: join(dir, 'hosts.log'),
    VD_ZIP: join(W, 'hammer.zip'), PATH: `${join(dir, 'shim')}:/usr/local/bin:/usr/bin:/bin`,
    NODE_OPTIONS: `--import file://${ROOT}/scripts/system-test/valid-double.mjs --import file://${dir}/batch.mjs`,
  };
  writeFileSync(join(dir, 'none.env'), '');
  return { dir, db, cat, env };
}
function start(w, script, extra = {}) {
  const t = Date.now();
  const p = spawn('/bin/sh', [join(ROOT, 'mac', script), join(w.dir, 'none.env')], { cwd: ROOT, env: { ...w.env, ...extra }, detached: true });
  const o = { text: '', kill: () => { try { process.kill(-p.pid, 'SIGKILL'); } catch { /* gone */ } } };
  p.stdout.on('data', (d) => { o.text += d; }); p.stderr.on('data', (d) => { o.text += d; });
  o.done = new Promise((r) => p.on('close', (code, sig) => { o.ended = true; r({ code: code ?? sig, s: Math.round((Date.now() - t) / 1000), tail: o.text.trim().split('\n').slice(-2).join(' / ').slice(0, 200) }); }));
  return o;
}
const one = (f, sql) => { const d = new DatabaseSync(f, { readOnly: true }); d.exec('PRAGMA busy_timeout=20000'); try { return d.prepare(sql).get(); } finally { d.close(); } };
const rows = (w, seller) => one(w.db, `SELECT count(*) n FROM observation WHERE seller='${seller}'`).n;
const products = (w) => one(w.cat, 'SELECT count(*) n FROM product').n;
const sound = (w) => [w.db, w.cat].every((f) => one(f, 'PRAGMA quick_check').quick_check === 'ok');
const half = (w) => one(w.db, 'SELECT count(*) n FROM observation WHERE price_cents IS NULL OR seller IS NULL OR seen_on IS NULL').n;
const walOf = (f) => { try { return statSync(`${f}-wal`).size; } catch { return 0; } };
const until = async (f, o, s = 240) => { const end = Date.now() + s * 1000; while (Date.now() < end && !o.ended) { if (f()) return true; await sleep(25); } return false; };
const spoil = (w, seller) => { if (BREAK !== 'rows') return; const d = new DatabaseSync(w.db); for (const t of d.prepare("SELECT name FROM sqlite_master WHERE type='trigger' AND tbl_name='observation'").all()) d.exec(`DROP TRIGGER ${t.name}`); d.exec(`DELETE FROM observation WHERE rowid IN (SELECT rowid FROM observation WHERE seller='${seller}' LIMIT 40)`); d.close(); };

async function job(name, script, seller, kills, extraRun = {}) {
  if (ONLY && ONLY !== name) return;
  const wr = world(`${name}-ref`); const before = rows(wr, seller); const catBefore = products(wr);
  const ref = await start(wr, script, extraRun).done;
  const want = rows(wr, seller); const wantCat = products(wr);
  console.log(`reference ${name}: exit ${ref.code} in ${ref.s} s, rows ${before} to ${want}, catalogue ${catBefore} to ${wantCat}; ${ref.tail}`);
  if (ref.code !== 0 || (want <= before && wantCat <= catBefore)) { console.log(`no valid reference run for ${name}: nothing judged`); return; }
  const said = []; let ok = true;
  for (const k of kills) {
    const w = world(`${name}-kill-${k.name.replaceAll(' ', '-')}`);
    const o = start(w, script, { ...extraRun, ...k.env });
    const hit = await until(() => k.when(w, o), o);
    const mid = { rows: rows(w, seller), cat: products(w) };
    o.kill(); const end = await o.done;
    spoil(w, seller);
    const after = { rows: rows(w, seller), cat: products(w), half: half(w), sound: sound(w) };
    const good = k.allowed ? k.allowed(after, { before, want, catBefore, wantCat }) : after.rows === before || after.rows === want;
    const left = readdirSync(join(w.dir, 'tmp')).length;
    const next = await start(w, script, extraRun).done;
    const fin = { rows: rows(w, seller), cat: products(w), sound: sound(w) };
    const fine = hit && end.code === 'SIGKILL' && after.sound && after.half === 0 && good && next.code === 0 && fin.rows === want && fin.cat === wantCat && fin.sound;
    ok &&= fine;
    said.push(`killed ${k.name} (${hit ? 'hit' : 'NOT HIT'}, rows ${mid.rows}, catalogue ${mid.cat}): sound ${after.sound}, half rows ${after.half}, rows ${after.rows}${good ? '' : ' NOT ALLOWED'}; the next run exits ${next.code} and ends at ${fin.rows} of ${want} rows, catalogue ${fin.cat} of ${wantCat}${left ? `, ${left} temp left in the unit's own temp folder` : ''}`);
    rmSync(w.dir, { recursive: true, force: true });
  }
  rec(`job:pexi-${name}:killed half way`, ok, said.join('; '));
  const w2 = world(`${name}-twice`);
  const a = start(w2, script, extraRun); await sleep(300); const b = start(w2, script, extraRun);
  const [x, y] = [await a.done, await b.done];
  spoil(w2, seller);
  const two = { rows: rows(w2, seller), cat: products(w2), half: half(w2), sound: sound(w2) };
  const loud = [x, y].every((r) => r.code === 0 || /FAILED at|locked/i.test(r.tail));
  const third = BREAK ? { code: 0 } : await start(w2, script, extraRun).done;
  const end = { rows: rows(w2, seller), cat: products(w2) };
  rec(`job:pexi-${name}:run twice at once`, two.sound && two.half === 0 && loud && (x.code === 0 || y.code === 0) && two.rows === want && two.cat === wantCat && third.code === 0 && end.rows === want && end.cat === wantCat,
    `two together: exits ${x.code} and ${y.code}${x.code && y.code ? '' : x.code || y.code ? ` (the loser said "${(x.code ? x : y).tail.slice(-120)}")` : ''}; rows ${two.rows} of ${want}, catalogue ${two.cat} of ${wantCat}, half rows ${two.half}, sound ${two.sound}; a run after them exits ${third.code}, rows ${end.rows}, catalogue ${end.cat}`);
}

try {
  makeHammer();
  await job('hammer', 'hammer-refresh.sh', 'hammer', [
    { name: 'while the prices are written', when: (w, o) => /sanity /.test(o.text) && walOf(w.db) > 300_000 },
    { name: 'while the names are written', when: (w, o) => /loading product names/.test(o.text) && walOf(w.cat) > 1_000_000, allowed: (a, r) => a.rows === r.want && a.cat >= r.catBefore && a.cat <= r.wantCat },
  ]);
  await job('kroger', 'kroger-refresh.sh', 'Kroger', [
    { name: 'before its first save', when: (w, o) => /re-pricing up to/.test(o.text) && walOf(w.db) >= 0 && (o.t0 ??= Date.now()) && Date.now() - o.t0 > 8_000 },
    { name: 'between two saves', env: { BATCH: '500' }, when: (w, o) => (o.r0 ??= rows(w, 'Kroger')) >= 0 && rows(w, 'Kroger') > o.r0 + 400, allowed: (a, r) => a.rows >= r.before && a.rows <= r.want },
  ]);
} finally {
  rmSync(W, { recursive: true, force: true });
}
const bad = Object.values(evidence).filter((e) => !e.ok).length;
console.log(`${Object.keys(evidence).length} boxes, ${bad} failing`);
process.exit(bad ? 1 : 0);
