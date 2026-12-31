/** What "All species" goes by: how pvpoke's rankings are read, when they are taken again, and what is refused. */
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS module without types
import { CUP_SPECIES, OPEN, SPECIAL, cupsIn, mergeCups, packRankings, raidAttackers, rankingProblems, rows, sameRankings, serializeRankings, specialIn, unrankedIn, waitingIn } from '../../scripts/rankings-lib.mjs';
import now from '../../src/data/rankings.json';
import species from '../../src/data/species.json';
import { unpackRankings } from '../../src/data/rankings-pack';

const copy = () => structuredClone(now) as any;

describe('reading a ranking', () => {
  const known = new Set(['medicham', 'swampert', 'swampert_mega']);
  it('counts a Shadow Pokémon as its species, at the better place, with whole scores rounded down', () => {
    const list = [{ speciesId: 'swampert_shadow', score: 91.9 }, { speciesId: 'nobody', score: 90 }, { speciesId: 'medicham', score: 75 }, { speciesId: 'swampert', score: 74.9 }];
    expect(rows(list, known)).toEqual([['swampert', 91], ['medicham', 75]]);
  });
  it('takes Megas from their own ranking, with their place among all', () => {
    const list = [{ speciesId: 'medicham', score: 95 }, { speciesId: 'swampert_mega', score: 88.8 }];
    expect(rows(list, known, true)).toEqual([['swampert_mega', 88, 2]]);
    expect(rows(list, known)).toEqual([['medicham', 95]]);
  });
  it('offers the limited cups there are now, and keeps one that ended with its last ranking', () => {
    const formats = [{ cup: 'all', cp: 1500, title: 'Great League', showFormat: true }, { cup: 'spring', cp: 1500, title: ' Spring  Cup ', showFormat: true }, { cup: 'old', cp: 1500, title: 'Old', showFormat: true, hideRankings: true }, { cup: 'odd', cp: 777, title: 'Odd', showFormat: true }];
    expect(cupsIn(formats)).toEqual([{ id: 'spring-1500', name: 'Spring Cup', league: 'great', file: ['spring', 1500] }]);
    const was = [{ id: 'spring-1500', date: '2026-01-10' }, { id: 'love-1500', date: '2026-02-10' }];
    expect(mergeCups([{ id: 'spring-1500', date: '2026-03-10' }], was)).toEqual([{ id: 'spring-1500', date: '2026-03-10' }, { id: 'love-1500', date: '2026-02-10', ended: true }]);
  });
  it('takes a cup that is new or back on any day, and leaves the others as they are until the next refresh', () => {
    const before = [{ id: 'paw-1500', date: '2026-12-10' }, { id: 'holiday-1500', date: '2026-12-13' }, { id: 'love-1500', date: '2026-02-10', ended: true }];
    const offered = [{ id: 'love-1500' }, { id: 'fighting-1500' }, { id: 'paw-1500' }];
    const ids = offered.map((c) => c.id), fighting = { id: 'fighting-1500', date: '2026-12-29' }, love = { id: 'love-1500', date: '2026-12-29' };
    expect(mergeCups([love, fighting], before, ids)).toEqual([love, fighting, before[0], { ...before[1], ended: true }]);
    // One whose file did not arrive stays as it was: still ended, or still there.
    expect(mergeCups([fighting], before, ids)).toEqual([fighting, before[0], { ...before[1], ended: true }, before[2]]);
  });
  it("reads pvpoke's files for the four leagues, and leaves out what is no cup", () => {
    expect(OPEN).toEqual([['great', 'all', 1500], ['ultra', 'all', 2500], ['master', 'all', 10000], ['little', 'little', 500]]);
    const cup = (name: string, cp: number, more = {}) => ({ cup: name, cp, title: 'T'.repeat(70), showFormat: true, ...more });
    expect(cupsIn([cup('all', 1500), cup('mega', 1500), cup('little', 500), cup('custom', 1500), cup('championshipseries', 1500), cup('hidden', 1500, { showFormat: false })])).toEqual([]);
    expect(cupsIn([cup('a', 500), cup('b', 2500), cup('c', 10000)]).map((c: any) => [c.league, c.name.length])).toEqual([['little', 60], ['ultra', 60], ['master', 60]]);
    expect([CUP_SPECIES, SPECIAL]).toEqual([50, ['legendary', 'mythical', 'ultrabeast']]);
  });
  it('knows Legendary, Mythical and Ultra Beast numbers by their tags', () => {
    expect(specialIn([{ dex: 382, tags: ['legendary'] }, { dex: 150, tags: ['legendary'] }, { dex: 150, tags: ['legendary', 'shadow'] }, { dex: 151, tags: ['mythical'] }, { dex: 25 }])).toEqual({ legendary: [150, 382], mythical: [151], ultrabeast: [] });
  });
});

