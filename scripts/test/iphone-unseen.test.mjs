import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unseenRows } from '../iphone-unseen.mjs';

const SCRIPT = join(import.meta.dirname, '..', 'iphone-unseen.mjs');
const row = (id, text) => `| ${id} | 2026-11-23 | ${text} |`;

test('a fix nobody saw on an iPhone is listed, in every way the file has written it', () => {
  for (const words of ['Not yet seen on an iPhone.', '**Not yet seen on an iPhone.**', 'Not seen on a phone yet.', 'not seen on a real iPhone']) {
    assert.deepEqual(unseenRows(row('D-277', `Fixed. ${words}`)).map((r) => r.id), ['D-277'], words);
  }
});

test('it clears only when the row says what was seen and when; other rows and prose are not listed', () => {
  assert.equal(unseenRows(row('D-277', 'Not yet seen on an iPhone. Seen on an iPhone 2026-12-05: denied stays off.')).length, 0);
  assert.equal(unseenRows(row('D-277', 'Not yet seen on an iPhone. Seen on an iPhone simulator 2026-12-05: one prompt.')).length, 0);
  assert.equal(unseenRows(row('D-277', 'Not yet seen on an iPhone. Seen on the Android emulator 2026-11-23.')).length, 1);
  assert.equal(unseenRows(row('D-277', 'Not yet seen on an iPhone. Seen on an iPhone soon.')).length, 1, 'no date');
  assert.equal(unseenRows(`${row('D-1', 'Fixed and seen.')}\nNot yet seen on an iPhone.`).length, 0);
});

test('the command fails while a row is open and passes when none is', () => {
  const dir = mkdtempSync(join(tmpdir(), 'unseen-'));
  const file = join(dir, 'DEFECTS.md');
  const run = (text) => { writeFileSync(file, text); return spawnSync(process.execPath, [SCRIPT, file], { encoding: 'utf8' }); };
  const red = run(row('D-277', 'Not yet seen on an iPhone.'));
  assert.equal(red.status, 1);
  assert.match(red.stdout, /D-277/);
  assert.equal(run(row('D-277', 'Fine.')).status, 0);
  rmSync(dir, { recursive: true, force: true });
});
