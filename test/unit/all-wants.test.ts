// @vitest-environment jsdom
/** What a setup for all species keeps, species by species, before any string: the general rules, and the exceptions that win over them. */
import { describe, expect, it } from 'vitest';
import { byLeague, days, earlierText, exceptionText, generalText, rulesText } from '../../src/app/all/text';
import { formName, formsOfPick } from '../../src/app/all/keep';
import { asksOf, generalRules, mostCp, raidDexes, type AllState, type General } from '../../src/app/all/wants';
import { byId, findSpecies } from '../../src/app/plan';
import { allPart, migrate, rule, type AllPart, type Target } from '../../src/app/state';
import type { Rankings } from '../../src/data/rankings';

/** Small rankings, best first: Azumarill and Medicham at the top, then a good one, a weak one that can reach the cap, and one that can't. */
const DATA: Rankings = {
  date: '2026-12-10',
  open: {
    great: [['azumarill', 95], ['medicham', 90], ['lanturn', 80], ['grumpig', 54], ['sunkern', 20]],
    ultra: [['swampert', 94], ['lanturn', 70], ['plusle', 40]],
    master: [['garchomp', 90], ['plusle', 10]],
    little: [['bronzor', 90]],
  },
  mega: { great: [['charizard_mega_y', 88, 2]] },
  cups: [{ id: 'spring-1500', name: 'Spring Cup', league: 'great', date: '2026-12-10', species: ['sunkern'] }],
  special: { legendary: [150], mythical: [151], ultrabeast: [793] },
  unranked: [132, 793],
  raid: { types: { dragon: [445, 149], water: [260] }, megas: { fire: [6] } },
};
const st = (all: Partial<AllPart> = {}, targets: Target[] = []): AllState => migrate({ targets, catchDays: 30, all: { ...allPart(), amount: 'own', own: { species: '2', top: '100', master: '20', rest: '20', score: '75', near: '90' }, ...all } }) as AllState;
const brief = (gs?: General[]) => gs?.map((g) => `${g.league} ${g.n} ${g.why}`);
const ex = (species: string, more: Partial<Target> = {}): Target => ({ species, family: true, rules: [{ ...rule('great'), topN: '7' }], ...more });
const wanted = (s: AllState, id: string) => asksOf(s, DATA).wants.filter((w) => w.id === id).map((w) => [w.dexes.join(), w.rules.map((r) => `${r.league} ${r.topN}`).join()]);

