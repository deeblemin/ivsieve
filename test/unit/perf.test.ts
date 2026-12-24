import { describe, expect, it } from 'vitest';
import { ALL_IVS, ALL_LEVELS, bestStats, cpOf, type BaseStats, type IV } from '../../src/engine';
import { SPECIES } from '../../src/data';
import { ivReport, plan, rangeHint, ruleKeepers } from '../../src/app/plan';
import { MAX_SETUPS } from '../../src/app/setups';
import { example, rule } from '../../src/app/state';
import { get, prng } from '../helpers';
import { cpuMs } from '../timing';

/** The original straightforward version: walk up the levels until the cap is exceeded. */
function linearBest(b: BaseStats, iv: IV, cap: number | null, maxLevel: number) {
  let best: number | null = null;
  for (const L of ALL_LEVELS) {
    if (L > maxLevel) break;
    if (cap === null || cpOf(b, iv, L) <= cap) best = L; else break;
  }
  return best;
}

describe('fast best-level search', () => {
  it('matches the level-by-level search exactly', () => {
    const { rand, pick } = prng(99);
    for (let i = 0; i < 20000; i++) {
      const s = pick(SPECIES);
      const iv = pick(ALL_IVS);
      const cap = pick([10, 100, 500, 1500, 2500, 4000, null]);
      const maxLevel = pick([1, 1.5, 20, 40, 41, 50, 51, 52]);
      const got = bestStats(s.base, iv, cap, maxLevel);
      const want = linearBest(s.base, iv, cap, maxLevel);
      expect(got?.level ?? null, `${s.id} ${iv} ${cap} ${maxLevel}`).toBe(want);
      void rand;
    }
  });
  it('returns null below level 1', () => {
    expect(bestStats(get('azumarill').base, [0, 0, 0], 1500, 0.5)).toBeNull();
  });
});

describe('caching keeps repeat work cheap', () => {
  it('returns the same keeper list for the same species and rule', () => {
    const s = get('azumarill');
    const a = ruleKeepers(s, rule('great'));
    expect(ruleKeepers(s, { ...rule('great') })).toBe(a);
    expect(ruleKeepers(s, { ...rule('great'), topN: '50' })).not.toBe(a);
  });
  it('remembers the keepers of a full list of setups, each compared again at every change', () => {
    const s = get('azumarill'), rules = Array.from({ length: MAX_SETUPS * 6 }, (_, i) => ({ ...rule('great'), topN: String(i + 1) }));
    const first = rules.map((r) => ruleKeepers(s, r));
    expect(rules.every((r, i) => ruleKeepers(s, r) === first[i])).toBe(true);
  });
  it('re-planning an unchanged page is fast', () => {
    const st = example();
    plan(st); // warm
    const ms = cpuMs(() => { for (let i = 0; i < 20; i++) plan(st); });
    expect(ms / 20).toBeLessThan(25);
  });
  it('checking one IV is fast once its species is loaded', () => {
    const s = get('azumarill');
    const rules = [rule('great'), rule('ultra')];
    ivReport(s, rules, [0, 15, 15]); // warm
    const ms = cpuMs(() => { for (let i = 0; i < 50; i++) ivReport(s, rules, [i % 16, 15, 14] as IV); });
    expect(ms / 50).toBeLessThan(10);
  });
  it('ranks agree with a full count', () => {
    const s = get('medicham');
    const r = rule('great');
    for (const iv of [[0, 15, 15], [15, 15, 15], [7, 3, 9]] as IV[]) {
      const [rep] = ivReport(s, [{ ...r, bestBuddy: false }], iv);
      const me = bestStats(s.base, iv, 1500, 50)!.product;
      const higher = ALL_IVS.filter((o) => bestStats(s.base, o, 1500, 50)!.product > me + 1e-9).length;
      expect(rep.rank).toBe(higher + 1);
    }
  });
  it('with a minimum CP, ranks among the IVs reaching it, agreeing with the keepers', () => {
    const s = get('azumarill');
    const r = { ...rule('great'), bestBuddy: false, cpMin: '1495', topN: '100' };
    const kept = new Set(ruleKeepers(s, r).map((iv) => iv.join(',')));
    let low = 0;
    for (const iv of ALL_IVS.filter((_, i) => i % 37 === 0)) {
      const [rep] = ivReport(s, [r], iv);
      const b = bestStats(s.base, iv, 1500, 50)!;
      if (b.cp < 1495) { low++; expect(rep.shortCp).toEqual({ cp: b.cp, min: 1495 }); expect(kept.has(iv.join(','))).toBe(false); continue; }
      expect(rep.amongCp).toBe(1495);
      if (rep.rank <= 100) expect(kept.has(iv.join(','))).toBe(true);
    }
    expect(low).toBeGreaterThan(0);
  });
  it('caches range hints', () => {
    const s = get('azumarill');
    expect(rangeHint(s, rule('great'))).toBe(rangeHint(s, { ...rule('great'), topN: '5' }));
  });
});
