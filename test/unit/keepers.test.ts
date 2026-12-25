import { describe, expect, it } from 'vitest';
import { ALL_IVS, HUNDO, NUNDO, asTyped, atShown, bestStats, functionalHundos, keepers, qualifies, topKeepers } from '../../src/engine';
import type { BestStats, Bound } from '../../src/engine/types';
import { get } from '../helpers';

const key = (iv: readonly number[]) => iv.join('/');

describe('stat-limit keepers', () => {
  const b = get('medicham').base;
  it('keeps exactly the IVs that meet every bound', () => {
    const spec = { cap: 1500, maxLevel: 50 as const, bestBuddy: false, def: { min: 139 }, hp: { min: 141 } };
    const ks = new Set(keepers(b, spec).map(key));
    for (const iv of ALL_IVS) {
      const s = bestStats(b, iv, 1500, 50)!;
      expect(ks.has(key(iv))).toBe(s.def >= 139 && s.hp >= 141);
    }
  });
  it('honours upper bounds and stat product', () => {
    const spec = { cap: 1500, maxLevel: 50 as const, bestBuddy: false, atk: { max: 105 }, product: { min: 1.9e6 } };
    for (const iv of keepers(b, spec)) {
      const s = bestStats(b, iv, 1500, 50)!;
      expect(atShown(s.atk)).toBeLessThanOrEqual(105); // as the tables show it, to one decimal
      expect(s.product).toBeGreaterThanOrEqual(1.9e6);
    }
  });
  it('keeps every IV within a bound and no other, for each stat at either end', () => {
    const at = new Map(ALL_IVS.map((iv) => [key(iv), bestStats(b, iv, 1500, 50)!]));
    const value = { atk: (s: BestStats) => atShown(s.atk), def: (s: BestStats) => atShown(s.def), hp: (s: BestStats) => s.hp, cp: (s: BestStats) => s.cp };
    for (const [stat, of] of Object.entries(value)) {
      const sorted = [...at.values()].map(of).sort((x, y) => x - y), low = sorted[1200], high = sorted[2800];
      expect(low, stat).toBeLessThan(high);
      for (const bound of [{ min: low }, { max: high }, { min: low, max: high }] as Bound[]) {
        const want = [...at].filter(([, s]) => of(s) >= (bound.min ?? -Infinity) && of(s) <= (bound.max ?? Infinity)).map(([k]) => k);
        expect(keepers(b, { cap: 1500, maxLevel: 50, bestBuddy: false, [stat]: bound }).map(key), `${stat} ${JSON.stringify(bound)}`).toEqual(want);
        expect(want.length).toBeLessThan(4096);
      }
    }
  });
  it('with Best Buddy, keeps the union of both level limits', () => {
    const spec = { cap: 1500, maxLevel: 40 as const, bestBuddy: false, hp: { min: 140 } };
    const plain = new Set(keepers(b, spec).map(key));
    const bb = keepers(b, { ...spec, bestBuddy: true });
    for (const k of plain) expect(bb.map(key)).toContain(k);
    for (const iv of bb) expect(qualifies(b, iv, spec, 40) || qualifies(b, iv, spec, 41)).toBe(true);
  });
  it('honours a CP floor', () => {
    const spec = { cap: 1500, maxLevel: 50 as const, bestBuddy: false, def: { min: 130 }, cp: { min: 1490 } };
    const ks = keepers(b, spec);
    expect(ks.length).toBeGreaterThan(0);
    for (const iv of ks) expect(bestStats(b, iv, 1500, 50)!.cp).toBeGreaterThanOrEqual(1490);
    expect(ks.length).toBeLessThan(keepers(b, { ...spec, cp: undefined }).length);
  });
  it('keeps nothing when nothing fits the cap', () => {
    expect(keepers(get('mewtwo').base, { cap: 10, maxLevel: 50, bestBuddy: false })).toEqual([]);
  });
});

describe('top N keepers', () => {
  const b = get('azumarill').base;
  it('keeps at least N (more only on ties), ranked by product or bulk', () => {
    const top = topKeepers(b, 1500, 50, false, 100, 'product');
    expect(top.length).toBeGreaterThanOrEqual(100);
    expect(top.length).toBeLessThan(110);
    const score = (iv: readonly [number, number, number]) => bestStats(b, iv, 1500, 50)!.product;
    const worstKept = Math.min(...top.map(score));
    const kept = new Set(top.map(key));
    for (const iv of ALL_IVS) if (!kept.has(key(iv))) expect(score(iv)).toBeLessThanOrEqual(worstKept + 1e-9);
  });
  it('ranks by bulk (Def x HP) when asked', () => {
    const [best] = topKeepers(b, 1500, 50, false, 1, 'bulk');
    const bulk = (iv: readonly [number, number, number]) => { const s = bestStats(b, iv, 1500, 50)!; return s.def * s.hp; };
    expect(Math.max(...ALL_IVS.map(bulk))).toBeCloseTo(bulk(best), 6);
  });
  it('adds the Best Buddy ranking on top', () => {
    const plain = topKeepers(b, 1500, 50, false, 100, 'product');
    const bb = topKeepers(b, 1500, 50, true, 100, 'product');
    expect(bb.length).toBeGreaterThanOrEqual(plain.length);
    for (const k of plain.map(key)) expect(bb.map(key)).toContain(k);
  });
  it('with a minimum CP, keeps the top N of the IVs reaching it (never fewer, and every IV the plain top N kept that reaches it)', () => {
    const all = topKeepers(b, 1500, 50, false, 100, 'product');
    const floor = topKeepers(b, 1500, 50, false, 100, 'product', 1495);
    expect(floor.length).toBeGreaterThanOrEqual(100);
    expect(floor.length).toBeLessThan(110);
    const score = (iv: readonly [number, number, number]) => bestStats(b, iv, 1500, 50)!.product;
    const reaches = (iv: readonly [number, number, number]) => bestStats(b, iv, 1500, 50)!.cp >= 1495;
    for (const iv of floor) expect(reaches(iv)).toBe(true);
    const kept = new Set(floor.map(key)), worstKept = Math.min(...floor.map(score));
    for (const iv of ALL_IVS) if (reaches(iv) && !kept.has(key(iv))) expect(score(iv)).toBeLessThanOrEqual(worstKept + 1e-9);
    for (const iv of all) if (reaches(iv)) expect(kept.has(key(iv))).toBe(true);
  });
  it('keeps nothing for N = 0 or when nothing fits', () => {
    expect(topKeepers(b, 1500, 50, false, 0, 'product')).toEqual([]);
    expect(topKeepers(get('mewtwo').base, 10, 50, false, 10, 'product')).toEqual([]);
  });
  it('keeps everything when N is larger than the number of IVs', () => {
    expect(topKeepers(b, 1500, 50, false, 10000, 'product')).toHaveLength(4096);
  });
});

