/**
 * The camera light is called "flash" in both languages, the same word the setup switch
 * uses ("Automatic flash" / "Flash automatique"). No text a shopper can see or hear,
 * VoiceOver labels included, says "torch" or "lampe". And the Settings row that reopens
 * the welcome flow is named for what it holds.
 *
 * Code identifiers (cam_torch, data-torch, .torch-btn) are not words a person reads:
 * the word-boundary match passes the keys, and only the string modules and static pages
 * are scanned.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { transformSync } from 'esbuild';

const BANNED = /\b(?:torch|lampe)\b/i;
const PUBLIC = new URL('../public/', import.meta.url);
const read = (name) => readFileSync(fileURLToPath(new URL(name, PUBLIC)), 'utf8');

/** Every strings module, found by name so a new one is scanned without editing this list. */
const MODULES = readdirSync(fileURLToPath(new URL('js/', PUBLIC)))
  .filter((n) => /(?:-strings|^voice(?:-[a-z]+)?)\.js$/.test(n))
  .sort();

/** Every string and line function reachable from a module's exports. */
function walk(value, path, out, seen = new Set()) {
  if (typeof value === 'string') out.push([path, value]);
  // A line function is read as source, so every branch of it is checked, not only the
  // one a made-up set of facts would take.
  else if (typeof value === 'function') out.push([`${path}()`, value.toString()]);
  else if (value && typeof value === 'object' && !seen.has(value)) {
    seen.add(value);
    for (const [k, v] of Object.entries(value)) walk(v, `${path}.${k}`, out, seen);
  }
  return out;
}

test('no exported string or line says torch or lampe', async () => {
  for (const name of ['ui-strings.js', 'onboarding-strings.js', 'voice.js', 'voice-fr.js']) {
    assert.ok(MODULES.includes(name), `${name} is not being scanned`);
  }
  const hits = [];
  let checked = 0;
  for (const name of MODULES) {
    const mod = await import(new URL(`js/${name}`, PUBLIC).href);
    for (const [path, s] of walk({ ...mod }, name, [])) {
      checked += 1;
      if (BANNED.test(s)) hits.push(`${path}: ${s}`);
    }
  }
  assert.ok(checked > 1500, `walked ${checked} strings, expected the whole voice and UI tables`);
  assert.deepEqual(hits, [], `still says torch or lampe:\n${hits.join('\n')}`);
});

// The English voice table is not exported, so the sources are read too, comments removed.
test('no string module or static page spells torch or lampe outside a comment', () => {
  const hits = [];
  const scan = (name, text) => {
    for (const m of text.matchAll(new RegExp(BANNED, 'gi'))) {
      hits.push(`${name}: ${text.slice(Math.max(0, m.index - 40), m.index + 40).replace(/\s+/g, ' ')}`);
    }
  };
  for (const name of MODULES) {
    scan(name, transformSync(read(`js/${name}`), { loader: 'js', charset: 'utf8', legalComments: 'none', minifyWhitespace: true }).code);
  }
  for (const name of ['index.html', 'licences.html', 'manifest.webmanifest', 'manifest.fr.webmanifest']) {
    scan(name, read(name).replace(/<!--[\s\S]*?-->/g, ''));
  }
  assert.deepEqual(hits, [], `still says torch or lampe:\n${hits.join('\n')}`);
});

test('the Settings row that reopens the welcome flow is named Setup instructions', async () => {
  const { TABLES } = await import(new URL('js/ui-strings.js', PUBLIC).href);
  assert.equal(TABLES.en.onb_replay_row, 'Setup instructions');
  assert.equal(TABLES.fr.onb_replay_row, 'Instructions de configuration');
});
