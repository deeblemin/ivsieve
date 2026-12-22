// @vitest-environment jsdom
/** The page says when the strings can't select a species at all, and offers "earlier evolutions" only where there are some to cover. */
import { beforeAll, expect, it } from 'vitest';
import { $, $$, boot } from './setup';
import { encodeState, example, rule } from '../../src/app/state';

beforeAll(async () => {
  const targets = ['gourgeist_super', 'registeel', 'marowak_alolan', 'marowak'].map((species) => ({ species, family: true, rules: [rule('great')] }));
  await boot(`#s=${encodeState({ ...example(), targets })}`);
}, 60_000);

it('names the protection that stops the strings selecting Super Size Gourgeist', () => {
  expect($('#result').textContent).toContain("These strings can't select any Gourgeist (Super): every one is XXL, and you protect XXL Pokémon.");
});

it('shows the earlier-evolutions box only for species with an earlier stage the strings can match', () => {
  const box = (i: number) => $$(`.card[data-i="${i}"] input[data-k="family"]`).length;
  expect([box(0), box(1), box(2), box(3)]).toEqual([1, 0, 0, 1]); // Gourgeist: Pumpkaboo; Registeel: none; Alolan Marowak: no Alolan Cubone; Marowak: Cubone
});
