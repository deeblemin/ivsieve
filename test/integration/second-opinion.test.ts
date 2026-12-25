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
import { keptCounts, sortedRows, unprotected, wronglySelected, search, type Card, type Limits, type Spread } from './second-opinion';

const card = (species: string, league: Spread['league'] = 'great', over: Partial<Spread> = {}, family = true): Card => ({ species, family, spreads: [{ league, topN: 100, ...over }] });
const typed = (v?: number) => (v === undefined ? '' : String(v));
/** Limits as a player types them. The page has no field for a highest CP, product or bulk. */
function limitFields({ atk = [], def = [], hp = [], product = [], bulk = [] }: Limits) {
  return { mode: 'stats' as const, atkMin: typed(atk[0]), atkMax: typed(atk[1]), defMin: typed(def[0]), defMax: typed(def[1]), hpMin: typed(hp[0]), hpMax: typed(hp[1]), productMin: typed(product[0]), bulkMin: typed(bulk[0]) };
}
/** The strings as copied, in this game language. */
function copied(cards: Card[], change: Partial<State> = {}, lang = 'english'): string[] {
  const st: State = { ...example(), ...change, targets: cards.map((c) => ({ species: c.species, family: c.family, rules: c.spreads.map((s) => ({
    ...rule(s.league), topN: String(s.topN), rankBy: s.bulk ? 'bulk' as const : 'product' as const, maxLevel: (s.maxLevel ?? 50) as 40 | 50, bestBuddy: s.bestBuddy ?? true,
    topAtkMin: typed(s.topAtk), cpMin: typed(s.limits?.cp?.[0] ?? s.topCp), ...(s.limits ? limitFields(s.limits) : {}) })) })) };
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
  ['limits at the low end', [card('medicham', 'great', { limits: { def: [139], hp: [141] } }), card('azumarill', 'great', { limits: { product: [2_380_000] } })]],
  ['limits at the high end', [card('stunfisk_galarian', 'great', { limits: { atk: [undefined, 100.4], hp: [undefined, 178] } })]],
  ['limits with decimals, between two values', [card('registeel', 'great', { limits: { atk: [97.35, 99.12], def: [undefined, 196.5] } })]],
  ['a CP and a bulk to reach', [card('swampert', 'ultra', { limits: { cp: [2480], bulk: [24_500] } }), card('talonflame', 'great', { limits: { cp: [1495], atk: [128] } })]],
  ['limits beside a top list of the same species', [{ species: 'umbreon', family: true, spreads: [{ league: 'great', topN: 0, limits: { def: [172] } }, { league: 'ultra', topN: 50 }] }]],
  ['limits for a Mega, at level 40', [card('altaria_mega', 'great', { limits: { atk: [120], hp: [108] }, maxLevel: 40, bestBuddy: false })]],
  ['limits for forms nothing tells apart', [card('giratina_altered', 'ultra', { limits: { hp: [180, 200] } })]],
  ['limits in Master League', [card('dialga', 'master', { limits: { atk: [235], hp: [180] } })]],
  ['top lists of those reaching an Attack or a CP', [card('medicham', 'great', { topAtk: 106.5 }), card('altaria', 'great', { topCp: 1490, bulk: true })]],
  ['a language with hyphens in its words', [card('persian_alolan'), card('meowstic', 'ultra')], {}, 'german'],
  ['a language without spaces or Latin letters', [card('gourgeist_large'), card('charizard_mega_x', 'master')], {}, 'japanese'],
];

describe('strings checked by code that shares nothing with the site', () => {
  it.each(SETUPS)('%s: no keeper and nothing unasked is selected, and every form asked for is sorted', (_name, cards, change, lang) => {
    const texts = copied(cards, change, lang);
    expect(texts.length).toBeGreaterThan(0);
    // a limit nothing meets, or everything does, would test nothing
    if (cards.some((c) => c.spreads.some((x) => x.limits))) for (const n of keptCounts(cards)) { expect(n).toBeGreaterThan(10); expect(n).toBeLessThan(3000); }
    const { wrong, sorted } = wronglySelected(texts, cards, lang);
    expect(wrong.slice(0, 10)).toEqual([]);
    expect(sorted.sort()).toEqual(sortedRows(cards).sort());
  });

  it('every protection keeps what it names, in every form', () => {
    const word = (...w: string[]) => (m: { words: Set<string> }) => ({ words: new Set([...m.words, ...w]) });
    const marks = {
      ...Object.fromEntries(['shiny', 'lucky', 'shadow', 'purified', '@special', 'adventureeffect', 'favorite', '#pvp', 'costume', 'xxs', 'background', 'specialbackground', 'locationbackground', 'dynamax', 'gigantamax', 'hypertraining', 'candyxl', '@3fire', '@3fairy'].map((w) => [w, word(w)])),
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
