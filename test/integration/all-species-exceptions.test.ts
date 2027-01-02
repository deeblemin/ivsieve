/** Setups for all species with exceptions: like all-species.test.ts, neither check finds a keeper in the strings. */
import { describe, expect, it } from 'vitest';
import species from '../../src/data/species.json';
import { byId } from '../../src/app/plan';
import { rule, type Target } from '../../src/app/state';
import { prng } from '../helpers';
import { allState, build, dexOf, freed, generalCards, raidNumbers, wrongly } from './all-species';
import type { Card, Spread } from './second-opinion';

describe('strings for all species', () => {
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
    for (const t of targets.filter((x) => x.how === 'leave')) expect(sorted, t.species).not.toContain(dexOf(t.species));
  }, 240_000);

  it('keep only the 3-star raid attackers with 15 Attack where asked, and find the others', async () => {
    const o = await build(allState({ raidAttack: true }, { targets: [{ species: 'garchomp', family: true, how: 'none', stars: true, rules: [rule('great')] }] }));
    expect(o.wrong).toEqual([]);
    for (const t of o.texts) expect(t.length).toBeLessThanOrEqual(5000);
    const garchomp = [443, 444, 445], sorted = o.pieces.flatMap((p) => p.dexes), cards = generalCards([100, 20, 20]).filter((c) => !garchomp.includes(dexOf(c.species)));
    expect(wrongly(o.texts, cards, raidNumbers(), sorted, 'english', 15).wrong).toEqual([]);
    expect(freed(o.texts, garchomp)).toBe(0); // its exception keeps them all
    expect(freed(o.texts, raidNumbers())).toBeGreaterThan(5000);
  }, 240_000);
});

const rows = species as { id: string; dex: number; from?: number; mega?: string }[];
/** A species and the forms it changes to and back, such as both of Landorus: one Pokémon, so an exception for either is for both. */
const forms = (id: string) => rows.filter((r) => byId.get(r.id) === byId.get(id)).map((r) => r.id);
/** The species a species evolves from. */
function earlier(id: string): string[] {
  const from = rows.find((r) => r.id === id)?.from, before = rows.filter((r) => r.dex === from);
  return before.flatMap((r) => [r.id, ...earlier(r.id)]);
}
