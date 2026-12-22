/**
 * What a string covers is what it can match. A Pokédex number none of whose forms pass the string's form terms
 * (Cubone for an Alolan Marowak) is never in its scope, so it can't inflate "left to check"; and a species the
 * strings can't select at all (every Super Size Gourgeist is XXL, which is protected) is named, not hidden.
 */
import { describe, expect, it } from 'vitest';
import { optimize } from '../../src/app/optimize';
import { plan } from '../../src/app/plan';
import { example, rule, guardsFor, GUARD_LABELS, clampLen, type State } from '../../src/app/state';
import { PICKABLE, coveredLine, dexInfo, formBases, formTerms, lineDex } from '../../src/data';
import { leftoverShare } from '../../src/engine';

const stateFor = (species: string, family = true, extra: Partial<State> = {}): State => ({ ...example(), targets: [{ species, family, rules: [rule('great')] }], ...extra });
const run = (st: State) => {
  const { entries } = plan(st);
  const guards = guardsFor(st);
  const userTerms = guards.filter((g) => !GUARD_LABELS.some(([t]) => t === g));
  return { entries, out: optimize({ entries, guards, userTerms, extraTerms: [], maxLen: clampLen(st.maxLen), prefer: st.prefer })! };
};

describe('scope', () => {
  it('every number in every species\' scope has a form the strings can match', () => {
    const bad: string[] = [];
    for (const s of PICKABLE) {
      if (s.mega) continue;
      const terms = formTerms(s, lineDex(s));
      for (const d of coveredLine(s)) if (!formBases(d, terms).length) bad.push(`${s.id}: #${d}`);
    }
    expect(bad).toEqual([]);
  });
  it('the strings use that scope', () => {
    for (const id of ['marowak_alolan', 'weezing_galarian', 'raichu_alolan', 'mr_rime', 'decidueye_hisuian', 'vivillon']) {
      const s = PICKABLE.find((x) => x.id === id)!;
      expect({ id, scope: plan(stateFor(id)).entries[0].scope }).toEqual({ id, scope: coveredLine(s) });
    }
    expect(plan(stateFor('marowak_alolan')).entries[0].scope).toEqual([105]);
    expect(plan(stateFor('raichu_alolan')).entries[0].scope).toEqual([26]);
    expect(plan(stateFor('vivillon')).entries[0].scope).toEqual([664, 665, 666]);
  });
});

describe('left to check', () => {
  it('a number with no matching form adds nothing to it', () => {
    const { entries, out } = run(stateFor('marowak_alolan'));
    const share = leftoverShare(entries, out.result.pieces, dexInfo);
    const padded = leftoverShare([{ ...entries[0], scope: [104, ...entries[0].scope] }], out.result.pieces, dexInfo);
    expect(padded).toBeCloseTo(share, 10);
    expect(share).toBeLessThan(0.3);
  });
});

describe('a species the strings can never select', () => {
  it('is named, with the protection that stops it', () => {
    const { out } = run(stateFor('gourgeist_super', false));
    expect(out.check.blind).toEqual(['Gourgeist (Super)']);
  });
  it('is not reported for ordinary species', () => {
    for (const id of ['azumarill', 'gourgeist_average', 'marowak_alolan']) expect(run(stateFor(id)).out.check.blind).toEqual([]);
  });
  it('is not reported once that protection is off', () => {
    expect(run(stateFor('gourgeist_super', false, { guardsOff: ['!xxl'] })).out.check.blind).toEqual([]);
  });
});
