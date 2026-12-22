/**
 * Catches that were never powered up arrive at whole levels 1 to 35, except Mighty Pokémon (GO Wild Area events):
 * IVs of 13 or more in every stat, at levels 35 to 45. The sharper "fresh" strings must never select such a keeper.
 */
import { describe, expect, it } from 'vitest';
import { optimize } from '../../src/app/optimize';
import { plan } from '../../src/app/plan';
import { example, rule, guardsFor, GUARD_LABELS, clampLen, FRESH_LEVELS, type State, type League } from '../../src/app/state';
import { cpOf, levelsFor, verify } from '../../src/engine';
import { dexInfo } from '../../src/data';

const MIGHTY_ONLY = { all: [], mighty: Array.from({ length: 10 }, (_, i) => i + 36) }; // levels 36 to 45, Mighty IVs only

describe('fresh catches and Mighty Pokémon', () => {
  it('gives IVs of 13+ in every stat the levels up to 45, and the rest up to 35 (each one more as a best buddy)', () => {
    expect(levelsFor(FRESH_LEVELS, [13, 13, 13]).at(-1)).toBe(46); // 45, and one more as a current best buddy
    expect(levelsFor(FRESH_LEVELS, [13, 13, 13])).toContain(40.5);
    expect(levelsFor(FRESH_LEVELS, [15, 12, 15]).at(-1)).toBe(36);
    expect(levelsFor([1, 2], [15, 15, 15])).toEqual([1, 2]);
  });
  it('the safety check tests a Mighty keeper at levels above 35', () => {
    const st: State = { ...example(), catchDays: 7, fresh: true, targets: [{ species: 'medicham', family: false, rules: [rule('ultra')] }] };
    const { entries } = plan(st);
    const iv = entries[0].keepers.find((k) => k.every((v) => v >= 13))!;
    const cp = cpOf(dexInfo(308).base, iv, 40);
    const piece = [{ text: `308&cp${cp}`, note: '' }]; // a string that would select this keeper at level 40 only
    expect(verify(entries, piece, dexInfo, FRESH_LEVELS, []).failures.some((f) => f.includes(`${iv.join('/')} at level 40`))).toBe(true);
    expect(verify(entries, piece, dexInfo, FRESH_LEVELS.all, []).failures.some((f) => f.includes('at level 40'))).toBe(false);
  });
  for (const [species, league] of [['medicham', 'ultra'], ['azumarill', 'ultra'], ['registeel', 'master'], ['swampert', 'ultra']] as [string, League][]) {
    it(`never selects a Mighty keeper at levels 36 to 45: ${species}, ${league} League`, () => {
      const st: State = { ...example(), catchDays: 7, fresh: true, targets: [{ species, family: false, rules: [{ ...rule(league), topN: '400' }] }] };
      const { entries } = plan(st);
      expect(entries.some((e) => e.keepers.some((iv) => iv.every((v) => v >= 13))), 'has Mighty-range keepers').toBe(true);
      const guards = guardsFor(st);
      const userTerms = guards.filter((g) => !GUARD_LABELS.some(([t]) => t === g));
      const out = optimize({ entries, guards, userTerms, extraTerms: ['age0-7'], maxLen: clampLen(st.maxLen), keeperLevels: FRESH_LEVELS });
      expect(out, 'no strings').not.toBeNull();
      expect(verify(entries, out!.result.pieces, dexInfo, MIGHTY_ONLY, userTerms).failures).toEqual([]);
    }, 60_000);
  }
});
