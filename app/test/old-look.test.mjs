/**
 * No screen a shopper can reach is still in the old look (receipt redesign, 2026-12-20). The PC's ask: "a test that
 * fails when a reachable screen uses an old colour, font, logo or mascot face".
 *
 * Which files: every file a live (not retired) tag in screen-tags.js names inside the app, every module beside the
 * camera screen (its sheets live in screens/camera/), and every stylesheet the app loads. What counts as old:
 *   colour   a hex that was in tokens.css before the redesign (commit bc3796b3) and is not in it now: OLD_PALETTE
 *   font     IBM Plex Mono, the old mono face (now DM Mono)
 *   logo     the old text logo, the word with a lime dot ("pexi<i>.</i>", "PEXI<i>.</i>"); the logo is now drawn
 *            only by lib/brand-art.js. The retired receipt logo in kit/Identity is never referenced
 *   mascot   any character drawn outside shin.js: a screen does not point at /faces/ or /img/pexi/ itself, so the
 *            character stays one removable component (faceSvg, shinSay, poseHtml)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCREEN_TAGS } from '../public/js/screen-tags.js';

const APP = join(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = join(APP, '..');

/** tokens.css colours at bc3796b3 that tokens.css no longer has. Frozen here: the old file is history, not a source. */
const OLD_PALETTE = new Set(['#04140C', '#0A6138', '#0B0C0E', '#0E9E5B', '#109F5C', '#12233A', '#12B76A', '#14161A', '#16181C',
  '#1A1204', '#22262C', '#2E333A', '#38E08B', '#4C535A', '#5E6570', '#5E6770', '#606771', '#67737E', '#6E7783', '#6F4D0F', '#78848F',
  '#838486', '#848D99', '#8B929C', '#93A0AC', '#9A2B14', '#A5ADB8', '#B87C13', '#BA801A', '#C23619', '#C40E4C', '#D63A18', '#DCE2E9',
  '#E5165E', '#E8A020', '#E8ECF1', '#EEF2F6', '#F0431F', '#F3F1EC', '#F7F5F2', '#FF6A45', '#FFC24D']);

const walk = (dir, ext) => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? walk(p, ext) : p.endsWith(ext) ? [p] : [];
});

function reachableFiles() {
  const live = Object.values(SCREEN_TAGS).filter((e) => !e.retired && e.file?.startsWith('app/public/'));
  const files = new Set(live.map((e) => join(REPO, e.file)));
  for (const f of walk(join(APP, 'public/js/screens/camera'), '.js')) files.add(f);
  for (const f of walk(join(APP, 'public/css'), '.css')) files.add(f);
  return [...files].sort();
}

const hexes = (s) => (s.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) ?? [])
  .map((h) => (h.length === 4 ? `#${[...h.slice(1)].map((c) => c + c).join('')}` : h).toUpperCase());

/** The findings in one file's text, as "file: what". Exported shape kept small so the self-check below can use it. */
function oldLookIn(rel, raw) {
  // Comments record history ("the old #0B0C0E was wrong because..."); only what is drawn counts.
  const text = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const out = [];
  const isCss = rel.endsWith('.css');
  const colours = [...new Set(hexes(text).filter((h) => OLD_PALETTE.has(h)))];
  if (colours.length) out.push(`${rel}: old colour ${colours.join(' ')}`);
  if (/IBM Plex|ibm-plex/i.test(text)) out.push(`${rel}: old font IBM Plex Mono`);
  if (!isCss && /pexi\s*<i\b[^>]*>\.<\/i>/i.test(text)) out.push(`${rel}: old text logo (the word with a dot)`);
  if (/kit\/Identity|glass\.css|depth\.css/.test(text)) out.push(`${rel}: points at a retired logo or stylesheet`);
  if (!isCss && !rel.endsWith('/shin.js') && /['"`(]\/?(faces|img\/pexi)\//.test(text)) out.push(`${rel}: draws the character itself, not through shin.js`);
  return out;
}

test('the check itself finds each kind of old look (so a clean result means something)', () => {
  assert.equal(oldLookIn('x.css', '.a { color: #f0431f; }').length, 1, 'an old colour, lower case');
  assert.equal(oldLookIn('x.css', '.a { color: #DBFF49; }').length, 0, 'the new lime is not old');
  assert.equal(oldLookIn('x.css', '/* the old #F0431F was too loud */ .a { color: #DBFF49; }').length, 0, 'a comment is history');
  assert.equal(oldLookIn('x.js', '// was #F0431F\nconst c = "#DBFF49";').length, 0, 'a line comment is history');
  assert.equal(oldLookIn('x.css', "font-family: 'IBM Plex Mono'").length, 1);
  assert.equal(oldLookIn('x.js', '<span class="wordmark">pexi<i>.</i></span>').length, 1);
  assert.equal(oldLookIn('x.js', '`<img src="/img/pexi/warm.webp">`').length, 1);
  assert.equal(oldLookIn('x.js', "src: '/faces/warm/fair.svg'").length, 1);
});

test('every reachable screen file and stylesheet is in the receipt design: no old colour, font, logo or mascot', () => {
  const files = reachableFiles();
  assert.ok(files.length > 30, `found ${files.length} files to check; the tag registry or the folders moved`);
  const found = files.flatMap((f) => oldLookIn(relative(REPO, f), readFileSync(f, 'utf8')));
  assert.deepEqual(found, [], `still in the old look:\n${found.join('\n')}`);
});
