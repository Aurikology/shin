/**
 * Referrals (gap 104; Aurik 2026-12-04: "referrals get free scan").
 *
 * THE RULE. Every phone has one invite code, made the first time it asks. A phone that enters someone
 * else's code gets REWARD free scans, and so does the phone whose code it was, once per new phone and
 * for at most MAX_REWARDED invites per code. A free scan is spent only when the week's free limit is
 * used up (scan-quota.ts scanLimitRefusal), so it never disappears while the week still has room, and
 * it does not expire. Plus does not spend them. With the weekly limit off they are counted and never
 * needed.
 *
 * WHAT IS REFUSED, each with its own reason so the screen can say it: an unknown code, your own code,
 * a second code on the same phone, and the code of a phone that already used yours (two phones trading
 * codes back and forth for scans). Past MAX_REWARDED the code still works for the new phone, which gets
 * its scans; the owner stops earning.
 *
 * A SPEND THAT BOUGHT NOTHING COMES BACK (2026-12-05). The scan is let through before the lookup, so the
 * spend is written down (referral_spend, migration 27). Once SETTLE_MS has passed, each spend is paired
 * with a counted scan of this phone that followed it (the same test as the weekly count); a spend with
 * none, because the lookup failed or a later check refused the scan, is refunded. Settled whenever this
 * phone's credits are read or spent, so nothing runs in the background.
 *
 * STORAGE. Four tables in scans.db (migrations.ts versions 26 and 27). Like the rest of the scan store, a
 * database that cannot be read is counted in `dropped` and answers "nothing": no code, no credits, a
 * refusal the screen reads as "try again".
 */
import { randomInt } from 'node:crypto';
import { activeScanStore, COUNTED_KIND, openScanStore } from './scans.ts';

/** Free scans each side gets per invite. */
export const REWARD = 5;
/** Invites a code earns its owner scans for. */
export const MAX_REWARDED = 10;
/** No 0/O, 1/I/L: a code is read aloud and typed from a screenshot. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;
export const CODE_SHAPE = /^[A-HJ-NP-Z2-9]{6}$/;

export type RedeemRefusal = 'bad_code' | 'unknown_code' | 'own_code' | 'already_used' | 'mutual' | 'unavailable';

export interface ReferralState {
  readonly code: string | null;
  /** Free scans left from invites. */
  readonly credits: number;
  /** New phones that used this code. */
  readonly invited: number;
  /** True once this phone has used someone's code. */
  readonly redeemed: boolean;
  readonly reward: number;
  readonly maxRewarded: number;
}

function store() {
  return activeScanStore() ?? openScanStore();
}

function fail<T>(err: unknown, value: T): T {
  const s = store();
  s.dropped += 1;
  s.droppedWhy = err instanceof Error ? err.message : String(err);
  return value;
}

function makeCode(): string {
  let c = '';
  for (let i = 0; i < CODE_LENGTH; i += 1) c += ALPHABET[randomInt(ALPHABET.length)];
  return c;
}

/** A typed code as the table keeps it: upper case, spaces and dashes out. */
export function normaliseCode(raw: unknown): string {
  return typeof raw === 'string' ? raw.toUpperCase().replace(/[\s-]/g, '') : '';
}

/** This phone's code, made on first ask. Null only when the store cannot be written. */
export function codeFor(deviceId: string, now: Date = new Date()): string | null {
  const db = store().db;
  if (!db) return null;
  try {
    const row = db.prepare('SELECT code FROM referral_code WHERE device_id = ?').get(deviceId) as { code: string } | undefined;
    if (row) return row.code;
    for (let tries = 0; tries < 8; tries += 1) {
      const code = makeCode();
      const r = db.prepare('INSERT OR IGNORE INTO referral_code (device_id, code, created_at) VALUES (?, ?, ?)').run(deviceId, code, now.toISOString());
      if (Number(r.changes) === 1) return code;
      const again = db.prepare('SELECT code FROM referral_code WHERE device_id = ?').get(deviceId) as { code: string } | undefined;
      if (again) return again.code;
    }
    return null;
  } catch (err) {
    return fail(err, null);
  }
}

/** How long a spend waits for its scan to be counted before it is settled. */
export const SETTLE_MS = 2 * 60 * 1000;

/**
 * Settles this phone's spends older than SETTLE_MS: each one is paired with a counted scan, not already
 * paired, from the spend to SETTLE_MS after it (a scan row's time is taken when it is written, after the
 * gate); one with no such scan is refunded.
 */
