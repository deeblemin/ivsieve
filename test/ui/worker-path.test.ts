// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { boot, pieces } from './setup';
import { run, type Job } from '../../src/app/worker';

// A working worker (run in-process here): results arrive by message, newest request wins.
class FakeWorker extends EventTarget {
  posted = 0;
  constructor() { super(); (globalThis as unknown as { lastWorker: FakeWorker }).lastWorker = this; }
  postMessage(job: Job) { this.posted++; setTimeout(() => this.dispatchEvent(new MessageEvent('message', { data: run(job) })), 5); }
  terminate() {}
}

describe('background worker', () => {
  it('computes strings through the worker', async () => {
    (globalThis as unknown as { Worker: unknown }).Worker = FakeWorker;
    await boot();
    expect(pieces().length).toBeGreaterThan(0);
    expect(document.documentElement.dataset.engine).toBe('worker');
    expect((globalThis as unknown as { lastWorker: FakeWorker }).lastWorker.posted).toBeGreaterThan(0);
  }, 60_000);
});