describe('collector keepers', () => {
  it('functional hundos share the hundo HP and keep 15 Attack and Defense', () => {
    const b = get('ivysaur').base;
    const fh = functionalHundos(b, 50);
    expect(fh.map(key)).toContain('15/15/14');
    expect(fh.map(key)).toContain('15/15/15');
    for (const iv of fh) expect(iv[0] === 15 && iv[1] === 15).toBe(true);
  });
  it('names the hundo and nundo', () => {
    expect(HUNDO).toEqual([15, 15, 15]);
    expect(NUNDO).toEqual([0, 0, 0]);
  });
});

describe('bulk minimum (Def x HP) in custom limits', () => {
  const b = get('registeel').base;
  it('keeps exactly the IVs whose bulk reaches it', () => {
    const spec = { cap: 2500, maxLevel: 50 as const, bestBuddy: false, bulk: { min: 40_000 } };
    const ks = new Set(keepers(b, spec).map(key));
    expect(ks.size).toBeGreaterThan(0);
    for (const iv of ALL_IVS) {
      const s = bestStats(b, iv, 2500, 50)!;
      expect(ks.has(key(iv))).toBe(s.def * s.hp >= 40_000);
    }
  });
});

describe('top N among IVs with at least some Attack (a breakpoint)', () => {
  const b = get('medicham').base;
  /** The rule written out the slow, obvious way: of the IVs with that Attack, keep the top N by bulk; of those that only show as having it, the ones as bulky. */
  function slow(minAtk: number, n: number, level: number) {
    const rows = ALL_IVS.map((iv) => ({ iv, s: bestStats(b, iv, 1500, level) })).filter((x) => x.s && asTyped(x.s.atk, minAtk) >= minAtk);
    const v = rows.filter((x) => x.s!.atk >= minAtk).map((x) => x.s!.def * x.s!.hp).sort((p, q) => q - p);
    const cut = v[Math.min(n, v.length) - 1];
    return new Set(rows.filter((x) => x.s!.def * x.s!.hp >= cut - 1e-9).map((x) => key(x.iv)));
  }
  it('ranks only the IVs that reach the Attack, then keeps the top N of those', () => {
    const atks = ALL_IVS.map((iv) => bestStats(b, iv, 1500, 50)!.atk).sort((p, q) => p - q);
    const minAtk = atks[Math.floor(atks.length * 0.6)]; // a breakpoint only the top 40% of Attack reach
    for (const rounded of [Math.floor(minAtk * 10) / 10, Math.ceil(minAtk * 10) / 10, Math.ceil(minAtk * 100) / 100]) expect(new Set(topKeepers(b, 1500, 50, false, 30, 'bulk', 0, rounded).map(key))).toEqual(slow(rounded, 30, 50));
    const got = new Set(topKeepers(b, 1500, 50, false, 30, 'bulk', 0, minAtk).map(key));
    expect(got).toEqual(slow(minAtk, 30, 50));
    for (const k of got) expect(bestStats(b, k.split('/').map(Number) as never, 1500, 50)!.atk).toBeGreaterThanOrEqual(minAtk);
  });
  it('with Best Buddy, applies the Attack at each level limit separately', () => {
    const atks = ALL_IVS.map((iv) => bestStats(b, iv, 1500, 50)!.atk).sort((p, q) => p - q);
    const minAtk = atks[Math.floor(atks.length / 2)];
    const got = new Set(topKeepers(b, 1500, 50, true, 20, 'bulk', 0, minAtk).map(key));
    expect(got.size).toBeGreaterThanOrEqual(20);
    expect(got).toEqual(new Set([...slow(minAtk, 20, 50), ...slow(minAtk, 20, 51)]));
  });
  it('is the plain top N with no Attack given', () => {
    expect(topKeepers(b, 1500, 50, true, 50, 'product', 0, 0)).toEqual(topKeepers(b, 1500, 50, true, 50, 'product'));
  });
  it('keeps nothing when no IV reaches the Attack', () => {
    expect(topKeepers(b, 1500, 50, true, 50, 'bulk', 0, 999)).toEqual([]);
  });
});
