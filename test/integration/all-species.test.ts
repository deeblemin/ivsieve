/**
 * Setups for all species: no string selects a keeper, as the site's own check says, and as code that shares nothing with the site
 * says (second-opinion.ts), which reads the ranking files itself.
 */
import { describe, expect, it } from 'vitest';
import species from '../../src/data/species.json';
import { byId } from '../../src/app/plan';
import { rule, type Target } from '../../src/app/state';
import { prng } from '../helpers';
import rankings from '../../src/data/rankings.json';
import { allState, build, freed, generalCards, raidNumbers, wrongly } from './all-species';
import { compile } from '../../src/engine/simulate';
import { plain } from '../../src/engine/levels';
import { ALL_IVS } from '../../src/engine/stats';
import { dexInfo } from '../../src/data';
import type { Card, Spread } from './second-opinion';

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

  it.each([['most', [100, 20, 20]], ['fewer', [50, 10, 10]], ['fewest', [20, 5, 5]]] as const)('%s: neither check finds a keeper in them', async (amount, numbers) => {
    const o = await build(allState({ amount }));
    expect(o.wrong).toEqual([]);
    expect(o.out).toEqual([]);
    expect(o.pieces).toHaveLength(6);
    for (const t of o.texts) expect(t.length).toBeLessThanOrEqual(5000);
    const seen = wrongly(o.texts, generalCards(numbers), raidNumbers(), o.pieces.flatMap((p) => p.dexes));
    expect(seen.wrong).toEqual([]);
    // Nothing is missed for no reason: only Legendary, Mythical and Ultra Beast ones. And the size of Pumpkaboo that is always XXL, as XXL ones stay. Not Alolan Raichu, whose number has a Mega though it has none.
    const special = new Set(Object.values(rankings.special).flat());
    expect(seen.missed.filter((id) => !special.has(numberOf(id)))).toEqual(['pumpkaboo_super', 'gourgeist_super']);
    expect(seen.found).toEqual(expect.arrayContaining(['raichu_alolan', 'slowbro_galarian']));
    expect(seen.found.length).toBeGreaterThan(600);
  }, 240_000);

  it('hold with exceptions of every kind, chosen at random', async () => {
    const { rand, pick } = prng(20261230), general = generalCards([100, 20, 20]);
    const ids = [...new Set(Array.from({ length: 60 }, () => pick(general).species))];
    const targets: Target[] = [], cards = new Map(general.map((c) => [c.species, c]));
    for (const id of ids) {
      const league = pick(['little', 'great', 'ultra', 'master'] as const), topN = 1 + Math.floor(rand() * 300), bulk = rand() < 0.3, what = rand();
      const base = { species: id, family: true };
      if (what < 0.15) { targets.push({ ...base, how: 'leave', rules: [rule('great')] }); continue; }
      if (what < 0.3) { targets.push({ ...base, how: 'none', rules: [rule('great')] }); for (const x of forms(id)) cards.delete(x); continue; }
      targets.push({ ...base, rules: [{ ...rule(league), topN: String(topN), rankBy: bulk ? 'bulk' : 'product' }] });
      const own: Spread = { league, topN, bulk };
      for (const x of forms(id)) { const was = cards.get(x); if (was) cards.set(x, { ...was, spreads: [...was.spreads.filter((s) => s.league !== league), ...(x === id ? [own] : [])] }); }
    }
    const st = allState({}, { targets }), o = await build(st), sorted = o.pieces.flatMap((p) => p.dexes);
    expect(o.wrong).toEqual([]);
    // "Keep none" also drops the general rules of its earlier evolutions: their own cards say nothing for sure then.
    const none = new Set(targets.filter((t) => t.how === 'none').flatMap((t) => forms(t.species))), kept: Card[] = [...cards.values()].filter((c) => !none.has(c.species));
    const lines = targets.filter((t) => t.how === 'none').map((t) => t.species);
    const check = kept.filter((c) => !lines.some((id) => earlier(id).includes(c.species)));
    expect(wrongly(o.texts, check, raidNumbers(), sorted).wrong).toEqual([]);
    for (const t of targets.filter((x) => x.how === 'leave')) expect(sorted, t.species).not.toContain(numberOf(t.species));
  }, 240_000);

  it('keep only the 3-star raid attackers with 15 Attack where asked, and find the others', async () => {
    const o = await build(allState({ raidAttack: true }, { targets: [{ species: 'garchomp', family: true, how: 'none', stars: true, rules: [rule('great')] }] }));
    expect(o.wrong).toEqual([]);
    for (const t of o.texts) expect(t.length).toBeLessThanOrEqual(5000);
    const garchomp = [443, 444, 445], sorted = o.pieces.flatMap((p) => p.dexes), cards = generalCards([100, 20, 20]).filter((c) => !garchomp.includes(numberOf(c.species)));
    expect(wrongly(o.texts, cards, raidNumbers(), sorted, 'english', 15).wrong).toEqual([]);
    expect(freed(o.texts, garchomp)).toBe(0); // its exception keeps them all
    expect(freed(o.texts, raidNumbers())).toBeGreaterThan(5000);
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

const rows = species as { id: string; dex: number; from?: number; mega?: string }[];
/** A species and the forms it changes to and back, such as both of Landorus: one Pokémon, so an exception for either is for both. */
const forms = (id: string) => rows.filter((r) => byId.get(r.id) === byId.get(id)).map((r) => r.id);
const numberOf = (id: string) => rows.find((r) => r.id === id)!.dex;
/** The species a species evolves from. */
function earlier(id: string): string[] {
  const from = rows.find((r) => r.id === id)?.from, before = rows.filter((r) => r.dex === from);
  return before.flatMap((r) => [r.id, ...earlier(r.id)]);
}
