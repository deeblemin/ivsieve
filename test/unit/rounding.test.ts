/**
 * Where a CP or HP is almost exactly a whole number, the game's own arithmetic could round it to either side. A keeper
 * is protected at both, in the strings and in the check.
 */
import { describe, expect, it } from 'vitest';
import { ALL_IVS, ALL_LEVELS, CPMS, buildTransfer, cpOf, cpsOf, hpOf, hpsOf, ivIndex, statTable, verify, type Entry, type IV } from '../../src/engine';
import { SPECIES, dexInfo, formBases } from '../../src/data';
import { levelCapFor, plan } from '../../src/app/plan';
import { optimize } from '../../src/app/optimize';
import { example, guardsFor, rule } from '../../src/app/state';
import { get } from '../helpers';

const near: [id: string, iv: IV, level: number, cps: number[]][] = [
  ['spheal', [13, 15, 14], 22.5, [605, 606]],
  ['larvesta', [15, 15, 0], 16.5, [671, 672]],
  ['fuecoco', [3, 15, 4], 14.5, [409, 410]],
  ['axew', [15, 10, 5], 13, [479, 480]],
  ['bellibolt', [0, 12, 14], 21, [1461, 1462]],
];

describe('a CP next to a whole number', () => {
  it.each(near)('%s %j at level %d could show either', (id, iv, level, cps) => {
    expect([...cpsOf(get(id).base, iv, level)].sort((a, b) => a - b)).toEqual(cps);
    expect(cpsOf(get(id).base, iv, level)[0]).toBe(cpOf(get(id).base, iv, level));
  });
  it('is refused by the check at either value', () => {
    for (const [id, iv, , cps] of near) for (const cp of cps) {
      const s = get(id), e: Entry = { label: id, scope: [s.dex], keepers: [iv] };
      expect(verify([e], [{ text: `${s.dex}&cp${cp}`, note: '' }], dexInfo).ok, `${id} cp${cp}`).toBe(false);
    }
  });
  it('is never selected by the strings built for it', () => {
    let refined = 0;
    for (const [id, iv, , cps] of near) {
      const s = get(id), e: Entry = { label: id, scope: [s.dex], keepers: [iv] };
      const r = buildTransfer([e], { useStars: true, guards: [], extraTerms: [], maxLen: 5000, formBases });
      if (r.refined) refined++;
      expect(verify([e], r.pieces, dexInfo).ok).toBe(true);
      expect(r.pieces.length, cps.join()).toBeGreaterThan(0);
    }
    expect(refined).toBeGreaterThan(2); // with CP terms: the rest are alone in their appraisal bars
  });
  it('counts as under the cap where the game could show it so', () => {
    for (const s of SPECIES.slice(0, 400)) for (const iv of [[15, 15, 15], [0, 15, 15], [1, 14, 15]] as IV[]) {
      const last = levelCapFor(s, rule('great'), iv);
      for (const L of ALL_LEVELS) if (cpsOf(s.base, iv, L).some((cp) => cp <= 1500)) expect(last).toBeGreaterThanOrEqual(L);
    }
  });
});

describe('the stat tables', () => {
  it('hold the same values, and the second one wherever there is one', () => {
    const b = get('axew').base, t = statTable(b), n = CPMS.length;
    let seconds = 0;
    for (const iv of ALL_IVS) for (const L of ALL_LEVELS) {
      const at = ivIndex(iv) * n + (L - 1) * 2, cp = cpsOf(b, iv, L), hp = hpsOf(b, iv, L);
      if (t.cp[at] !== cp[0] || t.hp[at] !== hp[0] || t.otherCp.get(at) !== cp[1] || t.otherHp.get(at) !== hp[1]) throw new Error(`${iv} at level ${L}`);
      if (cp[0] !== cpOf(b, iv, L) || hp[0] !== hpOf(b, iv, L)) throw new Error(`${iv} at level ${L}`);
      if (cp[1]) seconds++;
    }
    expect(seconds).toBeGreaterThan(0);
    expect(seconds).toBeLessThan(2000); // rare: under 1 in 200
  });
});

describe('forms the search can not tell apart', () => {
  it('count alike in the share left to check', () => {
    const st = { ...example(), targets: [{ species: 'necrozma', family: true, rules: [rule('great')] }] };
    const p = plan(st), o = optimize({ entries: p.entries, guards: guardsFor(st), userTerms: [], extraTerms: [], maxLen: 5000 })!;
    const one = (base: { atk: number; def: number; hp: number }) => verify(p.entries, o.result.pieces, (d) => ({ ...dexInfo(d), forms: dexInfo(d).forms.map((f) => ({ ...f, base })) })).leftoverShare;
    const bases = [...new Map(dexInfo(p.entries[0].scope[0]).forms.map((f) => [JSON.stringify(f.base), f.base])).values()];
    expect(bases.length).toBeGreaterThan(1);
    expect(o.check.leftoverShare).toBeCloseTo(bases.reduce((a, b) => a + one(b), 0) / bases.length, 10);
  });
});
