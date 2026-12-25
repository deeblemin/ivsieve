/**
 * What the site makes of the species table, against what is so in the game: which Pokemon a string for a species covers, and
 * the words that keep it to those. The builder and the safety check both start from this, so a mistake here passes both.
 * Species whose lines are settled, so the daily data refresh leaves these alone.
 */
import { describe, expect, it } from 'vitest';
import { MEGAS, SPECIES, coveredCells, coveredLine, dexInfo, familyDex, formTerms, formsWithOtherStats, inseparableForms, kindsOf, lineDex, megasOf, storageForm } from '../../src/data';
import { get } from '../helpers';

/** Species, its whole family, what it evolves from with itself, those of them a string covers, the words for it. */
const LINES: [id: string, family: number[], line: number[], covered: number[], words: string][] = [
  ['azumarill', [183, 184, 298], [183, 184, 298], [183, 184, 298], ''],
  ['raichu', [25, 26, 172], [25, 26, 172], [25, 26, 172], '!alola'],
  ['raichu_alolan', [25, 26, 172], [25, 26, 172], [26], 'alola'], // no Alolan Pikachu
  ['marowak_alolan', [104, 105], [104, 105], [105], 'alola'],
  ['persian_alolan', [52, 53, 863], [52, 53], [52, 53], 'alola'],
  ['mr_mime', [122, 439, 866], [122, 439], [122, 439], '!galar'],
  ['mr_mime_galarian', [122, 439, 866], [122, 439], [122], 'galar'],
  ['mr_rime', [122, 439, 866], [122, 439, 866], [122, 866], 'galar'],
  ['linoone', [263, 264, 862], [263, 264], [263, 264], '!galar'],
  ['obstagoon', [263, 264, 862], [263, 264, 862], [263, 264, 862], 'galar'],
  ['quagsire', [194, 195, 980], [194, 195], [194, 195], '!paldea'],
  ['clodsire', [194, 195, 980], [194, 980], [194, 980], 'paldea'],
  ['weavile', [215, 461, 903], [215, 461], [215, 461], '!hisui'],
  ['sneasler', [215, 461, 903], [215, 903], [215, 903], 'hisui'],
  ['cofagrigus', [562, 563, 867], [562, 563], [562, 563], '!galar'],
  ['runerigus', [562, 563, 867], [562, 867], [562, 867], 'galar'],
  ['slowking_galarian', [79, 80, 199], [79, 199], [79, 199], 'galar'],
  ['tauros', [128], [128], [128], '!paldea'],
  ['tauros_blaze', [128], [128], [128], 'paldea'],
  ['shedinja', [290, 291, 292], [292], [292], ''], // Nincada never becomes one in Pokemon GO
  ['meowstic', [677, 678], [677, 678], [677, 678], 'male'],
  ['gourgeist_super', [710, 711], [710, 711], [710, 711], 'xxl'],
  ['mewtwo', [150], [150], [150], '!costume'],
  ['mewtwo_armored', [150], [150], [150], 'costume'],
  ['rotom', [479], [479], [479], '!479,ghost'],
  ['rotom_wash', [479], [479], [479], '!479,!ghost'],
  ['wormadam_trash', [412, 413, 414], [412, 413], [412, 413], '!413,steel'],
  ['wormadam_sandy', [412, 413, 414], [412, 413], [412, 413], '!413,!steel'],
];

describe('what a string for a species covers', () => {
  it.each(LINES)('%s', (id, family, line, covered, words) => {
    const s = get(id);
    expect(familyDex(s)).toEqual(family);
    expect(lineDex(s)).toEqual(line);
    expect(coveredLine(s)).toEqual(covered);
    expect(formTerms(s, line).join('&')).toBe(words);
  });
  it('as cells: only its own forms, of its own number alone unless earlier evolutions are on', () => {
    const cells = (id: string, family: boolean) => coveredCells(get(id), family).length;
    expect([cells('mr_rime', true), cells('mr_rime', false)]).toEqual([4, 2]); // male and female of each
    expect([cells('azumarill', true), cells('azumarill', false)]).toEqual([6, 2]);
    expect([cells('raichu_alolan', true), cells('meowstic', true), cells('mewtwo', true)]).toEqual([2, 2, 2]);
  });
});

describe('forms of one number', () => {
  const ids = (xs: { id: string }[]) => xs.map((x) => x.id).sort();
  it('in the parts a search can tell from each other', () => {
    const kinds = (id: string) => kindsOf(get(id)).map(ids);
    const appliances = ['rotom_fan', 'rotom_frost', 'rotom_heat', 'rotom_mow', 'rotom_wash'];
    expect(kinds('rotom')).toEqual([['rotom'], appliances]);
    expect(kinds('rotom_heat')).toEqual([['rotom'], appliances]);
    expect(kinds('wormadam_plant')).toEqual([['wormadam_plant', 'wormadam_sandy'], ['wormadam_trash']]);
    expect(kinds('giratina_altered')).toEqual([['giratina_altered', 'giratina_origin']]);
    expect(kinds('zacian_hero').sort()).toEqual([['zacian_crowned_sword'], ['zacian_hero']]);
    expect(kinds('mewtwo')).toEqual([['mewtwo']]);
  });
  it('that a search can not tell from one, and have other stats', () => {
    expect(ids(inseparableForms(get('deoxys')))).toEqual(['deoxys_attack', 'deoxys_defense', 'deoxys_speed']);
    expect(ids(inseparableForms(get('wormadam_trash')))).toEqual([]);
    expect(ids(inseparableForms(get('giratina_origin')))).toEqual(['giratina_altered']);
    expect(ids(inseparableForms(get('wormadam_plant')))).toEqual([]); // Sandy has the same stats
    expect(ids(inseparableForms(get('raichu')))).toEqual([]);
  });
  it('with other stats: any one of the three is enough, and never the form itself', () => {
    for (const s of SPECIES) {
      const other = SPECIES.filter((x) => x.dex === s.dex && [x.base.atk, x.base.def, x.base.hp].join() !== [s.base.atk, s.base.def, s.base.hp].join());
      expect(ids(formsWithOtherStats(s)), s.id).toEqual(ids(other));
    }
  });
});

describe('Megas', () => {
  const mega = (id: string) => MEGAS.find((m) => m.id === id)!;
  it('are stored as the form they come from', () => {
    for (const [id, stored] of [['charizard_mega_x', 'charizard'], ['slowbro_mega', 'slowbro'], ['mewtwo_mega_y', 'mewtwo'], ['kyogre_primal', 'kyogre']]) expect(storageForm(mega(id)).id, id).toBe(stored);
    for (const m of MEGAS) expect(storageForm(m).mega, m.id).toBeUndefined();
    expect(storageForm(get('slowbro_galarian')).id).toBe('slowbro_galarian');
  });
  it('are a way on only for the form that has them', () => {
    const megas = (id: string) => megasOf(get(id).dex, formTerms(get(id), lineDex(get(id)))).map((m) => m.id);
    expect(megas('slowbro')).toEqual(['slowbro_mega']);
    expect(megas('slowbro_galarian')).toEqual([]);
    expect(megas('mewtwo').sort()).toEqual(['mewtwo_mega_x', 'mewtwo_mega_y']);
    expect(megas('mewtwo_armored')).toEqual([]);
    expect(dexInfo(6).megas).toEqual(['kanto', 'kanto']);
    expect(dexInfo(184)).not.toHaveProperty('megas');
  });
});
