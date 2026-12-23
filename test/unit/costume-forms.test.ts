/** Forms the game counts as costumes, with stats of their own (Armored Mewtwo): "costume" and "!costume" tell them apart (device test, Dec 2026). */
import { describe, expect, it } from 'vitest';
import { ALL_IVS, compile, type Mon } from '../../src/engine';
import { plain } from '../../src/engine/levels';
import { MEGAS, SPECIES, costumeOf, dexInfo, inseparableForms, megasOf, pickedForms, rowForms, storageForm } from '../../src/data';
import { optimize } from '../../src/app/optimize';
import { byId, plan } from '../../src/app/plan';
import { withMegas } from '../../src/app/evolve';
import { example, guardsFor, rule } from '../../src/app/state';

const get = (id: string) => byId.get(id)!;
const run = (species: string[], guardsOff: string[] = []) => {
  const st = { ...example(), guardsOff, targets: species.map((s) => ({ species: s, family: true, rules: [rule('great')] })) };
  const { entries } = plan(st);
  const out = optimize({ entries, guards: guardsFor(st), userTerms: [], extraTerms: [], maxLen: 5000 })!;
  expect(out.check.ok, out.check.failures.join()).toBe(true);
  return { entries, blind: out.check.blind, texts: out.result.pieces.map((p) => p.text) };
};
/** How many IVs of this row some string selects, at any of a few levels. */
const taken = (texts: string[], id: string, change: (m: Mon) => Mon = (m) => m) => {
  const s = get(id), preds = texts.map((t) => compile(t));
  return ALL_IVS.filter((iv) => [10, 20, 35].some((L) => { const m = change(plain(s.dex, dexInfo(s.dex), iv, L, rowForms(s)[0], s.base)); return preds.some((p) => p(m)); })).length;
};

describe('Armored Mewtwo', () => {
  it('is a pick of its own, as every costume form with its own stats is', () => {
    expect(get('mewtwo').name).toBe('Mewtwo');
    expect(pickedForms(get('mewtwo')).map((s) => s.id)).toEqual(['mewtwo']);
    expect(pickedForms(get('mewtwo_armored')).map((s) => s.id)).toEqual(['mewtwo_armored']);
    for (const s of SPECIES.filter((x) => x.costume)) expect(inseparableForms(s).filter((x) => !x.costume), s.id).toEqual([]);
    expect(costumeOf(get('pikachu_libre') ?? get('pikachu'))).toBeUndefined(); // same stats: nothing to tell apart
  });
  it("is never touched by a regular Mewtwo's strings, with the Costume protection on or off", () => {
    for (const off of [[], ['!costume']]) {
      const { texts } = run(['mewtwo'], off);
      expect(taken(texts, 'mewtwo')).toBeGreaterThan(2000);
      expect(taken(texts, 'mewtwo_armored')).toBe(0);
      for (const t of texts) expect(t.match(/!costume/g)).toHaveLength(1); // the form and the protection say it once
    }
  });
  it('is sorted alone once the Costume protection is off, and reported as unreachable while it is on', () => {
    const { texts, entries } = run(['mewtwo_armored'], ['!costume']);
    expect(taken(texts, 'mewtwo_armored')).toBeGreaterThan(2000);
    expect(taken(texts, 'mewtwo')).toBe(0);
    expect(run(['mewtwo_armored']).blind).toEqual([entries[0].label]);
  });
  it('is sorted together with a regular one, and with other species in the same paste', () => {
    for (const list of [['mewtwo', 'mewtwo_armored'], ['mewtwo', 'mewtwo_armored', 'azumarill'], ['mewtwo_armored', 'azumarill']]) {
      const { texts } = run(list, ['!costume']);
      expect(taken(texts, 'mewtwo_armored'), list.join()).toBeGreaterThan(1000);
      expect(taken(texts, 'mewtwo') > 1000, list.join()).toBe(list.includes('mewtwo'));
      expect(taken(texts, 'azumarill') > 1000, list.join()).toBe(list.includes('azumarill'));
    }
  });
  it('has no Mega: none is offered or written for it, and a regular one stays protected beside it', () => {
    expect(withMegas([get('mewtwo_armored')])).toEqual([get('mewtwo_armored')]);
    expect(megasOf(150, ['costume'])).toEqual([]);
    expect(megasOf(150, ['!costume'])).toHaveLength(2);
    expect(plain(150, dexInfo(150), [0, 0, 0], 20, rowForms(get('mewtwo_armored'))[0])).not.toHaveProperty('mega');
    expect(run(['mewtwo_armored'], ['!costume']).texts.join()).not.toContain('mega');
    const { texts } = run(['mewtwo', 'mewtwo_armored'], ['!costume']);
    expect(taken(texts, 'mewtwo', (m) => ({ ...m, mega: [1, 1] }))).toBe(0);
    for (const m of MEGAS) expect(storageForm(m).costume, m.id).toBeUndefined(); // the model relies on it
  });
});
