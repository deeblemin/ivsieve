// @vitest-environment jsdom
/** A built-in word changed after the player checked their language: say what changed, and let them keep their word. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot, pieces, settle } from './setup';
import { example, type State } from '../../src/app/state';
import { fresh, serialize } from '../../src/app/setups';
import { LANGUAGES, langSig } from '../../src/app/i18n';

const now = LANGUAGES.spanish.terms.shiny;
const mine: State = { ...example(), lang: 'spanish', words: {} };

beforeAll(async () => {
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
    expect(text).toMatch(/check the new word under Options/);
  });
  it('asks about that word alone (answers from the old check carried over)', () => {
    expect($('#words-status').textContent).toMatch(/^1 of \d+ words left/);
    expect(localStorage.getItem('ivsieve-langok')).toBeNull();
  });
  it('shows the same in Options', () => {
    expect($('.lang-box .word-change')?.textContent).toContain('was "brillo"');
  });
  it('can keep the word that was checked, with no new check', async () => {
    ($('#result [data-keep-checked]') as HTMLButtonElement).click();
    await settle();
    ($('#words-open') as HTMLButtonElement).click();
    expect($<HTMLInputElement>('[data-word="shiny"]').value).toBe('brillo');
    expect(pieces().join(' ')).toContain('brillo');
    expect($('.word-change')).toBeNull();
  });
});
