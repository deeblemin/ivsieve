/**
 * What a string covers is what it can match. A Pokédex number none of whose forms pass the string's form terms
 * (Cubone for an Alolan Marowak) is never in its scope, so it can't inflate "left to check"; and a species the
 * strings can't select at all (every Armored Mewtwo counts as a costume, which is protected) is named, not hidden.
 */
import { describe, expect, it } from 'vitest';
import { optimize } from '../../src/app/optimize';
import { plan } from '../../src/app/plan';
import { example, rule, extraTerms, guardsFor, clampLen, type State } from '../../src/app/state';
import { PICKABLE, coveredLine, dexInfo, formBases, formTerms, lineDex } from '../../src/data';
import { leftoverShare } from '../../src/engine';
import { plain } from '../../src/engine/levels';
import { compile } from '../../src/engine/simulate';

const stateFor = (species: string, family = true, extra: Partial<State> = {}): State => ({ ...example(), targets: [{ species, family, rules: [rule('great')] }], ...extra });
const run = (st: State) => {
  const { entries } = plan(st);
  const guards = guardsFor(st);
  return { entries, out: optimize({ entries, guards, own: extraTerms(st.extraGuards), extraTerms: [], maxLen: clampLen(st.maxLen), prefer: st.prefer })! };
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
    const { out } = run(stateFor('mewtwo_armored', false));
    expect(out.check.blind).toEqual(['Mewtwo (Armored)']);
  });
  it('is not reported for ordinary species', () => {
    for (const id of ['azumarill', 'gourgeist_average', 'marowak_alolan']) expect(run(stateFor(id)).out.check.blind).toEqual([]);
  });
  it('is not reported once that protection is off', () => {
    expect(run(stateFor('mewtwo_armored', false, { guardsOff: ['!costume'] })).out.check.blind).toEqual([]);
  });
});

describe('a form that is XXL by definition', () => {
  const texts = (st: State) => { const { out } = run(st); expect([out.check.ok, out.check.blind]).toEqual([true, []]); return { all: out.result.pieces.map((p) => p.text), left: out.check.leftoverShare }; };
  it('is sorted though XXL is protected, as well as with that off', () => {
    const on = texts(stateFor('gourgeist_super')), off = texts(stateFor('gourgeist_super', true, { guardsOff: ['!xxl'] }));
    for (const t of on.all) expect(t).toMatch(/&!xxl,710,711(&|$)/);
    expect(on.left).toBeLessThan(0.3);
    expect(Math.abs(on.left - off.left)).toBeLessThan(0.05);
  });
  it('leaves the XXL ones of other species, and sizes not picked, protected', () => {
    const st = stateFor('gourgeist_super');
    st.targets.push(...stateFor('azumarill').targets);
    const pieces = texts(st).all.map((t) => compile(t));
    const mon = (dex: number, size: string) => plain(dex, dexInfo(dex), [15, 0, 0], 1, { region: dexInfo(dex).native, size });
    const taken = (dex: number, size: string) => pieces.some((p) => p(mon(dex, size)));
    expect(taken(711, 'xxl')).toBe(true);
    expect([taken(184, 'm'), taken(184, 'xxl'), taken(711, 'xl')]).toEqual([true, false, false]);
    for (const t of texts(stateFor('gourgeist_large')).all) expect(t).toMatch(/&!xxl(&|$)/);
  });
});
