/** Ranking every IV has a quick way without a minimum CP or Attack. It must give what the plain formulas give, to the last digit. */
import { describe, expect, it } from 'vitest';
import { SPECIES } from '../../src/data';
import { ALL_IVS, bestStats } from '../../src/engine/stats';
import { topKeepers } from '../../src/engine/keepers';

const plain = (base: { atk: number; def: number; hp: number }, cap: number | null, L: number, n: number, by: 'product' | 'bulk') => {
  const at = ALL_IVS.map((iv) => { const s = bestStats(base, iv, cap, L); return s ? (by === 'product' ? s.product : s.def * s.hp) : -1; });
  const ranked = at.filter((v) => v >= 0).sort((a, b) => b - a), cut = ranked.length < n ? 0 : ranked[n - 1];
  return ALL_IVS.filter((_, i) => at[i] >= 0 && at[i] >= cut - 1e-9);
};

describe('the quick ranking', () => {
  it.each([[500, 40], [1500, 50], [1500, 51], [2500, 41], [2500, 50], [null, 50]] as const)('keeps the same IVs as the plain one: cap %s, level %s', (cap, L) => {
    // A spread of species: small ones that never reach the cap, and large ones that pass it at a low level.
    for (const s of SPECIES.filter((_, i) => i % 23 === 0)) for (const by of ['product', 'bulk'] as const) for (const n of [1, 20, 100]) {
      expect(topKeepers(s.base, cap, L, false, n, by), `${s.name}, top ${n} by ${by}`).toEqual(plain(s.base, cap, L, n, by));
    }
  });
  it('ranks what is over the cap even at level 1 nowhere', () => {
    const huge = { atk: 4000, def: 4000, hp: 4000 };
    expect(topKeepers(huge, 500, 50, true, 100, 'product')).toEqual([]);
  });
});
