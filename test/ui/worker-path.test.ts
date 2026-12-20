// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { $, boot, pieces } from './setup';
import { run, type Job } from '../../src/app/worker';

// A working worker (run in-process here): results arrive by message, newest request wins.
class FakeWorker extends EventTarget {
  posted = 0;
  constructor() { super(); (globalThis as unknown as { lastWorker: FakeWorker }).lastWorker = this; }
  postMessage(job: Job) { this.posted++; ((globalThis as unknown as { posted: Job[] }).posted ??= []).push(job); setTimeout(() => this.dispatchEvent(new MessageEvent('message', { data: run(job) })), 5); }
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
  it('shows the strings first, and the 20,000-character comparison when its own worker is done', async () => {
    const posted = (globalThis as unknown as { posted: Job[] }).posted;
    const compareJob = posted.find((j) => j.compareOnly);
    expect(compareJob?.compareLen).toBe(20000);
    expect(posted.find((j) => j.id === compareJob!.id && !j.compareOnly)?.compareLen).toBeUndefined(); // the strings' job skips it
    await new Promise((r) => setTimeout(r, 200));
    expect($('#upsell').textContent).toMatch(/With a 20,000-character limit/);
  }, 60_000);
});