describe('the general rules', () => {
  const all = generalRules(st().all, DATA);
  it('keep the most of the best species, fewer of good ones, and fewer in Master League', () => {
    expect(brief(all.get('azumarill'))).toEqual(['great 100 top']);
    expect(brief(all.get('garchomp'))).toEqual(['master 20 top']);
    expect(brief(all.get('lanturn'))).toEqual(['great 20 score', 'ultra 100 top']);
    expect(brief(all.get('charizard_mega_y'))).toEqual(['great 100 top']); // by its place among all, not among Megas
  });
  it('keep some of a weak species that can reach the CP cap, as a move update can lift it, and none of one that never will', () => {
    expect(brief(all.get('grumpig'))).toEqual(['great 20 near']);
    expect(all.get('sunkern')).toBeUndefined();
    expect(mostCp('sunkern')).toBeLessThan(1350);
    expect(brief(all.get('plusle'))).toEqual(['master 20 top']); // 2,010 CP: not near 2,500
    expect(brief(generalRules(st({ own: { ...st().all.own, near: '0' } }).all, DATA).get('grumpig'))).toBeUndefined();
    expect(brief(generalRules(st({ own: { ...st().all.own, near: '0', score: '50' } }).all, DATA).get('grumpig'))).toEqual(['great 20 score']);
  });
  it("go by a form's own CP, though forms are picked together: Rotom (Wash) has more than the plain one", () => {
    expect([mostCp('rotom'), mostCp('rotom_wash')]).toEqual([2296, 2916]);
    const data = { ...DATA, open: { ...DATA.open, ultra: [...DATA.open.ultra!, ['rotom_wash', 60], ['rotom', 50]] as [string, number][] } };
    expect(generalRules(st({ own: { ...st().all.own, near: '100' } }).all, data).get('rotom')).toMatchObject([{ league: 'ultra', n: 20, why: 'near', cp: 2916 }]);
    expect(mostCp('charizard_mega_y')).toBeGreaterThan(mostCp('charizard'));
  });
  it.each([['great', ['azumarill', 'medicham', 'lanturn', 'grumpig', 'charizard_mega_y', 'nihilego']], ['ultra', ['swampert', 'lanturn', 'nihilego']], ['master', ['garchomp', 'plusle']], ['little', ['bronzor', 'ditto', 'nihilego']]] as const)('count %s alone, where only that is played', (league, ids) => {
    const got = generalRules(st({ leagues: [league] }).all, DATA);
    expect([...got.keys()].sort()).toEqual([...ids].sort());
    expect([...got.values()].flat().every((g) => g.league === league)).toBe(true);
  });
  it('keep nothing for a player with no PvP, but raid attackers, exceptions and what the strings sort stay', () => {
    const none = st({ leagues: [] }, [ex('medicham')]), asks = asksOf(none, DATA);
    expect(generalRules(none.all, DATA).size).toBe(0);
    expect(asks.wants.map((w) => w.id)).toEqual(['medicham']);
    expect([...asks.stars.keys()].sort((a, b) => a - b)).toEqual(expect.arrayContaining([4, 5, 6, 147, 148, 149, 443, 444, 445]));
    expect(asks.dexes).toEqual(asksOf(st(), DATA).dexes);
    // An Ultra Beast no ranking has goes by its own choice, and one newer than the rankings is never sorted.
    expect(asksOf(st({ leagues: [], sort: ['ultrabeast'] }), DATA).dexes).toContain(793);
    expect(asksOf(st({ leagues: [] }), { ...DATA, unranked: [] }).dexes).not.toContain(132);
    expect(asksOf(st({ leagues: [] }, [ex('ditto', { how: 'leave' })]), DATA).dexes).not.toContain(132);
    expect(rulesText(none.all)).toMatch(/^Nothing is kept for PvP/);
  });
  it('keep as few for a Master League cup as for Master League, and name the place in the cup', () => {
    const cup = { ...DATA.cups[0], id: 'zap-10000', league: 'master' as const, species: ['grumpig', 'sunkern'] };
    const got = generalRules(st({ leagues: [], cups: ['zap-10000'] }).all, { ...DATA, cups: [cup] });
    expect(got.get('sunkern')).toMatchObject([{ league: 'master', n: 20, why: 'cup', place: 2 }]);
  });
  it('leave out a cup id that is none, as a link can hold anything', () => {
    expect(st({ cups: ['spring-1500', 'Not A Cup', '<b>', 'x'.repeat(61), 5 as never, 'spring-1500'] }).all.cups).toEqual(['spring-1500']);
  });
  it('count a ticked cup, and only then, and leave Megas out where the player says so', () => {
    expect(brief(generalRules(st({ cups: ['spring-1500'] }).all, DATA).get('sunkern'))).toEqual(['great 100 cup']);
    expect(brief(generalRules(st({ leagues: [], cups: ['spring-1500'] }).all, DATA).get('sunkern'))).toEqual(['great 100 cup']);
    expect(generalRules(st({ megas: false }).all, DATA).has('charizard_mega_y')).toBe(false);
  });
});

describe('a species that no ranking has', () => {
  const data = { ...DATA, unranked: [132, 213, 235, 292, 795] };
  const kept = (all: Partial<AllPart>, id: string) => brief(generalRules(st(all).all, data).get(id));
  it('counts as a top one where it can get near the CP cap, and only in a league that is on', () => {
    for (const id of ['ditto', 'shuckle', 'smeargle']) expect(kept({ leagues: ['little', 'great', 'ultra', 'master'] }, id)).toEqual(['little 100 unranked']);
    expect(kept({}, 'smeargle')).toBeUndefined();
    expect(kept({ leagues: ['little'] }, 'shedinja')).toBeUndefined(); // 445 CP at most
    expect(kept({ leagues: ['great', 'ultra', 'master'] }, 'pheromosa')).toEqual(['great 100 unranked', 'ultra 100 unranked']);
  });
  it('goes by the player\'s part of the cap, or by 90% where that is off', () => {
    const near = (v: string) => kept({ leagues: ['little'], own: { ...st().all.own, near: v } }, 'shuckle'); // 458 CP at most
    expect([near('92'), near('91'), near('0')]).toEqual([undefined, ['little 100 unranked'], ['little 100 unranked']]);
  });
});

