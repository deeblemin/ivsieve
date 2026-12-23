// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot, pieces, settle, type } from './setup';

beforeAll(async () => {
  Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('blocked', 'SecurityError'); } });
  await boot();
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
