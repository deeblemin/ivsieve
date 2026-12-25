/**
 * Which IVs a setup keeps, and up to which level. The strings and the safety check are both told this, so neither can notice
 * an IV that was never put on the list, nor a level cut short.
 */
import { describe, expect, it } from 'vitest';
import { cpmAt } from '../../src/engine/cpm';
import { ALL_LEVELS, cpsOf } from '../../src/engine';
import { clashingSetups, levelCapFor, plan, ruleKeepers } from '../../src/app/plan';
import { example, rule, type Rule, type State } from '../../src/app/state';
import { MEGAS, SPECIES } from '../../src/data';
import { get } from '../helpers';

const setup = (species: string | string[], rules: Rule[], over: Partial<State> = {}): State => ({
  ...example(), keepHundo: false, keepFunctional: false, keepNundo: false, targets: [species].flat().map((id) => ({ species: id, family: true, rules })), ...over,
});
const top = (league: Rule['league'], topN: string): Rule => ({ ...rule(league), topN });
const keys = (xs: readonly (readonly number[])[]) => xs.map(String).sort();

describe('an IV that two spreads keep', () => {
  it('is protected up to the higher of their levels, whichever comes first', () => {
    const s = get('azumarill'), little = top('little', '900'), great = top('great', '900');
    const both = ruleKeepers(s, little).filter((iv) => keys(ruleKeepers(s, great)).includes(String(iv)));
    expect(both.length).toBeGreaterThan(50);
    for (const rules of [[little, great], [great, little]]) {
      const { levelCaps } = plan(setup('azumarill', rules)).entries[0];
      for (const iv of both) {
        const last = ALL_LEVELS.filter((L) => cpsOf(s.base, iv, L).some((cp) => cp <= 1500)).at(-1)!;
        expect(levelCaps![String(iv)] ?? 51, `${iv}`).toBe(last);
        expect(last).toBeGreaterThan(levelCapFor(s, little, iv));
      }
    }
  });
  it('is protected at any level once one of them has no CP cap', () => {
    for (const rules of [[top('great', '4096'), top('master', '50')], [top('master', '50'), top('great', '4096')]]) {
      const { levelCaps } = plan(setup('azumarill', rules)).entries[0];
      for (const iv of ruleKeepers(get('azumarill'), rules.find((r) => r.league === 'master')!)) expect(levelCaps).not.toHaveProperty([String(iv)]);
      expect(Object.keys(levelCaps!).length).toBeGreaterThan(3000);
    }
  });
});

describe('functional hundos', () => {
  /** 15/15/x with the HP of a hundo at level 50 or, as a best buddy, 51: worked out here from the base stats alone. */
  const likeHundo = (hp: number) => Array.from({ length: 15 }, (_, x) => x).filter((x) => [50, 51].some((L) => Math.floor((hp + x) * cpmAt(L)) === Math.floor((hp + 15) * cpmAt(L))));
  const kept = (id: string, over: Partial<State>) => keys(plan(setup(id, [top('great', '1')], over)).entries.flatMap((e) => e.keepers));
  const added = (id: string) => { const without = kept(id, {}); return kept(id, { keepFunctional: true }).filter((k) => !without.includes(k)); };
  it('are kept for every species when asked for, and only those', () => {
    let some = 0;
    for (const s of SPECIES.filter((_, i) => i % 9 === 0)) {
      const forms = SPECIES.filter((x) => x.dex === s.dex).map((x) => x.base.hp), own = likeHundo(s.base.hp).map((x) => `15,15,${x}`);
      const all = kept(s.id, { keepFunctional: true });
      expect(all, s.id).toEqual(expect.arrayContaining(own));
      for (const k of added(s.id)) expect(forms.flatMap(likeHundo).map((x) => `15,15,${x}`), s.id).toContain(k);
      if (own.length) some++;
    }
    expect(some).toBeGreaterThan(20);
  });
  it('count at either level, for a Mega and the form it is stored as, and for forms a search can not tell apart', () => {
    const levels = SPECIES.filter((s) => { const at = (L: number) => Math.floor((s.base.hp + 14) * cpmAt(L)) === Math.floor((s.base.hp + 15) * cpmAt(L)); return at(50) !== at(51); });
    expect(levels.length).toBeGreaterThan(10);
    for (const s of levels.slice(0, 40)) expect(kept(s.id, { keepFunctional: true }), s.id).toContain('15,15,14');
    for (const m of MEGAS.slice(0, 12)) expect(kept(m.id, { keepFunctional: true }), m.id).toEqual(expect.arrayContaining(likeHundo(get(m.mega!).base.hp).map((x) => `15,15,${x}`)));
    const forms = ['giratina_altered', 'giratina_origin'].flatMap((id) => likeHundo(get(id).base.hp)).map((x) => `15,15,${x}`);
    expect(kept('giratina_altered', { keepFunctional: true })).toEqual(expect.arrayContaining(forms));
  });
});

describe('the IVs the page counts', () => {
  it('are those of every part of the forms picked together', () => {
    const { entries, targets, owners } = plan(setup(['rotom', 'azumarill'], [top('great', '30')]));
    expect(targets[0]!.kinds).toHaveLength(2);
    expect(keys(targets[0]!.keepers)).toEqual([...new Set(keys(entries.slice(0, 2).flatMap((e) => e.keepers)))].sort());
    expect(owners).toEqual([0, 0, 1]); // which card each entry is for
  });
  it('and a species is named in its strings by its own form', () => {
    const { entries } = plan(setup('persian_alolan', [top('great', '1')]));
    expect(entries[0].names).toEqual({ 52: 'Meowth', 53: entries[0].label });
    expect(plan({ ...setup('azumarill', [top('great', '1')]), targets: [{ species: 'azumarill', family: false, rules: [rule('great')] }] }).entries[0].scope).toEqual([184]);
  });
});

describe('setups whose strings can select what another keeps', () => {
  it('clash over a level as well as over an IV', () => {
    const little = setup('azumarill', [top('little', '4096')]), great = setup('azumarill', [top('great', '4096')]);
    const clash = (a: State, b: State) => clashingSetups(a, [{ name: 'x', state: b }]).length > 0;
    expect([clash(little, great), clash(great, little)]).toEqual([true, false]); // the same IVs, kept to a higher level there
  });
});
