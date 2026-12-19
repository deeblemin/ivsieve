// @vitest-environment jsdom
/** A language nobody has checked on a device, and a player who owns no shinies: strings appear, with a standing warning. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot, pieces, settle, tick } from './setup';
import { example, type State } from '../../src/app/state';
import { fresh, serialize } from '../../src/app/setups';
import { answer, wordsToAsk, type WordStore } from '../../src/app/wordCheck';
import { wordsFor } from '../../src/app/i18n';

const mine: State = { ...example(), lang: 'german', words: {} };

beforeAll(async () => {
  let st: WordStore = {};
  for (const w of wordsToAsk(mine)) st = answer(st, 'german', w, w === 'shiny' ? 'none' : 'ok', {});
  localStorage.setItem('ivsieve-setups', serialize(fresh(mine, 'Mine')));
  localStorage.setItem('ivsieve-words', JSON.stringify(st));
  await boot();
}, 60_000);

describe('a word the player owns none of, in a language not checked on a device', () => {
  it('shows the strings with a warning that names the word', () => {
    expect(pieces().length).toBeGreaterThan(0);
    expect($('#result').textContent).toContain(`Not checked, you own none: shiny (${wordsFor('german').shiny}). When you catch one, check its word under Options`);
  });
  it('drops the warning once the word is checked', async () => {
    ($('#words-open') as HTMLButtonElement).click();
    tick($<HTMLInputElement>('[data-wans="shiny"][value="ok"]'), true);
    await settle();
    expect($('#result').textContent).not.toContain('you own none');
    expect(pieces().length).toBeGreaterThan(0);
  });
  it('withholds every copy at once when a word is marked wrong', async () => {
    tick($<HTMLInputElement>('[data-wans="cp"][value="wrong"]'), true);
    await settle();
    expect(pieces()).toEqual([]);
    expect($('[data-copy]')).toBeNull();
    expect($('[data-xcopy]')).toBeNull();
  });
});
