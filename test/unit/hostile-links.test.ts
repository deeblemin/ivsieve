/**
 * Could a crafted link make a string select something it shouldn't? A link can only carry settings that pass
 * migrate; these tests try the fields that reach the strings as text.
 */
import { describe, expect, it } from 'vitest';
import { LANGUAGES, wordsFor } from '../../src/app/i18n';
import { adjustForNewcomer } from '../../src/app/linkSafety';
import { translateWith } from '../../src/app/translate';
import { example, guardsFor, isGameWord, migrate } from '../../src/app/state';

describe('corrected game words', () => {
  it("accept every word in the game's own text files", () => {
    for (const [code, lang] of Object.entries(LANGUAGES)) for (const [w, v] of Object.entries(lang.terms)) expect(isGameWord(v), `${code} ${w}: ${v}`).toBe(true);
  });
  it.each(['variocolor,4*', 'x&4*', 'lucky:shadow', 'shiny;1-3', '!lucky', '@special', '#tag', '4*', '4', 'a|b', 'x\ny', '-', 'shiny-'])(
    'refuse %j, which carries search syntax', (v) => {
      expect(isGameWord(v)).toBe(false);
      expect(migrate({ lang: 'spanish', words: { shiny: v } }).words).toEqual({});
    },
  );
  it('could otherwise have turned a protection into a selection (why the rule exists)', () => {
    const words = { ...wordsFor('spanish', {}), shiny: 'x,4*' };
    expect(translateWith('!shiny', words)).toBe('!x,4*'); // "not x, or any 4-star": would select every hundo
  });
  it("are dropped from someone else's link, so the player's own game words are used", () => {
    const r = adjustForNewcomer({ ...example(), lang: 'spanish', words: { shiny: 'variocolor' } });
    expect(r.state.words).toEqual({});
    expect(r.changed.join(' ')).toMatch(/corrections to game words aren't used/);
  });
});

describe('extra exclusion terms', () => {
  it('are only ever AND-ed on, so they can narrow what a string selects but never widen it', () => {
    const st = migrate({ extraGuards: '4*,shiny&!traded|lucky:0' });
    // Each piece becomes its own AND-ed term; commas inside a piece are an OR inside that one term.
    expect(guardsFor(st).slice(-3)).toEqual(['4*,shiny', '!traded', 'lucky:0']);
  });
});
