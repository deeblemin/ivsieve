// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot } from './setup';
import links1 from '../fixtures/links-v1.json';
import saved1 from '../fixtures/setups-v1.json';

/** A device that last ran a version 1 page: its saved list, and that page's address for the open setup. */
beforeAll(async () => {
  localStorage.setItem('ivsieve-setups', saved1.stamped);
  await boot(`#s=${links1[2].link}`);
}, 60_000);

describe('reloading after an update changed the settings version', () => {
  it('reopens the saved setup instead of treating the old address as someone else\'s link', () => {
    expect($('.shared-note')).toBeNull();
    const store = JSON.parse(localStorage.getItem('ivsieve-setups') ?? saved1.stamped);
    expect(store.setups.map((s: { name: string }) => s.name)).toEqual(['Medicham and friends', 'Español']);
  });
});
