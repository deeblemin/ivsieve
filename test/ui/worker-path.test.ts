// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { $, boot, pieces, until } from './setup';
import { encodeState, example, rule } from '../../src/app/state';
import { handle, type Task } from '../../src/app/worker';

// Working workers (run in-process here): results arrive by message, in whatever order they finish.
const posted: Task[] = [];
let made = 0;
class FakeWorker extends EventTarget {
  constructor() { super(); made++; }
  postMessage(t: Task) { posted.push(t); setTimeout(() => this.dispatchEvent(new MessageEvent('message', { data: handle(t) })), 5); }
  terminate() {}
}

describe('background workers', () => {
  it('computes strings on a pool of workers, one fewer than the cores', async () => {
    (globalThis as unknown as { Worker: unknown }).Worker = FakeWorker;
    Object.defineProperty(navigator, 'hardwareConcurrency', { value: 4, configurable: true });
    // One a longer limit helps.
    await boot(`#s=${encodeState({ ...example(), targets: [{ species: 'salamence', family: true, rules: [rule('great'), rule('ultra')] }] })}`);
    expect(pieces().length).toBeGreaterThan(0);
    expect(document.documentElement.dataset.engine).toBe('worker');
    expect(made).toBe(3);
    expect(posted.filter((t) => t.kind === 'cand').length).toBeGreaterThan(1); // the strategies, side by side
    expect(posted.some((t) => t.kind === 'check')).toBe(true);
  }, 60_000);
  it('shows the 20,000-character comparison when it is done', async () => {
    expect(posted.find((t) => t.kind === 'compare')).toMatchObject({ compareLen: 20000 });
    await until(() => $('#upsell')?.textContent);
    expect($('#upsell').textContent).toMatch(/With a 20,000-character limit.*Only switch if the paste test passes on your device at 20,000 characters/);
  }, 60_000);
});
