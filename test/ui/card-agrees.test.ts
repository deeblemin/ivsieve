// @vitest-environment jsdom
/** What one card says about its keepers is what the strings protect, also where another card on the list adds to them. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot, settle, type } from './setup';
import { encodeState, example, rule, type State } from '../../src/app/state';
import { plan } from '../../src/app/plan';

// During some events Pikachu can become Raichu (Alolan), so the Raichu card also keeps the Pikachu that would be good ones.
const state: State = { ...example(), targets: ['raichu', 'raichu_alolan', 'azumarill'].map((species) => ({ species, family: true, rules: [rule('great')] })) };

beforeAll(async () => { await boot(`#s=${encodeState(state)}`); await settle(); }, 60_000);

describe('one card of a list', () => {
  it('has the same keepers worked out alone as with the rest', () => {
    const all = plan(state).targets;
    state.targets.forEach((_, i) => {
      const one = plan(state, i);
      expect(one.targets[i]).toEqual(all[i]);
      expect(one.entries).toHaveLength(1);
    });
  });
  it('calls an IV kept for another card a keeper', async () => {
    const alone = plan({ ...state, targets: [state.targets[0]] }).targets[0]!;
    const added = [...plan(state).targets[0]!.why.keys()].find((iv) => !alone.why.has(iv))!;
    expect(added).toBeDefined();
    if ($('[data-toggle="0"]')?.getAttribute('aria-expanded') === 'false') $('[data-toggle="0"]').click();
    added.split('/').forEach((v, j) => type($<HTMLInputElement>(`[data-iv="0-${j}"]`), v));
    await settle();
    expect($('[data-ivout="0"]').textContent).toMatch(/^Keeper \(Raichu \(Alolan\), Great/);
  });
});
