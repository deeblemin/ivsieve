// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot } from './setup';
import { encodeState, example, type State } from '../../src/app/state';
import { fresh, serialize } from '../../src/app/setups';

/** The player's own setup, with a long paste limit and a protection off: their own link must open it as is. */
const mine: State = { ...example(), maxLen: 20000, guardsOff: ['!lucky'] };

beforeAll(async () => {
  localStorage.setItem('ivsieve-setups', serialize(fresh(mine, 'Mine')));
  await boot(`#s=${encodeState(mine)}`);
}, 60_000);

describe('opening your own link where that setup is saved', () => {
  it('changes nothing and shows no note', () => {
    expect($<HTMLSelectElement>('#o-len').value).toBe('20000');
    expect($<HTMLInputElement>('[data-guard="!lucky"]').checked).toBe(false);
    expect($('.shared-note')).toBeNull();
  });
});
