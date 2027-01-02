/**
 * Setups for all species: no string selects a keeper, as the site's own check says, and as code that shares nothing with the site
 * says (second-opinion.ts), which reads the ranking files itself. Here at each level of what to keep; with exceptions
 * (all-species-exceptions.test.ts) and with other options (all-species-options.test.ts) apart, so that CI can run them at once.
 */
import { describe, expect, it } from 'vitest';
import rankings from '../../src/data/rankings.json';
import { allState, build, dexOf, generalCards, raidNumbers, wrongly } from './all-species';

describe('strings for all species', () => {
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
    expect(seen.missed.filter((id) => !special.has(dexOf(id)))).toEqual(['pumpkaboo_super', 'gourgeist_super']);
    expect(seen.found).toEqual(expect.arrayContaining(['raichu_alolan', 'slowbro_galarian']));
    expect(seen.found.length).toBeGreaterThan(600);
  }, 240_000);
});
