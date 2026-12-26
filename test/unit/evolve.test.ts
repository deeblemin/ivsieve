/** Which Pokémon a species evolves into, and whether it can reach a league's cap. */
import { describe, expect, it } from 'vitest';
import { MEGAS, SPECIES, dexInfo } from '../../src/data';
import { judge } from '../../src/engine';
import { eventBranches, eventOnly, askLeagues, earlierStages, evolutionStages, laterForms, otherBranches, shortOfCap, topCp } from '../../src/app/evolve';
import { clashingSetups, hasMega, keeperTotals, plan, ruleKeepers, strongElsewhere } from '../../src/app/plan';
import { example, rule, setShadows, type Rule, type Shadows, type State } from '../../src/app/state';

const sp = (id: string) => SPECIES.find((x) => x.id === id) ?? MEGAS.find((x) => x.id === id)!;
const ids = (id: string) => laterForms(sp(id)).map((x) => x.id);
const at = (league: Rule['league'], maxLevel: 40 | 50, bestBuddy: boolean): Rule => ({ ...rule(league), maxLevel, bestBuddy });

describe('evolutions', () => {
  it('lists every branch, the final evolution first', () => {
    expect(ids('charcadet')).toEqual(['armarouge', 'ceruledge']);
    expect(ids('bagon')).toEqual(['salamence', 'shelgon']);
    expect(ids('salamence')).toEqual([]);
    expect(ids('wobbuffet')).toEqual([]);
  });
  it("follows the regional form: each leads only to its own region's evolutions", () => {
    expect(ids('zigzagoon')).toEqual(['linoone']);
    expect(ids('zigzagoon_galarian')).toEqual(['obstagoon', 'linoone_galarian']);
    expect(ids('meowth')).toEqual(['persian']);
    expect(ids('meowth_galarian')).toEqual(['perrserker']);
    expect(ids('sneasel')).toEqual(['weavile']);
    expect(ids('sneasel_hisuian')).toEqual(['sneasler']);
  });
  it('never offers a Mega, and a Mega evolves no further', () => {
    expect(ids('charmeleon')).toEqual(['charizard']);
    expect(ids(MEGAS.find((x) => x.mega === 'charizard')!.id)).toEqual([]);
  });
});

describe('reaching the cap', () => {
  it("uses perfect IVs at the spread's top level, best buddy included", () => {
    expect(topCp(sp('charcadet'), at('great', 50, true))).toBe(838);
    expect(topCp(sp('charcadet'), at('great', 50, false))).toBe(828);
    expect(shortOfCap(sp('shelgon'), at('great', 50, true))).toBeNull();
    expect(shortOfCap(sp('charcadet'), at('master', 50, true))).toBeNull();
  });
  it('asks only for species that can still evolve, outside Little League', () => {
    expect(askLeagues(sp('charcadet'), [rule('great'), rule('ultra'), rule('master')])).toEqual(['great', 'ultra']);
    expect(askLeagues(sp('wobbuffet'), [rule('great')])).toEqual([]); // doesn't evolve: a note only
    expect(askLeagues(sp('shelgon'), [rule('great')])).toEqual([]);
    expect(askLeagues(sp('azurill'), [rule('little')])).toEqual([]);
    expect(askLeagues(sp('pawniard'), [at('great', 40, false)])).toEqual(['great']);
    expect(askLeagues(sp('pawniard'), [at('great', 50, false)])).toEqual([]);
  });
});

describe('other branches', () => {
  it('names what the earlier ones can become instead', () => {
    const other = (id: string) => otherBranches(sp(id)).map((x) => x.id);
    expect(other('froslass')).toEqual(['glalie']);
    expect(other('gallade')).toEqual(['gardevoir']);
    expect(other('slowbro_galarian')).toEqual(['slowking_galarian']);
    expect(other('vaporeon')).toHaveLength(7);
    expect(other('salamence')).toEqual([]);
    expect(other('linoone_galarian')).toEqual([]); // Obstagoon comes after it
    expect(other('obstagoon')).toEqual([]);
  });
});

describe('earlier stages', () => {
  it('lists what it evolves from, nearest first, following the region and cloak', () => {
    const stages = (id: string) => earlierStages(sp(id)).map((x) => x.id);
    expect(stages('salamence')).toEqual(['shelgon', 'bagon']);
    expect(stages('obstagoon')).toEqual(['linoone_galarian', 'zigzagoon_galarian']);
    expect(stages('linoone')).toEqual(['zigzagoon']);
    expect(stages('wormadam_plant')).toEqual(['burmy_plant']); // the entry for all of Burmy's cloaks, which the search sorts together
    expect(stages('wobbuffet')).toEqual(['wynaut']);
    expect(stages('bagon')).toEqual([]);
  });
});

