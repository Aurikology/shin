/** A crowd is told "busy" at once so the server stays up (2,000 phones in the 2026-12-03 drill left it answering nobody). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { Worker } from 'node:worker_threads';
import type { AddressInfo } from 'node:net';
import { breathe } from '../../catalogue/src/breathe.ts';
import { admit, overloadStats, UNFINISHED_MAX, WAITING_MAX } from '../src/overload.ts';

const here = (): boolean => false;

test('a light route is never covered', () => {
  for (const p of ['/api/health', '/api/events/batch', '/api/quota', '/api/app-status', '/']) assert.equal(admit(p, here), null);
});

test('heavy requests start one at a time, in order; past the line they are refused; a phone that left is dropped', async () => {
  const before = overloadStats();
  const started: number[] = [];
  let left = false;
  const line = Array.from({ length: WAITING_MAX + 1 }, (_, i) => admit('/api/identify', i === 3 ? () => left : here)!);
  // The first started at once; the rest fill the line.
  assert.equal(overloadStats().waiting, WAITING_MAX);
  assert.ok(line.every((a) => !a.refused));
  const extra = admit('/api/price', here)!;
  assert.equal(extra.refused, true);
  assert.equal(overloadStats().refused, before.refused + 1);
  left = true;
  const ran = await Promise.all(line.map(async (a, i) => {
    const mine = await a.turn;
    if (mine) started.push(i);
    a.done();
    a.done(); // told twice: counted once
    return mine;
  }));
  assert.deepEqual(started, line.map((_, i) => i).filter((i) => i !== 3), 'in order, and not the one whose phone left');
  assert.equal(ran[3], false);
  assert.equal(overloadStats().dropped, before.dropped + 1);
  assert.deepEqual([overloadStats().waiting, overloadStats().unfinished], [0, 0]);
});

test('requests waiting on the outside do not hold up the line, until the ceiling', async () => {
  const held = [];
  for (let i = 0; i < UNFINISHED_MAX; i++) {
    const a = admit('/api/search', here)!;
    assert.equal(a.refused, false, `number ${i}`);
    assert.equal(await a.turn, true);
    held.push(a);
  }
  assert.equal(admit('/api/search', here)!.refused, true);
  held[0]!.done();
  const next = admit('/api/search', here)!;
  assert.equal(next.refused, false);
  await next.turn;
  next.done();
  for (const a of held) a.done();
  assert.equal(overloadStats().unfinished, 0);
});

test('the door stays open between two holds of the thread: 60 new phones are all answered while it works', async () => {
  const s = http.createServer((_q, r) => { r.end('x'); });
  await new Promise<void>((r) => { s.listen(0, '127.0.0.1', r); });
  const w = new Worker(`
    const { workerData, parentPort } = require('node:worker_threads'); const http = require('node:http');
    const t0 = performance.now();
    Promise.all(Array.from({ length: 60 }, () => new Promise((res) => http.get({ host: '127.0.0.1', port: workerData, agent: false }, (m) => { m.resume(); m.on('end', res); }).on('error', res))))
      .then(() => parentPort.postMessage(performance.now() - t0));`, { eval: true, workerData: (s.address() as AddressInfo).port });
  let took = 0;
  w.on('message', (ms: number) => { took = ms; });
  for (let i = 0; i < 400 && took === 0; i++) {
    const t = performance.now();
    while (performance.now() - t < 50) { /* hold */ }
    await breathe();
  }
  await w.terminate();
  s.close();
  assert.ok(took > 0 && took < 2_000, `60 phones took ${Math.round(took)} ms; with one turn a hold they take 3 s`);
});
