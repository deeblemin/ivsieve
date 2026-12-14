// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { boot, pieces } from './setup';

// A browser whose module worker fails to start (e.g. an older engine): the page must still compute.
class BrokenWorker extends EventTarget {
  constructor() { super(); }
  postMessage() { setTimeout(() => this.dispatchEvent(Object.assign(new Event('error', { cancelable: true }))), 10); }
  terminate() {}
}

describe('worker fallback', () => {
  it('falls back to computing on the page when the worker errors', async () => {
    (globalThis as unknown as { Worker: unknown }).Worker = BrokenWorker;
    await boot();
    expect(pieces().length).toBeGreaterThan(0);
    expect(document.documentElement.dataset.engine).toBe('inline');
  }, 60_000);
});
