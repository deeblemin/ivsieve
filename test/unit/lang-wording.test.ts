/** Pure helpers behind the language wording: phone language, range searches, word-fix errors and link word differences. */
import { describe, expect, it } from 'vitest';
import { LANGUAGES, WORD_INFO, WORD_LIST, phoneLang, samplesFor, translateWith, wordsFor } from '../../src/app/i18n';
import { wordProblem } from '../../src/app/wordCheck';
import { wordDiff } from '../../src/app/linkSafety';

describe('phoneLang', () => {
  it.each([
    ['es-MX', 'latinamericanspanish'], ['es-419', 'latinamericanspanish'], ['es-ES', 'spanish'], ['es', 'spanish'],
    ['de-DE', 'german'], ['pt-BR', 'brazilianportuguese'], ['zh-TW', 'chinesetraditional'], ['ja', 'japanese'], ['th-TH', 'thai'], ['hi-IN', 'hindi'],
  ])('%s suggests %s', (tag, lang) => expect(phoneLang(tag)).toBe(lang));
  it.each(['en-US', 'en', 'zh-CN', 'xx', ''])('%s suggests nothing the game can use here', (tag) => expect(phoneLang(tag)).toBeUndefined());
  it('only ever suggests a language the picker offers', () => {
    for (const tag of ['es', 'pt', 'de', 'fr', 'it', 'ja', 'ko', 'zh-hant', 'ru', 'id', 'tr', 'th', 'hi']) {
      const c = phoneLang(tag);
      if (c) expect(LANGUAGES[c].blocked).toBeFalsy();
    }
  });
});

describe('samplesFor', () => {
  it('adds a range search for every word the strings use in ranges and that is written with a hyphen or a space, in every language', () => {
    for (const [lang, l] of Object.entries(LANGUAGES)) {
      if (l.blocked) continue;
      const words = wordsFor(lang);
      for (const [w] of WORD_LIST) {
        const base = WORD_INFO[w]?.samples ?? [w];
        const all = samplesFor(w, words[w]);
        expect(all.slice(0, base.length)).toEqual(base);
        for (const t of all) expect(() => translateWith(t, words)).not.toThrow(); // every search can be written in that language
        if (!/[- ]/.test(words[w]) || w === 'buddy' || w === 'mega') { // buddy0 and mega0 always stand alone
          expect(all).toEqual(base); continue; }
        // A word written next to numbers gets a range search, unless its searches already have one.
        const ranged = (t: string) => /\d-\d*/.test(t);
        if (base.some((t) => /\d/.test(t)) && !base.some(ranged)) expect(all.slice(base.length).some(ranged), `${lang} ${w}`).toBe(true);
      }
    }
  });
  it('writes German defense as a range search too', () => {
    const words = wordsFor('german');
    expect(samplesFor('defense', words.defense).map((t) => translateWith(t, words))).toEqual(['4verteidigungs-wert', '0-1verteidigungs-wert']);
  });
});

describe('wordProblem', () => {
  it('names the rule a word breaks', () => {
    expect(wordProblem('ps-', 'hp', 'spanish', {})).toBe("A word can't start or end with -. Hyphens only go inside a word.");
    expect(wordProblem('-ps', 'hp', 'spanish', {})).toMatch(/start or end with -/);
    expect(wordProblem('p,s', 'hp', 'spanish', {})).toMatch(/^Letters only/);
    expect(wordProblem('ps2', 'hp', 'spanish', {})).toMatch(/^Letters only/);
  });
  it('accepts a fine word, hyphens inside included, and an empty box', () => {
    expect(wordProblem('ps', 'hp', 'spanish', {})).toBeNull();
    expect(wordProblem('angriffs-wert', 'attack', 'german', {})).toBeNull();
    expect(wordProblem('', 'hp', 'spanish', {})).toBeNull();
  });
  it("refuses another meaning's word, in the language's defaults or the player's own fixes", () => {
    expect(wordProblem(LANGUAGES.german.terms.shiny, 'hp', 'german', {})).toBe(`“${LANGUAGES.german.terms.shiny}” is already the word for shiny. Each meaning needs its own word.`);
    expect(wordProblem('pcx', 'hp', 'spanish', { cp: 'pcx' })).toMatch(/already the word for CP/i);
    expect(wordProblem(LANGUAGES.german.terms.hp, 'hp', 'german', {})).toBeNull(); // its own default word
  });
});

describe('wordDiff', () => {
  const own = { lang: 'spanish', words: {} };
  it('names one or two changed words, with what each player uses', () => {
    expect(wordDiff({ lang: 'spanish', words: { hp: 'ps' } }, own)).toMatch(/^writes HP[^“]* as “ps” \(you use “puntos de salud”\)$/);
    expect(wordDiff({ lang: 'spanish', words: { hp: 'ps', shiny: 'brillante' } }, own)).toMatch(/^writes .+ and .+$/);
  });
  it('counts more than two', () => {
    expect(wordDiff({ lang: 'spanish', words: { hp: 'ps', shiny: 'brillante', cp: 'pcx' } }, own)).toMatch(/^changes 3 words: /);
  });
  it('compares against the player\'s own fixes, not the defaults', () => {
    expect(wordDiff({ lang: 'spanish', words: {} }, { lang: 'spanish', words: { hp: 'ps' } })).toMatch(/^writes HP[^“]* as “puntos de salud” \(you use “ps”\)$/);
  });
});
