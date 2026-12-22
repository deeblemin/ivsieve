import { describe, expect, it } from 'vitest';
import { SPECIES, dexInfo, earlierDex, genderOf, familyDex, lineDex, formBases, formTerms, formsWithOtherStats, inseparableForms, nativeRegion, regionOf, variantRegion } from '../../src/data';
import { get } from '../helpers';

describe('species data', () => {
  it('has a plausible, unique species list', () => {
    expect(SPECIES.length).toBeGreaterThan(900);
    expect(new Set(SPECIES.map((s) => s.id)).size).toBe(SPECIES.length);
    for (const s of SPECIES) {
      expect(s.dex).toBeGreaterThan(0);
      for (const k of ['atk', 'def', 'hp'] as const) expect(s.base[k]).toBeGreaterThan(0);
    }
  });
  it('groups evolution families by Pokedex number', () => {
    expect(familyDex(get('azumarill'))).toEqual([183, 184, 298]);
    expect(familyDex({ ...get('azumarill'), family: null })).toEqual([184]);
  });
  it('scopes a target to itself and what it evolves from, never later evolutions', () => {
    expect(lineDex(get('bagon'))).toEqual([371]);
    expect(lineDex(get('shelgon'))).toEqual([371, 372]);
    expect(lineDex(get('salamence'))).toEqual([371, 372, 373]);
    expect(earlierDex(get('azumarill'))).toEqual([183, 298]); // nearest first
    expect(lineDex(get('coalossal'))).toEqual([837, 838, 839]); // pvpoke had Carkol evolving from Boltund
    expect(lineDex(get('poltchageist'))).toEqual([1012]); // pvpoke had it the wrong way round
    expect(lineDex(get('sinistcha'))).toEqual([1012, 1013]);
    expect(lineDex(get('kleavor'))).toEqual([900]); // Scyther can't evolve into Kleavor in the game
    expect(lineDex(get('obstagoon'))).toEqual([263, 264, 862]);
    expect(lineDex(get('gastrodon'))).toEqual([422, 423]);
    expect(lineDex(get('cursola'))).toEqual([222, 864]);
    expect(lineDex(get('marill'))).toEqual([183, 298]);
    expect(lineDex(get('gardevoir'))).toEqual([280, 281, 282]);
    expect(lineDex(get('gallade'))).toEqual([280, 281, 475]); // a branch skips its sibling
    expect(lineDex(get('solgaleo'))).toEqual([789, 790, 791]); // Cosmog and Cosmoem are listed now, though PvP rankings leave them out
  });
  it('records what evolved species evolve from', () => {
    expect(SPECIES.filter((s) => s.from).length).toBeGreaterThan(400);
    for (const s of SPECIES) if (s.from) expect(s.from, s.id).not.toBe(s.dex);
  });
});