describe('evolutions stage by stage', () => {
  const names = (id: string) => evolutionStages(sp(id)).map((st) => st.map((x) => x.id));
  it('lists a chain in order, and a choice at one stage together', () => {
    expect(names('bagon')).toEqual([['shelgon'], ['salamence']]);
    expect(names('kirlia')).toEqual([['gardevoir', 'gallade']]);
    expect(names('ralts')).toEqual([['kirlia'], ['gardevoir', 'gallade']]);
  });
  it('for every species: the stages hold exactly its later forms, and each later stage evolves from the one before', () => {
    for (const s of SPECIES) {
      const st = evolutionStages(s);
      expect(st.flat().map((x) => x.id).sort()).toEqual(laterForms(s).map((x) => x.id).sort());
      if (st.length === 2) for (const x of st[1]) expect(st[0].some((y) => y.dex === x.from), `${s.id} → ${x.id}`).toBe(true);
    }
  });
});

describe('keepers these strings would select', () => {
  const st = (species: string, ...rules: ReturnType<typeof rule>[]) => ({ ...example(), targets: [{ species, family: true, rules }] });
  it('finds setups that sort the same Pokémon by other rules', () => {
    const great = st('umbreon', rule('great'));
    const hit = (other: ReturnType<typeof st>) => clashingSetups(great, [{ name: 'x', state: other }]).flatMap((x) => x.species.map((s) => s.id));
    expect(hit(st('umbreon', rule('ultra')))).toEqual(['umbreon']);
    expect(hit(st('espeon', rule('great')))).toEqual(['espeon']); // both sort Eevee
    expect(hit(st('umbreon', rule('great')))).toEqual([]); // the same rules: nothing lost
    expect(hit(st('medicham', rule('ultra')))).toEqual([]);
    expect(clashingSetups(st('stunfisk', rule('great')), [{ name: 'x', state: st('stunfisk_galarian', rule('great')) }])).toEqual([]);
    expect(clashingSetups(st('umbreon', rule('great'), rule('ultra')), [{ name: 'x', state: st('umbreon', rule('ultra')) }])).toEqual([]);
  });
  it('names every such species, and adding them with their rules protects them', () => {
    const here = st('flareon', rule('great')), there = { ...example(), targets: ['jolteon', 'azumarill', 'vaporeon'].flatMap((s) => st(s, rule('great')).targets) };
    expect(clashingSetups(here, [{ name: 'x', state: there }]).map((x) => x.species.map((s) => s.id))).toEqual([['jolteon', 'vaporeon']]);
    expect(clashingSetups({ ...here, targets: [...here.targets, there.targets[0], there.targets[2]] }, [{ name: 'x', state: there }])).toEqual([]);
  });
  it('counts what a species can become only during some events', () => {
    const hit = (a: string, b: string) => clashingSetups(st(a, rule('great')), [{ name: 'x', state: st(b, rule('great')) }]).flatMap((x) => x.species.map((s) => s.id));
    expect(hit('raichu', 'raichu_alolan')).toEqual(['raichu_alolan']); // these strings take the Pikachu it could come from
    expect(hit('exeggutor', 'exeggutor_alolan')).toEqual(['exeggutor_alolan']);
    expect(hit('raichu_alolan', 'raichu')).toEqual([]); // its strings leave Pikachu alone
    expect(clashingSetups({ ...example(), targets: [...st('raichu', rule('great')).targets, ...st('raichu_alolan', rule('great')).targets] }, [{ name: 'x', state: st('raichu_alolan', rule('great')) }])).toEqual([]);
  });
  it('goes by what each setup keeps, not by how its numbers are written', () => {
    const top = (topN: string, over = {}) => ({ ...rule('great'), topN, ...over });
    const clash = (a: State, b: State) => clashingSetups(a, [{ name: 'x', state: b }]).length > 0;
    expect(clash(st('medicham', top('500')), st('medicham', top('100')))).toBe(false); // keeps all of the other's, and more
    expect(clash(st('medicham', top('100')), st('medicham', top('500')))).toBe(true);
    expect(clash(st('medicham', top('100')), st('medicham', top('100', { defMin: '140' })))).toBe(false); // a limit not in use
    expect(clash({ ...st('medicham', top('100')), keepNundo: false }, { ...st('medicham', top('100')), keepNundo: true })).toBe(true);
    expect(clash({ ...st('medicham', top('100')), keepNundo: true }, { ...st('medicham', top('100')), keepNundo: false })).toBe(false);
    const shadows = (s: State, to: Shadows) => { const x = structuredClone(s); setShadows(x, to); return x; };
    const [a, b] = [st('medicham', rule('great')), st('medicham', rule('ultra'))];
    expect(clash(shadows(a, 'only'), shadows(b, 'none'))).toBe(false); // no Pokémon is in both
    expect(clash(shadows(a, 'none'), shadows(b, 'only'))).toBe(false);
    expect(clash(shadows(a, 'both'), shadows(b, 'only'))).toBe(true);
    expect(clash({ ...a, targets: [{ ...a.targets[0], family: false }] }, { ...st('meditite', rule('great')), targets: [{ species: 'meditite', family: false, rules: [rule('great')] }] })).toBe(false); // each its own stage
  });
  it('is never said of a setup whose keepers are all kept here', () => {
    for (const [id, l] of [['umbreon', 'great'], ['swampert', 'ultra'], ['giratina', 'master'], ['pumpkaboo_super', 'great'], ['indeedee_female', 'great'], ['raichu_alolan', 'great']] as const) {
      const s = st(id, rule(l));
      expect(clashingSetups(s, [{ name: 'x', state: structuredClone(s) }]), id).toEqual([]);
      expect(clashingSetups({ ...s, targets: [...s.targets, ...st(id, rule(l === 'great' ? 'ultra' : 'great')).targets] }, [{ name: 'x', state: s }]), id).toEqual([]);
    }
  });
  it('counts each IV of a species once, however many cards it has', () => {
    const one = plan(st('medicham', rule('great'))), t = st('medicham', rule('great')).targets[0];
    const twice = plan({ ...example(), targets: [t, structuredClone(t)] }), total = keeperTotals(one.targets).total;
    expect(total).toBe(one.targets[0]!.keepers.length);
    expect(keeperTotals(twice.targets).total).toBe(total);
    const two = keeperTotals(plan({ ...example(), targets: [t, st('azumarill', rule('great')).targets[0]] }).targets);
    expect(two.total).toBe(two.breakdown.reduce((a, b) => a + b.count, 0));
    expect(two.total).toBeGreaterThan(total);
  });
  it('knows the species with a Mega from the settings alone', () => {
    expect(hasMega(st('swampert', rule('great')))).toBe(true);
    expect(hasMega(st('medicham', rule('great')))).toBe(true);
    expect(hasMega(st('azumarill', rule('great')))).toBe(false);
    expect(hasMega(st('', rule('great')))).toBe(false);
  });
  it('names strong raid species not sorted for Master League', () => {
    const strong = (s: string, ...r: ReturnType<typeof rule>[]) => strongElsewhere(st(s, ...r)).map((x) => x.id);
    expect(strong('mewtwo', rule('great'))).toEqual(['mewtwo']);
    expect(strong('machop', rule('great'))).toEqual(['machop']); // Machamp
    expect(strong('mewtwo', rule('great'), rule('master'))).toEqual([]);
    expect(strong('azumarill', rule('great'))).toEqual([]);
  });
});

