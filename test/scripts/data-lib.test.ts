import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS module without types
import { applyOverrides, resolveParents, fromPokeminersJson, fromPvpokeJson, sanityProblems, serialize } from '../../scripts/data-lib.mjs';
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
  it('keeps what each species evolves from', () => {
    const p = (speciesId: string, family: object) => ({ speciesId, speciesName: speciesId, dex: 1, baseStats: { atk: 1, def: 2, hp: 3 }, family });
    const out = fromPvpokeJson({ pokemon: [p('bagon', { id: 'F', evolutions: ['shelgon'] }), p('shelgon', { id: 'F', parent: 'bagon' }), p('manaphy', { id: 'G', parent: 'phione' })] });
    expect(out.map((r: Row & { parent?: string }) => r.parent)).toEqual([undefined, 'bagon', undefined]); // from evolution lists, not the error-prone parent field
  });
  it('drops a parent from another family', () => {
    const { species, missing } = resolveParents([{ ...row('a', 1), family: 'F' }, { ...row('b', 2), family: 'G', parent: 'a' }]);
    expect(species[1]).not.toHaveProperty('from');
    expect(missing).toEqual(['b <- a']);
  });
  it('turns parent ids into the Pokedex number each species evolves from', () => {
    const r = (id: string, dex: number, parent?: string) => ({ ...row(id, dex), ...(parent ? { parent } : {}) });
    const { species, missing } = resolveParents([r('bagon', 371), r('shelgon', 372, 'bagon'), r('vivillon', 666, 'spewpa'), r('cursola', 864), r('corsola_galarian', 222)]);
    expect(species).toEqual([row('bagon', 371), { ...row('shelgon', 372), from: 371 }, row('vivillon', 666), { ...row('cursola', 864), from: 222 }, row('corsola_galarian', 222)]);
    expect(missing).toEqual(['vivillon <- spewpa']);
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
  it('keeps what each species evolves from', () => {
    const gm = [{ templateId: 'V0002_POKEMON_IVYSAUR', data: { pokemonSettings: { stats: { baseAttack: 151, baseDefense: 143, baseStamina: 155 }, familyId: 'FAMILY_BULBASAUR', parentPokemonId: 'BULBASAUR' } } }];
    expect(fromPokeminersJson(gm)[0]).toMatchObject({ id: 'ivysaur', parent: 'bulbasaur' });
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