describe('what the strings sort', () => {
  it('leaves out Legendary, Mythical and Ultra Beasts unless told, and what is newer than the rankings', () => {
    const data = { ...DATA, open: { ...DATA.open, master: [...DATA.open.master, ['mewtwo', 80] as const] } };
    expect(asksOf(st(), data).dexes).not.toContain(150);
    expect(asksOf(st({ sort: ['legendary'] }), data).dexes).toContain(150);
    expect(asksOf(st(), data).dexes).toContain(132); // Ditto: in no ranking, but not new
    expect(asksOf(st(), { ...data, unranked: [] }).dexes).not.toContain(132);
    expect(asksOf(st({}, [ex('mewtwo')]), data).dexes).toContain(150); // an exception asks for it
  });
  it('keeps 3-star ones of the raid list and their earlier evolutions, with the player\'s changes', () => {
    expect([...raidDexes(st(), DATA).keys()].sort((a, b) => a - b)).toEqual([6, 149, 260, 445]);
    expect(raidDexes(st({ raid: 'none' }), DATA).size).toBe(0);
    const s = st({}, [ex('garchomp', { stars: false }), ex('medicham', { stars: true })]), { stars } = asksOf(s, DATA);
    expect(stars.has(445)).toBe(false);
    expect(stars.has(308) && stars.has(307)).toBe(true);
    expect(asksOf(st({ raid: 'all' }), DATA).stars.size).toBe(asksOf(st(), DATA).dexes.length);
    const but = asksOf(st({ raid: 'all' }, [ex('medicham', { stars: false }), ex('garchomp', { stars: true })]), DATA).stars;
    expect([but.has(308), but.has(445), but.has(184)]).toEqual([false, true, true]);
  });
  it('takes as many of each type as chosen, the best first, and lists the numbers in order', () => {
    const many = { ...DATA, raid: { types: { dragon: Array.from({ length: 15 }, (_, i) => i + 1) }, megas: { fire: [99] } } };
    for (const raid of ['5', '10', '15'] as const) expect([...raidDexes(st({ raid }), many).keys()]).toEqual([...Array.from({ length: Number(raid) }, (_, i) => i + 1), 99]);
    expect([...raidDexes(st({ raid: 'all' }), many).keys()]).toEqual([]); // every species: no list
    const { dexes } = asksOf(st(), DATA);
    expect(dexes).toEqual([...dexes].sort((a, b) => a - b));
    expect(dexes).toContain(6); // known only by its Mega here
  });
  it('counts the first 50 of a cup, and the larger number where a species is kept twice in a league', () => {
    const ids = [...byId.keys()].filter((id) => !/_mega|_primal/.test(id) && byId.get(id)!.id === id).slice(0, 60), cup = (species: string[]) => ({ ...DATA, cups: [{ ...DATA.cups[0], species }] });
    const none = { leagues: [] as AllPart['leagues'], cups: ['spring-1500'] };
    expect(generalRules(st(none).all, cup(ids)).size).toBe(50);
    const both = (rest: string) => brief(generalRules(st({ cups: ['spring-1500'], own: { ...st().all.own, rest } }).all, cup(['lanturn'])).get('lanturn'));
    expect([both('20'), both('150')]).toEqual([['great 100 cup', 'ultra 100 top'], ['great 150 score', 'ultra 100 top']]);
    expect(both('0')).toEqual(['ultra 100 top', 'great 100 cup']);
  });
  it('keeps only those with 15 Attack where asked, unless an exception says more', () => {
    const list = asksOf(st({ raidAttack: true }, [ex('garchomp', { stars: true }), ex('medicham', { stars: 'attack' }), ex('dragonite', { stars: false })]), DATA).stars;
    expect([260, 258, 445, 443, 308, 307, 149].map((d) => list.get(d))).toEqual(['attack', 'attack', true, true, 'attack', 'attack', undefined]);
    // The other way round: an exception that keeps fewer than the rest.
    expect(asksOf(st({}, [ex('garchomp', { stars: 'attack' })]), DATA).stars.get(445)).toBe('attack');
    const every = asksOf(st({ raid: 'all', raidAttack: true }, [ex('garchomp', { stars: true }), ex('medicham', { stars: false })]), DATA).stars;
    expect([184, 445, 443, 308].map((d) => every.get(d))).toEqual(['attack', true, true, undefined]);
    expect(asksOf(st({ raid: 'all' }, [ex('garchomp', { stars: 'attack' })]), DATA).stars.get(445)).toBe('attack');
    // Wurmple's two lines: what either asks for stays.
    expect(asksOf(st({ raid: 'none' }, [ex('beautifly', { stars: true }), ex('dustox', { stars: 'attack' })]), DATA).stars.get(265)).toBe(true);
    expect(asksOf(st({ raid: 'none' }, [ex('dustox', { stars: 'attack' }), ex('beautifly', { stars: true })]), DATA).stars.get(265)).toBe(true);
    expect(asksOf(st({ raid: 'none', raidAttack: true }), DATA).stars.size).toBe(0);
  });
});

