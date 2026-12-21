/** Forms the game's search can't tell apart are picked as one entry (Giratina Altered and Origin). */
import { describe, expect, it } from 'vitest';
import { PICKABLE, pickedForms } from '../../src/data';
import { byId, findSpecies, plan, searchSpecies, keeperBreakdown } from '../../src/app/plan';
import { example, rule } from '../../src/app/state';

describe('forms picked together', () => {
  it('lists them as one entry named for all of them', () => {
    const names = PICKABLE.map((s) => s.name);
    expect(names).toContain('Giratina (Altered & Origin)');
    expect(names).toContain('Kyurem (Normal, Black & White)');
    expect(names).toContain('Rotom (all 6 forms)');
    expect(names).toContain('Tauros (Paldean: Aqua, Blaze & Combat)');
    expect(names).toContain('Tauros'); // the Kanto one, which "!paldea" tells apart
    expect(names).not.toContain('Giratina (Origin)');
    expect(names.filter((n) => n === 'Swalot')).toHaveLength(1); // listed twice in the source data
    expect(pickedForms(byId.get('giratina_altered')!).map((s) => s.name)).toEqual(['Giratina (Altered)', 'Giratina (Origin)']);
  });
  it("finds the entry by any form's name or id (older setups and links)", () => {
    expect(byId.get('giratina_origin')?.name).toBe('Giratina (Altered & Origin)');
    expect(findSpecies('Giratina (Origin)')?.name).toBe('Giratina (Altered & Origin)');
    expect(searchSpecies('rotom wash')[0]?.name).toBe('Rotom (all 6 forms)');
    expect(searchSpecies('giratina').filter((s) => s.dex === 487)).toHaveLength(1);
  });
  it('ranks each spread for each form, and says which form each count is for', () => {
    const { targets } = plan({ ...example(), targets: [{ species: 'giratina_origin', family: false, rules: [rule('ultra')] }] });
    const reasons = keeperBreakdown(targets[0]!).map((b) => b.reason);
    expect(reasons.some((r) => r.endsWith('(Giratina (Altered))'))).toBe(true);
    expect(reasons.some((r) => r.endsWith('(Giratina (Origin))'))).toBe(true);
  });
  it('leaves the explanation to the note under the species box, not a warning with the results', () => {
    for (const species of ['giratina_origin', 'wormadam_plant']) {
      const { warnings } = plan({ ...example(), targets: [{ species, family: false, rules: [rule('great')] }] });
      expect(warnings.filter((w) => /tell it apart/.test(w))).toEqual([]);
    }
  });
});
