import { describe, expect, it } from 'vitest';
import { adjustForNewcomer, list, offNote } from '../../src/app/linkSafety';
import { ANDROID_SAFE, example, type State } from '../../src/app/state';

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
