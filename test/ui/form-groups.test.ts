// @vitest-environment jsdom
/** A species whose forms the search can't tell apart: explained under the box, and checked form by form. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot, settle, type } from './setup';
import { encodeState, example, rule } from '../../src/app/state';

beforeAll(async () => {
  await boot(`#s=${encodeState({ ...example(), targets: [{ species: 'giratina_altered', family: false, rules: [rule('ultra')] }] })}`);
  await settle();
}, 60_000);

describe('forms picked together', () => {
  it('names both forms and explains how the spreads apply', () => {
    expect($<HTMLInputElement>('#sp-0').value).toBe('Giratina (Altered & Origin)');
    expect($('[data-fam="0"]').textContent).toMatch(/^The game's search can't tell Giratina \(Altered\) and Giratina \(Origin\) apart, so they're sorted together\. Each spread below is ranked for each form/);
  });
  it("reports one Pokémon's IVs for each form", async () => {
    for (const [j, v] of ['15', '15', '15'].entries()) type($(`[data-iv="0-${j}"]`), v);
    await settle();
    const out = $('[data-ivout="0"]').textContent!;
    expect(out).toMatch(/Giratina \(Altered\) Ultra/);
    expect(out).toMatch(/Giratina \(Origin\) Ultra/);
  });
});
