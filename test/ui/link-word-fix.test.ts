// @vitest-environment jsdom
/** A Spanish player with no fixes opens a Spanish link that writes HP as "ps": the notice names the word, both ways. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot, openWords, settle, type } from './setup';
import { encodeState, example, type State } from '../../src/app/state';
import { LANGUAGES } from '../../src/app/i18n';

const friends: State = { ...example(), lang: 'spanish', words: { hp: 'ps' } };

beforeAll(async () => {
  localStorage.setItem('ivsieve-lang', JSON.stringify({ lang: 'spanish', words: {}, chosen: true }));
  await boot(`#s=${encodeState(friends)}`);
}, 60_000);

describe("a link with another player's word fix", () => {
  it('says which word it changes and what this player uses, without mentioning fixes they don\'t have', () => {
    const note = $('.shared-note').textContent!;
    expect(note).toMatch(new RegExp(`This link writes HP[^“]* as “ps” \\(you use “${LANGUAGES.spanish.terms.hp}”\\)\\.`));
    expect(note).not.toMatch(/still using yours/);
    expect($('#link-lang').textContent).toBe("Use this link's word fixes");
  });
});

describe('the word check, for words written with a hyphen or space', () => {
  it('asks for a range search too, and explains it', async () => {
    await openWords();
    const row = $('[data-wrow="hp"]');
    expect(row.querySelectorAll('.w-samples [data-wcopy]').length).toBe(3); // hp100-, 4hp, and 0-1hp for "puntos de salud"
    expect(row.querySelector('.w-range')!.textContent).toMatch(/Also search 0-1puntos de salud: it should find Pokémon with 0 or 1 of what the first search asks for/);
  });
  it('drops the range search for a word without one, and brings it back', async () => {
    type($<HTMLInputElement>('[data-word="hp"]'), 'ps');
    await settle();
    let row = $('[data-wrow="hp"]');
    expect(row.querySelectorAll('.w-samples [data-wcopy]').length).toBe(2);
    expect(row.querySelector('.w-range')).toBeNull();
    type($<HTMLInputElement>('[data-word="hp"]'), 'puntos de vida');
    await settle();
    row = $('[data-wrow="hp"]');
    expect(row.querySelectorAll('.w-samples [data-wcopy]').length).toBe(3);
    expect(row.querySelector('[data-ccount="spanish|hp|2"]')).not.toBeNull(); // and a count box to compare it
  });
  it('explains a hyphen at the end, and refuses another meaning\'s word', async () => {
    const box = $<HTMLInputElement>('[data-word="hp"]');
    type(box, 'ps-');
    expect(box.closest('label')!.querySelector('.field-err')!.textContent).toMatch(/can't start or end with -/);
    type(box, LANGUAGES.spanish.terms.shiny);
    expect(box.closest('label')!.querySelector('.field-err')!.textContent).toMatch(/already the word for shiny/);
  });
});
