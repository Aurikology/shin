// Weekly numbers, the READ-ONLY query half (routine R1, docs/distribution/SYSTEMS.md).
//
// This file is sent over ssh on stdin and run on the server (node:sqlite, node 24), and the tests run
// the very same `collect` against a fixture directory. It opens every database read-only, never writes,
// and returns aggregates only: counts and per-channel tallies. No device id, address or name leaves.
//
// Self-contained on purpose (no imports but node:sqlite, node:fs): it must run from stdin.

import { DatabaseSync } from 'node:sqlite';
import { existsSync, readFileSync } from 'node:fs';

export const LAUNCH_CUTOFF = '2026-12-02T14:51:00.000Z';
// The app's answers since 1.0.2 (onboarding-flow.js), then two that only older builds offered (x, tv).
export const HEARD_OPTIONS = ['appstore', 'friend', 'tiktok', 'instagram', 'youtube', 'reddit', 'google', 'facebook', 'news',
  'school', 'store', 'x', 'tv'];
// Test phones, never people: the store-screenshot runs and other checks name their device "probe-..." (89 by 2026-12-04).
export const PROBE_PREFIX = 'probe-';
const DAY = 86400000;

function openRO(path) {
  const db = new DatabaseSync(path, { readOnly: true });
  db.exec('PRAGMA query_only = 1');
  return db;
}
const all = (db, sql, ...args) => db.prepare(sql).all(...args);

function hasTable(db, name) {
  return all(db, "SELECT name FROM sqlite_master WHERE type='table' AND name=?", name).length > 0;
}

/** One scan's class. Refused is "not found" whatever the failure; answered is split by range_source. */
export function classify(scan) {
  if (scan.outcome === 'refused') return 'notFound';
  const rs = scan.range_source;
  if (rs === 'shin_prices') return 'observed';
  if (rs === 'claude_typical' || rs === 'gemini_typical') return 'aiEstimate';
  if (rs === 'none') return 'typicalOnly';
  return 'unrecorded'; // answered or corrected with no range source written (older rows)
}

const emptyOutcome = () => ({ observed: 0, aiEstimate: 0, typicalOnly: 0, unrecorded: 0, notFound: 0 });

function emptyGroup() {
  return {
    devices: 0, consent: 0, camera: 0, cameraLive: 0, firstScan: 0, firstVerdict: 0,
    firstScanOutcome: emptyOutcome(), allScanOutcome: emptyOutcome(), notFoundByFailure: {},
    typedSearchDevices: 0, typedSearchEvents: 0, textScans: 0,
    back7: { eligible: 0, returned: 0 },
    barcode: { devicesWithAny: 0, scans: 0, ge5: 0, ge10: 0 },
    plusSeen: 0,
    paywall: { viewDevices: 0, buyTaps: 0, restoreTaps: 0, faults: 0 },
    reviewAsked: { devices: 0, events: 0 },
    share: { basis: 'none', devices: 0, events: 0 },
    followUp: { shownDevices: 0, shown: 0, declined: 0, answeredAfter: 0 },
    heard: Object.fromEntries([...HEARD_OPTIONS, 'other', 'noAnswer'].map((k) => [k, 0])),
  };
}

/**
 * @param p { dir, from, to, now, cutoff }  ISO strings with ms and Z; `to` exclusive.
 * @returns { groups:{strangers,testers}, errors:[{section,message}], notes:[] }
 */
export function collect(p) {
  const h = [];
  try { return collectWith(p, h); } finally { for (const d of h) { try { d.close(); } catch { /* already closed */ } } }
}

