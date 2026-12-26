/**
 * When more shoppers ask at once than one thread can answer, some are told "busy, try in a few seconds" at once, so the
 * rest are answered and the server stays up. Without it (drills 2026-12-03, server machine) 500 phones timed out almost
 * to a one and after 2,000 nobody was answered at all, long after the crowd had gone.
 *
 * A scan holds the thread from its first line to its last and the thread takes in one new connection a turn
 * (catalogue/src/breathe.ts), so a crowd queues in the machine's sockets, where this program cannot see it, count it or
 * drop the phones that gave up. So the heavy requests (a scan, a price, a search) wait HERE, in order, and start one at a
 * time with the thread given back between two starts, which is when the door is opened. A request that finds WAITING_MAX
 * already waiting is refused; one whose phone has left by its turn is dropped without doing its work. UNFINISHED_MAX bounds
 * what is held while requests wait on the outside. The refusal is a 429 with a retry time because every phone in the shops
 * already shows that one with a countdown.
 */
import { breathe } from '../../catalogue/src/breathe.ts';

/** About 2 s of waiting: 0.02 s a scan after D-308 (the drill of 2026-12-03 measured 12 at a third of a second each). */
export const WAITING_MAX = 60;
export const UNFINISHED_MAX = 200;
export const RETRY_SECONDS = 5;

const HEAVY = new Set(['/api/identify', '/api/identify/photo', '/api/identify/pack', '/api/price', '/api/search', '/api/match-text', '/api/words', '/api/catalogue']);

interface Waiting {
  readonly gone: () => boolean;
  readonly go: (run: boolean) => void;
}
const queue: Waiting[] = [];
let pumping = false;
let unfinished = 0;
let refused = 0;
let dropped = 0;

async function pump(): Promise<void> {
  if (pumping) return;
  pumping = true;
  try {
    for (let next = queue.shift(); next; next = queue.shift()) {
      if (next.gone()) {
        dropped += 1;
        next.go(false);
        continue;
      }
      next.go(true);
      await breathe();
    }
  } finally {
    pumping = false;
  }
}

export interface Admission {
  /** Refused: say busy and stop. */
  readonly refused: boolean;
  /** True when it is this request's turn, false when its phone had left: do nothing more. */
  readonly turn: Promise<boolean>;
  /** Call when the answer has gone or the phone has left. Any number of times. */
  readonly done: () => void;
}

/** Null for a request this does not cover. `gone` says whether the phone has left. */
export function admit(pathname: string, gone: () => boolean): Admission | null {
  if (!HEAVY.has(pathname)) return null;
  if (queue.length >= WAITING_MAX || unfinished >= UNFINISHED_MAX) {
    refused += 1;
    return { refused: true, turn: Promise.resolve(false), done: () => {} };
  }
  unfinished += 1;
  let over = false;
  const done = (): void => { if (!over) { over = true; unfinished -= 1; } };
  const turn = new Promise<boolean>((resolve) => { queue.push({ gone, go: resolve }); });
  void pump();
  return { refused: false, turn, done };
}

export function overloadStats(): { waiting: number; unfinished: number; refused: number; dropped: number } {
  return { waiting: queue.length, unfinished, refused, dropped };
}
