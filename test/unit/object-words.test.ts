/**
 * Every JavaScript object answers to "constructor" and the like. Such a word, typed or from a link or saved settings, is only a
 * word nobody knows. The fake language, setup and species below are all named so.
 */
import { describe, expect, it } from 'vitest';
import { LANGUAGES, translateOwn, wordsFor } from '../../src/app/i18n';
import { answerOf, parseWordStore } from '../../src/app/wordCheck';
import { findSpecies, nameKey, searchScored } from '../../src/app/plan';
import { parseStore } from '../../src/app/setups';
import { migrate } from '../../src/app/state';

const WORDS = [...Object.getOwnPropertyNames(Object.prototype)];
/** As JSON.parse makes it: "__proto__" becomes a key like any other. */
const keyed = (k: string, v: unknown) => JSON.parse(`{${JSON.stringify(k)}:${JSON.stringify(v)}}`) as Record<string, never>;

describe('words that every object knows', () => {
  it('the list has the usual ones', () => expect(WORDS).toEqual(expect.arrayContaining(['constructor', '__proto__', 'toString', 'valueOf', 'hasOwnProperty'])));

  it.each(WORDS)('%s, typed as a species name or a search term, is only a word', (w) => {
    expect(nameKey(w)).toBe(w.toLowerCase().replace(/_/g, ''));
    expect(nameKey(`${w} azumarill`).split(' ')).toHaveLength(2);
    expect(findSpecies(w)).toBeUndefined();
    expect(() => searchScored(w)).not.toThrow();
    for (const lang of Object.keys(LANGUAGES)) expect(translateOwn(`!${w}`, wordsFor(lang))).toBe(`!${w}`);
  });

  it.each(WORDS)('%s, in a link or saved settings, is dropped like any unknown word', (w) => {
    expect(LANGUAGES[w]).toBeUndefined();
    expect(migrate({ words: keyed(w, 'glow') }).words).toEqual({});
    expect(Object.keys(wordsFor('spanish', keyed(w, 'glow')))).toEqual(Object.keys(LANGUAGES.spanish.terms));
    expect(parseWordStore(JSON.stringify({ spanish: keyed(w, { as: 'glow', s: 'ok' }) }))).toEqual({});
    expect(answerOf(parseWordStore(JSON.stringify(keyed(w, { shiny: { as: 'glow', s: 'ok' } }))), 'spanish', 'shiny', 'glow')).toBeFalsy();
  });

  it.each(WORDS)('%s as the id of a saved setup gets a new id, and the setup stays', (w) => {
    const { store } = parseStore(JSON.stringify({ v: 1, schema: 5, current: w, setups: [{ id: w, name: w, state: { catchDays: 9 } }] }), null);
    expect(store!.setups).toHaveLength(1);
    expect(store!.setups[0].id).not.toBe(w);
    expect(store!.setups[0].name).toBe(w);
    expect(store!.setups[0].state.catchDays).toBe(9);
    expect(store!.current).toBe(store!.setups[0].id);
  });
});
