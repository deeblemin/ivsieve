/**
 * The strings a player copies, checked by code that shares nothing with the site (second-opinion.ts). Planting mistakes in the
 * engine showed why (Dec 2026): the site's own check reads forms, stats and words with the functions the strings are built
 * with, so a mistake in one of those passed every test.
 */
import { describe, expect, it } from 'vitest';
import { optimize } from '../../src/app/optimize';
import { plan } from '../../src/app/plan';
import { translatePiece, wordsFor } from '../../src/app/i18n';
import { example, guardsFor, rule, type State } from '../../src/app/state';
import { sortedRows, unprotected, wronglySelected, search, type Card, type Spread } from './second-opinion';

const card = (species: string, league: Spread['league'] = 'great', over: Partial<Spread> = {}, family = true): Card => ({ species, family, spreads: [{ league, topN: 100, ...over }] });
/** The strings as copied, in this game language. */
function copied(cards: Card[], change: Partial<State> = {}, lang = 'english'): string[] {
  const st: State = { ...example(), ...change, targets: cards.map((c) => ({ species: c.species, family: c.family, rules: c.spreads.map((s) => ({
    ...rule(s.league), topN: String(s.topN), rankBy: s.bulk ? 'bulk' as const : 'product' as const, maxLevel: (s.maxLevel ?? 50) as 40 | 50, bestBuddy: s.bestBuddy ?? true })) })) };
  const words = wordsFor(lang), { entries } = plan(st);
  const out = optimize({ entries, guards: guardsFor(st), extraTerms: [], maxLen: st.maxLen, prefer: st.prefer, words })!;
  return out.result.pieces.map((p) => translatePiece(p, words));
}

/** One setup for each way the search tells Pokemon apart, and for each way cards can share one. */
const SETUPS: [name: string, cards: Card[], change?: Partial<State>, lang?: string][] = [
  ['an ordinary family', [card('azumarill')]],
  ['a Mega beside its regular form', [card('medicham_mega'), card('medicham', 'ultra')]],
  ['two Megas of one species', [card('charizard_mega_x', 'master'), card('charizard_mega_y', 'great')]],
  ['an original form with regional variants', [card('persian'), card('linoone', 'ultra')]],
  ['regional forms', [card('ninetales_alolan'), card('stunfisk_galarian'), card('typhlosion_hisuian', 'ultra'), card('tauros_blaze')]],
  ['evolutions only a regional form has', [card('obstagoon'), card('sneasler', 'ultra'), card('clodsire')]],
  ['both genders', [card('meowstic'), card('meowstic_female', 'ultra')]],
  ['one gender', [card('oinkologne_female')]],
  ['pumpkin sizes', [card('gourgeist_super'), card('gourgeist_small', 'little'), card('gourgeist_average', 'ultra')]],
  ['one pumpkin size', [card('gourgeist_large')]],
  ['a costume form with its own stats', [card('mewtwo_armored', 'ultra'), card('mewtwo', 'master')], { guardsOff: ['!costume'] }],
  ['the regular form beside a costume one', [card('mewtwo', 'ultra')], { guardsOff: ['!costume'] }],
  ['forms a type tells apart', [card('rotom'), card('wormadam_plant')]],
  ['forms nothing tells apart', [card('giratina_altered', 'ultra'), card('deoxys')]],
  ['branches of one species', [card('umbreon'), card('espeon', 'ultra'), card('vaporeon', 'great', { bulk: true })]],
  ['a species and its earlier stage alone', [card('swampert', 'ultra', {}, false), card('marshtomp', 'great', {}, false)]],
  ['level 40, no best buddy, fewest left', [card('registeel', 'great', { maxLevel: 40, bestBuddy: false }), card('skarmory', 'ultra', { topN: 20 })], { prefer: 'left' }],
  ['short pastes', [card('medicham'), card('altaria')], { maxLen: 1000 }],
  ['a language with hyphens in its words', [card('persian_alolan'), card('meowstic', 'ultra')], {}, 'german'],
  ['a language without spaces or Latin letters', [card('gourgeist_large'), card('charizard_mega_x', 'master')], {}, 'japanese'],
];

describe('strings checked by code that shares nothing with the site', () => {
  it.each(SETUPS)('%s: no keeper and nothing unasked is selected, and every form asked for is sorted', (_name, cards, change, lang) => {
    const texts = copied(cards, change, lang);
    expect(texts.length).toBeGreaterThan(0);
    const { wrong, sorted } = wronglySelected(texts, cards, lang);
    expect(wrong.slice(0, 10)).toEqual([]);
    expect(sorted.sort()).toEqual(sortedRows(cards).sort());
  });

  it('every protection keeps what it names, in every form', () => {
    const word = (...w: string[]) => (m: { words: Set<string> }) => ({ words: new Set([...m.words, ...w]) });
    const marks = {
      ...Object.fromEntries(['shiny', 'lucky', 'shadow', 'purified', '@special', 'favorite', '#pvp', 'costume', 'xxs', 'background', 'specialbackground', 'locationbackground', 'dynamax', 'gigantamax', 'hypertraining', 'candyxl', '@3fire', '@3fairy'].map((w) => [w, word(w)])),
      'was a buddy': () => ({ other: { buddy: 1 } }), 'best buddy': () => ({ other: { buddy: 5 } }),
    };
    const cards = [card('charizard'), card('persian'), card('gourgeist_large'), card('meowstic_female')];
    for (const lang of ['english', 'spanish']) expect(unprotected(copied(cards, {}, lang), cards, marks, lang)).toEqual([]);
    const megas = [card('charizard'), card('mewtwo', 'ultra')];
    expect(unprotected(copied(megas), megas, { 'Mega Evolved, as every Mega it has': (m) => ({ mega: m.mega ? m.mega.map(() => 1) : null, dex: m.mega ? m.dex : 0 }) })).toEqual([]);
  });

  it('would notice: a string that selects a keeper, another form, or nothing', () => {
    const cards = [card('persian')], texts = copied(cards);
    const without = (re: RegExp) => texts.map((t) => t.split('&').filter((x) => !re.test(x)).join('&'));
    expect(wronglySelected(without(/^(?!52,53$).*attack/), cards).wrong.join()).toMatch(/persian \d+/);
    expect(wronglySelected(without(/galar/), cards).wrong.join()).toMatch(/meowth_galarian .*nothing here sorts/);
    expect(wronglySelected(texts.map((t) => `${t}&0`), cards).sorted).toEqual([]);
    expect(unprotected(without(/shiny/), cards, { shiny: (m) => ({ words: new Set([...m.words, 'shiny']) }) })).not.toEqual([]);
    expect(() => search('184&!pvp')).toThrow(/no word/);
  });
});
