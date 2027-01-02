/** Setups for all species with other protections, leagues, lengths and languages: like all-species.test.ts, neither check finds a keeper in the strings. */
import { describe, expect, it } from 'vitest';
import { dexInfo } from '../../src/data';
import { plain } from '../../src/engine/levels';
import { compile } from '../../src/engine/simulate';
import { ALL_IVS } from '../../src/engine/stats';
import { allState, build, freed, generalCards, raidNumbers, wrongly } from './all-species';
import type { Card } from './second-opinion';

describe('strings for all species', () => {
  it('let through the forms with no Mega of a number that has one, and Super Size Pumpkaboo only where XXL ones are sorted', async () => {
    let tests = (await build(allState())).pieces.map((p) => compile(p.core ?? p.text));
    const taken = (dex: number, region: string, more: object = {}) => ALL_IVS.filter((iv) => { const mon = { ...plain(dex, dexInfo(dex), iv, 20, { region }), ...more }; return tests.some((t) => t(mon)); }).length;
    const xxl = { flags: new Set(['xxl']) };
    for (const [dex, home, region] of [[26, 'kanto', 'alola'], [80, 'kanto', 'galar']] as const) {
      expect(taken(dex, region)).toBeGreaterThan(1000);
      expect(taken(dex, home)).toBeGreaterThan(1000);
      expect(taken(dex, home, { mega: [1, 1] })).toBe(0); // it has Mega Evolved
      expect(taken(dex, region, xxl)).toBe(0);
    }
    for (const dex of [710, 711]) expect(taken(dex, 'kalos', xxl)).toBe(0);
    tests = (await build(allState({}, { guardsOff: ['!xxl'] }))).pieces.map((p) => compile(p.core ?? p.text));
    for (const dex of [710, 711]) expect(taken(dex, 'kalos', xxl)).toBeGreaterThan(1000);
  }, 240_000);

  it('keep the best of what no ranking has where it has the CP, and sort the rest of it', async () => {
    const o = await build(allState({ leagues: ['little'] })), sorted = o.pieces.flatMap((p) => p.dexes);
    expect([o.wrong, o.out]).toEqual([[], []]);
    expect(sorted).toEqual(expect.arrayContaining([213, 235]));
    const cards: Card[] = ['shuckle', 'smeargle', 'ditto', 'delibird', 'luvdisc'].map((species) => ({ species, family: true, spreads: [{ league: 'little', topN: 100 }] }));
    expect(wrongly(o.texts, cards, raidNumbers(), sorted).wrong).toEqual([]);
    expect(freed(o.texts, [213, 235])).toBeGreaterThan(0);
  }, 240_000);

  it('sort what no ranking has as well when nothing is kept for PvP', async () => {
    const o = await build(allState({ leagues: [] })), sorted = o.pieces.flatMap((p) => p.dexes);
    expect([o.wrong, o.out]).toEqual([[], []]);
    expect(sorted).toEqual(expect.arrayContaining([132, 213, 225, 235, 292, 370]));
    expect(sorted).not.toContain(795); // an Ultra Beast
    expect(wrongly(o.texts, [], raidNumbers(), sorted).wrong).toEqual([]);
    expect(freed(o.texts, [132])).toBeGreaterThan(0);
  }, 240_000);

  it('hold in another language, at another length, with Shadow Pokémon sorted', async () => {
    const o = await build(allState({ pastes: 'fewer' }, { maxLen: 8000, guardsOff: ['!shadow'] }), 'german');
    expect(o.wrong).toEqual([]);
    for (const t of o.texts) expect(t.length).toBeLessThanOrEqual(8000);
    expect(wrongly(o.texts, generalCards([100, 20, 20]), raidNumbers(), o.pieces.flatMap((p) => p.dexes), 'german').wrong).toEqual([]);
  }, 240_000);
});
