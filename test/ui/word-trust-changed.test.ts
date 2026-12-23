// @vitest-environment jsdom
/** Used without checking, a default word that changed since the player checked it is still asked again. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
// Spanish as it is once a device check covers every word, whichever were added since the last one.
vi.mock('../../src/app/i18n', async (orig) => ({ ...(await orig<typeof import('../../src/app/i18n')>()), ADDED_SINCE: {} }));
import { $, boot, pieces } from './setup';
import { example, type State } from '../../src/app/state';
import { fresh, serialize } from '../../src/app/setups';

const mine: State = { ...example(), lang: 'spanish', words: {} };

beforeAll(async () => {
  localStorage.setItem('ivsieve-setups', serialize(fresh(mine, 'Mine')));
  localStorage.setItem('ivsieve-words', JSON.stringify({ spanish: { shiny: { as: 'brillo', s: 'ok' } } }));
  localStorage.setItem('ivsieve-trust', JSON.stringify(['spanish']));
  await boot();
}, 60_000);

describe('a changed default in a language used without checking', () => {
  it('holds the strings back until the new word is checked', () => {
    expect(pieces()).toEqual([]);
    expect($('#result').textContent).toContain('shiny was "brillo"');
    expect($('#result').textContent).toContain('check a word');
  });
});
