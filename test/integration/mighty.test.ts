/**
 * Catches that were never powered up arrive at whole levels 1 to 35, except Mighty Pokémon (GO Wild Area events), at levels
 * 35 to 45. Those have IVs of 13 or more in every stat when caught, but any after a trade. The sharper "fresh" strings must
 * never select such a keeper.
 */
import { describe, expect, it } from 'vitest';
import { optimize } from '../../src/app/optimize';
import { plan } from '../../src/app/plan';
import { example, rule, extraTerms, guardsFor, clampLen, FRESH_LEVELS, type State, type League } from '../../src/app/state';
import { cpOf, verify } from '../../src/engine';
import { dexInfo } from '../../src/data';

const MIGHTY = Array.from({ length: 19 }, (_, i) => 36 + i / 2); // levels 36 to 45

describe('fresh catches and Mighty Pokémon', () => {
  it('the safety check tests a keeper at levels above 35, whatever its IVs', () => {
    const st: State = { ...example(), catchDays: 7, fresh: true, targets: [{ species: 'medicham', family: false, rules: [rule('ultra')] }] };
    const { entries } = plan(st);
    const iv = entries[0].keepers.find((k) => k.some((v) => v < 13))!;
    const cp = cpOf(dexInfo(308).base, iv, 40);
    const piece = [{ text: `308&cp${cp}`, note: '' }]; // a string that would select this keeper at level 40 only
    expect(verify(entries, piece, dexInfo, FRESH_LEVELS, []).failures.some((f) => f.includes(`${iv.join('/')} at level 40`))).toBe(true);
    expect(verify(entries, piece, dexInfo, FRESH_LEVELS.filter((L) => L <= 36), []).failures.some((f) => f.includes('at level 40'))).toBe(false);
  });
  for (const [species, league] of [['medicham', 'ultra'], ['azumarill', 'great'], ['registeel', 'ultra'], ['registeel', 'master'], ['lapras', 'ultra'], ['swampert', 'ultra']] as [string, League][]) {
    it(`never selects a keeper at levels 36 to 45: ${species}, ${league} League`, () => {
      const st: State = { ...example(), catchDays: 7, fresh: true, targets: [{ species, family: false, rules: [rule(league)] }] };
      const { entries } = plan(st);
      const guards = guardsFor(st);
      const out = optimize({ entries, guards, own: extraTerms(st.extraGuards), extraTerms: ['age0-7'], maxLen: clampLen(st.maxLen), keeperLevels: FRESH_LEVELS });
      expect(out, 'no strings').not.toBeNull();
      expect(verify(entries, out!.result.pieces, dexInfo, MIGHTY).failures).toEqual([]);
    }, 60_000);
  }
});
