import { describe, expect, it } from 'vitest';
import { LANGUAGES, langSig, wordsFor } from '../../src/app/i18n';
import { example } from '../../src/app/state';
import { TYPES } from '../../src/app/translate';
import { answer, answerOf, changedSince, fromOldConfirmations, parseWordStore, playerFixes, standing, usedWords, wordsToAsk, type WordStore } from '../../src/app/wordCheck';

const es = LANGUAGES.spanish.terms;

describe('which words are asked about', () => {
  it('asks about switched-on protections, regional forms and numbers, never plain regions', () => {
    const ask = wordsToAsk(example());
    for (const w of ['shiny', 'special', 'background', 'specialbackground', 'locationbackground', 'alola', 'paldea', 'cp', 'hp', 'attack', 'defense', 'age']) expect(ask).toContain(w);
    expect(ask).not.toContain('kanto');
  });
  it('leaves out a protection that is switched off, and adds site words in the player\'s own exclusions', () => {
    const ask = wordsToAsk({ lang: 'spanish', guardsOn: [], guardsOff: ['!shiny'], extraGuards: '!kanto&!traded&!hatched' });
    expect(ask).not.toContain('shiny');
    expect(ask).toContain('kanto');
    expect(ask).toContain('traded');
    expect(ask).not.toContain('hatched');
  });
  it('covers every site word the strings can use', () => {
    const texts = ['25,26&!shiny&!@special&!alola&cp-1500,hp-100&0-1attack,4defense&age0-6'];
    const used = usedWords(texts, 'spanish');
    for (const w of used) expect(wordsToAsk(example())).toContain(w);
    expect(used).toEqual(new Set(['shiny', 'special', 'alola', 'cp', 'hp', 'attack', 'defense', 'age']));
    expect(usedWords(['!Traded&!#pvp&!hatched'], 'spanish')).toEqual(new Set(['traded']));
  });
  it('asks about every attack type where "no second charged attack" is written with them, and about none in English', () => {
    expect(usedWords(['!shiny&@3move'], 'spanish')).toEqual(new Set(['shiny', ...TYPES]));
    expect(usedWords(['!shiny&@3move'], 'english')).toEqual(new Set(['shiny']));
    for (const t of TYPES) expect(wordsToAsk({ ...example(), lang: 'german' })).toContain(t);
    expect(wordsToAsk({ ...example(), lang: 'german', guardsOff: ['@3move'] })).not.toContain('normal');
  });
});

describe('answers', () => {
  it('hold only while the word in use is the one checked', () => {
    let st: WordStore = {};
    st = answer(st, 'spanish', 'shiny', 'ok', {});
    expect(answerOf(st, 'spanish', 'shiny', es.shiny)).toBe('ok');
    expect(answerOf(st, 'spanish', 'shiny', 'brillo')).toBeUndefined();
    st = answer(st, 'spanish', 'hp', 'ok', { hp: 'ps' });
    expect(st.spanish.hp).toEqual({ as: 'ps', s: 'ok', fix: true });
  });
  it('make a language ready only when no word is open or marked wrong', () => {
    const ask = ['shiny', 'cp'];
    let st: WordStore = answer({}, 'spanish', 'shiny', 'none', {});
    expect(standing(st, 'spanish', {}, ask)).toMatchObject({ open: ['cp'], ready: false });
    st = answer(st, 'spanish', 'cp', 'wrong', {});
    expect(standing(st, 'spanish', {}, ask)).toMatchObject({ open: [], wrong: ['cp'], none: ['shiny'], ready: false });
    st = answer(st, 'spanish', 'cp', 'ok', {});
    expect(standing(st, 'spanish', {}, ask).ready).toBe(true);
  });
  it("give back only the player's own fixes, not a stale built-in word", () => {
    const st: WordStore = { spanish: { hp: { as: 'ps', s: 'ok', fix: true }, shiny: { as: 'brillo', s: 'ok' }, cp: { as: 'x', s: 'wrong', fix: true } } };
    expect(playerFixes(st, 'spanish')).toEqual({ hp: 'ps' });
  });
  it('report a built-in word that changed since it was checked, but not one the player fixed', () => {
    const st: WordStore = { spanish: { shiny: { as: 'brillo', s: 'none' }, hp: { as: 'ps', s: 'ok', fix: true } } };
    expect(changedSince(st, 'spanish', { hp: 'ps' }, ['shiny', 'hp'])).toEqual([{ w: 'shiny', was: 'brillo', now: es.shiny, s: 'none' }]);
  });
  it('read back only known languages, words and typeable values', () => {
    const raw = JSON.stringify({ spanish: { shiny: { as: 'variocolor', s: 'ok' }, cp: { as: 'x,4*', s: 'ok' }, nope: { as: 'a', s: 'ok' }, hp: { as: 'ps', s: 'maybe' } }, klingon: { shiny: { as: 'a', s: 'ok' } } });
    expect(parseWordStore(raw)).toEqual({ spanish: { shiny: { as: 'variocolor', s: 'ok' } } });
    expect(parseWordStore('not json')).toEqual({});
    expect(parseWordStore('[1]')).toEqual({});
  });
});

describe('answers from the old combined check', () => {
  it('carry every word over in a language checked word by word on a device', () => {
    const st = fromOldConfirmations([langSig('spanish', { hp: 'ps' })], { spanish: 'December 2026' });
    expect(st.spanish.shiny).toEqual({ as: es.shiny, s: 'ok' });
    expect(st.spanish.hp).toEqual({ as: 'ps', s: 'ok', fix: true });
    expect(st.spanish.kanto).toBeUndefined();
  });
  it('carry only numbers and bars elsewhere, since combined rows could hide a wrong protection word', () => {
    const st = fromOldConfirmations([langSig('german')], {});
    expect(st.german.cp).toEqual({ as: wordsFor('german').cp, s: 'ok' });
    expect(st.german.shiny).toBeUndefined();
    expect(st.german.alola).toBeUndefined();
  });
  it('ignore unknown languages', () => {
    expect(fromOldConfirmations(['klingon:a|b'], {})).toEqual({});
  });
});

describe('words marked as not working', () => {
  const base = LANGUAGES.spanish.terms.lucky;
  it('stay wrong after a fix, so going back to them is held until checked again', () => {
    let st: WordStore = answer({}, 'spanish', 'lucky', 'wrong', {});
    st = answer(st, 'spanish', 'lucky', 'ok', { lucky: 'afortunado' });
    expect(answerOf(st, 'spanish', 'lucky', 'afortunado')).toBe('ok');
    expect(answerOf(st, 'spanish', 'lucky', base)).toBe('wrong');
    expect(standing(st, 'spanish', {}, ['lucky']).wrong).toEqual(['lucky']);
    st = answer(st, 'spanish', 'lucky', 'ok', {}); // checked again: it works after all
    expect(answerOf(st, 'spanish', 'lucky', base)).toBe('ok');
    expect(st.spanish.lucky.bad).toBeUndefined();
  });
  it('survive a reload, keeping only typeable words', () => {
    const raw = JSON.stringify({ spanish: { lucky: { as: 'afortunado', s: 'ok', fix: true, bad: [base, 'a"b', 7] } } });
    expect(parseWordStore(raw).spanish.lucky.bad).toEqual([base]);
  });
  it('asks about male and female only when a species is sorted by gender', () => {
    expect(wordsToAsk(example())).not.toContain('female');
    expect(wordsToAsk(example(), ['male', 'female'])).toEqual(expect.arrayContaining(['male', 'female']));
  });
});
