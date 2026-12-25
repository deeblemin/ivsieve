import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
// @ts-expect-error plain JS module without types
import { applyCostumes, applyEvolutions, buildSpecies, changeProblems, evolutionProblems, applyFamilies, applyOverrides, applySizes, applyStays, applyTypes, costumeProblems, gameCostumes, gameEvolutions, gameFamilies, gameSizes, gameStays, fromGameJson, fromPvpokeJson, sanityProblems, selectSpecies, serialize, staleGameData, staleGameText } from '../../scripts/data-lib.mjs';
import { SPECIES } from '../../src/data';

type Row = { id: string; name: string; dex: number; base: { atk: number; def: number; hp: number }; family: string | null };
const row = (id: string, dex: number, atk = 100, def = 100, hp = 100): Row => ({ id, name: id, dex, base: { atk, def, hp }, family: null });

describe('pvpoke import', () => {
  it('reads species, marks Mega and Primal forms and the ones PvP rankings leave out, and drops shadow entries', () => {
    const p = (speciesId: string, extra = {}) => ({ speciesId, speciesName: speciesId, dex: 1, baseStats: { atk: 1, def: 2, hp: 3 }, family: { id: 'F' }, ...extra });
    const gm = { pokemon: [p('bulbasaur'), p('venusaur_mega'), p('charizard_mega_x'), p('kyogre_primal'), p('bulbasaur_shadow'), p('mew', { released: false }), { speciesId: 'nostats' }] };
    const row = (id: string, extra = {}) => ({ id, name: id, dex: 1, base: { atk: 1, def: 2, hp: 3 }, family: 'F', types: [], ...extra });
    expect(fromPvpokeJson(gm)).toEqual([row('bulbasaur'), row('venusaur_mega', { mega: 'venusaur' }), row('charizard_mega_x', { mega: 'charizard' }), row('kyogre_primal', { mega: 'kyogre' }), row('mew', { unranked: true })]);
  });
});

describe('which species are listed', () => {
  const r = (id: string, dex: number, extra = {}) => ({ ...row(id, dex), ...extra });
  it('keeps ranked ones, earlier stages of kept ones, and named exceptions; drops other unranked ones', () => {
    const rows = [r('scatterbug', 664), r('spewpa', 665, { unranked: true }), r('vivillon', 666), r('ditto', 132, { unranked: true }), r('chewtle', 833, { unranked: true }), r('drednaw', 834, { unranked: true }),
      r('cosmog', 789, { unranked: true }), r('cosmoem', 790, { unranked: true }), r('solgaleo', 791), r('future_mega', 791, { unranked: true, mega: 'solgaleo' })];
    const edges = [[664, 665], [665, 666], [833, 834], [789, 790], [790, 791]];
    expect(selectSpecies(rows, edges, { ditto: 'transforms only' }).map((x: Row) => x.id)).toEqual(['scatterbug', 'spewpa', 'vivillon', 'ditto', 'cosmog', 'cosmoem', 'solgaleo']);
    expect(selectSpecies(rows, edges).every((x: Row & { unranked?: boolean }) => !('unranked' in x))).toBe(true);
  });
  it("takes each number's family from the game's data", () => {
    const gm = [{ templateId: 'V0423_POKEMON_GASTRODON', data: { pokemonSettings: { familyId: 'FAMILY_SHELLOS' } } }, { templateId: 'ITEM_X' }];
    expect(applyFamilies([row('gastrodon', 423), row('other', 1)], gameFamilies(gm)).map((x: Row) => x.family)).toEqual(['FAMILY_SHELLOS', null]);
  });
});

describe('the game\'s own data', () => {
  it('reads pokemon settings and skips normal and mega templates', () => {
    const t = (templateId: string, stats: object | null = { baseAttack: 118, baseDefense: 111, baseStamina: 128 }) => ({ templateId, data: { pokemonSettings: stats && { stats, familyId: 'FAMILY_BULBASAUR' } } });
    const gm = [t('V0001_POKEMON_BULBASAUR'), t('V0001_POKEMON_BULBASAUR_NORMAL'), t('V0003_POKEMON_VENUSAUR_MEGA'), t('V0618_POKEMON_STUNFISK_GALARIAN'), t('ITEM_X'), t('V0002_POKEMON_IVYSAUR', {})];
    const out = fromGameJson(gm);
    expect(out.map((r: Row) => r.id)).toEqual(['bulbasaur', 'stunfisk_galarian']);
    expect(out[1]).toMatchObject({ name: 'Stunfisk Galarian', dex: 618, base: { atk: 118, def: 111, hp: 128 } });
  });
});