describe('regions and forms', () => {
  // These run on every daily data refresh: a new region or regional form fails here instead of getting wrong strings.
  it('knows the region of every regional form', () => {
    const regional = SPECIES.filter((s) => /\((\w+)(an|ian|ean)\)$/.test(s.name) && !/\((Fan|Therian)\)$/.test(s.name));
    expect(regional.length).toBeGreaterThan(50);
    for (const s of regional) expect(variantRegion(s), `${s.name}: add its region to variantRegion`).not.toBeNull();
  });
  it('knows the native region of every Pokedex number', () => {
    // Paldea ends at 1025. A higher number means a new region: add it to REGIONS and NATIVE, and check the game's search word for it.
    for (const s of SPECIES) expect(s.dex, `${s.name}: new region?`).toBeLessThanOrEqual(1025);
  });
  it('knows native regions at the generation boundaries', () => {
    expect([1, 151, 152, 251, 252, 386, 387, 493, 494, 649, 650, 721, 722, 809, 810, 898, 899, 905, 906].map(nativeRegion)).toEqual(
      ['kanto', 'kanto', 'johto', 'johto', 'hoenn', 'hoenn', 'sinnoh', 'sinnoh', 'unova', 'unova', 'kalos', 'kalos', 'alola', 'alola', 'galar', 'galar', 'hisui', 'hisui', 'paldea']);
  });
  it('detects regional variants', () => {
    expect(variantRegion(get('stunfisk_galarian'))).toBe('galar');
    expect(variantRegion(get('stunfisk'))).toBeNull();
    expect(regionOf(get('stunfisk'))).toBe('unova');
    const tauros = SPECIES.find((s) => /^tauros_(aqua|blaze|combat)$/.test(s.id));
    if (tauros) expect(variantRegion(tauros)).toBe('paldea');
  });
  it('pins forms with region terms', () => {
    expect(formTerms(get('stunfisk_galarian'), [618])).toEqual(['galar']);
    expect(formTerms(get('stunfisk'), [618])).toEqual(['!galar']);
    expect(formTerms(get('azumarill'), [183, 184, 298])).toEqual([]);
    // A species that evolves only from a regional variant covers that variant line, not the original forms.
    const line = (id: string) => formTerms(get(id), lineDex(get(id)));
    expect(line('obstagoon')).toEqual(['galar']); // Galarian Zigzagoon and Linoone
    expect(line('perrserker')).toEqual(['galar']);
    expect(line('sirfetchd')).toEqual(['galar']);
    expect(line('mr_rime')).toEqual(['galar']); // Galarian Mr. Mime, not Mime Jr.
    expect(line('cursola')).toEqual(['galar']);
    expect(line('runerigus')).toEqual(['galar']);
    expect(line('sneasler')).toEqual(['hisui']);
    expect(line('overqwil')).toEqual(['hisui']);
    expect(line('clodsire')).toEqual(['paldea']);
    expect(line('linoone')).toEqual(['!galar']); // the original line still leaves the Galarian one alone
    expect(line('persian')).toEqual(['!alola', '!galar']);
    expect(line('weavile')).toEqual(['!hisui']);
    // males and females with their own entries are told apart by gender, which evolution keeps
    expect(line('indeedee_female')).toEqual(['female']);
    expect(line('oinkologne')).toEqual(['male']); // Lechonk too
    expect(line('meowstic_female')).toEqual(['female']);
    expect(genderOf(get('nidoran_female'))).toBeUndefined(); // a species of its own
    expect(inseparableForms(get('indeedee_female'))).toEqual([]);
    expect(formBases(876, ['female'])).toEqual([get('indeedee_female').base]);
    expect(formBases(915, ['female'])).toEqual([get('lechonk').base]);
    // pumpkin sizes each come in their own size classes, and stay the same through evolution
    expect(line('gourgeist_large')).toEqual(['xl']);
    expect(line('gourgeist_super')).toEqual(['xxl']);
    expect(line('pumpkaboo_small')).toEqual(['xs']); // the game's size settings: Small is always XS
    expect(line('gourgeist_average')).toEqual(['!xxs', '!xs', '!xl', '!xxl']);
    expect(inseparableForms(get('gourgeist_large'))).toEqual([]);
    expect(formBases(711, ['xl'])).toEqual([get('gourgeist_large').base]);
    expect(formBases(710, ['!xxs', '!xs', '!xl', '!xxl'])).toEqual([get('pumpkaboo_average').base]);
    // a term for one Pokedex number only leaves the others alone
    expect(formBases(105, ['!105,!kanto'])).toEqual([get('marowak_alolan').base]);
    expect(formBases(104, ['!105,!kanto'])).toEqual([get('cubone').base]);
  });
  it('lists the base stats a form term lets through', () => {
    expect(formBases(618, ['galar'])).toEqual([get('stunfisk_galarian').base]);
    expect(formBases(618, ['!galar'])).toEqual([get('stunfisk').base]);
    expect(formBases(618, [])).toHaveLength(1); // both forms share base stats in GO
  });
  it('describes a Pokedex number for the verifier', () => {
    const d = dexInfo(618);
    expect(d.native).toBe('unova');
    expect(d.variants).toEqual(['galar']);
    expect(d.forms.map((f) => f.region).sort()).toEqual(['galar', 'unova']);
    expect(() => dexInfo(99999)).toThrow(/unknown dex/);
  });
  it('finds forms the search cannot separate', () => {
    const deoxys = SPECIES.filter((s) => s.dex === 386);
    if (deoxys.length > 1) {
      expect(formsWithOtherStats(deoxys[0]).length).toBeGreaterThan(0);
      expect(inseparableForms(deoxys[0]).length).toBeGreaterThan(0);
    }
    expect(inseparableForms(get('stunfisk'))).toEqual([]);
  });
});