function collectWith(p, h) {
  const errors = [];
  const notes = [];
  const cutoff = p.cutoff ?? LAUNCH_CUTOFF;
  const now = p.now;
  const section = (name, fn) => {
    try { return fn(); } catch (e) { errors.push({ section: name, message: String(e?.message ?? e) }); return null; }
  };

  const scansPath = `${p.dir}/scans.db`;
  const peoplePath = `${p.dir}/people.db`;
  let sdb = null; let pdb = null;
  section('open scans.db', () => { if (!existsSync(scansPath)) throw new Error('scans.db is absent'); sdb = openRO(scansPath); h.push(sdb); });
  section('open people.db', () => { if (!existsSync(peoplePath)) throw new Error('people.db is absent'); pdb = openRO(peoplePath); h.push(pdb); });
  if (!sdb) return { groups: null, errors, notes };

  for (const t of ['scan', 'event', 'consent', 'scan_rating', 'plus_seen']) {
    section(`table ${t}`, () => { if (!hasTable(sdb, t)) throw new Error(`table ${t} is absent in scans.db`); });
  }
  if (errors.length) return { groups: null, errors, notes };

  // ---- known testers, kept on the server: people.db labels plus an optional id file
  const known = new Set();
  section('tester list: people.db', () => {
    if (!pdb) return;
    if (!hasTable(pdb, 'device_person')) throw new Error('table device_person is absent in people.db');
    for (const r of all(pdb, 'SELECT device_id FROM device_person')) known.add(r.device_id);
  });
  const idFile = `${p.dir}/tester-ids.txt`;
  if (existsSync(idFile)) {
    for (const line of readFileSync(idFile, 'utf8').split('\n')) {
      const id = line.trim();
      if (id && !id.startsWith('#')) known.add(id);
    }
  } else {
    notes.push('tester-ids.txt is not on the server; testers are told apart by first seen before launch and by people.db labels only');
  }

  // ---- cohort: devices first seen in the window (earliest sign of life in scan, event, consent, scan_rating)
  const cohortRows = section('cohort', () => all(sdb, `
    WITH ev AS (
      SELECT device_id d, created_at t FROM event
      UNION ALL SELECT device_id, scanned_at FROM scan
      UNION ALL SELECT device_id, updated_at FROM consent
      UNION ALL SELECT device_id, rated_at FROM scan_rating)
    SELECT d, MIN(t) f FROM ev WHERE d NOT LIKE 'removed:%' GROUP BY d HAVING MIN(t) >= ? AND MIN(t) < ?`, p.from, p.to));
  if (!cohortRows) return { groups: null, errors, notes };
  const probes = cohortRows.filter((r) => String(r.d).startsWith(PROBE_PREFIX)).length;
  if (probes) notes.push(`${probes} test phone(s) named ${PROBE_PREFIX}... first seen in the window are left out of every count`);

  const dev = new Map(); // id -> { first, group, flags }
  for (const r of cohortRows) {
    if (String(r.d).startsWith(PROBE_PREFIX)) continue;
    const tester = r.f < cutoff || known.has(r.d);
    dev.set(r.d, { first: r.f, g: tester ? 'testers' : 'strangers' });
  }
  const groups = { strangers: emptyGroup(), testers: emptyGroup() };
  const G = (id) => groups[dev.get(id).g];
  for (const id of dev.keys()) G(id).devices += 1;

  // "consent" is the Agree tap: the app writes an "agreement" event (there is no consent screen_view).
  const marks = { consent: new Set(), camera: new Set(), cameraLive: new Set(), typed: new Set(), paywallView: new Set(),
    review: new Set(), shareDone: new Set(), shareView: new Set() };

  // ---- events in the window, tallied per device and type
  section('events', () => {
    const rows = all(sdb, `SELECT device_id d, type t, json_extract(payload,'$.screen') s, COUNT(*) n FROM event
      WHERE created_at >= ? AND created_at < ? GROUP BY 1,2,3`, p.from, p.to);
    const shareEv = { done: new Map(), view: new Map() };
    for (const r of rows) {
      if (!dev.has(r.d)) continue;
      const g = G(r.d);
      if (r.t === 'agreement') marks.consent.add(r.d);
      else if (r.t === 'follow_up_shown') { if (!marks.followUp) marks.followUp = new Set(); marks.followUp.add(r.d); g.followUp.shown += r.n; }
      else if (r.t === 'follow_up_declined') g.followUp.declined += r.n;
      else if (r.t === 'screen_view' && r.s === 'camera') marks.camera.add(r.d);
      else if (r.t === 'screen_view' && r.s === 'paywall') marks.paywallView.add(r.d);
      else if (r.t === 'screen_view' && r.s === 'share') { marks.shareView.add(r.d); shareEv.view.set(r.d, r.n); }
      else if (r.t === 'camera_live') marks.cameraLive.add(r.d);
      else if (r.t === 'typed_search') { marks.typed.add(r.d); g.typedSearchEvents += r.n; }
      else if (r.t === 'paywall_buy') g.paywall.buyTaps += r.n;
      else if (r.t === 'paywall_restore') g.paywall.restoreTaps += r.n;
      else if (r.t === 'paywall_fault') g.paywall.faults += r.n;
      else if (r.t === 'review_asked') { marks.review.add(r.d); g.reviewAsked.events += r.n; }
      else if (r.t === 'share_done') { marks.shareDone.add(r.d); shareEv.done.set(r.d, r.n); }
    }
    // share: share_done if the app ever wrote one, else screen_view of share, labelled as opens
    const anyDone = marks.shareDone.size > 0;
    for (const [id, n] of (anyDone ? shareEv.done : shareEv.view)) {
      const g = G(id); g.share.basis = anyDone ? 'share_done' : 'screen_view_share_opens'; g.share.devices += 1; g.share.events += n;
    }
    for (const g of Object.values(groups)) if (g.share.basis === 'none') g.share.basis = anyDone ? 'share_done' : 'screen_view_share_opens';
    for (const [set, key] of [[marks.consent, 'consent'], [marks.camera, 'camera'], [marks.cameraLive, 'cameraLive'],
      [marks.typed, 'typedSearchDevices'], [marks.review, null]]) {
      for (const id of set) { const g = G(id); if (key) g[key] += 1; else g.reviewAsked.devices += 1; }
    }
    for (const id of marks.paywallView) G(id).paywall.viewDevices += 1;
    for (const id of marks.followUp ?? []) G(id).followUp.shownDevices += 1;
  });

  // ---- the "heard" answer: event onboarding_answer, step heard, key heardFrom; first live answer per device. Since 1.0.2
  // it is asked after the first answer (where = after_answer), no longer during setup.
  section('heard answers', () => {
    const rows = all(sdb, `SELECT device_id d, json_extract(payload,'$.value') v, json_extract(payload,'$.where') w FROM event
      WHERE type='onboarding_answer' AND json_extract(payload,'$.step')='heard' AND json_extract(payload,'$.kept') IS NULL
        AND created_at >= ? AND created_at < ? ORDER BY id`, p.from, p.to);
    const seen = new Set();
    for (const r of rows) {
      if (!dev.has(r.d) || seen.has(r.d)) continue;
      seen.add(r.d);
      if (r.w === 'after_answer') G(r.d).followUp.answeredAfter += 1;
      G(r.d).heard[HEARD_OPTIONS.includes(r.v) ? r.v : 'other'] += 1;
    }
    for (const [id] of dev) if (!seen.has(id)) G(id).heard.noAnswer += 1;
  });

  // ---- scans (demo scans are not real use)
  section('scans', () => {
    const rows = all(sdb, `SELECT id, device_id d, kind, outcome, range_source, failure_class, scanned_at FROM scan
      WHERE is_demo = 0 AND scanned_at >= ? AND scanned_at < ? ORDER BY scanned_at, id`, p.from, p.to);
    const byDev = new Map();
    for (const r of rows) {
      if (!dev.has(r.d)) continue;
      if (!byDev.has(r.d)) byDev.set(r.d, []);
      byDev.get(r.d).push(r);
    }
    for (const [id, list] of byDev) {
      const g = G(id);
      g.firstScan += 1;
      if (list.some((s) => s.outcome !== 'refused')) g.firstVerdict += 1;
      g.firstScanOutcome[classify(list[0])] += 1;
      for (const s of list) {
        const c = classify(s);
        g.allScanOutcome[c] += 1;
        if (c === 'notFound') { const k = s.failure_class || 'unrecorded'; g.notFoundByFailure[k] = (g.notFoundByFailure[k] ?? 0) + 1; }
        if (s.kind === 'text') g.textScans += 1;
      }
      const bc = list.filter((s) => s.kind === 'barcode').length;
      if (bc > 0) { g.barcode.devicesWithAny += 1; g.barcode.scans += bc; if (bc >= 5) g.barcode.ge5 += 1; if (bc >= 10) g.barcode.ge10 += 1; }
    }
  });

  // ---- came back on another UTC day within 7 days of first seen (app_open or a real scan); only devices a full 7 days old
  section('day-7 return', () => {
    const acts = all(sdb, `SELECT device_id d, created_at t FROM event WHERE type='app_open' AND created_at >= ? AND created_at < ?
      UNION ALL SELECT device_id, scanned_at FROM scan WHERE is_demo = 0 AND scanned_at >= ? AND scanned_at < ?`, p.from, now, p.from, now);
    const by = new Map();
    for (const a of acts) { if (!dev.has(a.d)) continue; if (!by.has(a.d)) by.set(a.d, []); by.get(a.d).push(a.t); }
    for (const [id, d] of dev) {
      const end = new Date(Date.parse(d.first) + 7 * DAY).toISOString();
      if (end > now) continue; // not a week old yet: not counted, not zero
      const g = G(id); g.back7.eligible += 1;
      const day0 = d.first.slice(0, 10);
      if ((by.get(id) ?? []).some((t) => t > d.first && t <= end && t.slice(0, 10) !== day0)) g.back7.returned += 1;
    }
  });

  // ---- Plus confirmed by RevenueCat when the quota was checked (plus_seen)
  section('plus_seen', () => {
    for (const r of all(sdb, 'SELECT device_id d FROM plus_seen WHERE seen_at < ?', p.to)) if (dev.has(r.d)) G(r.d).plusSeen += 1;
  });


  return { groups, errors, notes };
}
