/** Limits are compared with stats as the tables show them (one decimal), so a row reading 135.0 passes "at least 135", or as
 * finely as the limit was typed: whatever really meets a limit is always kept. */
import { describe, expect, it } from 'vitest';
import { SPECIES } from '../../src/data';
import { ALL_IVS, asTyped, atShown, bestStats } from '../../src/engine/stats';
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
  it('compares as finely as the limit was typed, and never coarser than shown', () => {
    expect(asTyped(94.8214, 94.82)).toBe(94.82);
    expect(asTyped(94.8149, 94.82)).toBe(94.81);
    expect(asTyped(134.97, 135)).toBe(135);
    expect(asTyped(1470144.7, 1470145, 0)).toBe(1470145);
  });
  it('an IV that really meets a limit is always kept, however many decimals it was typed with', () => {
    for (const id of ['clodsire', 'medicham', 'registeel']) {
      const s = sp(id), all = ALL_IVS.map((iv) => ({ iv: iv.join(), b: bestStats(s.base, iv, 1500, 50)! }));
      const mid = all[1234].b;
      for (const d of [0, 1, 2, 3]) {
        for (const [key, v] of [['atk', mid.atk], ['def', mid.def], ['product', mid.product], ['bulk', mid.def * mid.hp]] as const) {
          const of = (b: typeof mid) => (key === 'bulk' ? b.def * b.hp : b[key]);
          for (const limit of [Math.floor(v * 10 ** d) / 10 ** d, Math.ceil(v * 10 ** d) / 10 ** d]) {
            const least = new Set(keepers(s.base, { cap: 1500, maxLevel: 50, bestBuddy: false, [key]: { min: limit } }).map((iv) => iv.join()));
            const most = new Set(keepers(s.base, { cap: 1500, maxLevel: 50, bestBuddy: false, [key]: { max: limit } }).map((iv) => iv.join()));
            expect(all.filter(({ iv, b }) => (of(b) >= limit && !least.has(iv)) || (of(b) <= limit && !most.has(iv))).map((x) => x.iv), `${id} ${key} ${limit}`).toEqual([]);
          }
        }
      }
    }
  });
  it.each([['clodsire', '94.82', [1, 7, 12]], ['medicham', '110.1', [11, 4, 13]]] as const)('the top 100 of the %s IVs that really reach Attack %s are all kept, and ranked in it', (id, min, iv) => {
    const s = sp(id);
    const top = new Set(topKeepers(s.base, 1500, 50, false, 100, 'product', 0, +min).map((x) => x.join()));
    const real = ALL_IVS.map((x) => ({ x, b: bestStats(s.base, x, 1500, 50)! })).filter(({ b }) => b.atk >= +min).sort((a, z) => z.b.product - a.b.product).slice(0, 100);
    expect(real.filter(({ x }) => !top.has(x.join()))).toEqual([]);
    const rules = [{ ...rule('great'), bestBuddy: false, topAtkMin: min }];
    expect(top).toContain(iv.join());
    for (const x of ALL_IVS) {
      const r = ivReport(s, rules, x)[0];
      expect(r.rank > 0 && r.rank <= 100, x.join('/')).toBe(top.has(x.join())); // the checker's rank and the list agree
    }
  });
});