function settleSpends(db: NonNullable<ReturnType<typeof store>['db']>, deviceId: string, now: Date): void {
  const open = db
    .prepare('SELECT id, spent_at FROM referral_spend WHERE device_id = ? AND settled = 0 AND spent_at <= ? ORDER BY spent_at, id')
    .all(deviceId, new Date(now.getTime() - SETTLE_MS).toISOString()) as unknown as { id: number; spent_at: string }[];
  if (open.length === 0) return;
  const findScan = db.prepare(
    `SELECT id FROM scan
      WHERE device_id = ? AND ${COUNTED_KIND} AND outcome = 'answered'
        AND failure_class IS NULL AND resolved_label IS NOT NULL AND is_demo = 0
        AND scanned_at >= ? AND scanned_at <= ?
        AND id NOT IN (SELECT scan_id FROM referral_spend WHERE device_id = ? AND scan_id IS NOT NULL)
      ORDER BY scanned_at, id LIMIT 1`,
  );
  const pair = db.prepare('UPDATE referral_spend SET settled = 1, scan_id = ? WHERE id = ?');
  const refund = db.prepare('UPDATE referral_credit SET credits = credits + 1 WHERE device_id = ?');
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const s of open) {
      const at = Date.parse(s.spent_at);
      const scan = findScan.get(
        deviceId,
        s.spent_at,
        new Date(at + SETTLE_MS).toISOString(),
        deviceId,
      ) as { id: number } | undefined;
      pair.run(scan ? scan.id : null, s.id);
      if (!scan) refund.run(deviceId);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

/** Free scans from invites this phone has left, after settling its old spends. 0 when the store cannot be read. */
export function creditsFor(deviceId: string, now: Date = new Date()): number {
  const db = store().db;
  if (!db) return 0;
  try {
    settleSpends(db, deviceId, now);
    const row = db.prepare('SELECT credits FROM referral_credit WHERE device_id = ?').get(deviceId) as { credits: number } | undefined;
    return row ? Number(row.credits) : 0;
  } catch (err) {
    return fail(err, 0);
  }
}

/** Spends one free scan from invites and writes the spend down. True when there was one to spend. */
export function spendCredit(deviceId: string, now: Date = new Date()): boolean {
  const db = store().db;
  if (!db) return false;
  try {
    settleSpends(db, deviceId, now);
    db.exec('BEGIN IMMEDIATE');
    try {
      const r = db.prepare('UPDATE referral_credit SET credits = credits - 1 WHERE device_id = ? AND credits > 0').run(deviceId);
      const spent = Number(r.changes) === 1;
      if (spent) db.prepare('INSERT INTO referral_spend (device_id, spent_at) VALUES (?, ?)').run(deviceId, now.toISOString());
      db.exec('COMMIT');
      return spent;
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  } catch (err) {
    return fail(err, false);
  }
}

/** What the invite screen shows: the code (made if new), scans left, how many used it, whether this phone used one. */
export function referralState(deviceId: string, now: Date = new Date()): ReferralState {
  const code = codeFor(deviceId, now);
  const db = store().db;
  let invited = 0;
  let redeemed = false;
  try {
    if (db) {
      invited = Number((db.prepare('SELECT COUNT(*) AS n FROM referral WHERE referrer = ?').get(deviceId) as { n: number }).n);
      redeemed = db.prepare('SELECT 1 FROM referral WHERE invitee = ?').get(deviceId) !== undefined;
    }
  } catch (err) {
    fail(err, null);
  }
  return { code, credits: creditsFor(deviceId, now), invited, redeemed, reward: REWARD, maxRewarded: MAX_REWARDED };
}

/** Uses a friend's code. On success both phones are credited in one transaction. */
export function redeem(
  deviceId: string,
  rawCode: unknown,
  now: Date = new Date(),
): { ok: true; credits: number; reward: number } | { ok: false; reason: RedeemRefusal } {
  const code = normaliseCode(rawCode);
  if (!CODE_SHAPE.test(code)) return { ok: false, reason: 'bad_code' };
  const db = store().db;
  if (!db) return { ok: false, reason: 'unavailable' };
  try {
    const owner = db.prepare('SELECT device_id FROM referral_code WHERE code = ?').get(code) as { device_id: string } | undefined;
    if (!owner) return { ok: false, reason: 'unknown_code' };
    const referrer = owner.device_id;
    if (referrer === deviceId) return { ok: false, reason: 'own_code' };
    if (db.prepare('SELECT 1 FROM referral WHERE invitee = ?').get(deviceId) !== undefined) return { ok: false, reason: 'already_used' };
    if (db.prepare('SELECT 1 FROM referral WHERE invitee = ? AND referrer = ?').get(referrer, deviceId) !== undefined) {
      return { ok: false, reason: 'mutual' };
    }
    const earned = Number((db.prepare('SELECT COUNT(*) AS n FROM referral WHERE referrer = ? AND rewarded = 1').get(referrer) as { n: number }).n);
    const rewardOwner = earned < MAX_REWARDED;
    const give = db.prepare(
      'INSERT INTO referral_credit (device_id, credits) VALUES (?, ?) ON CONFLICT(device_id) DO UPDATE SET credits = credits + excluded.credits',
    );
    db.exec('BEGIN IMMEDIATE');
    try {
      const r = db.prepare('INSERT OR IGNORE INTO referral (invitee, referrer, rewarded, created_at) VALUES (?, ?, ?, ?)').run(deviceId, referrer, rewardOwner ? 1 : 0, now.toISOString());
      if (Number(r.changes) !== 1) {
        db.exec('ROLLBACK');
        return { ok: false, reason: 'already_used' };
      }
      give.run(deviceId, REWARD);
      if (rewardOwner) give.run(referrer, REWARD);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    return { ok: true, credits: creditsFor(deviceId, now), reward: REWARD };
  } catch (err) {
    return fail(err, { ok: false as const, reason: 'unavailable' as const });
  }
}
