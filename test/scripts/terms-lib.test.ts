/** The game's search words in each language, from its text files: which word is taken, and what is pointed out about it. */
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS module without types
import { TEXT_FILES, textUrl } from '../../scripts/game-sources.mjs';
// @ts-expect-error plain JS module without types
import { changedWords, HELD_BACK, LANGUAGES, newWords, NOT_USED, TERM_KEYS, termsFor, textMap } from '../../scripts/terms-lib.mjs';
import built from '../../src/data/terms.json';

const KEYS = TERM_KEYS as Record<string, string[]>;
type Found = { terms: Record<string, string>; notes: string[]; fromName: string[]; blocked: boolean };
/** A game text file with a word of its own for each, except as given (null: left out). */
const found = (over: Record<string, string | null> = {}): Found => {
  const texts: Record<string, string | null> = { ...Object.fromEntries(Object.entries(KEYS).map(([w, [k]]) => [k, `x${w}`])), ...over };
  return termsFor(textMap({ data: Object.entries(texts).flatMap(([k, v]) => (v === null ? [] : [k, v])) }));
};

it('covers the languages and words the site has, so a rebuild loses none', () => {
  const langs = Object.entries(built.languages);
  expect(LANGUAGES).toEqual(langs.map(([file, l]) => [file, l.name]));
  for (const [file, l] of langs) expect(Object.keys(l.terms), file).toEqual(Object.keys(KEYS));
});
it('has a text file for every language, at an address that can be fetched', () => {
  const names = (LANGUAGES as [string, string][]).map(([file]) => file);
  expect(Object.keys(TEXT_FILES).sort()).toEqual([...names].sort());
  expect(textUrl('latinamericanspanish')).toMatch(/\/Release\/Latin%20American%20Spanish\/es-mx_raw\.json$/);
});
it('holds back just the languages the site doesn\'t offer', () => {
  expect(HELD_BACK).toEqual(Object.entries(built.languages).filter(([, l]) => 'blocked' in l && l.blocked).map(([file]) => file));
});
it('looks for each word under a key of its own', () => {
  const first = Object.values(KEYS).map(([k]) => k);
  expect(new Set(first).size).toBe(first.length);
  expect(Object.values(KEYS).flat().every((k) => /^\w+$/.test(k))).toBe(true);
});

describe('reading a text file', () => {
  it('pairs each key with the text after it', () => {
    expect([...textMap({ data: ['a', '1', 'b', '2', 'odd'] })]).toEqual([['a', '1'], ['b', '2']]);
  });
  it('takes every word, trimmed and in lower case, with nothing to point out', () => {
    expect(found({ filter_key_shiny: ' Schillernd ' })).toEqual({
      terms: { ...Object.fromEntries(Object.keys(KEYS).map((w) => [w, `x${w}`])), shiny: 'schillernd' }, notes: [], fromName: [], blocked: false,
    });
  });
  it('takes the next key where the first has no text, and says so', () => {
    for (const none of [null, '', '  ']) {
      const r = found({ filter_key_kanto: none, region_kanto: 'Kanto', badge_pokedex_entries_title: 'Badge' });
      expect([r.terms.kanto, r.fromName, r.notes]).toEqual(['kanto', ['kanto'], []]);
    }
  });
  it('leaves a word out where the game has none, rather than guess', () => {
    const r = found({ filter_key_traded: null });
    expect(r.terms).not.toHaveProperty('traded');
    expect(r.notes).toEqual(['traded: no translation found']);
  });
});

describe('what needs a closer look', () => {
  it.each(['doce gg', 'caramelo++', 'a,b', 'a&b', 'a:b', 'a;b', 'a|b', '!a', '#a', '@a', '4*', 'angriffs-wert'])('a word the search may read as something else: %s', (v) => {
    expect(found({ filter_key_candyxl: v }).notes).toEqual([`candyxl: "${v}" contains a space or symbol the search may read differently`]);
  });
  it('two words that are the same in the game, which a search couldn\'t tell apart', () => {
    expect(found({ filter_key_lucky: 'Same', filter_key_shiny: 'same' }).notes).toEqual(['lucky and shiny are both "same"']);
  });
  it('text nobody can type: a placeholder, or the game\'s own font codes, which block the language', () => {
    expect(found({ filter_key_shiny: '???' })).toMatchObject({ notes: ['shiny: placeholder text'], blocked: false });
    expect(found({ filter_key_shiny: 'a\ue001' })).toMatchObject({ blocked: true, notes: [expect.stringMatching(/^shiny: .*private font codes/)] });
  });
});

describe('what the daily refresh points out', () => {
  const ours = { shiny: 'variocolor', hypertraining: 'hypertraining' };
  it('is nothing while the words are the same', () => {
    expect(changedWords('Español', ours, { ...ours })).toEqual([]);
  });
  it('a word that changed, as Spanish "hypertraining" did in June 2025, one that is gone, and one the site hasn\'t got', () => {
    expect(changedWords('Español', ours, { shiny: 'variocolor', hypertraining: 'entrenamientoextremo' })).toEqual(['Español, the word for "hypertraining": the site writes `hypertraining`, the game\'s text now has `entrenamientoextremo`']);
    expect(changedWords('Español', ours, { shiny: 'variocolor' })).toEqual([expect.stringMatching(/`hypertraining`, the game's text now has nothing$/)]);
    expect(changedWords('Español', ours, { ...ours, lucky: 'suerte' })).toEqual([expect.stringMatching(/the site writes nothing, .* `suerte`$/)]);
  });
  it('a search word nobody has looked at, and no other text', () => {
    const text = new Map([['filter_key_shiny', 'shiny'], [NOT_USED[0], 'eggsonly'], ['filter_button_see_all', 'See More'], ['filter_key_glow', 'glow']]);
    expect(newWords(text)).toEqual(['New in the game: `glow` (`filter_key_glow`)']);
  });
  it('never a word the site uses: each is in one list only', () => {
    const used = new Set(Object.values(KEYS).flat());
    expect(NOT_USED.filter((k: string) => used.has(k))).toEqual([]);
    expect(new Set(NOT_USED).size).toBe(NOT_USED.length);
  });
});