describe('exceptions', () => {
  it('take the place of the general rule for their league only, for the species and what evolves into it', () => {
    expect(wanted(st({}, [ex('lanturn')]), 'lanturn')).toEqual([['170,171', 'great 7'], ['170,171', 'ultra 100']]);
    expect(wanted(st({}, [ex('lanturn', { family: false })]), 'lanturn')).toEqual([['171', 'great 7'], ['170', 'great 20'], ['170,171', 'ultra 100']]);
  });
  it('are followed however weak the species is, and whatever leagues are played', () => {
    expect(wanted(st({ leagues: ['ultra'] }, [ex('sunkern', { rules: [{ ...rule('great'), topN: '9' }] })]), 'sunkern')).toEqual([['191', 'great 9']]);
  });
  it('keep none for PvP, or leave a species alone', () => {
    const none = asksOf(st({}, [ex('azumarill', { how: 'none' })]), DATA);
    expect(none.wants.some((w) => w.id === 'azumarill')).toBe(false);
    expect(none.dexes).toEqual(expect.arrayContaining([183, 184, 298]));
    const left = asksOf(st({}, [ex('azumarill', { how: 'leave' })]), DATA);
    expect(left.dexes.filter((d) => [183, 184, 298].includes(d))).toEqual([]);
  });
  it('keep none of what it evolves from either, where that is ranked by itself, unless it is for that species alone; Megas have exceptions of their own', () => {
    const data = { ...DATA, open: { ...DATA.open, little: [['bronzor', 90], ['marill', 80], ['charmander', 78]] as [string, number][] } };
    const on = { leagues: ['little', 'great', 'ultra', 'master'] as AllPart['leagues'] }, ids = (...t: Target[]) => asksOf(st(on, t), data).wants.map((w) => `${w.id} ${w.dexes}`);
    expect(ids()).toEqual(expect.arrayContaining(['marill 183,298', 'charmander 4', 'azumarill 183,184,298']));
    const none = ids(ex('azumarill', { how: 'none' }));
    expect(none.filter((x) => /marill/.test(x))).toEqual([]);
    expect(none).toEqual(expect.arrayContaining(['charmander 4', 'bronzor 436']));
    expect(ids(ex('azumarill', { how: 'none', family: false })).filter((x) => /marill/.test(x))).toEqual(['marill 183,298', 'azumarill 183,298']);
    const fire = ids(ex('charizard', { how: 'none' }));
    expect(fire.filter((x) => /^char/.test(x))).toEqual(['charizard_mega_y 4,5,6']);
    // Others that share something with it, or its number, keep what they did.
    const more = { ...DATA, open: { ...DATA.open, great: [...DATA.open.great, ['umbreon', 94], ['vaporeon', 90], ['raichu', 89], ['raichu_alolan', 88]] as [string, number][] } };
    const kept = (t: Target) => asksOf(st({ amount: 'most' }, [t]), more).wants.filter((w) => /umbreon|vaporeon|raichu/.test(w.id)).map((w) => `${w.id} ${w.dexes}`);
    expect(kept(ex('vaporeon', { how: 'none' }))).toEqual(['umbreon 133,197', expect.stringMatching(/^raichu /), expect.stringMatching(/^raichu_alolan /)]);
    expect(kept(ex('raichu', { how: 'none' }))).toEqual(['umbreon 133,197', 'vaporeon 133,134', expect.stringMatching(/^raichu_alolan .*26/)]);
  });
  it('count all of them for one species, each for its own league, and never what the data has no species for', () => {
    const two = [ex('lanturn'), ex('lanturn', { rules: [{ ...rule('ultra'), topN: '8' }] })];
    expect(wanted(st({}, two), 'lanturn')).toEqual([['170,171', 'great 7'], ['170,171', 'ultra 8']]);
    expect(asksOf(st({}, [ex('nobody', { stars: true })]), DATA)).toEqual(asksOf(st(), DATA));
    expect(asksOf(st({}, [ex('sunkern', { how: 'leave' })]), DATA).wants.map((w) => w.id)).not.toContain('sunkern');
  });
  it('are put in a line each', () => {
    expect(exceptionText(ex('azumarill'))).toMatch(/Great.*7/);
    expect(exceptionText(ex('azumarill', { how: 'leave' }))).toBe('Left alone: never selected');
    expect(exceptionText(ex('azumarill', { how: 'none', family: false, stars: true }))).toBe('Keeps none for PvP · only this evolution · 3-star ones kept');
    expect(exceptionText(ex('azumarill', { how: 'none', stars: 'attack' }))).toBe('Keeps none for PvP · 3-star ones kept with 15 Attack');
    expect(exceptionText(ex('azumarill', { how: 'none', stars: false }))).toBe('Keeps none for PvP · 3-star ones not kept');
    expect(exceptionText(ex('azumarill', { how: 'leave', stars: true }))).toBe('Left alone: never selected'); // as a 3-star one is not selected either
    expect(exceptionText(ex('snorlax', { how: 'none' }))).toBe('Keeps none for PvP');
    expect(exceptionText(ex('absol', { how: 'none', family: false }))).toBe('Keeps none for PvP'); // nothing evolves into it
    expect([['azumarill', 'Same for its earlier evolutions, Marill and Azurill'], ['medicham', 'Same for its earlier evolution, Meditite'], ['absol', '']].map(([id]) => earlierText(byId.get(id)!))).toEqual(['Same for its earlier evolutions, Marill and Azurill', 'Same for its earlier evolution, Meditite', '']);
  });
});

