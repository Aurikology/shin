#!/usr/bin/env node
// Reads what GateTests wrote and says green or red. `node judge.mjs --selftest` checks the rules fail when they should.
import { readFileSync } from 'node:fs';

const whole = (p) => [p.title, ...(p.texts ?? [])].join(' ');
const isLocation = (p) => /location/i.test(whole(p));
const isPermission = (p) => /would like|allow .*to |to use your|current location|location services/i.test(whole(p));

export function judge(events, scenario) {
  const bad = [];
  // extras installs the version shoppers have now first; what that old version asked is not this build's fault.
  const prompts = events.filter((e) => e.type === 'prompt' && !e.prev);
  for (const p of prompts) {
    const heading = p.title || p.texts?.[0] || '';
    const where = `${p.phase} launch, ${p.source} prompt "${heading}" (${p.shot})`;
    if (/localhost/i.test(whole(p))) bad.push(`says "localhost": ${where}`);
    if (!isPermission(p)) continue;
    const quoted = [...heading.matchAll(/[“"]([^”"]+)[”"]/g)].map((m) => m[1]);
    if (!quoted.includes('Pexi') || quoted.some((q) => q !== 'Pexi')) bad.push(`the asker is not "Pexi": ${where}`);
  }
  // "Allow Once" and a switched-off Location Services make iOS ask again by design, so only the asker is judged there.
  if (scenario === 'allow' || scenario === 'deny') {
    for (const p of prompts.filter((x) => x.phase === 'second' && isLocation(x))) {
      bad.push(`location asked again on the second launch: "${p.title || p.texts?.[0]}" (${p.shot})`);
    }
  }
  if (scenario === 'extras') {
    const saved = (phase) => events.find((e) => e.type === 'saved-item' && e.phase === phase);
    if (!saved('before-update')?.found) bad.push('the item was never listed before the update, so the update was not tested');
    else if (!saved('after-update')?.found) bad.push('the saved item is gone after installing over the previous version');
    const offline = events.find((e) => e.type === 'no-server');
    if (!offline || !(offline.texts > 0)) bad.push('blank screen (or no result) when opened with no server');
    const cold = events.filter((e) => e.type === 'cold-start');
    if (!cold.length || cold.some((e) => e.seconds < 0)) bad.push('a cold start never reached the camera screen');
    if (!events.some((e) => e.type === 'screens-walk' && e.camera)) bad.push('largest text: first run never reached the camera');
    return bad;
  }
  // A run that never got there proves nothing, so it is never green.
  if (!events.some((e) => e.type === 'reached' && e.phase === 'first')) bad.push('first run never reached the camera screen');
  if (!events.some((e) => e.type === 'reopen' && e.reachedCamera)) bad.push('reopening never reached the camera screen');
  if (scenario !== 'off' && !prompts.some((p) => p.phase === 'first' && isLocation(p))) {
    bad.push('no location prompt was seen during the first run, so location was never turned on');
  }
  return bad;
}

function selftest() {
  const done = [{ type: 'reached', phase: 'first' }, { type: 'reopen', phase: 'second', reachedCamera: true }];
  const ask = (phase, title) => ({ type: 'prompt', phase, source: 'system', title, texts: [], shot: 'x' });
  const good = ask('first', 'Allow “Pexi” to use your location?');
  const cases = [
    ['clean run', [good, ...done], 0],
    ['localhost', [good, ask('first', '“localhost” would like to use your current location.'), ...done], 2],
    ['other asker', [good, ask('first', '“App” Would Like to Access the Camera'), ...done], 1],
    ['asked again', [good, ask('second', 'Allow “Pexi” to use your location?'), ...done], 1],
    ['never asked', done, 1],
    ['never arrived', [good], 2],
  ];
  const bad = ask('first', '“localhost” would like to use your current location.');
  const extrasOk = [{ type: 'saved-item', phase: 'before-update', found: true }, { type: 'saved-item', phase: 'after-update', found: true },
    { type: 'no-server', texts: 3 }, { type: 'cold-start', seconds: 5 }, { type: 'screens-walk', camera: true }];
  cases.push(['extras: the old version said localhost', [{ ...bad, prev: true }, good, ...extrasOk], 0, 'extras']);
  cases.push(['extras: the new version said localhost', [{ ...bad, prev: true }, bad, ...extrasOk], 2, 'extras']);
  let failed = 0;
  for (const [name, events, want, scenario = 'allow'] of cases) {
    const got = judge(events, scenario).length;
    if (got !== want) { failed += 1; console.log(`selftest ${name}: wanted ${want} faults, got ${got}`); }
  }
  console.log(failed ? 'selftest FAILED' : `selftest ok (${cases.length} cases)`);
  process.exit(failed ? 1 : 0);
}

if (process.argv[2] === '--selftest') selftest();
else {
  const [file, scenario = 'allow'] = process.argv.slice(2);
  let events;
  try {
    events = readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  } catch (err) {
    console.log(`COULD NOT RUN: no events to judge (${err.message})`);
    process.exit(2);
  }
  for (const p of events.filter((e) => e.type === 'prompt')) {
    console.log(`prompt [${p.phase}/${p.source}] ${p.title || p.texts?.[0]} -> ${p.tapped} (${p.shot})`);
  }
  const bad = judge(events, scenario);
  for (const line of bad) console.log(`FAIL ${line}`);
  console.log(bad.length ? `RED (${scenario}): ${bad.length} fault(s)` : `GREEN (${scenario})`);
  process.exit(bad.length ? 1 : 0);
}
