// @vitest-environment jsdom
/** A page saved before a release can't load the new language's species names (the site replaced the file). Online, it
 * reloads once onto the current release; offline, it says the names wait for a connection. */
import { vi } from 'vitest';
vi.mock('../../src/app/localNames', () => ({ loadNames: () => Promise.reject(new Error('gone')) }));
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot, settle, type } from './setup';

let online = false;
beforeAll(async () => {
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online });
  await boot();
}, 60_000);
const stale = () => JSON.parse(sessionStorage.getItem('ivsieve-stale-reload') ?? 'null');

describe('names that fail to load', () => {
  it('offline: a note under the picker, English names meanwhile', async () => {
    type($<HTMLSelectElement>('#o-lang'), 'spanish');
    await settle();
    expect($('#lang-note').textContent).toBe("Species names will switch to Español (España) next time you're online.");
    expect(stale()).toBeNull();
  });
  it('back online: tries again, and reloads onto the current release, back at the picker', async () => {
    online = true;
    dispatchEvent(new Event('online'));
    await settle();
    expect(stale()).toMatchObject({ where: 'lang' });
  });
  it('never reloads twice within a minute', async () => {
    const first = stale().t;
    type($<HTMLSelectElement>('#o-lang'), 'french');
    await settle();
    expect(stale().t).toBe(first);
    expect($('#lang-note').textContent).toMatch(/switch to Français/);
  });
});
