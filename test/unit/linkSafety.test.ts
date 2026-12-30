import { describe, expect, it } from 'vitest';
import { adjustForNewcomer, langLine, list, noteLines, offNote } from '../../src/app/linkSafety';
import { allPart, ANDROID_SAFE, example, type State } from '../../src/app/state';

describe('settings from someone else\'s link', () => {
  it('leaves default settings alone and says nothing', () => {
    const { state, changed, carried, off } = adjustForNewcomer(example());
    expect({ state, changed, carried, off }).toEqual({ state: example(), changed: [], carried: [], off: [] });
  });
  it('turns "never powered up" off: it describes the sharer\'s catches', () => {
    const st = { ...example(), catchDays: 7, fresh: true };
    const r = adjustForNewcomer(st);
    expect(r.state.fresh).toBe(false);
    expect(r.state.catchDays).toBe(7); // only narrows what is selected, so it stays
    expect(r.changed[0]).toMatch(/Never powered up/);
  });
  it("uses this device's paste limit, whatever the link had, without a note", () => {
    expect(adjustForNewcomer({ ...example(), maxLen: 20000 })).toMatchObject({ state: { maxLen: ANDROID_SAFE }, changed: [] });
    expect(adjustForNewcomer({ ...example(), maxLen: 3000 }).state.maxLen).toBe(ANDROID_SAFE);
    expect(adjustForNewcomer({ ...example(), maxLen: 5000 }, undefined, undefined, 20000).state.maxLen).toBe(20000);
  });
  it("leaves out a game language this page doesn't have, whatever it is called", () => {
    for (const lang of ['constructor', 'klingon']) {
      const link = { ...example(), lang, words: { shiny: 'x' } };
      expect(adjustForNewcomer(link), lang).toMatchObject({ state: { lang: 'english', words: {} }, carried: [], changed: [expect.stringContaining("isn't one this page has")] });
      const mine = adjustForNewcomer(link, { lang: 'german', words: { hp: 'kp' } });
      expect(mine.state).toMatchObject({ lang: 'german', words: { hp: 'kp' } });
      expect(mine.lang).toBeUndefined();
    }
  });
  it('carries switched-off protections over by default, and names them', () => {
    const st = { ...example(), guardsOff: ['!shiny', '!@special'], keepHundo: false };
    const r = adjustForNewcomer(st);
    expect(r.state).toEqual(st);
    expect(r.changed).toEqual([]);
    expect(offNote(r.off, r.state)[0]).toContain('turns off protection for Shiny, Knows a special move and Hundos');
  });
  it('can switch protections back on instead', () => {
    const st = { ...example(), guardsOff: ['!shiny', '!@special'], keepHundo: false, extraGuards: '!traded' };
    const r = adjustForNewcomer(st, undefined, true);
    expect(r.state.guardsOff).toEqual([]);
    expect(r.state.keepHundo).toBe(true);
    expect(r.state.extraGuards).toBe('!traded'); // extra exclusions only protect more
    expect(r.changed[0]).toContain('Shiny, Knows a special move and Hundos');
  });
  it('can keep Legendary ones and the like again too, in a link for all species', () => {
    const r = adjustForNewcomer({ ...example(), targets: [], all: { ...allPart(), sort: ['legendary', 'ultrabeast'] } }, undefined, true);
    expect(r.state.all!.sort).toEqual([]);
    expect(r.changed[0]).toContain('Protection is back on for Legendary and Ultra Beasts');
  });
  it('lists a single switched-off protection', () => {
    const r = adjustForNewcomer({ ...example(), guardsOff: ['!lucky'] }, undefined, false);
    expect(r.state.guardsOff).toEqual(['!lucky']);
    expect(offNote(r.off, r.state)[0]).toMatch(/^This link turns off protection for Lucky\./);
  });
  it('drops each protection from the note once it is back on', () => {
    const r = adjustForNewcomer({ ...example(), guardsOff: ['!lucky', '!shiny'] });
    expect(offNote(r.off, { ...r.state, guardsOff: ['!lucky'] })[0]).toMatch(/protection for Lucky\./);
    expect(offNote(r.off, { ...r.state, guardsOff: [] })).toEqual([]);
    expect(offNote(r.off, { ...r.state, guardsOff: ['!shadow'] })).toEqual([]); // turned off here, not by the link
  });
  it('mentions a game language, which needs confirming on each device', () => {
    expect(adjustForNewcomer({ ...example(), lang: 'spanish' }).carried[0]).toMatch(/Español.*this device/);
  });
  it('does not change what it was given', () => {
    const st = { ...example(), fresh: true, catchDays: 3 };
    adjustForNewcomer(st);
    expect(st.fresh).toBe(true);
  });
  it('joins names in plain English', () => {
    expect([list([]), list(['a']), list(['a', 'b']), list(['a', 'b', 'c'])]).toEqual(['', 'a', 'a and b', 'a, b and c']);
  });
});

