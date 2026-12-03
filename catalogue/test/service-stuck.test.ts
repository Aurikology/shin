/**
 * One slow search is one shopper's slow search (2026-12-03, Aurik: "If i search up 'water', it just loads forever"):
 * the thread it is stuck in is replaced and everybody else's search is answered.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startCatalogueService } from '../src/service.ts';

const workerUrl = new URL('./helpers/slow-worker.mjs', import.meta.url);
const start = (timeoutMs: number) => startCatalogueService('none', { warm: false, workerUrl, timeoutMs });
const ask = (s: ReturnType<typeof start>, text: string) => s.search({ text }) as unknown as Promise<{ text: string }>;

test('a search stuck past the ceiling errors, and the next search is answered at once', async () => {
  const s = start(400);
  try {
    await ask(s, 'up');
    await assert.rejects(ask(s, 'hang'), /did not answer a search within 400 ms/);
    const t = Date.now();
    assert.equal((await ask(s, 'milk')).text, 'milk');
    assert.ok(Date.now() - t < 400, `waited ${Date.now() - t} ms behind the stuck one`);
  } finally {
    await s.close();
  }
});

test('searches already waiting behind it are answered by the new thread', async () => {
  const s = start(1_500);
  try {
    await ask(s, 'up');
    const stuck = assert.rejects(ask(s, 'hang'), /did not answer/);
    await new Promise((r) => setTimeout(r, 700));
    const waiting = ask(s, 'milk');
    await stuck;
    assert.equal((await waiting).text, 'milk');
  } finally {
    await s.close();
  }
});

test('a crashed thread fails what it held and the next search starts another', async () => {
  const s = start(2_000);
  try {
    await assert.rejects(ask(s, 'crash'), /the thread crashed/);
    assert.equal((await ask(s, 'milk')).text, 'milk');
  } finally {
    await s.close();
  }
});

test('a thread that is only busy is left alone, and one stuck thread is replaced at a time', async () => {
  const said: string[] = [];
  const real = console.error;
  console.error = (...a: unknown[]) => { said.push(a.join(' ')); };
  const s = start(500);
  try {
    await ask(s, 'up');
    // Four of 220 ms each: the last is past 500 ms but the thread answered meanwhile, so it is a queue and not stuck.
    await Promise.allSettled([ask(s, 'busy'), ask(s, 'busy'), ask(s, 'busy'), ask(s, 'busy')]);
    assert.equal(said.filter((x) => x.includes('took over')).length, 0, said.join(' | '));
    await ask(s, 'milk').catch(() => {});
    await assert.rejects(ask(s, 'hang'));
    await ask(s, 'milk').catch(() => {});
    await assert.rejects(ask(s, 'hang'));
    assert.equal(said.filter((x) => x.includes('took over')).length, 1, 'threads pile up under a flood of slow searches');
  } finally {
    console.error = real;
    await s.close();
  }
});

test('a thread still starting is waited for, not started over', async () => {
  const said: string[] = [];
  const real = console.error;
  console.error = (...a: unknown[]) => { said.push(a.join(' ')); };
  const s = startCatalogueService('boot:900', { warm: false, timeoutMs: 300, workerUrl });
  try {
    await assert.rejects(ask(s, 'milk'));
    assert.deepEqual(said, []);
    await new Promise((r) => setTimeout(r, 900));
    assert.equal((await ask(s, 'milk')).text, 'milk');
  } finally {
    console.error = real;
    await s.close();
  }
});
