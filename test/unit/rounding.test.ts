/**
 * Where a CP or HP is almost exactly a whole number, the game's own arithmetic could round it to either side. A keeper
 * is protected at both, in the strings and in the check.
 */
import { describe, expect, it } from 'vitest';
import { ALL_IVS, ALL_LEVELS, CPMS, buildTransfer, cpOf, cpsOf, hpOf, hpsOf, ivIndex, statTable, verify, type Entry, type IV } from '../../src/engine';
import { SPECIES, dexInfo } from '../../src/data';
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
      const r = buildTransfer([e], { useStars: true, guards: [], extraTerms: [], maxLen: 5000, infoOf: dexInfo });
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

const nearHp: [id: string, iv: IV, level: number, hps: number[]][] = [
  ['bulbasaur', [3, 7, 1], 16.5, [69, 70]],
  ['beedrill', [2, 9, 15], 19.5, [104, 105]],
  ['muk', [6, 12, 4], 19, [137, 138]],
  ['chansey', [9, 1, 13], 1, [46, 47]],
  ['blissey', [12, 5, 15], 31, [376, 377]],
];
describe('an HP next to a whole number', () => {
  it.each(nearHp)('%s %j at level %d could show either, and is refused by the check at both', (id, iv, level, hps) => {
    const s = get(id), e: Entry = { label: id, scope: [s.dex], keepers: [iv] };
    expect([...hpsOf(s.base, iv, level)].sort((a, b) => a - b)).toEqual(hps);
    for (const hp of hps) expect(verify([e], [{ text: `${s.dex}&hp${hp}`, note: '' }], dexInfo, [level]).ok, `hp${hp}`).toBe(false);
  });
  it('is never selected by the strings built for it', () => {
    let withHp = 0;
    for (const [id, iv, level] of nearHp) {
      const s = get(id), e: Entry = { label: id, scope: [s.dex], keepers: [iv] };
      // with that level the only one a keeper can have, everything but its two HPs is free to select
      const r = buildTransfer([e], { useStars: true, guards: [], extraTerms: [], maxLen: 5000, infoOf: dexInfo, keeperLevels: [level] });
      if (r.pieces.some((p) => /hp\d/.test(p.text))) withHp++;
      expect(verify([e], r.pieces, dexInfo, [level]).failures, id).toEqual([]);
    }
    expect(withHp).toBeGreaterThan(2); // CP terms alone do for the rest
  });
});

describe('the stat tables', () => {
  it.each(['axew', 'chansey', 'muk'])('hold the same values, and the second one wherever there is one: %s', (id) => {
    const b = get(id).base, t = statTable(b), n = CPMS.length;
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
    const st = { ...example(), targets: [{ species: 'giratina_altered', family: true, rules: [rule('great')] }] };
    const p = plan(st), o = optimize({ entries: p.entries, guards: guardsFor(st), extraTerms: [], maxLen: 5000 })!;
    const one = (base: { atk: number; def: number; hp: number }) => verify(p.entries, o.result.pieces, (d) => ({ ...dexInfo(d), forms: dexInfo(d).forms.map((f) => ({ ...f, base })) })).leftoverShare;
    const bases = [...new Map(dexInfo(p.entries[0].scope[0]).forms.map((f) => [JSON.stringify(f.base), f.base])).values()];
    expect(bases.length).toBeGreaterThan(1);
    expect(o.check.leftoverShare).toBeCloseTo(bases.reduce((a, b) => a + one(b), 0) / bases.length, 10);
  });
});