describe('evolutions', () => {
  const t = (n: number, id: string, into: string[] = []) => ({ templateId: `V${String(n).padStart(4, '0')}_POKEMON_${id}`, data: { pokemonSettings: { pokemonId: id, evolutionBranch: into.map((evolution) => ({ evolution })) } } });
  it("reads what can evolve into what from the game's evolution branches", () => {
    const gm = [t(371, 'BAGON', ['SHELGON']), t(372, 'SHELGON', ['SALAMENCE']), t(373, 'SALAMENCE'), t(1012, 'POLTCHAGEIST', ['SINISTCHA']), t(1013, 'SINISTCHA'),
      t(222, 'CORSOLA_GALARIAN', ['CURSOLA']), t(222, 'CORSOLA'), t(864, 'CURSOLA'), t(123, 'SCYTHER', ['SCIZOR']), t(900, 'KLEAVOR'), { templateId: 'ITEM_X' }];
    expect(gameEvolutions(gm)).toEqual([[371, 372], [372, 373], [222, 864], [1012, 1013]]);
  });
  it('gives each species the one it evolves from', () => {
    const { species, problems } = applyEvolutions([row('bagon', 371), row('shelgon', 372), row('salamence', 373)], [[371, 372], [372, 373]]);
    expect(species).toEqual([row('bagon', 371), { ...row('shelgon', 372), from: 371 }, { ...row('salamence', 373), from: 372 }]);
    expect(problems).toEqual([]);
  });
  it('refuses a gap in a chain: a species whose earlier stage is missing would quietly cover none of them', () => {
    const { species, problems } = applyEvolutions([row('vivillon', 666)], [[665, 666]]);
    expect(species).toEqual([row('vivillon', 666)]);
    expect(problems).toEqual(["#666 evolves from #665, which isn't listed"]);
  });
  it('reports a species that seems to evolve from two, and gives it neither', () => {
    const { species, problems } = applyEvolutions([row('a', 1), row('b', 2), row('c', 3)], [[1, 3], [2, 3]]);
    expect(species[2]).not.toHaveProperty('from');
    expect(problems).toEqual(['#3 evolves from several: 1, 2']);
  });
});

describe('sizes', () => {
  const t = (id: string, form: string | null, b: number[]) => ({ templateId: `V0710_POKEMON_${id}`, data: { pokemonSettings: { pokemonId: 'PUMPKABOO', ...(form ? { form } : {}),
    sizeSettings: { xxsLowerBound: b[0], xsLowerBound: b[1], mLowerBound: b[2], mUpperBound: b[3], xlUpperBound: b[4], xxlUpperBound: b[5] } } } });
  it("reads the size classes each form comes in from the game's size settings", () => {
    const gm = [t('PUMPKABOO', null, [0.3, 0.3, 0.4, 0.4, 0.4, 0.4]), t('PUMPKABOO_SMALL', 'PUMPKABOO_SMALL', [0.3, 0.3, 0.4, 0.4, 0.4, 0.4]),
      t('PUMPKABOO_AVERAGE', 'PUMPKABOO_AVERAGE', [0.4, 0.4, 0.4, 0.5, 0.5, 0.5]), t('PUMPKABOO_LARGE', 'PUMPKABOO_LARGE', [0.5, 0.5, 0.5, 0.5, 0.6, 0.6]),
      t('PUMPKABOO_SUPER', 'PUMPKABOO_SUPER', [0.6, 0.6, 0.6, 0.6, 0.6, 0.8]), t('ODD', 'ODD', [1, 2, 3, 4, 5, 6])];
    expect(Object.fromEntries(gameSizes(gm))).toEqual({ pumpkaboo_small: ['xs'], pumpkaboo_average: ['m'], pumpkaboo_large: ['xl'], pumpkaboo_super: ['xxl'], odd: ['xxs', 'xs', 'm', 'xl', 'xxl'] });
  });
  it('keeps sizes only where the forms of a number differ, and reports a form without settings', () => {
    const z = new Map([['a_small', ['xs']], ['a_large', ['xl']], ['b', ['xxs', 'xs', 'm', 'xl', 'xxl']]]);
    const { species, problems } = applySizes([row('a_small', 1), row('a_large', 1), row('a_odd', 1), row('b', 2)], z);
    expect(species).toEqual([{ ...row('a_small', 1), sizes: ['xs'] }, { ...row('a_large', 1), sizes: ['xl'] }, row('a_odd', 1), row('b', 2)]);
    expect(problems).toEqual(['a_odd: no size settings, though other forms of #1 have them']);
  });
});