describe('custom exclusions in a link', () => {
  const note = /custom exclusions that may need translating/;
  const shared: State = { ...example(), lang: 'german', extraGuards: '!3*' };
  const says = (...a: Parameters<typeof adjustForNewcomer>) => adjustForNewcomer(...a).changed.some((x) => note.test(x));
  it('are pointed out when the game languages differ, whatever they say', () => {
    expect(says(shared, { lang: 'english', words: {} })).toBe(true);
    expect(says(shared, undefined, undefined, undefined, 'english')).toBe(true);
  });
  it('are not when the languages match, or there are none', () => {
    expect(says(shared, { lang: 'german', words: {} })).toBe(false);
    expect(says({ ...shared, extraGuards: '' }, { lang: 'english', words: {} })).toBe(false);
  });
});

describe("a link in another game language than the player's own", () => {
  const linked = { ...example(), lang: 'spanish', words: { shiny: 'brillante' } };
  it("keeps the player's language and offers the link's", () => {
    const r = adjustForNewcomer(linked, { lang: 'english', words: {} });
    expect(r.state.lang).toBe('english');
    expect(r.state.words).toEqual({});
    expect(r.lang).toEqual({ link: { lang: 'spanish', words: { shiny: 'brillante' } }, own: { lang: 'english', words: {} }, using: 'own' });
    expect(r.carried.join(' ')).not.toMatch(/Strings are in/); // the note asks instead
  });
  it('asks when only the word fixes differ', () => {
    const r = adjustForNewcomer(linked, { lang: 'spanish', words: {} });
    expect(r.state.words).toEqual({});
    expect(r.lang?.link.words).toEqual({ shiny: 'brillante' });
  });
  it('asks nothing when the language and words match', () => {
    const r = adjustForNewcomer(linked, { lang: 'spanish', words: { shiny: 'brillante' } });
    expect(r.lang).toBeUndefined();
    expect(r.state.lang).toBe('spanish');
  });
  it("offers someone new their phone's language, starting with the link's", () => {
    const r = adjustForNewcomer(linked, undefined, undefined, undefined, 'latinamericanspanish');
    expect(r.state.lang).toBe('spanish');
    expect(r.lang).toMatchObject({ own: { lang: 'latinamericanspanish', words: {} }, using: 'link', guess: true });
    expect(adjustForNewcomer(linked, undefined, undefined, undefined, 'spanish').lang).toBeUndefined();
    expect(adjustForNewcomer(example(), undefined, undefined, undefined, 'japanese').lang).toBeUndefined();
  });
  it('asks nothing with no language stored, and keeps the link\'s', () => {
    expect(adjustForNewcomer(linked).state.lang).toBe('spanish');
  });
});

