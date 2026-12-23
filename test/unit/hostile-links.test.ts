/**
 * Could a crafted link make a string select something it shouldn't? A link can only carry settings that pass
 * migrate; these tests try the fields that reach the strings as text.
 */
import { describe, expect, it } from 'vitest';
import { LANGUAGES, wordsFor } from '../../src/app/i18n';
import { adjustForNewcomer } from '../../src/app/linkSafety';
import { translateOwn, translatePiece, translateWith } from '../../src/app/translate';
import { example, extraTerms, isGameWord, migrate } from '../../src/app/state';

describe('corrected game words', () => {
  it("accept every word in the game's own text files", () => {
    for (const [code, lang] of Object.entries(LANGUAGES)) for (const [w, v] of Object.entries(lang.terms)) expect(isGameWord(v), `${code} ${w}: ${v}`).toBe(true);
  });
  it.each(['variocolor,4*', 'x&4*', 'lucky:shadow', 'shiny;1-3', '!lucky', '@special', '#tag', '4*', '4', 'a|b', 'x\ny', '-', 'shiny-', '+94', '+shiny', '+'])(
    'refuse %j, which carries search syntax', (v) => {
      expect(isGameWord(v)).toBe(false);
      expect(migrate({ lang: 'spanish', words: { shiny: v } }).words).toEqual({});
    },
  );
  it('could otherwise have turned a protection into a selection (why the rule exists)', () => {
    const words = { ...wordsFor('spanish', {}), shiny: 'x,4*' };
    expect(translateWith('!shiny', words)).toBe('!x,4*'); // "not x, or any 4-star": would select every hundo
  });
  it("come with someone else's link, listed, and the language must be confirmed on this device", () => {
    const r = adjustForNewcomer({ ...example(), lang: 'spanish', words: { shiny: 'brillante', shadow: 'tenebroso' } });
    expect(r.state.words).toEqual({ shiny: 'brillante', shadow: 'tenebroso' });
    expect(r.carried.join(' ')).toMatch(/Español.*, with 2 words changed from the default words: shiny as "brillante" and shadow as "tenebroso"\..*check its words/);
  });
  it('come with an English link too, listed, to be checked on this device', () => {
    const r = adjustForNewcomer({ ...example(), words: { shiny: 'glossy' } });
    expect(r.state.words).toEqual({ shiny: 'glossy' });
    expect(r.carried.join(' ')).toMatch(/English, with a word changed from the default words: shiny as "glossy"\. They are used once you check them/);
    expect(adjustForNewcomer({ ...example(), words: { shiny: 'shiny' } }).carried).toEqual([]);
  });
  it('a fix equal to the game word is not listed as a change', () => {
    const r = adjustForNewcomer({ ...example(), lang: 'spanish', words: { shiny: LANGUAGES.spanish.terms.shiny } });
    expect(r.carried.join(' ')).not.toMatch(/changed/);
  });
});

describe('extra exclusion terms', () => {
  it("can't keep the strings' own form exclusions in English (where they would match everything)", () => {
    const es = LANGUAGES.spanish.terms, words = wordsFor('spanish');
    const p = { core: '25,26&!alola&!shiny', text: '25,26&!alola&!shiny&!alola&!hatched&!shiny', note: '' };
    expect(translatePiece(p, words)).toBe(`25,26&!${es.alola}&!${es.shiny}&!${es.alola}&!hatched&!${es.shiny}`);
    expect(translateOwn('cp1500-&@special', words)).not.toMatch(/^cp1500-|@special$/);
  });
  it('are only ever AND-ed on, so they can narrow what a string selects but never widen it', () => {
    const st = migrate({ extraGuards: '4*,shiny&!traded|lucky:0' });
    // Each piece becomes its own AND-ed term; commas inside a piece are an OR inside that one term.
    expect(extraTerms(st.extraGuards)).toEqual(['4*,shiny', '!traded', 'lucky:0']);
  });
});
