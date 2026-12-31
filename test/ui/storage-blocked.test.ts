// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot, pieces, settle, tick, type } from './setup';

beforeAll(async () => {
  Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('blocked', 'SecurityError'); } });
  await boot();
  tick($<HTMLInputElement>('input[name=kind][value=picked]'), true); // nothing can be kept, so it starts as for anyone new
  await settle();
}, 60_000);

describe('when the browser blocks storage', () => {
  it('still works, and says settings aren\'t being saved', async () => {
    expect(pieces().length).toBeGreaterThan(0);
    expect($('#setup-bar').textContent).toMatch(/isn't saving settings/);
    type($<HTMLInputElement>('[data-k="topN"]'), '30');
    await settle();
    expect(pieces().length).toBeGreaterThan(0);
    ($('#setup-save') as HTMLButtonElement).click();
    await settle();
    expect(pieces().length).toBeGreaterThan(0);
  });
});
