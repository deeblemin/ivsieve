// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot, settle, type } from './setup';
import { encodeState, example } from '../../src/app/state';
import { fresh, serialize, type Store } from '../../src/app/setups';

/**
 * Only the example is saved (for example after "Reset this setup to defaults"), and the address holds settings:
 * a reload after an update, or a link. The first edit used to add "My setup (2)" next to the untouched example.
 */
beforeAll(async () => {
  localStorage.setItem('ivsieve-setups', serialize(fresh(example(), 'My setup')));
  await boot(`?s=${encodeState(example())}`);
}, 60_000);

describe('a device that has only the untouched example saved', () => {
  it('an edit updates that setup instead of adding a second one', async () => {
    type($<HTMLInputElement>('[data-k="topN"]'), '40');
    await settle();
    const s: Store = JSON.parse(localStorage.getItem('ivsieve-setups')!);
    expect(s.setups.map((x) => x.name)).toEqual(['Azumarill']);
    expect(s.setups[0].state.targets[0].rules[0].topN).toBe('40');
    expect($('.shared-note')).toBeNull();
  });
});
