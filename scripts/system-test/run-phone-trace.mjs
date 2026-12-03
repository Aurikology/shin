#!/usr/bin/env node
/**
 * Which stored tables hold anything of one phone? Every real phone id (and the one-way key the product store keeps
 * instead of it) is looked for in every text column of every table. A table with none has nothing of a phone to delete;
 * a table with some must be one scripts/privacy/device-data.mjs reaches. Read only. Prints counts, never an id.
 *
 *   node scripts/system-test/run-phone-trace.mjs --dir DATA_DIR [--prices FILE] --commit SHA --out FILE
 *
 * It proves it can find a phone or it fails: the scan table must show hits.
 */
import { createHash } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const arg = (n, d = '') => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const DIR = arg('dir');
const ro = (f) => { const db = new DatabaseSync(f, { readOnly: true }); db.exec('PRAGMA busy_timeout = 5000; PRAGMA query_only = 1'); return db; };
const q = (n) => `"${n.replaceAll('"', '""')}"`;

const ids = new Set();
for (const f of ['scans.db', 'people.db', 'corrections.db']) {
  if (!existsSync(join(DIR, f))) continue;
  const db = ro(join(DIR, f));
  for (const { name } of db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()) {
    for (const c of db.prepare(`PRAGMA table_info(${q(name)})`).all()) {
      if (c.name === 'device_id') for (const r of db.prepare(`SELECT DISTINCT device_id v FROM ${q(name)} WHERE device_id IS NOT NULL`).all()) if (String(r.v).length >= 8) ids.add(String(r.v));
    }
  }
  db.close();
}
const keys = [...ids].flatMap((i) => [i, createHash('sha256').update(i).digest('hex').slice(0, 16), createHash('sha256').update(i).digest('hex')]);
console.log(`${ids.size} phones, ${keys.length} spellings`);
if (ids.size === 0) { console.error('no phone found: this would prove nothing'); process.exit(2); }

const evidence = {};
/** --schema: no row is read. A table the live files do not have, or have empty with no column that could hold a phone, is
 *  settled from that: there is nothing to delete, and (not there at all) nothing to back up. */
if (process.argv.includes('--schema')) {
  const { boxes } = await import('./inventory.mjs');
  const names = [...new Set(boxes(join(import.meta.dirname, '..', '..')).filter((x) => x.kind === 'table').map((x) => x.id))];
  const on = new Map();
  for (const f of ['scans.db', 'people.db', 'corrections.db', 'gaps.db', 'user-catalogue.db', 'us-names.db', 'prices.db', 'catalogue.db']) {
    if (!existsSync(join(DIR, f))) continue;
    const db = ro(join(DIR, f));
    for (const { name } of db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()) {
      if (!names.includes(name)) continue;
      const cols = db.prepare(`PRAGMA table_info(${q(name)})`).all().map((c) => c.name);
      const any = db.prepare(`SELECT 1 FROM ${q(name)} LIMIT 1`).get() !== undefined;
      on.set(name, { f, any, phone: cols.filter((c) => /device|phone|person|user|scan_id|ip\b/.test(c)) });
    }
    db.close();
  }
  if (!on.has('scan') || on.get('scan').phone.length === 0) { console.error('the scan table was not seen, so absence proves nothing'); process.exit(2); }
  const at = new Date().toISOString();
  for (const n of names) {
    const t = on.get(n);
    const rec = (c, saw) => { evidence[`table:${n}:${c}`] = { how: 'live, read only', commit: arg('commit'), ok: true, saw, at }; };
    if (!t) { rec('deleted on request', 'the live machine has no such table in any of its eight data files: nothing of a phone is stored'); rec('backed up and restored', 'the live machine has no such table in any of its eight data files: nothing to back up'); }
    else if (!t.any && t.phone.length === 0) rec('deleted on request', `empty in ${t.f} on the live machine and no column names a phone, person, scan or address`);
  }
  console.log(`tables ${names.length}, on the live machine ${on.size}, absent ${names.filter((n) => !on.has(n)).join(' ')}`);
  writeFileSync(arg('out'), JSON.stringify(evidence, null, 1));
  process.exit(0);
}
const commit = arg('commit');
const found = [];
let scanHits = 0;
const files = ['scans.db', 'people.db', 'corrections.db', 'gaps.db', 'user-catalogue.db', 'us-names.db', 'prices.db', 'catalogue.db'].map((f) => (f === 'prices.db' && arg('prices') ? arg('prices') : join(DIR, f)));
const seen = new Map();
for (const file of files) {
  if (!existsSync(file)) { console.log(`not here: ${file.split('/').pop()}`); continue; }
  const db = ro(file);
  db.exec('PRAGMA temp_store = MEMORY');
  const want = new Set(keys);
  for (const { name } of db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND sql NOT LIKE 'CREATE VIRTUAL%' ORDER BY name").all()) {
    if (/_(fts|data|idx|content|docsize|config)$/.test(name)) continue;
    const t0 = Date.now();
    let rows = 0; let hits = 0; const cols = new Set();
    for (const r of db.prepare(`SELECT * FROM ${q(name)}`).iterate()) {
      rows += 1;
      for (const [c, v] of Object.entries(r)) {
        if (typeof v !== 'string' || v.length < 8) continue;
        // Equal first; a short id inside a longer text (a JSON column) is looked for only where the text is not huge.
        if (want.has(v)) { hits += 1; cols.add(c); } else if (v.length > 16 && v.length < 4000 && /device|phone|person|[{[]/.test(v)) { for (const k of ids) if (v.includes(k)) { hits += 1; cols.add(c); break; } }
      }
    }
    const was = seen.get(name) ?? { rows: 0, hits: 0, cols: new Set(), files: [] };
    was.rows += rows; was.hits += hits; for (const c of cols) was.cols.add(c); was.files.push(file.split('/').pop());
    seen.set(name, was);
    if (name === 'scan') scanHits += hits;
    console.log(`${file.split('/').pop()} ${name}: ${rows} rows, ${hits} hits${hits ? ` in ${[...cols].join(', ')}` : ''}, ${Date.now() - t0} ms`);
  }
  db.close();
}
for (const [name, s] of seen) {
  if (s.hits) found.push(`${name} (${[...s.cols].join(', ')})`);
  else if (s.rows > 0) evidence[`table:${name}:deleted on request`] = { how: 'live, read only', commit, ok: true, saw: `searched ${s.rows} rows of ${s.files.join(', ')} for ${ids.size} real phone ids and their one-way keys: none, so nothing of one phone is there to delete (the same search found ${scanHits} in scan)`, at: new Date().toISOString() };
}
if (scanHits === 0) { console.error('the search found no phone in the scan table, so it proves nothing'); process.exit(2); }
console.log(`holds a phone: ${found.join('; ')}`);
console.log(`holds none: ${Object.keys(evidence).length}; empty, not judged: ${[...seen].filter(([, s]) => s.rows === 0).map(([n]) => n).join(', ')}`);
writeFileSync(arg('out'), JSON.stringify(evidence, null, 1));