it('says the rules in a few sentences, for the leagues that are on', () => {
  expect(rulesText(allPart())).toBe('For the top 100 species of each league, keeps the best 100 IVs in Great and Ultra League and the best 20 in Master League. For the others, the best 20 in Great and Ultra League if they score 75 or more there, or can reach 90% of the CP cap. Earlier evolutions keep the best for what they can become.');
  expect(rulesText({ ...allPart(), leagues: ['great'] })).toMatch(/^For the top 100 species of Great League, keeps the best 100 IVs\. For the others, the best 20 if/);
  expect(rulesText({ ...allPart(), leagues: ['master'] })).not.toMatch(/Great|others/);
  expect(rulesText({ ...allPart(), leagues: ['little', 'great'] })).toMatch(/the best 100 IVs in Little Cup and Great League\. .*the best 20 in Little Cup and Great League if/);
  expect(rulesText({ ...allPart(), leagues: [], cups: ['a'] })).toBe('Keeps the best 100 IVs of the top 50 of the cup you ticked. Earlier evolutions keep the best for what they can become.');
  expect(rulesText({ ...allPart(), cups: ['a', 'b'] })).toContain(' The same goes for the top 50 of the 2 cups you ticked. For the others');
  const own = (more: object) => rulesText({ ...allPart(), leagues: ['great'], amount: 'own', own: { ...st().all.own, species: '1500', ...more } });
  expect(own({})).toMatch(/^For the top 1,500 species of Great League/);
  expect(own({ near: '0' })).toMatch(/the best 20 if they score 75 or more\. Earlier/);
  expect(own({ score: '0' })).toMatch(/For the others, the best 20\. Earlier/);
  expect(own({ rest: '0' })).not.toContain('others');
  expect(own({ top: '12x' })).toContain('keeps the best … IVs');
});

