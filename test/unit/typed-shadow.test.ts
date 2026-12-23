/** "Shadow Feraligatr" names a species and a kind of catch: every way of reading a typed name finds the species. */
import { afterEach, describe, expect, it } from 'vitest';
import { findSpecies, searchScored, setShadowWord, splitShadow } from '../../src/app/plan';
import { PICKABLE } from '../../src/data';

afterEach(() => setShadowWord());

describe('a name typed with Shadow', () => {
  it.each(['Shadow Feraligatr', 'shadow  feraligatr', 'Feraligatr (Shadow)', 'Feraligatr shadow', 'Shadow-Feraligatr', '(Shadow) Feraligatr'])('%s finds the species', (typed) => {
    expect(findSpecies(typed)?.id).toBe('feraligatr');
    expect(searchScored(typed)[0].s.id).toBe('feraligatr');
    expect(splitShadow(typed).shadow).toBe(true);
  });
  it('keeps a form named with it', () => expect(findSpecies('Shadow Ninetales (Alolan)')?.id).toBe('ninetales_alolan'));
  it("also in the game language's own word", () => {
    expect(findSpecies('Crypto Feraligatr')).toBeUndefined();
    setShadowWord('crypto');
    expect(findSpecies('Crypto Feraligatr')?.id).toBe('feraligatr');
    expect(findSpecies('Shadow Feraligatr')?.id).toBe('feraligatr');
  });
  it('changes no species name', () => {
    for (const s of PICKABLE) expect(splitShadow(s.name)).toEqual({ name: s.name, shadow: false });
  });
});
