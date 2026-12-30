/** What "All species" goes by: how pvpoke's rankings are read, when they are taken again, and what is refused. */
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS module without types
import { cupsIn, dueForRefresh, mergeCups, packRankings, raidAttackers, rankingProblems, rows, serializeRankings, specialIn } from '../../scripts/rankings-lib.mjs';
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
  it('knows Legendary, Mythical and Ultra Beast numbers by their tags', () => {
    expect(specialIn([{ dex: 150, tags: ['legendary'] }, { dex: 150, tags: ['legendary', 'shadow'] }, { dex: 151, tags: ['mythical'] }, { dex: 25 }])).toEqual({ legendary: [150], mythical: [151], ultrabeast: [] });
  });
});

describe('when new rankings are taken', () => {
  it.each([
    [null, '2026-12-30', true], ['2026-12-30', '2026-12-31', false], ['2026-12-30', '2027-01-09', false], ['2026-12-30', '2027-01-10', true],
    ['2027-01-10', '2027-01-11', false], ['2027-01-12', '2027-02-09', false], ['2027-01-12', '2027-02-10', true], ['2026-12-10', '2027-03-01', true], ['2027-02-10', '2027-03-09', false],
  ])('last %s, today %s: %s', (date, today, due) => { expect(dueForRefresh(date && { date }, today)).toBe(due); });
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
    ['a raid type missing', (d) => { delete d.raid.types.fire; }, /16 types/],
    ['other raid attackers', (d) => { for (const t in d.raid.types) d.raid.types[t] = [1, 2, 3]; }, /raid attackers: only/],
  ])('%s', (_, spoil, said) => {
    const d = copy();
    spoil(d);
    expect(rankingProblems(d, now).join('\n')).toMatch(said);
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
