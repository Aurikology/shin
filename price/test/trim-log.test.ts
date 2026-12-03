/** trim-log.ts: the copy log goes, the prices and the record of deletions stay, and the guard is back on afterwards. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { openPrices, recordObservation, KEEP_TRIGGERS, type ObservationRow } from '../src/store.ts';
import { assertNothingLost } from '../src/intake.ts';
import { trimLog, trimmable } from '../src/trim-log.ts';

function obs(over: Partial<ObservationRow> = {}): ObservationRow {
  return {
    code: '2000000', seller: 'Kroger', sellerSku: 's', sellerName: 'Beans 500 g', sellerBrand: null, priceCents: 400, kind: 'regular',
    unitPriceCents: null, unitLabel: null, currency: 'USD', country: 'US', region: 'OH', joinMethod: 'gtin', seenOn: '2026-11-20', url: null,
    imageUrl: null, inStock: 1 as never, storeName: 'Kroger A', storeCity: null, storeOsm: null, ...over,
  };
}
function filled(): DatabaseSync {
  const db = openPrices(':memory:');
  for (let n = 0; n < 25; n++) recordObservation(db, obs({ sellerSku: `s${n}` }));
  recordObservation(db, obs({ sellerSku: 's3', priceCents: 450 }));
  return db;
}
const all = (db: DatabaseSync) => db.prepare('SELECT * FROM observation ORDER BY rowid').all();

test('every price stays exactly as it was, the log is emptied, and the file says it was trimmed', () => {
  const db = filled();
  const before = all(db);
  assert.equal(trimmable(db), 26);
  assert.equal(trimLog(db, 7), 26);
  assert.deepEqual(all(db), before);
  assert.equal(trimmable(db), 0);
  assert.equal(trimLog(db, 7), 0, 'a second run has nothing to do');
  assert.ok(db.prepare("SELECT 1 FROM store_meta WHERE key = 'observation_log_trimmed'").get());
  db.close();
});

test('the append-only guard is back on and every price written after is logged again', () => {
  const db = filled();
  trimLog(db);
  const names = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'trigger'").all() as unknown as { name: string }[]).map((t) => t.name);
  for (const t of [...KEEP_TRIGGERS, 'observation_log_no_delete', 'observation_log_no_update']) assert.ok(names.includes(t), `${t} is missing`);
  recordObservation(db, obs({ sellerSku: 'new' }));
  assert.throws(() => db.exec('DELETE FROM observation_log'), /append-only/);
  assert.equal(trimmable(db), 1);
  db.close();
});

test('the audit accepts a trimmed log, and still reports a price deleted before or after the trim', () => {
  const db = filled();
  trimLog(db);
  recordObservation(db, obs({ sellerSku: 'new' }));
  assert.doesNotThrow(() => assertNothingLost(db));
  db.exec("DELETE FROM observation WHERE seller_sku = 's5'");
  trimLog(db);
  assert.throws(() => assertNothingLost(db), /1 deletion from observation/);
  db.close();

  const untrimmed = filled();
  untrimmed.exec('DROP TRIGGER observation_log_no_delete');
  untrimmed.exec("DELETE FROM observation_log WHERE seller_sku = 's5'");
  assert.throws(() => assertNothingLost(untrimmed), /no version in observation_log/, 'a log nobody trimmed is still judged whole');
  untrimmed.close();
});

test('a file without the guard is refused and nothing is deleted', () => {
  const db = filled();
  db.exec('DROP TRIGGER observation_log_no_delete');
  assert.throws(() => trimLog(db), /observation_log_no_delete is missing/);
  assert.equal(trimmable(db), 26);
  db.close();
});