describe('the note on a link, once settings were changed', () => {
  const german = { lang: 'german', words: {} }, english = { lang: 'english', words: {} };
  const shared: State = { ...example(), lang: 'spanish', fresh: true, catchDays: 7, extraGuards: '!hatched', guardsOff: ['!lucky'] };
  const FRESH = /Never powered up/, TRANSLATE = /custom exclusions/, OFF = /protection for Lucky/, LANG = /^Strings are in /;
  const which = (lines: string[]) => [FRESH, TRANSLATE, OFF, LANG].map((x) => lines.some((l) => x.test(l)));
  it('says everything while nothing was changed', () => {
    const own = adjustForNewcomer(shared, german), none = adjustForNewcomer(shared);
    expect(which(noteLines(own, own.state))).toEqual([true, true, true, false]);
    expect(which(noteLines(none, none.state))).toEqual([true, false, true, true]);
  });
  it('drops each line with what it is about, and only that one', () => {
    const own = adjustForNewcomer(shared, german), none = adjustForNewcomer(shared);
    expect(which(noteLines(own, { ...own.state, fresh: true }))).toEqual([false, true, true, false]);
    expect(which(noteLines(own, { ...own.state, extraGuards: '!kanto' }))).toEqual([true, false, true, false]);
    expect(which(noteLines(own, { ...own.state, guardsOff: [] }))).toEqual([true, true, false, false]);
    expect(which(noteLines(none, { ...none.state, ...german }))).toEqual([true, false, true, false]);
  });
  it('asks nothing about the exclusions once the player took the link\'s language, if they had one', () => {
    const own = adjustForNewcomer(shared, german), guess = adjustForNewcomer(shared, undefined, undefined, undefined, 'german');
    expect(which(noteLines(own, { ...own.state, lang: 'spanish' }))).toEqual([true, false, true, false]);
    expect(which(noteLines(guess, guess.state))[1]).toBe(true); // the link's language is only what it starts with here
  });
  it('says that the language is the device\'s now only to someone who had none', () => {
    const mine = adjustForNewcomer(shared, { lang: 'spanish', words: {} }), none = adjustForNewcomer(shared);
    expect(noteLines(mine, mine.state).at(-1)).not.toMatch(/now your game language/);
    expect(noteLines(none, none.state).at(-1)).toMatch(/now your game language/);
    const en = adjustForNewcomer({ ...shared, ...english });
    expect(noteLines(en, en.state).join(' ')).not.toMatch(/Strings are in/);
  });
  it('keeps the player\'s own word fixes with their language', () => {
    const r = adjustForNewcomer(shared, { lang: 'german', words: { shiny: 'glanz' } });
    expect([r.state.words, r.lang!.own.words]).toEqual([{ shiny: 'glanz' }, { shiny: 'glanz' }]);
  });
});

describe('the line about a game language', () => {
  it('counts the word fixes, and says to check them before use', () => {
    expect(langLine({ lang: 'spanish', words: {} })).toBe("Strings are in Español (España). Use them only if that is your game's language."); // checked in the game
    expect(langLine({ lang: 'spanish', words: { shiny: 'brillo' } })).toMatch(/shiny as "brillo"\. They appear once you check/);
    expect(langLine({ lang: 'german', words: {} })).toBe('Strings are in Deutsch. They appear once you check its words under This device on this device.');
    expect(langLine({ lang: 'german', words: { shiny: 'glanz' } })).toBe('Strings are in Deutsch, with a word changed from the default words: shiny as "glanz". They appear once you check its words under This device on this device.');
    expect(langLine({ lang: 'german', words: { shiny: 'glanz', lucky: 'froh' } })).toContain(', with 2 words changed from the default words: ');
  });
  it('is not a question for a player whose own language the link has, whatever their phone\'s is', () => {
    const r = adjustForNewcomer({ ...example(), lang: 'spanish' }, { lang: 'spanish', words: {} }, undefined, undefined, 'japanese');
    expect([r.lang, r.state.lang]).toEqual([undefined, 'spanish']);
  });
});
