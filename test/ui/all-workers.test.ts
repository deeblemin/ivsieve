// @vitest-environment jsdom
/** Setups for all species and the background workers: they do the work, and the page does when one fails half way. */
import { expect, it } from 'vitest';
import { allPart, encodeState, example, migrate } from '../../src/app/state';
import { answer, type Task } from '../../src/app/worker';
import { boot, pieces, until } from './setup';

const asked: string[] = [];
let failOn = '';
class FakeWorker extends EventTarget {
  postMessage(t: Task) {
    if (!t.kind) return; // the species table, which these have already
    asked.push(t.kind);
    if (t.kind === failOn) { setTimeout(() => this.dispatchEvent(new Event('error', { cancelable: true }))); return; }
    answer(t, (r) => setTimeout(() => this.dispatchEvent(new MessageEvent('message', { data: r }))));
  }
  terminate() {}
}

it('share the work, and the page takes over when one fails', async () => {
  (globalThis as unknown as { Worker: unknown }).Worker = FakeWorker;
  Object.defineProperty(navigator, 'hardwareConcurrency', { value: 4, configurable: true });
  const all = { ...allPart(), leagues: ['great' as const] };
  await boot(`#s=${encodeState(migrate({ ...example(), targets: [], catchDays: 30, all }))}`);
  await until(() => pieces().length);
  expect(document.documentElement.dataset.engine).toBe('worker');
  expect(new Set(asked)).toEqual(new Set(['keep', 'many', 'sure']));
  const was = pieces();
  asked.length = 0;
  failOn = 'sure'; // the last step
  document.querySelector<HTMLButtonElement>('[data-all-league=ultra]')!.click();
  await until(() => pieces().length && document.documentElement.dataset.engine === 'inline');
  expect(asked).toContain('sure');
  expect(pieces()).not.toEqual(was);
}, 90_000);