describe('when new rankings are written', () => {
  it('only if something but the days changed', () => {
    const later = copy(); later.date = '2030-01-01'; later.cups.forEach((c: any) => { c.date = '2030-01-01'; });
    expect(sameRankings(now, later)).toBe(true);
    later.open.great[5][1] -= 1;
    expect(sameRankings(now, later)).toBe(false);
    expect(sameRankings(now, null)).toBe(false);
  });
  it('a new number without a ranking waits 30 days, from the day it was first seen, before it counts as unranked', () => {
    const before = { unranked: [132], waiting: { 1026: '2027-01-01' } };
    expect(waitingIn([132, 1026, 1027], before, '2027-01-30')).toEqual({ unranked: [132], waiting: { 1026: '2027-01-01', 1027: '2027-01-30' } });
    expect(waitingIn([132, 1026, 1027], before, '2027-01-31')).toEqual({ unranked: [132, 1026], waiting: { 1027: '2027-01-31' } });
    expect(waitingIn([132], before, '2027-01-02')).toEqual({ unranked: [132] }); // ranked since
    expect(waitingIn([132], { unranked: [] }, '2027-01-02').waiting).toEqual({ 132: '2027-01-02' });
    expect(waitingIn([132], null, '2027-01-02')).toEqual({ unranked: [132] });
    expect(packRankings({ ...copy(), waiting: { 1026: '2027-01-01' } }, species.map((s) => s.id))).not.toHaveProperty('waiting');
  });
});

describe('what is refused', () => {
  it('nothing about the ones in use', () => { expect(rankingProblems(now)).toEqual([]); expect(rankingProblems(now, now)).toEqual([]); });
  it.each<[string, (d: any) => void, RegExp]>([
    ['a short list', (d) => { d.open.great.length = 300; }, /great: only 300 species/],
    ['a list out of order', (d) => { d.open.ultra.reverse(); }, /ultra: not in order/],
    ['scores on another scale', (d) => { d.open.great = d.open.great.map(([id, s]: [string, number]) => [id, s / 10]); }, /great: the best scores/],
    ['another top 100', (d) => { d.open.great = d.open.great.map(([, s]: [string, number], i: number, all: [string, number][]) => [all[(i + 300) % all.length][0], s]); }, /last time's top 100/],
    ['no Megas', (d) => { d.mega.great = []; }, /Mega great/],
    ['no Legendary ones', (d) => { d.special.legendary = []; }, /legendary: only 0/],
    ['many species with no ranking', (d) => { d.unranked = Array.from({ length: 31 }, (_, i) => i); }, /31 species that no ranking has/],
    ['a raid type missing', (d) => { delete d.raid.types.fire; }, /16 types/],
    ['a league missing', (d) => { d.open.little = undefined; }, /little: only 0 species, fewer than 80/],
    ['a best score that is too high', (d) => { d.open.great[0][1] = 101; }, /great: the best scores 101/],
    ['one that is too low', (d) => { d.open.great = d.open.great.map(([id, s]: [string, number]) => [id, Math.min(s, 84)]); }, /great: the best scores 84/],
    ['many species gone', (d) => { d.open.great = d.open.great.filter((_: unknown, i: number) => i % 10 !== 9); }, /great: \d\d+ species from last time are missing/],
    ['a Mega league missing', (d) => { d.mega.ultra = undefined; }, /Mega ultra: only 0 species/],
    ['few attackers of a type', (d) => { d.raid.types.fire.length = 2; }, /raid attackers: only 2 for fire/],
    ['other raid attackers', (d) => { for (const t in d.raid.types) d.raid.types[t] = [1, 2, 3]; }, /raid attackers: only/],
  ])('%s', (_, spoil, said) => {
    const d = copy();
    spoil(d);
    expect(rankingProblems(d, now).join('\n')).toMatch(said);
  });
  it('but not the usual changes of a season', () => {
    const d = copy();
    d.open.great = d.open.great.filter((_: unknown, i: number) => i % 25 !== 24); // 4 in 100 gone
    const ids = d.open.great.map((r: [string, number]) => r[0]);
    for (let i = 0; i < 30; i++) { d.open.great[i][0] = ids[100 + i]; d.open.great[100 + i][0] = ids[i]; } // about 30 of the top 100 are new
    expect(rankingProblems(d, now)).toEqual([]);
  });
});

it('ships smaller, and reads back as the same', () => {
  const ids = species.map((s) => s.id), packed = JSON.parse(JSON.stringify(packRankings(now, ids)));
  expect(unpackRankings(packed, ids)).toEqual(now);
  expect(JSON.stringify(packed).length).toBeLessThan(JSON.stringify(now).length * 0.7);
  expect(JSON.parse(serializeRankings(now))).toEqual(now);
});

it('ranks raid attackers by what their moves do, never for Normal, and leaves out what is Legendary or not in the game', () => {
  const { types, megas } = (now as any).raid, special = new Set(Object.values(now.special).flat());
  expect(Object.keys(types)).not.toContain('normal');
  expect(Object.values(types).flat().filter((d) => special.has(d as number))).toEqual([]);
  // Ones every raid guide has near the top.
  for (const [type, dex] of [['dragon', 445], ['fighting', 448], ['ice', 473], ['ghost', 609]] as const) expect(types[type], type).toContain(dex);
  expect(Object.values(megas).flat().length).toBeGreaterThan(30);
  expect(raidAttackers).toBeTypeOf('function');
});

it('names the species no ranking has, but none that evolves into a ranked one', () => {
  const rows = [{ id: 'azurill', dex: 298 }, { id: 'marill', dex: 183, from: 298 }, { id: 'azumarill', dex: 184, from: 183 }, { id: 'ditto', dex: 132 }, { id: 'charizard', dex: 6 }, { id: 'charizard_mega_y', dex: 6 }];
  expect(unrankedIn(rows, { open: { great: [['azumarill', 95]] }, mega: { great: [['charizard_mega_y', 88, 2]] } })).toEqual([132]);
  const { unranked, waiting = {} } = now as any;
  expect([...unranked, ...Object.keys(waiting).map(Number)].sort((a, b) => a - b)).toEqual(unrankedIn(species, now as any));
});
