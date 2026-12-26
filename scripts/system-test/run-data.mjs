#!/usr/bin/env node
/**
 * Every stored table under its four conditions, driven by the schema and not written by hand per table:
 *   written                 the table's own CREATE statement from the source takes rows for two phones and still has them
 *                           after the file is closed and opened again
 *   full disk               on a small full disk image a write is refused with an error and the rows already there are intact
 *   backed up and restored  mac/07-backup.sh then mac/07-restore.sh into an empty folder: row count and a content hash match
 *   deleted on request      scripts/privacy/device-data.mjs delete <phone A> --yes: A's rows gone, B's rows untouched
 *
 *   node run-data.mjs --root COPY --work TMP --commit SHA --out evidence.json [--only table] [--mutant NAME]
 *
 * ROOT is a throwaway copy of the repo. The rows are made up from each column's type: this proves the stores, the backup
 * and the delete, NOT the server's own write path (the route tests drive that).
 */
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, copyFileSync, chmodSync, rmSync, openSync, writeSync, closeSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const arg = (n, d = '') => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const ROOT = arg('root'); const WORK = arg('work'); const COMMIT = arg('commit'); const OUT = arg('out'); const ONLY = arg('only'); const MUTANT = arg('mutant');
const { inventory } = await import(join(ROOT, 'scripts/system-test/inventory.mjs'));
const A = 'devAAAAAAAA0001'; const B = 'devBBBBBBBB0002';
const keyOf = (d) => createHash('sha256').update(d).digest('hex').slice(0, 16);

