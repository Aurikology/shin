/**
 * Gives the server's thread back for TURNS turns. One turn is not enough: Node takes in ONE new connection a turn (libuv
 * 1.45 on), so work that holds 50 ms and gives back one turn lets in 20 phones a second, and the rest wait at the door
 * until they give up (measured on the server machine 2026-12-03: the last of 200 phones waited 10.2 s with one turn and
 * 0.4 s with 32). An idle turn costs microseconds.
 */
export const TURNS = 32;

export async function breathe(turns: number = TURNS): Promise<void> {
  for (let i = 0; i < turns; i++) await new Promise<void>((resolve) => { setImmediate(resolve); });
}
