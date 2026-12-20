import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS module without types
import { applyEvolutions, applyOverrides, gameEvolutions, fromPokeminersJson, fromPvpokeJson, sanityProblems, serialize } from '../../scripts/data-lib.mjs';
import { SPECIES } from '../../src/data';

type Row = { id: string; name: string; dex: number; base: { atk: number; def: number; hp: number }; family: string | null };
const row = (id: string, dex: number, atk = 100, def = 100, hp = 100): Row => ({ id, name: id, dex, base: { atk, def, hp }, family: null });

describe('pvpoke import', () => {
  it('keeps released species, marks Mega and Primal forms, and drops shadow and unreleased entries', () => {
    const p = (speciesId: string, extra = {}) => ({ speciesId, speciesName: speciesId, dex: 1, baseStats: { atk: 1, def: 2, hp: 3 }, family: { id: 'F' }, ...extra });
    const gm = { pokemon: [p('bulbasaur'), p('venusaur_mega'), p('charizard_mega_x'), p('kyogre_primal'), p('bulbasaur_shadow'), p('mew', { released: false }), { speciesId: 'nostats' }] };
    const row = (id: string, extra = {}) => ({ id, name: id, dex: 1, base: { atk: 1, def: 2, hp: 3 }, family: 'F', ...extra });
    expect(fromPvpokeJson(gm)).toEqual([row('bulbasaur'), row('venusaur_mega', { mega: 'venusaur' }), row('charizard_mega_x', { mega: 'charizard' }), row('kyogre_primal', { mega: 'kyogre' })]);
  });
});

describe('PokeMiners import', () => {
  it('reads pokemon settings and skips normal and mega templates', () => {
    const t = (templateId: string, stats: object | null = { baseAttack: 118, baseDefense: 111, baseStamina: 128 }) => ({ templateId, data: { pokemonSettings: stats && { stats, familyId: 'FAMILY_BULBASAUR' } } });
    const gm = [t('V0001_POKEMON_BULBASAUR'), t('V0001_POKEMON_BULBASAUR_NORMAL'), t('V0003_POKEMON_VENUSAUR_MEGA'), t('V0618_POKEMON_STUNFISK_GALARIAN'), t('ITEM_X'), t('V0002_POKEMON_IVYSAUR', {})];
    const out = fromPokeminersJson(gm);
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
  it('gives each species the one it evolves from, if that one is listed', () => {
    const { species, problems } = applyEvolutions([row('bagon', 371), row('shelgon', 372), row('vivillon', 666), row('salamence', 373)], [[371, 372], [665, 666], [372, 373]]);
    expect(species).toEqual([row('bagon', 371), { ...row('shelgon', 372), from: 371 }, row('vivillon', 666), { ...row('salamence', 373), from: 372 }]);
    expect(problems).toEqual([]);
  });
  it('reports a species that seems to evolve from two, and gives it neither', () => {
    const { species, problems } = applyEvolutions([row('a', 1), row('b', 2), row('c', 3)], [[1, 3], [2, 3]]);
    expect(species[2]).not.toHaveProperty('from');
    expect(problems).toEqual(['#3 evolves from several: 1, 2']);
  });
});

describe('PokeMiners megas', () => {
  it('adds Mega and Primal forms from temporary evolution overrides', () => {
    const gm = [{ templateId: 'V0003_POKEMON_VENUSAUR', data: { pokemonSettings: { stats: { baseAttack: 198, baseDefense: 189, baseStamina: 190 }, familyId: 'FAMILY_BULBASAUR',
      tempEvoOverrides: [{ tempEvoId: 'TEMP_EVOLUTION_MEGA', stats: { baseAttack: 241, baseDefense: 246, baseStamina: 190 } }, { tempEvoId: 'TEMP_EVOLUTION_GIGANTAMAX' }] } } }];
    expect(fromPokeminersJson(gm)).toEqual([
      { id: 'venusaur', name: 'Venusaur', dex: 3, base: { atk: 198, def: 189, hp: 190 }, family: 'FAMILY_BULBASAUR' },
      { id: 'venusaur_mega', name: 'Venusaur (Mega)', dex: 3, base: { atk: 241, def: 246, hp: 190 }, family: 'FAMILY_BULBASAUR', mega: 'venusaur' },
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