it('says why each league keeps what it does, smallest league first', () => {
  const g = (more: Partial<General>): General => ({ league: 'great', n: 100, why: 'top', place: 0, score: 0, ...more });
  expect(generalText(g({ place: 1200 }))).toBe('Great League: best 100, ranked 1,200');
  expect(generalText(g({}))).toBe('Great League: best 100');
  expect(generalText(g({ why: 'cup', cup: 'Spring Cup', place: 3 }))).toBe('Great League: best 100, for Spring Cup');
  const order = (['master', 'little', 'ultra', 'great'] as const).map((league) => g({ league }));
  expect(byLeague(order).map((x) => x.league)).toEqual(['little', 'great', 'ultra', 'master']);
  expect(order[0].league).toBe('master'); // what it is given stays as it is
  expect([days(1), days(2), days(1500)]).toEqual(['24 hours', '2 days', '1,500 days']);
});

describe('the forms that a rule goes by', () => {
  const forms = (id: string) => formsOfPick(byId.get(id)!).map((f) => f.id);
  it('takes a Mega by its own stats, not by those of the form it is stored as', () => {
    expect(forms('medicham_mega')).toEqual(['medicham_mega']);
    expect(forms('medicham')).toEqual(['medicham']);
  });
  it('names each by its own name', () => {
    const named = (id: string) => { const s = findSpecies(byId.get(id)!.name) ?? byId.get(id)!; return formsOfPick(s).map((f) => formName(f, s)); };
    expect(named('wormadam_plant')).toEqual(['Wormadam (Plant & Sandy)', 'Wormadam (Trash)']);
    expect(named('slowbro_mega')[0]).toBe('Slowbro (Mega)');
    expect(named('charizard_mega_y')).toEqual(['Charizard (Mega Y)']);
    expect([...new Set(named('rotom'))]).toEqual(['Rotom', 'Rotom (Fan, Frost, Heat, Mow & Wash)']);
  });
});

it('reads a number that is no number as none, and a fraction as the whole number below', () => {
  const rules = (own: object) => generalRules({ ...allPart(), amount: 'own', own: { species: '2', top: '100', master: '20', rest: '20', score: '75', near: '90', ...own } }, DATA);
  expect(rules({ species: '2.9' })).toEqual(rules({}));
  expect(rules({ top: 'x' }).has('azumarill')).toBe(false);
  expect(rules({ rest: '1' }).get('lanturn')!.some((g) => g.n === 1)).toBe(true);
  expect(rules({ near: 'x' })).toEqual(rules({ near: '0' }));
});
it('a species no ranking has must still have the CP where the part of the cap is off', () => {
  const near = (own: object) => generalRules({ ...allPart(), amount: 'own', own: { species: '2', top: '100', master: '20', rest: '20', score: '75', near: '0', ...own } }, { ...DATA, unranked: [10, 793] });
  expect(brief(near({}).get('caterpie'))).toBeUndefined();
  expect(brief(near({}).get('buzzwole') ?? near({}).get('nihilego'))).toContain('great 100 unranked');
});
it('keeps the best for what a species only becomes during some events, for that species too', () => {
  const s = asksOf(st({ megas: false }), { ...DATA, open: { ...DATA.open, great: [['raichu_alolan', 95]] } }).wants.find((w) => w.id === 'raichu_alolan')!;
  expect(s.dexes).toEqual(expect.arrayContaining([25, 26]));
});
