// @vitest-environment jsdom
/** The open word check always says what the words and answers are now, however they changed: here, or in another tab. */
import { beforeEach, describe, expect, it } from 'vitest';
import { $, $$, openWords, reopen as open, settle, tick, type } from './setup';
import { example, type State } from '../../src/app/state';
import { fresh, serialize } from '../../src/app/setups';

const setup = (over: Partial<State> = {}) => localStorage.setItem('ivsieve-setups', serialize(fresh({ ...example(), ...over }, 'Mine')));
const say = async (w: string, v: string) => { tick($<HTMLInputElement>(`[data-wans="${w}"][value="${v}"]`), true); await settle(); };
const chosen = (w: string) => $<HTMLInputElement>(`[data-wans="${w}"]:checked`)?.value;
const count = (g: string) => +/\d+/.exec($(`[data-wall="${g}"]`).textContent!)![0];
const rows = () => $$('[data-wrow]').map((r) => r.dataset.wrow);

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear();
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => {} } });
});

describe('the open word check', () => {
  it('shows every search with the words as they are fixed', async () => {
    setup({ lang: 'german' });
    await open(); await openWords();
    await say('bug', 'wrong');
    expect($('[data-wrow="bug"] .word-fix').hidden).toBe(false);
    expect($<HTMLDetailsElement>('[data-wrow="bug"] .w-compare').open).toBe(true);
    type($<HTMLInputElement>('[data-word="bug"]'), 'käferx');
    await settle();
    expect($('.w-once code').textContent).toContain('käferx');
    expect($$('[data-wrow="bug"] [data-wsample]').every((c) => c.textContent!.includes('käferx'))).toBe(true);
    expect(chosen('bug')).toBeUndefined(); // the new word is asked about
  }, 30_000);
  it('counts what is left to mark after each answer, without moving a row that was just answered', async () => {
    setup({ lang: 'german' });
    await open(); await openWords();
    const before = count('Protections'), order = rows();
    await say('shiny', 'ok'); await say('lucky', 'wrong');
    expect(count('Protections')).toBe(before - 2);
    expect($('[data-wall="Protections"]').getAttribute('aria-label')).toContain(`Mark ${before - 2} `);
    expect(rows()).toEqual(order);
  }, 30_000);
  it('follows answers and words from another tab, and keeps the place when nothing changed there', async () => {
    setup({ lang: 'german' });
    await open(); await openWords();
    const count0 = $<HTMLInputElement>('[data-ccount^="en|lucky"]');
    type(count0, '12');
    await say('lucky', 'ok');
    const order = rows();
    window.dispatchEvent(new StorageEvent('storage', { key: 'ivsieve-words' }));
    document.dispatchEvent(new Event('visibilitychange')); // back from the game: the rows stay where they were
    await settle();
    expect(rows()).toEqual(order);
    expect(count0.isConnected && count0.value).toBe('12');
    const words = JSON.parse(localStorage.getItem('ivsieve-words')!);
    words.german.shiny = { ...words.german.lucky, as: JSON.parse(JSON.stringify($('[data-wrow="shiny"] [data-wsample]').textContent)) };
    localStorage.setItem('ivsieve-words', JSON.stringify(words));
    window.dispatchEvent(new StorageEvent('storage', { key: 'ivsieve-words' }));
    await settle();
    expect(chosen('shiny')).toBe('ok');
    expect(chosen('lucky')).toBe('ok');
  }, 30_000);
  it('says which words were marked as not working, and which were changed', async () => {
    setup();
    await open(); await openWords();
    await say('shiny', 'wrong');
    expect($('#words-left').textContent).toBe('Marked as not working: shiny (shiny)');
    type($<HTMLInputElement>('[data-word="lucky"]'), 'fortunate');
    await settle();
    expect($('#words-left').textContent).toBe('A changed word needs checking: lucky (fortunate). Marked as not working: shiny (shiny)');
    expect($('#words-status').textContent).toBe($('#words-left').textContent);
  }, 30_000);
});
