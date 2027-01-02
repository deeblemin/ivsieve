/** What "All species" goes by: how pvpoke's rankings are read, when they are taken again, and what is refused. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { prng } from '../helpers';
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

describe('the order of the cups', () => {
  const cup = (id: string, more = {}) => ({ id, ...more });
  it("is pvpoke's own, whichever were taken today, then those that ended", () => {
    const got = mergeCups([cup('c')], [cup('gone'), cup('b'), cup('a'), cup('old', { ended: true })], ['a', 'b', 'c']);
    expect(got.map((c: any) => c.id)).toEqual(['a', 'b', 'c', 'gone', 'old']);
    expect(got.filter((c: any) => c.ended).map((c: any) => c.id)).toEqual(['gone', 'old']);
    expect(mergeCups([cup('b'), cup('a')], [], ['a', 'b']).map((c: any) => c.id)).toEqual(['a', 'b']);
    // One that ended stays below those there are, even if pvpoke lists it again and its file did not arrive.
    expect(mergeCups([], [cup('a', { ended: true }), cup('b')], ['a', 'b']).map((c: any) => c.id)).toEqual(['b', 'a']);
  });
});

describe('when new rankings are written', () => {
  it('only if something but the days changed', () => {
    const later = copy(); later.date = '2030-01-01'; later.cups.forEach((c: any) => { c.date = '2030-01-01'; });
    expect(sameRankings(now, later)).toBe(true);
    later.open.great[5][1] -= 1;
    expect(sameRankings(now, later)).toBe(false);
    expect(sameRankings(now, null)).toBe(false);
    expect(sameRankings(null, null)).toBe(false); // nothing there yet is no reason to write nothing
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
  it('with numbers that are right, and only past the limits', () => {
    const said = (spoil: (d: any) => void) => { const d = copy(); spoil(d); return rankingProblems(d, now); };
    const great = now.open.great as [string, number][];
    // Half of the top 100 changed places with species far below it.
    const swapped = (k: number) => (d: any) => { for (let i = 0; i < k; i++) { d.open.great[i][0] = great[i + 300][0]; d.open.great[i + 300][0] = great[i][0]; } };
    expect(said(swapped(55))).toEqual(["great: only 45% of last time's top 100 are still in it"]);
    expect(said(swapped(40))).toEqual([]);
    expect(said((d) => { d.mega.great.length = 39; })).toEqual(['Mega great: only 39 species']);
    expect(said((d) => { d.mega.great.length = 40; })).toEqual([]);
    expect(said((d) => { d.open.great[10][1] = d.open.great[9][1] + 1; })).toEqual([]); // whole scores can be one off
    expect(said((d) => { d.open.great[10][1] = d.open.great[9][1] + 2; })).toEqual(['great: not in order of score']);
    expect(said((d) => { d.special.ultrabeast.length = 8; d.unranked = Array.from({ length: 30 }, (_, i) => i); })).toEqual([]);
    const types = Object.keys(now.raid.types).length, was = new Set(Object.values(now.raid.types).flat());
    const other = said((d) => { let k = 5000; const gone = new Map([...was].slice(0, Math.ceil(was.size / 2)).map((x) => [x, k++])); for (const t in d.raid.types) d.raid.types[t] = d.raid.types[t].map((x: number) => gone.get(x) ?? x); });
    expect(types).toBe(17);
    expect(other).toEqual([expect.stringMatching(/^raid attackers: only (49|50)% of last time's are still among them$/)]);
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
  expect(serializeRankings(now)).toBe(readFileSync('src/data/rankings.json', 'utf8')); // a line for each list, or every refresh would rewrite all of it
});

it('leaves out of the shipped rankings what the site has no species for', () => {
  const data = { ...copy(), open: { great: [['a', 95], ['new', 90], ['b', 80]] }, mega: { great: [['new_mega', 88, 2], ['c', 70, 9]] }, cups: [{ id: 'x-1500', species: ['new', 'b', 'a'] }] };
  const read = unpackRankings(JSON.parse(JSON.stringify(packRankings(data, ['a', 'b', 'c']))), ['a', 'b', 'c']) as any;
  expect(read.open.great).toEqual([['a', 95], ['b', 80]]);
  expect(read.mega.great).toEqual([['c', 70, 9]]);
  expect(read.cups[0].species).toEqual(['b', 'a']);
});

describe('raid attackers, from a small copy of the game\'s data', () => {
  const type = (t: string) => `POKEMON_TYPE_${t.toUpperCase()}`;
  const move = (n: number, id: string, t: string, power: number, energy: number, durationMs: number) => ({ templateId: `V0${n}_MOVE_${id}`, data: { moveSettings: { movementId: id, pokemonType: type(t), power, energyDelta: energy, durationMs } } });
  const mon = (dex: number, id: string, [a, d, h]: number[], types: string[], quick: unknown[], charged: unknown[], more: object = {}) => ({ templateId: `V${String(dex).padStart(4, '0')}_POKEMON_${id}`,
    data: { pokemonSettings: { stats: { baseAttack: a, baseDefense: d, baseStamina: h }, type: type(types[0]), ...(types[1] ? { type2: type(types[1]) } : {}), quickMoves: quick, cinematicMoves: charged, ...more } } });
  const MOVES = [move(10, 'EMBER', 'fire', 10, 10, 1000), move(11, 'GUN', 'water', 5, 5, 500), move(12, 'SPLASH', 'water', 0, 20, 1730), move(13, 'TACKLE', 'normal', 5, 5, 500),
    move(200, 'BLAST', 'fire', 140, -100, 4200), move(201, 'CHARGE', 'fire', 65, -50, 3800), move(202, 'PUMP', 'water', 130, -100, 3300), move(203, 'SLAM', 'normal', 100, -100, 2000), move(204, 'WAIT', 'fire', 0, -50, 2000)];
  const gm = (...mons: object[]) => [{ templateId: 'SOMETHING', data: {} }, { data: {} }, ...MOVES, ...mons];
  const STATS = [200, 150, 150], weaker = (k: number) => STATS.map((x) => Math.round(x * k));
  const ranked = (list: object[], more = {}) => raidAttackers(list, { released: new Set(Array.from({ length: 99 }, (_, i) => i + 1)), special: new Set<number>(), ...more });

  it('are ordered by stats, and only those near the best of their type count', () => {
    const list = gm(mon(3, 'C', weaker(0.95), ['fire'], ['EMBER'], ['BLAST']), mon(1, 'A', STATS, ['fire'], ['EMBER'], ['BLAST']), mon(2, 'B', weaker(0.5), ['fire'], ['EMBER'], ['BLAST']), mon(4, 'D', STATS, ['fire'], ['EMBER'], ['BLAST']));
    expect(ranked(list)).toEqual({ types: { fire: [1, 4, 3] }, megas: { fire: [] } }); // as good as each other: the lower number first
  });
  it('need a fast and a charged attack that work, and never count for Normal', () => {
    const list = gm(mon(1, 'A', STATS, ['normal'], ['TACKLE'], ['SLAM']), mon(2, 'B', STATS, ['fire'], ['EMBER'], ['WAIT', 'NEW_MOVE']), mon(3, 'C', STATS, ['fire'], [], ['BLAST']), mon(4, 'D', STATS, ['fire'], ['EMBER'], ['BLAST']));
    expect(ranked(list).types).toEqual({ fire: [4] });
  });
  it('are judged by their best attacks: of their own type, of the type the boss is weak to, and ones only a special TM teaches', () => {
    const firsts = (a: object, b: object) => ranked(gm(a, b)).types.fire[0];
    expect(firsts(mon(1, 'A', STATS, ['water'], ['EMBER'], ['BLAST']), mon(2, 'B', STATS, ['water', 'fire'], ['EMBER'], ['BLAST']))).toBe(2); // its own type, here the second
    expect(firsts(mon(1, 'A', STATS, ['fire'], ['GUN'], ['BLAST']), mon(2, 'B', STATS, ['fire'], ['EMBER'], ['BLAST']))).toBe(2);
    expect(firsts(mon(1, 'A', STATS, ['fire'], ['EMBER'], ['CHARGE']), mon(2, 'B', STATS, ['fire'], ['EMBER'], ['CHARGE'], { eliteCinematicMove: ['BLAST'] }))).toBe(2);
    expect(firsts(mon(1, 'A', STATS, ['fire'], ['GUN'], ['BLAST']), mon(2, 'B', STATS, ['fire'], ['GUN'], ['BLAST'], { eliteQuickMove: ['EMBER'] }))).toBe(2);
    expect(firsts(mon(1, 'A', STATS, ['fire'], ['EMBER'], ['BLAST']), mon(2, 'B', [200, 190, 150], ['fire'], ['EMBER'], ['BLAST']))).toBe(2); // it lasts longer
    expect(firsts(mon(1, 'A', STATS, ['fire'], ['EMBER'], ['BLAST']), mon(2, 'B', [200, 150, 190], ['fire'], ['EMBER'], ['BLAST']))).toBe(2);
    expect(firsts(mon(1, 'A', [200, 180, 180], ['fire'], ['EMBER'], ['BLAST']), mon(2, 'B', [230, 150, 150], ['fire'], ['EMBER'], ['BLAST']))).toBe(2); // but Attack counts for more
    // By number, as some moves are listed, too.
    expect(ranked(gm(mon(1, 'A', STATS, ['water'], [11], [202]))).types).toEqual({ water: [1] });
  });
  it('count a number once, by its best form, and leave out repeated rows, what is not in the game, and the special ones', () => {
    const fire = (dex: number, id: string, k: number, more = {}) => mon(dex, id, weaker(k), ['fire'], ['EMBER'], ['BLAST'], more);
    const list = gm(fire(1, 'A', 0.9), fire(1, 'A_ALOLA', 1.1), fire(2, 'B', 1), fire(3, 'C_NORMAL', 1), fire(4, 'D_SHADOW', 1), fire(5, 'E_PURIFIED', 1), fire(6, 'F_GALARIAN_ZEN', 1), fire(7, 'G', 1), fire(100, 'H', 1), { ...fire(8, 'I', 1), templateId: 'X0008_POKEMON_I' }, { templateId: 'V0009_POKEMON_J', data: { pokemonSettings: {} } });
    expect(ranked(list, { special: new Set([7]) }).types).toEqual({ fire: [1, 2] });
  });
  it('have their Megas in lists of their own, by the stats and types those have', () => {
    const over = (k: number, t1?: string, t2?: string) => ({ tempEvoOverrides: [{}, { stats: { baseAttack: 200 * k, baseDefense: 150 * k, baseStamina: 150 }, ...(t1 ? { typeOverride1: type(t1) } : {}), ...(t2 ? { typeOverride2: type(t2) } : {}) }] });
    const a = (dex: number, more: object) => mon(dex, 'X', STATS, ['water'], ['EMBER'], ['BLAST'], more);
    const got = ranked(gm(a(1, over(1.2, 'water')), a(2, over(1.2, 'fire')), a(3, over(1.2, 'water', 'fire')), a(4, {})));
    expect(got).toEqual({ types: { fire: [1, 2, 3, 4] }, megas: { fire: [2, 3, 1] } });
    const many = ranked(gm(...Array.from({ length: 20 }, (_, i) => a(i + 1, over(1 + i / 10, 'fire'))))); // no limit to how far behind the best a Mega may be, but only a few
    expect([many.types.fire.length, many.megas.fire]).toEqual([15, [20, 19, 18, 17, 16]]);
  });
  it('come in the order that the same sums give, done here again, for attackers of every build and with any attacks', () => {
    const { rand, pick } = prng(20270102), T = ['fire', 'water', 'grass'] as const, some = (n: number, step: number, least: number) => least + step * Math.floor(rand() * n);
    const quick = Array.from({ length: 6 }, (_, i) => ({ id: `Q${i}`, t: pick(T), power: some(4, 1, 8), energy: some(4, 1, 8), ms: some(4, 100, 800) })), charged = Array.from({ length: 8 }, (_, i) => ({ id: `C${i}`, t: T[i % 3], power: some(5, 5, 90), energy: -pick([50, 100]), ms: some(5, 100, 2200) }));
    const moves = [...quick, ...charged].map((m, i) => move(300 + i, m.id, m.t, m.power, m.energy, m.ms));
    const mons = Array.from({ length: 40 }, (_, i) => ({ dex: i + 1, a: some(20, 4, 160), d: some(20, 7, 90), h: some(20, 7, 90), types: [pick(T), pick(T)], q: pick(quick), c: pick(charged) }));
    const score = ({ a, d, h, types, q, c }: (typeof mons)[number]) => {
      const hit = (m: { t: string; power: number }) => 0.5 + (m.power / 2) * ((a + 15) * 0.7903 / 160) * (types.includes(m.t as never) ? 1.2 : 1) * (m.t === c.t ? 1.6 : 1);
      const fasts = (-c.energy / q.energy) * (c.energy === -100 ? 1.12 : 1), perSecond = (fasts * hit(q) + hit(c)) / ((fasts * q.ms + c.ms) / 1000);
      return perSecond ** 0.775 * (perSecond * (h + 15) * (d + 15)) ** 0.225;
    };
    const want = Object.fromEntries([...T].sort().map((t) => { const of = mons.filter((m) => m.c.t === t).sort((x, y) => score(y) - score(x)); return [t, of.filter((m) => score(m) >= 0.8 * score(of[0])).slice(0, 15).map((m) => m.dex)]; }));
    expect(Object.values(want).flat().length).toBeGreaterThan(8);
    expect(raidAttackers([...moves, ...mons.map((m) => mon(m.dex, 'X', [m.a, m.d, m.h], [...m.types], [m.q.id], [m.c.id]))], { released: new Set(mons.map((m) => m.dex)), special: new Set() }).types).toEqual(want);
  });
  it('are weighed as they were when the lists were made', () => {
    // Worked out by hand: 215, 165 and 165 at level 40, Ember (10 power, 1 s) ten times with 12% lost, then Blast (140 power, 4.2 s), both of its own type and the boss weak to it.
    const A = 215 * 0.7903, D = 165 * 0.7903, one = (p: number) => 0.5 * p * A / 160 * 1.2 * 1.6 + 0.5, dps = (11.2 * one(10) + one(140)) / (11.2 + 4.2), score = dps ** 0.775 * (dps * D * D / 900) ** 0.225;
    // Another with other stats, just under and just over four fifths of that.
    const rival = (atk: number) => ranked(gm(mon(1, 'A', STATS, ['fire'], ['EMBER'], ['BLAST']), mon(2, 'B', [atk, 150, 150], ['fire'], ['EMBER'], ['BLAST']))).types.fire.length;
    const of = (atk: number) => { const a = (atk + 15) * 0.7903, hit = (p: number) => 0.5 * p * a / 160 * 1.92 + 0.5, d = (11.2 * hit(10) + hit(140)) / 15.4; return d ** 0.775 * (d * D * D / 900) ** 0.225; };
    let least = 100; while (of(least) < 0.8 * score) least++;
    expect([rival(least - 1), rival(least)]).toEqual([1, 2]);
  });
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
  // However long the line, and whichever order the table is in; and the list is in order of number.
  const line = [{ id: 'c', dex: 3, from: 2 }, { id: 'a', dex: 1 }, { id: 'b', dex: 2, from: 1 }, { id: 'z', dex: 9 }, { id: 'y', dex: 8, from: 7 }, { id: 'x', dex: 7 }];
  expect(unrankedIn(line, { open: { great: [['c', 95]] }, mega: {} })).toEqual([7, 8, 9]);
  const { unranked, waiting = {} } = now as any;
  expect([...unranked, ...Object.keys(waiting).map(Number)].sort((a, b) => a - b)).toEqual(unrankedIn(species, now as any));
});
