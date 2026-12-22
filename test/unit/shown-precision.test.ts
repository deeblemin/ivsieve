/** Limits are compared with stats as the tables show them (one decimal), so a row reading 135.0 passes "at least 135". */
import { describe, expect, it } from 'vitest';
import { SPECIES } from '../../src/data';
import { ALL_IVS, atShown, bestStats } from '../../src/engine/stats';
import { keepers, topKeepers } from '../../src/engine/keepers';
import { ivReport } from '../../src/app/plan';
import { rule } from '../../src/app/state';

const sp = (id: string) => SPECIES.find((x) => x.id === id)!;

describe('limits at the shown precision', () => {
  it('for every IV of a sample: kept by "Attack at least" exactly when its shown Attack reaches it', () => {
    for (const id of ['trevenant', 'azumarill', 'medicham', 'registeel']) {
      const s = sp(id);
      for (const min of [100, 110.5, 120, 135]) {
        const kept = new Set(keepers(s.base, { cap: 1500, maxLevel: 50, bestBuddy: false, atk: { min } }).map((iv) => iv.join()));
        for (const iv of ALL_IVS) {
          const b = bestStats(s.base, iv, 1500, 50);
          expect(kept.has(iv.join()), `${id} ${iv} min ${min}`).toBe(!!b && atShown(b.atk) >= min);
        }
      }
    }
  });
  it('Top N with a minimum Attack and the IV checker agree on an IV that shows exactly the minimum', () => {
    const s = sp('trevenant');
    const edge = ALL_IVS.map((iv) => ({ iv, b: bestStats(s.base, iv, 1500, 50)! })).find(({ b }) => b && b.atk < atShown(b.atk) && Number.isInteger(atShown(b.atk)));
    expect(edge).toBeDefined();
    const min = atShown(edge!.b.atk); // shows as, say, 135.0 though it is 134.97
    const top = topKeepers(s.base, 1500, 50, false, 4096, 'product', 0, min).map((iv) => iv.join());
    expect(top).toContain(edge!.iv.join());
    const r = ivReport(s, [{ ...rule('great'), bestBuddy: false, topN: '4096', topAtkMin: String(min) }], edge!.iv)[0];
    expect(r.rank).toBeGreaterThan(0);
  });
});
