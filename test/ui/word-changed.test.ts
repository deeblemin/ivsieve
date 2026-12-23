// @vitest-environment jsdom
/** A built-in word changed after the player checked their language: say what changed, and let them go back to their word after checking it again. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot, pieces, settle, tick, openWords } from './setup';
import { example, type State } from '../../src/app/state';
import { fresh, serialize } from '../../src/app/setups';
import { LANGUAGES, langSig } from '../../src/app/i18n';

const now = LANGUAGES.spanish.terms.shiny;
const mine: State = { ...example(), lang: 'spanish', words: {} };

beforeAll(async () => {
  localStorage.setItem('ivsieve-check-here', JSON.stringify(['spanish'])); // check each word here, not used like English
  localStorage.setItem('ivsieve-setups', serialize(fresh(mine, 'Mine')));
  // Confirmed back when the site's word for shiny was "brillo".
  localStorage.setItem('ivsieve-langok', JSON.stringify([langSig('spanish', { shiny: 'brillo' })]));
  await boot();
}, 60_000);

describe('a built-in word that changed since the player checked', () => {
  it('holds the strings back and says exactly what changed', () => {
    expect(pieces()).toEqual([]);
    const text = $('#result').textContent ?? '';
    expect(text).toContain(`shiny was "brillo", now "${now}"`);
    expect(text).toMatch(/Check the new word under This device/);
  });
  it('asks about that word alone (answers from the old check carried over)', () => {
    expect($('#words-status').textContent).toMatch(/^1 of \d+ words left/);
    expect(localStorage.getItem('ivsieve-langok')).toBeNull();
  });
  it('shows the same in Options', () => {
    expect($('.lang-box .word-change')?.textContent).toContain('was "brillo"');
  });
  it('can go back to the old word, which needs checking again (an update can stop it working)', async () => {
    expect($('#result [data-keep-checked]').textContent).toBe('Use my old word (check again)');
    ($('#result [data-keep-checked]') as HTMLButtonElement).click();
    await settle();
    await openWords();
    expect($<HTMLInputElement>('[data-word="shiny"]').value).toBe('brillo');
    expect($('.word-change')).toBeNull();
    expect(pieces()).toEqual([]);
    tick($<HTMLInputElement>('[data-wans="shiny"][value="ok"]'), true);
    await settle();
    expect(pieces().join(' ')).toContain('brillo');
  });
});