describe('costume forms', () => {
  const p = (id: string, form: string | null, atk: number) => ({ templateId: `V0150_POKEMON_${id}`, data: { pokemonSettings: { ...(form ? { form } : {}), stats: { baseAttack: atk, baseDefense: 1, baseStamina: 1 } } } });
  const forms = { templateId: 'FORMS', data: { formSettings: { forms: [{ form: 'A_NORMAL' }, { form: 'A_ARMOR', isCostume: true }, { form: 'A_HAT', isCostume: true }] } } };
  const gm = [forms, p('A', null, 9), p('A_NORMAL', 'A_NORMAL', 9), p('A_ARMOR', 'A_ARMOR', 5), p('A_HAT', 'A_HAT', 9)];
  const r = (id: string, atk: number, over = {}) => ({ id, name: id, dex: 150, base: { atk, def: 1, hp: 1 }, family: null, ...over });
  it('marks only a costume with stats no ordinary form has, whatever the sources call it', () => {
    expect([...gameCostumes(gm)]).toEqual(['150|5|1|1']);
    const out = applyCostumes([r('a', 9), r('a_armored', 5), r('a_hat', 9), r('a_mega', 5, { mega: 'a' })], gameCostumes(gm));
    expect(out.filter((s: { costume?: true }) => s.costume).map((s: { id: string }) => s.id)).toEqual(['a_armored']);
  });
  it('drops an old mark, and marks nothing without an ordinary form to tell it from', () => {
    expect(applyCostumes([r('a', 9, { costume: true })], gameCostumes(gm))).toEqual([r('a', 9)]);
    expect(applyCostumes([r('a_armored', 5)], gameCostumes(gm))).toEqual([r('a_armored', 5)]);
  });
  it('stops a refresh in which the marked forms change', () => {
    const old = [r('a', 9), r('a_armored', 5, { costume: true })];
    expect(costumeProblems(old, old)).toEqual([]);
    expect(costumeProblems([r('a', 9), r('a_armored', 5)], old)).toHaveLength(1);
  });
});

describe('Megas in the game\'s own data', () => {
  it('adds Mega and Primal forms from temporary evolution overrides', () => {
    const gm = [{ templateId: 'V0003_POKEMON_VENUSAUR', data: { pokemonSettings: { stats: { baseAttack: 198, baseDefense: 189, baseStamina: 190 }, familyId: 'FAMILY_BULBASAUR',
      tempEvoOverrides: [{ tempEvoId: 'TEMP_EVOLUTION_MEGA', stats: { baseAttack: 241, baseDefense: 246, baseStamina: 190 } }, { tempEvoId: 'TEMP_EVOLUTION_GIGANTAMAX' }] } } }];
    expect(fromGameJson(gm)).toEqual([
      { id: 'venusaur', name: 'Venusaur', dex: 3, base: { atk: 198, def: 189, hp: 190 }, family: 'FAMILY_BULBASAUR', types: [] },
      { id: 'venusaur_mega', name: 'Venusaur (Mega)', dex: 3, base: { atk: 241, def: 246, hp: 190 }, family: 'FAMILY_BULBASAUR', types: [], mega: 'venusaur' },
    ]);
  });
});

describe('overrides and checks', () => {
  it('replaces or adds overridden rows and sorts', () => {
    const out = applyOverrides([row('b', 2), row('a', 1)], [row('b', 2, 999), row('c', 1)]);
    expect(out.map((r: Row) => r.id)).toEqual(['a', 'c', 'b']);
    expect(out[2].base.atk).toBe(999);
  });
  it('accepts the current data against itself', () => {
    expect(sanityProblems(SPECIES, SPECIES)).toEqual([]);
  });
  it('flags too few species, odd stats, removals and big jumps', () => {
    const few = sanityProblems([row('a', 1, 0)], null);
    expect(few.join('\n')).toMatch(/only 1 species/);
    expect(few.join('\n')).toMatch(/odd atk 0/);
    const old = SPECIES as Row[];
    const fewer = old.slice(0, Math.floor(old.length * 0.9));
    expect(sanityProblems(fewer, old).join()).toMatch(/disappeared/);
    const jumped = old.map((s, i) => (i === 0 ? { ...s, base: { ...s.base, atk: s.base.atk * 2 } } : s));
    expect(sanityProblems(jumped, old).join()).toMatch(new RegExp(`${old[0].id}: atk`));
  });
  it('serializes one row per line', () => {
    expect(serialize([row('a', 1), row('b', 2)]).trim().split('\n')).toHaveLength(2);
  });
});

