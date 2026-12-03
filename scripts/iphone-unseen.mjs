#!/usr/bin/env node
/**
 * Lists every DEFECTS.md row that still says it has not been seen on an iPhone, and exits 1 while there is one.
 * Run before a build is submitted (docs/readiness/RELEASE-CHECKLIST.md B). D-277 carried "Not yet seen on an iPhone"
 * from 2026-11-23 and nothing read it, so the location prompt that named "localhost" reached the App Store (D-298).
 *
 * A row is cleared by writing in it what was seen: `Seen on an iPhone 2026-12-05: ...` (a real phone or the installed
 * app in a simulator, said which). Deleting the old words clears nothing unless something was seen.
 *
 * Usage: node scripts/iphone-unseen.mjs [path-to-DEFECTS.md]
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const UNSEEN = /\bnot (?:yet )?seen on (?:a|an|the|any)?\s*(?:real )?(?:iphone|phone)\b/i;
const SEEN = /\bseen on (?:a|an|the) (?:real )?iphone(?: simulator)? \d{4}-\d{2}-\d{2}\b/i;

/** The open rows, as `{ id, text }`. Pure. */
export function unseenRows(defects) {
  return String(defects).split(/\r?\n/).flatMap((line) => {
    const id = /^\|\s*(D-\d+)\s*\|/.exec(line)?.[1];
    if (!id || !UNSEEN.test(line) || SEEN.test(line)) return [];
    const at = UNSEEN.exec(line).index;
    return [{ id, text: line.slice(Math.max(0, at - 80), at + 80).trim() }];
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rows = unseenRows(readFileSync(process.argv[2] ?? join(import.meta.dirname, '..', 'DEFECTS.md'), 'utf8'));
  for (const r of rows) console.log(`${r.id}: ...${r.text}...`);
  console.log(rows.length ? `${rows.length} fix(es) never seen on an iPhone: look at each on the installed app before submitting.` : 'no fix is waiting to be seen on an iPhone');
  process.exit(rows.length ? 1 : 0);
}