describe('evolutions possible only during some events', () => {
  const card = (species: string) => ({ species, family: true, rules: [rule('great')] });
  const alolan = SPECIES.find((x) => x.id === 'raichu_alolan')!;
  it('are named where they matter, and only there', () => {
    const at = (id: string) => eventBranches(SPECIES.find((x) => x.id === id)!).map((x) => x.id);
    expect([at('raichu'), at('pikachu'), at('exeggutor'), at('marowak')]).toEqual([['raichu_alolan'], ['raichu_alolan'], ['exeggutor_alolan'], ['marowak_alolan']]);
    expect([at('raichu_alolan'), at('azumarill')]).toEqual([[], []]);
    expect(otherBranches(SPECIES.find((x) => x.id === 'raichu')!).map((x) => x.id)).toContain('raichu_alolan');
    expect(eventOnly(alolan)).toBe(true);
    expect(earlierStages(alolan)).toEqual([]); // its own strings leave Pikachu alone
  });
  it('protect the earlier Pokémon once both are on the list', () => {
    // everything kept for Alolan Raichu, functional hundos included, is kept as a Pikachu or a Pichu too
    const keptAs = (list: string[], dex: number) => judge(plan({ ...example(), targets: list.map(card) }).entries, dexInfo).flatMap((g) => g.cases).find((c) => c.cells.some((x) => x.dex === dex))!.keepers.map((iv) => iv.join());
    const good = plan({ ...example(), targets: [card('raichu_alolan')] }).entries[0].keepers.map((iv) => iv.join());
    expect(good.length).toBeGreaterThan(ruleKeepers(alolan, rule('great')).length);
    for (const dex of [25, 172]) {
      const missed = (list: string[]) => { const k = new Set(keptAs(list, dex)); return good.filter((iv) => !k.has(iv)).length; };
      expect(missed(['raichu']), `#${dex}`).toBeGreaterThan(0);
      for (const list of [['raichu', 'raichu_alolan'], ['raichu_alolan', 'raichu']]) expect(missed(list), `#${dex} ${list}`).toBe(0);
    }
    // Raichu itself never becomes the Alolan one, so it isn't held back for it
    expect(keptAs(['raichu', 'raichu_alolan'], 26)).toEqual(keptAs(['raichu'], 26));
  });
});
