// @vitest-environment jsdom
/** Spanish (checked word by word on a device by others) is used like English: only a changed word is checked here. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
// Spanish as it is once a device check covers every word, whichever were added since the last one.
vi.mock('../../src/app/i18n', async (orig) => ({ ...(await orig<typeof import('../../src/app/i18n')>()), ADDED_SINCE: {} }));
import { $, $$, boot, pieces, settle, tick, openWords } from './setup';
import { example, type State } from '../../src/app/state';
import { fresh, serialize } from '../../src/app/setups';
import { wordsFor } from '../../src/app/i18n';

const mine: State = { ...example(), lang: 'spanish', words: { cp: 'pcx' } };

beforeAll(async () => {
  Object.defineProperty(navigator, 'language', { configurable: true, value: 'es-ES' }); // so nothing to tell apart: twin-language.test.ts has the rest
  localStorage.setItem('ivsieve-setups', serialize(fresh(mine, 'Mine')));
  await boot();
}, 60_000);

describe('a language checked word by word on a device, used like English', () => {
  it('asks only about the word the player changed', () => {
    expect(pieces()).toEqual([]);
    expect($('#result').textContent).toContain('check a word');
    expect($('#result [data-trust="on"]')).toBeNull();
    expect(localStorage.getItem('ivsieve-check-here')).toBeNull();
  });
  it('shows strings once the changed word is checked, saying where the other words were checked', async () => {
    await openWords();
    expect($('#word-panel [data-trust="off"]')).not.toBeNull();
    expect($('#words-left').textContent).toContain('A changed word needs checking');
    tick($<HTMLInputElement>('[data-wans="cp"][value="ok"]'), true);
    await settle();
    expect(pieces().length).toBeGreaterThan(0);
    expect(pieces().join(' ')).toContain('pcx');
    expect(pieces().join(' ')).toContain(wordsFor('spanish').hp);
    expect($('#result').textContent).toMatch(/Written in Español \(España\), with words checked on a device \(December 2026\) and your fix for [^.]+ \(“pcx”\)\./);
    expect($('#result').textContent).not.toContain('Not checked on this device');
    expect($('#words-left').textContent).toMatch(/^1 of \d+ words checked \(optional, as in English\)$/);
  });
  it('withholds strings again when the player chooses to check every word on this device, and can go back', async () => {
    $<HTMLButtonElement>('#word-panel [data-trust="off"]').click();
    await settle();
    expect(JSON.parse(localStorage.getItem('ivsieve-check-here')!)).toEqual(['spanish']);
    expect(pieces()).toEqual([]);
    expect($$('#word-panel [data-trust="on"]').length).toBe(1);
    $<HTMLButtonElement>('#word-panel [data-trust="on"]').click();
    await settle();
    expect(JSON.parse(localStorage.getItem('ivsieve-check-here')!)).toEqual([]);
    expect(pieces().length).toBeGreaterThan(0);
  });
});
