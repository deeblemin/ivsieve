/** Only one gender evolves into some species (only female Snorunt become Froslass), and only some forms into others
 * (Plant Cloak Burmy into Plant Cloak Wormadam): read from the game's data, and shown under the species. */
import { describe, expect, it } from 'vitest';
import { SPECIES } from '../../src/data';
import { laterForms } from '../../src/app/evolve';
// @ts-expect-error plain JS module without types
import { gameGenderNeeds, gameEvolutionForms, applyEvolutionDetails, genderNeedsProblems } from '../../scripts/data-lib.mjs';
import { get } from '../helpers';

describe('the game data', () => {
  it('marks exactly the evolutions only one gender can make', () => {
    expect(SPECIES.filter((s) => s.needs).map((s) => `${s.id}:${s.needs}`).sort()).toEqual([
      'froslass:female', 'gallade:male', 'mothim:male', 'salazzle:female', 'vespiquen:female', 'wormadam_plant:female', 'wormadam_sandy:female', 'wormadam_trash:female',
    ]);
    for (const id of ['glalie', 'gardevoir', 'meowstic', 'meowstic_female', 'pyroar', 'oinkologne', 'kirlia']) expect(get(id).needs).toBeUndefined();
  });
  it('reads them from the game master, leaving out evolutions that split into gendered forms', () => {
    const gm = [
      { templateId: 'V0361_POKEMON_SNORUNT', data: { pokemonSettings: { pokemonId: 'SNORUNT', evolutionBranch: [{ evolution: 'GLALIE' }, { evolution: 'FROSLASS', genderRequirement: 'FEMALE' }] } } },
      { templateId: 'V0362_POKEMON_GLALIE', data: { pokemonSettings: { pokemonId: 'GLALIE' } } },
      { templateId: 'V0478_POKEMON_FROSLASS', data: { pokemonSettings: { pokemonId: 'FROSLASS' } } },
      { templateId: 'V0677_POKEMON_ESPURR', data: { pokemonSettings: { pokemonId: 'ESPURR', evolutionBranch: [{ evolution: 'MEOWSTIC', form: 'MEOWSTIC_NORMAL', genderRequirement: 'MALE' }, { evolution: 'MEOWSTIC', form: 'MEOWSTIC_FEMALE', genderRequirement: 'FEMALE' }] } } },
      { templateId: 'V0678_POKEMON_MEOWSTIC', data: { pokemonSettings: { pokemonId: 'MEOWSTIC' } } },
      { templateId: 'V0412_POKEMON_BURMY_PLANT', data: { pokemonSettings: { pokemonId: 'BURMY', form: 'BURMY_PLANT', evolutionBranch: [{ evolution: 'WORMADAM', form: 'WORMADAM_PLANT', genderRequirement: 'FEMALE' }] } } },
      { templateId: 'V0413_POKEMON_WORMADAM', data: { pokemonSettings: { pokemonId: 'WORMADAM' } } },
    ];
    expect([...gameGenderNeeds(gm)]).toEqual([[478, 'female'], [413, 'female']]);
    expect([...gameEvolutionForms(gm)]).toEqual([['wormadam_plant', ['burmy_plant']]]);
    const rows = [{ id: 'burmy_plant', dex: 412 }, { id: 'burmy_sandy', dex: 412 }, { id: 'wormadam_plant', dex: 413, from: 412 }, { id: 'wormadam_plant_mega', dex: 413, from: 412, mega: 'wormadam_plant' }];
    expect(applyEvolutionDetails(rows, gameGenderNeeds(gm), gameEvolutionForms(gm))).toEqual([rows[0], rows[1], { ...rows[2], needs: 'female', fromForms: ['burmy_plant'] }, rows[3]]);
  });
  it('stops a data refresh when the list changes, for a look first', () => {
    const old = [{ id: 'froslass', needs: 'female' }];
    expect(genderNeedsProblems([{ id: 'froslass', needs: 'female' }], old)).toEqual([]);
    expect(genderNeedsProblems([{ id: 'froslass' }], old)).toHaveLength(1);
    expect(genderNeedsProblems([{ id: 'froslass', needs: 'female' }], [{ id: 'froslass' }])).toEqual([]); // the first time
  });
});

describe('evolutions shown', () => {
  it('follow the cloak', () => {
    expect(laterForms(get('burmy_plant')).map((x) => x.id)).toEqual(['wormadam_plant', 'mothim']);
    // Wormadam's cloaks are one entry, since the search sorts them together
    expect(laterForms(get('burmy_trash')).map((x) => x.id)).toEqual(['wormadam_plant', 'mothim']);
  });
});