describe('a changed evolution', () => {
  const r = (id: string, from?: number) => ({ ...row(id, 1), ...(from ? { from } : {}) });
  it('is refused where a listed species evolves from something else, or from nothing', () => {
    expect(evolutionProblems([r('a', 5), r('b')], [r('a', 4), r('b', 7)])).toEqual(['a: evolved from #4, now from #5', 'b: evolved from #7, now from nothing']);
    expect(changeProblems([r('a')], [r('a', 4)])).toContain('a: evolved from #4, now from nothing');
  });
  it('is fine where it is new to the list, or gone from it', () => {
    expect(evolutionProblems([r('a', 4), r('new', 1)], [r('a', 4), r('gone', 2)])).toEqual([]);
    expect(evolutionProblems([r('baby', 3)], [r('baby')])).toEqual([]); // a baby form added before it
    expect(evolutionProblems([r('a', 4)], null)).toEqual([]);
  });
});

describe('the age of the game data', () => {
  const now = Date.UTC(2026, 11, 23);
  it('says nothing while it is recent, and how old it is once it is not', () => {
    expect(staleGameData(String(now - 45 * 86_400_000), now)).toBeNull();
    expect(staleGameData('1787902550208\n', now)).toMatch(/is \d+ days old \(2026-08-28\)/);
  });
  it('says so when the timestamp can not be read', () => {
    for (const x of ['', 'Not Found', '0']) expect(staleGameData(x, now)).toMatch(/couldn't be read/);
  });
  it('is told apart from the age of the text, which has a source of its own', () => {
    expect(staleGameText(now - 45 * 86_400_000, now)).toBeNull();
    expect(staleGameText(now - 46 * 86_400_000, now)).toMatch(/game's text used here is 46 days old \(2026-11-07\)/);
    expect(staleGameText('', now)).toMatch(/couldn't be read/);
  });
});

describe('forms only a type tells apart', () => {
  const r = (id: string, dex: number, atk: number, types: string[]) => ({ id, name: id, dex, base: { atk, def: 1, hp: 1 }, family: null, types });
  const typesOf = (xs: { id: string; types?: string[] }[]) => Object.fromEntries(xs.map((s) => [s.id, s.types]));
  it('keeps the types where the stats differ, and only words the strings can write', () => {
    const { species, problems } = applyTypes([r('a', 1, 5, ['fairy']), r('a_crowned', 1, 9, ['fairy', 'steel']), r('b', 2, 5, ['steel']), r('b_hat', 2, 5, ['fire'])]);
    expect(typesOf(species)).toEqual({ a: [], a_crowned: ['steel'], b: undefined, b_hat: undefined });
    expect(problems).toEqual([]);
  });
});

describe('species that can never be transferred', () => {
  const t = (dex: number, name: string, isTransferable?: boolean) => ({ templateId: `V${String(dex).padStart(4, '0')}_POKEMON_${name}`, data: { pokemonSettings: { stats: { baseAttack: 9 }, isTransferable } } });
  const many = Array.from({ length: 20 }, (_, i) => row(`x${i}`, i + 10));
  it('marks a number only when none of its forms can be', () => {
    const { species, problems } = applyStays([row('mew', 1), row('kyurem', 2), ...many], gameStays([t(1, 'MEW'), t(2, 'KYUREM', true), t(2, 'KYUREM_BLACK')]));
    expect(species.filter((s: { stays?: true }) => s.stays).map((s: Row) => s.id)).toEqual(['mew']);
    expect(problems).toEqual([]);
  });
  it('marks none, and says so, when the data stops saying which can be', () => {
    const { species, problems } = applyStays(many, gameStays(many.map((s: Row & { dex?: number }, i: number) => t(i + 10, `X${i}`))));
    expect(species).toEqual(many);
    expect(problems).toHaveLength(1);
  });
});

/**
 * Real rows for a few dozen species that need special care, through every step at once. The steps have tests of their own above, but
 * mistakes planted in how they fit together, and in what they read from the real files, passed those (Dec 2026).
 */
describe('the whole table, from real data', () => {
  const read = (f: string) => JSON.parse(readFileSync(new URL(`../fixtures/${f}`, import.meta.url), 'utf8'));
  const data = read('game-data.json'), want = read('game-data-species.json');
  const include = { ditto: 'in the game', shedinja: 'in the game' };
  const find = (rows: { id: string }[], id: string) => rows.find((r) => r.id === id);
  it('is what it was when a person last looked, from either source', () => {
    const { species, problems, notes } = buildSpecies('pvpoke', data.pvpoke, data.game, { include });
    expect(species).toEqual(want.pvpoke);
    expect([problems, notes]).toEqual([[], []]);
    const other = buildSpecies('game', data.game, data.game);
    expect(other.species).toEqual(want.game);
    expect(other.problems).toEqual([]);
  });
  it('passes on what each step finds worth a look', () => {
    type Template = { templateId: string; data: { pokemonSettings: object } };
    const notes = (without: string, of: RegExp) => buildSpecies('pvpoke', data.pvpoke, data.game.map((t: Template) => (of.test(t.templateId)
      ? { ...t, data: { ...t.data, pokemonSettings: { ...t.data.pokemonSettings, [without]: undefined } } } : t)), { include }).notes;
    expect(notes('sizeSettings', /POKEMON_PUMPKABOO_SUPER$/)).toEqual([expect.stringMatching(/^pumpkaboo_super: no size settings/)]);
    expect(notes('isTransferable', /_POKEMON_/)).toEqual([expect.stringMatching(/^Most species look untransferable/)]);
    const pvpoke = structuredClone(data.pvpoke);
    pvpoke.pokemon.find((p: { speciesId: string }) => p.speciesId === 'rotom_wash').baseStats.atk++; // now only its type, water, tells it from some others
    expect(buildSpecies('pvpoke', pvpoke, data.game, { include }).notes.join()).toMatch(/rotom_\w+ and rotom_wash differ in type \(electric\/\w+, electric\/water\), but no word/);
  });
  it('leaves out Megas without stats and other changes in battle, and says when a family is unknown', () => {
    const stats = { baseAttack: 1, baseDefense: 2, baseStamina: 3 };
    const tempEvoOverrides = [{ tempEvoId: 'TEMP_EVOLUTION_MEGA' }, { tempEvoId: 'TEMP_EVOLUTION_ODD', stats }, { stats }];
    expect(fromGameJson([{ templateId: 'V0001_POKEMON_A', data: { pokemonSettings: { type: 'POKEMON_TYPE_FIRE', stats, tempEvoOverrides } } }]))
      .toStrictEqual([{ id: 'a', name: 'A', dex: 1, base: { atk: 1, def: 2, hp: 3 }, family: null, types: ['fire'] }]);
  });
  it('gives the forms the search tells apart the same ids and marks from either source', () => {
    const a = buildSpecies('pvpoke', data.pvpoke, data.game, { include }).species, b = buildSpecies('game', data.game, data.game).species;
    for (const id of ['meowth_alolan', 'meowth_galarian', 'wooper_paldean', 'tauros_blaze', 'nidoran_female', 'nidoran_male', 'mewtwo_armored', 'meowstic_female', 'gourgeist_super', 'rotom_fan', 'wormadam_trash', 'charizard_mega_x']) {
      const facts = (r: object | undefined) => r && { ...r, name: '', family: '', fromForms: undefined };
      expect(facts(find(b, id)), id).toEqual(facts(find(a, id)));
    }
  });
  it('is refused when it loses what the last one had', () => {
    const old = want.pvpoke as Row[];
    const few = /only \d+ species/;
    expect(changeProblems(old, old)).toEqual([expect.stringMatching(few)]);
    const lost = (k: string) => changeProblems(old.map((r) => ({ ...r, [k]: undefined })), old).filter((p: string) => !few.test(p)).join();
    expect(lost('needs')).toMatch(/needing a gender changed: was froslass:female/);
    expect(lost('costume')).toMatch(/costume forms .*was mewtwo_armored; now $/);
    expect(changeProblems(old, old.map((r) => ({ ...r, needs: undefined })))).toHaveLength(1); // a table from before genders were read
  });
});
