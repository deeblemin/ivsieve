// @vitest-environment jsdom
/** "Mark N as working" answers a group's unanswered default words at once, never a changed word, and isn't offered to use without checking. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, $$, boot, settle } from './setup';
import { example, type State } from '../../src/app/state';
import { fresh, serialize } from '../../src/app/setups';
import { wordsToAsk, WORD_INFO } from '../../src/app/wordCheck';

const mine: State = { ...example(), lang: 'german', words: { cp: 'wpx' } };
const numbers = wordsToAsk(mine).filter((w) => WORD_INFO[w]?.group === 'Numbers and bars');
const store = () => JSON.parse(localStorage.getItem('ivsieve-words') ?? '{}').german ?? {};

beforeAll(async () => {
  localStorage.setItem('ivsieve-setups', serialize(fresh(mine, 'Mine')));
  await boot();
}, 60_000);

describe('marking a group of words as working', () => {
  it('offers no use-without-checking for a language not checked on a device', () => {
    expect($('#result [data-trust]')).toBeNull();
    ($('#words-open') as HTMLButtonElement).click();
    expect($('#word-panel [data-trust]')).toBeNull();
  });
  it('counts only the default words in the button', () => {
    const b = $<HTMLButtonElement>('[data-wall="Numbers and bars"]');
    expect(b.textContent).toBe(`Mark ${numbers.length - 1} as working`);
  });
  it('asks first, listing the words, in a language not checked on a device', () => {
    $<HTMLButtonElement>('[data-wall="Numbers and bars"]').click();
    expect($('.wall-ask').textContent).toMatch(/Only if you've searched each of these in your game/);
    expect($('.wall-ask').textContent).not.toContain('wpx');
    ($('[data-wall-no]') as HTMLButtonElement).click();
    expect($('.wall-ask')).toBeNull();
    expect(store().hp).toBeUndefined();
  });
  it('marks those words and leaves the changed word open', async () => {
    $<HTMLButtonElement>('[data-wall="Numbers and bars"]').click();
    $<HTMLButtonElement>('[data-wall-yes="Numbers and bars"]').click();
    await settle();
    for (const w of numbers.filter((x) => x !== 'cp')) expect(store()[w]?.s).toBe('ok');
    expect(store().cp).toBeUndefined();
    expect($('[data-wall="Numbers and bars"]')).toBeNull();
    expect($$('[data-wrow="cp"]').length).toBe(1);
  });
});