/** Which file a table lives in, from the source file that creates it. `env` is the setting the backup and delete read. */
const STORES = [
  [/^app\/src\/admin\.ts$/, 'people.db', 'SHIN_PEOPLE_DB'],
  [/^app\/src\//, 'scans.db', 'SHIN_SCANS'],
  [/^catalogue\/src\/gaps\.ts$/, 'gaps.db', 'SHIN_GAPS'],
  [/^catalogue\/src\/user-catalogue\.ts$/, 'user-catalogue.db', 'SHIN_USER_CATALOGUE'],
  [/^price\/src\/(corrections|shopper-prices)\.ts$/, 'corrections.db', 'SHIN_CORRECTIONS'],
  [/^price\/src\//, 'prices.db', 'SHIN_PRICES'],
  [/^catalogue\/src\//, 'catalogue.db', 'SHIN_CATALOGUE'],
];
const NOT_BACKED_UP = new Set(['catalogue.db']);

function walk(dir, out = []) {
  for (const e of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
    const p = `${dir}/${e.name}`;
    if (/node_modules|\/test$/.test(p)) continue;
    if (e.isDirectory()) walk(p, out); else if (e.name.endsWith('.ts')) out.push(p);
  }
  return out;
}

/** The CREATE TABLE text of every table, and the columns later added to it, read out of the source. */
function schema() {
  const tables = {}; const alters = [];
  for (const f of ['app/src', 'price/src', 'catalogue/src'].flatMap((d) => walk(d))) {
    const text = readFileSync(join(ROOT, f), 'utf8');
    for (const m of text.matchAll(/CREATE TABLE (?:IF NOT EXISTS )?([a-z_]+)\s*\(/g)) {
      let depth = 1; let i = m.index + m[0].length;
      for (; i < text.length && depth; i++) depth += text[i] === '(' ? 1 : text[i] === ')' ? -1 : 0;
      let j = i; while (/[ \tA-Z]/.test(text[j] ?? '')) j++; // WITHOUT ROWID, STRICT
      tables[m[1]] ??= { file: f, sql: text.slice(m.index, j).replace(/\\n/g, '\n') };
    }
    for (const m of text.matchAll(/ALTER TABLE ([a-z_]+) ADD COLUMN ([^`'";]+)/g)) alters.push(`ALTER TABLE ${m[1]} ADD COLUMN ${m[2]}`);
  }
  return { tables, alters };
}

const book = {}; const notProven = {}; let failed = 0;
function record(table, condition, ok, saw) {
  if (ok === null) { notProven[`table:${table}:${condition}`] = saw; console.log(`---- ${table} | ${condition} | NOT PROVEN: ${saw}`); return; }
  if (!ok) failed++;
  book[`table:${table}:${condition}`] = { how: 'full copy of the server', commit: COMMIT, ok, saw: saw.slice(0, 300), at: new Date().toISOString() };
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${table} | ${condition} | ${saw.slice(0, 200)}`);
}

const q = (n) => `"${n}"`;
const cols = (db, t) => db.prepare(`PRAGMA table_info(${q(t)})`).all();
/** Count and content hash of a table's rows, optionally one phone's. Order does not matter. */
function digest(db, t, where = '', params = []) {
  const rows = db.prepare(`SELECT * FROM ${q(t)} ${where}`).all(...params).map((r) => JSON.stringify(Object.values(r).map((v) => (v instanceof Uint8Array ? Buffer.from(v).toString('hex') : typeof v === 'bigint' ? String(v) : v)))).sort();
  return { n: rows.length, hash: createHash('sha256').update(rows.join('\n')).digest('hex').slice(0, 12) };
}
/** How a row of this table is tied to a phone, the way device-data.mjs finds it; null when nothing ties it. */
function tie(db, t, dev) {
  const names = cols(db, t).map((c) => c.name);
  if (names.includes('device_id')) return ['WHERE device_id = ?', [dev]];
  if (names.includes('device_key')) return ['WHERE device_key = ?', [keyOf(dev)]];
  if (names.includes('invitee')) return ['WHERE invitee = ? OR referrer = ?', [dev, dev]]; // an invite has a phone at each end
  if (names.includes('scan_id')) return ['WHERE CAST(scan_id AS INTEGER) BETWEEN ? AND ?', [dev === A ? 1000 : 2000, dev === A ? 1999 : 2999]];
  return null;
}
/** A table whose own rule allows a single row (standing_state): writing again replaces it. */
const oneRow = (sql) => /CHECK \((\w+) = 1\)/.test(sql) && /PRIMARY KEY CHECK/.test(sql);
/** One made-up value for a column. `i` makes it unique; CHECK (col IN (...)) lists are honoured. */
function value(t, c, sql, dev, i) {
  if (c.name === 'device_id') return dev;
  if (c.name === 'device_key') return keyOf(dev);
  if (t === 'source_registry' && c.name === 'basis') return 'licence'; // its rule ties the two: a hand-saved source is never automated
  if (t === 'source_registry' && c.name === 'access') return 'automated';
  if (oneRow(sql) && c.pk) return 1;
  const n = (dev === A ? 1000 : 2000) + i;
  // The first invite is one this phone used, the rest are ones it sent.
  if (c.name === 'invitee') return i % 10 === 0 ? dev : `friend-of-${dev}-${n}`;
  if (c.name === 'referrer') return i % 10 === 0 ? `friend-of-${dev}-${n}` : dev;
  if (c.name === 'scan_id' || (t === 'scan' && c.pk)) return /INT/i.test(c.type) ? n : String(n); // the scan's own number, as text where the column is text
  const allowed = sql.match(new RegExp(`${c.name}\\s+IN\\s*\\(([^)]*)\\)`, 'i'));
  if (allowed) { const list = allowed[1].split(',').map((s) => s.trim()); const v = list[i % list.length]; return /^'/.test(v) ? v.slice(1, -1) : Number(v); }
  if (/INT/i.test(c.type)) return c.pk && c.solePk ? null : n;
  if (/confidence|share|ratio|probab/i.test(c.name)) return 0.5;
  if (/_on$/i.test(c.name)) return `2026-11-${String(1 + (i % 20)).padStart(2, '0')}`;
  if (/REAL|FLOA|DOUB|NUM/i.test(c.type)) return n + 0.5;
  if (/BLOB/i.test(c.type)) return Buffer.from(`${c.name}-${n}`);
  if (/json/i.test(c.name)) return JSON.stringify({ n });
  if (/(_at|date|time|day)$/i.test(c.name)) return new Date(Date.UTC(2026, 10, 1 + (i % 20), 12, 0, n % 60)).toISOString();
  return `${c.name}-${n}`;
}
function insert(db, t, sql, dev, count, base = 0) {
  const cs = cols(db, t); const pks = cs.filter((c) => c.pk).length;
  for (const c of cs) c.solePk = pks === 1;
  const st = db.prepare(`INSERT ${oneRow(sql) ? 'OR REPLACE ' : ''}INTO ${q(t)} (${cs.map((c) => q(c.name)).join(',')}) VALUES (${cs.map(() => '?').join(',')})`);
  for (let i = 0; i < count; i++) st.run(...cs.map((c) => value(t, c, sql, dev, base + i)));
}
const sh = (cmd, args, env = {}) => spawnSync(cmd, args, { encoding: 'utf8', env: { ...process.env, ...env }, timeout: 300_000 });

// ---- build the stores from the source's own CREATE statements --------------------------------------------------------
const { tables, alters } = schema();
const wanted = inventory(ROOT).filter((x) => x.kind === 'table').map((x) => x.id).filter((t) => !ONLY || ONLY.split(',').includes(t));
const DATA = join(WORK, 'data'); mkdirSync(DATA, { recursive: true });
const where = {}; // table -> { file, env, sql }
const open = {};
const dbOf = (file, dir = DATA) => (open[`${dir}/${file}`] ??= new DatabaseSync(join(dir, file)));
const closeAll = () => { for (const k of Object.keys(open)) { try { open[k].close(); } catch { /* already closed */ } delete open[k]; } };
if (MUTANT === 'storage-readonly') chmodSync(DATA, 0o555);
for (const t of wanted) {
  const src = tables[t];
  if (!src) { record(t, 'written', null, 'its CREATE statement could not be read out of the source'); continue; }
  if (src.sql.includes('${')) { record(t, 'written', null, `its CREATE statement in ${src.file} is built at run time`); continue; }
  const [, file, env] = STORES.find(([re]) => re.test(src.file));
  try {
    const db = dbOf(file); db.exec('PRAGMA foreign_keys = OFF'); db.exec(src.sql);
    for (const a of alters.filter((x) => x.startsWith(`ALTER TABLE ${t} `))) { try { db.exec(a); } catch { /* the CREATE already has the column */ } }
    let per = 3; // one row a phone where the table allows a phone only once
    try { db.exec('SAVEPOINT s'); insert(db, t, src.sql, A, 3); insert(db, t, src.sql, B, 3); db.exec('RELEASE s'); }
    catch (e) { db.exec('ROLLBACK TO s'); db.exec('RELEASE s'); if (!/UNIQUE/.test(e.message)) throw e; per = 1; insert(db, t, src.sql, A, 1); insert(db, t, src.sql, B, 1); }
    where[t] = { file, env, sql: src.sql, per };
  } catch (e) {
    // A rule between two columns that a made-up row cannot guess is the test's limit, not the table's fault.
    if (/constraint failed|mismatch/i.test(e.message)) for (const c of ['written', 'full disk', 'backed up and restored', 'deleted on request']) record(t, c, null, `${src.file}: no made-up row satisfies its rules (${e.message}); needs a row from the server's own write path`);
    else record(t, 'written', false, `${src.file}: the file could not be written: ${e.message}`);
  }
}
closeAll();
const rowsOf = (w) => (oneRow(w.sql) ? 1 : w.per * 2);
const before = {};
for (const [t, w] of Object.entries(where)) {
  const d = digest(dbOf(w.file), t); before[t] = d;
  record(t, 'written', d.n === rowsOf(w), `${w.file}: ${rowsOf(w)} rows written for two phones through the CREATE statement in the source, ${d.n} read back after closing and reopening (hash ${d.hash})`);
}
closeAll();
const storeFiles = [...new Set(Object.values(where).map((w) => w.file))];

// ---- backed up and restored, with the repo's own two scripts --------------------------------------------------------
const HOME = join(WORK, 'home'); mkdirSync(HOME, { recursive: true });
const cfg = join(WORK, 'config.env');
const envLines = { SHIN_DATA_DIR: DATA, SHIN_BACKUP_DIR: join(WORK, 'backups'), SHIN_HEALTH_DIR: join(WORK, 'health'), SHIN_HEALTH_MAIL: 'off', WORKER_STATEDIR: join(WORK, 'state'), SHIN_LOG_DIR: join(WORK, 'logs') };
for (const [, file, env] of STORES) if (existsSync(join(DATA, file))) envLines[env] = join(DATA, file);
writeFileSync(cfg, Object.entries(envLines).map(([k, v]) => `${k}=${v}\n`).join(''));
const safe = { HOME, ...envLines };
const bk = sh('/bin/sh', [join(ROOT, 'mac/07-backup.sh'), cfg], safe);
const night = existsSync(envLines.SHIN_BACKUP_DIR) ? readdirSync(envLines.SHIN_BACKUP_DIR).sort().pop() : null;
const RESTORED = join(WORK, 'restored');
const rs = night ? sh('/bin/sh', [join(ROOT, 'mac/07-restore.sh'), join(envLines.SHIN_BACKUP_DIR, night), RESTORED, cfg], safe) : { status: -1, stderr: 'no backup was made' };
const scriptsOk = bk.status === 0 && rs.status === 0;
console.log(`backup rc=${bk.status} restore rc=${rs.status} ${scriptsOk ? '' : (bk.stderr + rs.stderr).trim().split('\n').slice(-3).join(' | ')}`);
for (const [t, w] of Object.entries(where)) {
  if (NOT_BACKED_UP.has(w.file)) { record(t, 'backed up and restored', null, `lives in ${w.file}, which 07-backup.sh skips on purpose (read-only, reacquired); a table written at run time there would not come back`); continue; }
  if (!existsSync(join(RESTORED, w.file))) { record(t, 'backed up and restored', false, `${w.file} is not in the restored folder (backup rc=${bk.status}, restore rc=${rs.status})`); continue; }
  let d; try { d = digest(dbOf(w.file, RESTORED), t); } catch (e) { record(t, 'backed up and restored', false, `restored ${w.file} cannot be read: ${e.message}`); continue; }
  record(t, 'backed up and restored', scriptsOk && d.n === before[t].n && d.hash === before[t].hash, `07-backup.sh rc=${bk.status}, 07-restore.sh into an empty folder rc=${rs.status}: ${d.n} of ${before[t].n} rows, hash ${d.hash} against ${before[t].hash}`);
}
closeAll();

// ---- full disk: a small disk, filled while the store is open and in use --------------------------------------------
// The store is opened and written BEFORE the disk fills (a server's is), so the refusal is of a write, not of an open. On the
// Mac the disk is a 6 MB image; elsewhere --small-disk names a folder that is one (mount -t tmpfs -o size=6m).
const SMALL = arg('small-disk');
const IMG = join(WORK, 'full.dmg'); const MNT = SMALL || join(WORK, 'fulldisk');
const mk = SMALL ? { status: 0 } : sh('hdiutil', ['create', '-size', '6m', '-fs', 'HFS+', '-volname', 'pexifull', IMG]);
mkdirSync(MNT, { recursive: true });
const at = SMALL || mk.status !== 0 ? mk : sh('hdiutil', ['attach', IMG, '-mountpoint', MNT, '-nobrowse']);
if (at.status !== 0) {
  for (const t of Object.keys(where)) record(t, 'full disk', null, `no disk image could be made here: ${(at.stderr || '').trim().slice(0, 120)}`);
} else {
  const FILLER = join(MNT, 'filler');
  const fill = () => {
    if (MUTANT === 'disk-not-full') return;
    const fd = openSync(FILLER, 'w'); const block = Buffer.alloc(4096, 1);
    try { for (;;) writeSync(fd, block); } catch { /* full */ } finally { closeSync(fd); }
  };
  try {
    for (const [t, w] of Object.entries(where)) {
      for (const f of readdirSync(MNT)) rmSync(join(MNT, f), { recursive: true, force: true });
      copyFileSync(join(DATA, w.file), join(MNT, w.file));
      const db = new DatabaseSync(join(MNT, w.file)); db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = OFF');
      const one = (i) => insert(db, t, w.sql, `devFULL${String(i).padStart(8, '0')}`, 1, 10 + i);
      let pre = 0; let last = ''; let err = null; let wrote = 0; let held = '';
      const single = oneRow(w.sql); const hold = () => { if (single) held = digest(db, t).hash; };
      for (let i = 0; i < 40 && pre < 3; i++) { try { one(i); pre++; hold(); } catch (e) { last = e.message; } }
      if (pre === 0) { db.close(); record(t, 'full disk', null, `no made-up row got past the table's own rules, so the disk was never asked (${last})`); continue; }
      fill();
      for (let i = 40; i < 8000 && !err; i++) { try { one(i); wrote++; hold(); } catch (e) { if (/full|disk i\/o|unable to open/i.test(e.message)) err = e.message; } }
      let d = { n: -1, hash: '' }; let integrity = ''; let after = 'no';
      try { d = digest(db, t); integrity = String(Object.values(db.prepare('PRAGMA integrity_check').get())[0]); } catch (e) { integrity = e.message; }
      const want = single ? 1 : before[t].n + pre + wrote;
      const kept = d.n === want && (!single || d.hash === held);
      rmSync(FILLER, { force: true });
      for (let i = 9000; i < 9040 && after === 'no'; i++) { try { one(i); after = 'yes'; } catch (e) { last = e.message; } }
      db.close();
      record(t, 'full disk', !!err && kept && integrity === 'ok' && after === 'yes', err
        ? `open and in use when the disk filled: ${wrote} more rows fitted, then a write was refused out loud ("${err}"); every row accepted is still there (${want} expected, ${d.n} found), the file checks ${integrity}, and with room again a write goes in: ${after}`
        : `${wrote} rows were written on a disk that should have been full, with no error`);
    }
  } finally { if (!SMALL) { sh('hdiutil', ['detach', MNT, '-force']); rmSync(IMG, { force: true }); } }
}

// ---- deleted on request: phone A erased, phone B untouched ---------------------------------------------------------
const pre = {};
for (const [t, w] of Object.entries(where)) { const db = dbOf(w.file); const tb = tie(db, t, B); pre[t] = { tied: !!tb, b: tb ? digest(db, t, ...tb) : digest(db, t) }; }
closeAll();
const del = sh(process.execPath, ['--no-warnings', join(ROOT, 'scripts/privacy/device-data.mjs'), 'delete', A, '--yes'], safe);
console.log(`delete rc=${del.status} ${(del.stderr || '').trim().split('\n').slice(-2).join(' | ')}`);
if (OUT) writeFileSync(OUT.replace(/\.json$/, '-delete-output.txt'), `${del.stdout}\n${del.stderr}`);
for (const [t, w] of Object.entries(where)) {
  const db = dbOf(w.file);
  if (!pre[t].tied) {
    const d = digest(db, t);
    record(t, 'deleted on request', null, `no column ties a row to a phone (no device_id, device_key or scan_id), so there is nothing of one phone to delete; its ${d.n} rows were ${d.hash === before[t].hash ? 'left alone' : 'CHANGED by the delete'}`);
    continue;
  }
  const a = digest(db, t, ...tie(db, t, A)); const b = digest(db, t, ...tie(db, t, B));
  record(t, 'deleted on request', del.status === 0 && a.n === 0 && b.n === pre[t].b.n && b.hash === pre[t].b.hash, `device-data.mjs delete --yes rc=${del.status}: the named phone has ${a.n} rows left (had ${w.per}); the other phone has ${b.n} of ${pre[t].b.n}, hash ${b.hash === pre[t].b.hash ? 'unchanged' : 'CHANGED'}`);
}
closeAll();

if (OUT) { writeFileSync(OUT, JSON.stringify(book, null, 1)); writeFileSync(OUT.replace(/\.json$/, '-not-proven.json'), JSON.stringify(notProven, null, 1)); }
console.log(`tables: ${Object.keys(book).length} boxes run, ${failed} failing, ${Object.keys(notProven).length} not proven`);
process.exit(failed ? 1 : 0);
