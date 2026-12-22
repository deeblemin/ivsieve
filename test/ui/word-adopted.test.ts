// @vitest-environment jsdom
/** The site adopts a player's own word fix as its built-in word: nothing changed for them, so nothing asks again. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot, pieces } from './setup';
import { example, type State } from '../../src/app/state';
import { fresh, serialize } from '../../src/app/setups';
import { LANGUAGES, langSig } from '../../src/app/i18n';

const mine: State = { ...example(), lang: 'spanish', words: { shiny: 'brillo' } };

beforeAll(async () => {
  localStorage.setItem('ivsieve-check-here', JSON.stringify(['spanish'])); // check each word here, not used like English
  localStorage.setItem('ivsieve-setups', serialize(fresh(mine, 'Mine')));
  localStorage.setItem('ivsieve-langok', JSON.stringify([langSig('spanish', { shiny: 'brillo' })]));
  LANGUAGES.spanish.terms.shiny = 'brillo'; // a later release corrects the built-in word to the player's fix
  await boot();
}, 60_000);

describe("a built-in word corrected to the player's own fix", () => {
  it('still counts as checked: strings appear and no change is reported', () => {
    expect(pieces().join(' ')).toContain('brillo');
    expect($('.word-change')).toBeNull();
    expect($('#words-status').textContent).toMatch(/^✓ All \d+ words checked$/);
  });
});
