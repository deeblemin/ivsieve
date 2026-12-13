import { describe, expect, it } from 'vitest';
import { ALL_IVS, ALL_LEVELS, CPMS, bestStats, cellKey, cellOf, cpOf, cpmAt, digit, hpOf, stars } from '../../src/engine';
import { get } from '../helpers';

describe('CP multipliers', () => {
  it('has levels 1 to 55 in half steps', () => {
    expect(CPMS).toHaveLength(109);
    for (let i = 1; i < CPMS.length; i++) expect(CPMS[i]).toBeGreaterThan(CPMS[i - 1]);
  });
  it('looks up whole and half levels directly', () => {
    expect(cpmAt(1)).toBeCloseTo(0.094, 6);
    expect(cpmAt(1.5)).toBe(CPMS[1]);
    expect(cpmAt(40)).toBeCloseTo(0.7903, 4);
    expect(cpmAt(50)).toBeCloseTo(0.8403, 4);
    expect(cpmAt(51)).toBeCloseTo(0.8453, 4);
  });
  it('rejects levels outside the table', () => {
    expect(() => cpmAt(0.5)).toThrow(RangeError);
    expect(() => cpmAt(56)).toThrow(RangeError);
  });
  it('lists every level a Pokemon can be at', () => {
    expect(ALL_LEVELS).toHaveLength(101);
    expect(ALL_LEVELS[0]).toBe(1);
    expect(ALL_LEVELS.at(-1)).toBe(51);
  });
});

describe('stat formulas', () => {
  it('matches known CP values', () => {
    expect(cpOf(get('mewtwo').base, [15, 15, 15], 40)).toBe(4178);
    expect(cpOf(get('mewtwo').base, [15, 15, 15], 50)).toBe(4724);
    expect(cpOf(get('medicham').base, [15, 15, 15], 40)).toBe(1431);
  });
  it('never reports CP or HP below 10', () => {
    const tiny = { atk: 1, def: 1, hp: 1 };
    expect(cpOf(tiny, [0, 0, 0], 1)).toBe(10);
    expect(hpOf(tiny, [0, 0, 0], 1)).toBe(10);
  });
  it('rounds HP down', () => {
    const b = get('azumarill').base;
    expect(hpOf(b, [0, 0, 15], 40)).toBe(Math.floor((b.hp + 15) * cpmAt(40)));
  });
  it('finds the highest level under the cap', () => {
    const b = get('azumarill').base;
    const s = bestStats(b, [0, 15, 15], 1500, 50)!;
    expect(s.cp).toBeLessThanOrEqual(1500);
    expect(cpOf(b, [0, 15, 15], s.level + 0.5)).toBeGreaterThan(1500);
    expect(s.product).toBeCloseTo(s.atk * s.def * s.hp, 6);
  });
  it('uses the level limit when there is no cap', () => {
    expect(bestStats(get('azumarill').base, [15, 15, 15], null, 40)!.level).toBe(40);
    expect(bestStats(get('azumarill').base, [15, 15, 15], null, 51)!.level).toBe(51);
  });
  it('returns null when even level 1 is over the cap', () => {
    expect(bestStats(get('mewtwo').base, [15, 15, 15], 10, 50)).toBeNull();
  });
  it('enumerates all 4,096 IV combinations once', () => {
    expect(ALL_IVS).toHaveLength(4096);
    expect(new Set(ALL_IVS.map((iv) => iv.join())).size).toBe(4096);
  });
});

describe('appraisal', () => {
  it('maps IVs to the per-stat search digits', () => {
    expect([0, 1, 5, 6, 10, 11, 14, 15].map(digit)).toEqual([0, 1, 1, 2, 2, 3, 3, 4]);
  });
  it('maps IV totals to stars at the exact boundaries', () => {
    const at = (t: number) => stars([Math.min(15, t), Math.min(15, Math.max(0, t - 15)), Math.max(0, t - 30)]);
    expect([0, 22, 23, 29, 30, 36, 37, 44, 45].map(at)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4]);
  });
  it('builds cells with or without stars', () => {
    expect(cellOf([15, 6, 0], false)).toEqual([4, 2, 0]);
    expect(cellOf([15, 15, 15], true)).toEqual([4, 4, 4, 4]);
    expect(cellKey([1, 2, 3])).toBe('1,2,3');
  });
});
