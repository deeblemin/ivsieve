/** Setups for all species where all of a species stays: no box is left to be outside of, and a blank term ("!183,") must never be written. */
import { expect, it } from 'vitest';
import { runAll, type Built } from '../../src/app/all/job';
import type { Need } from '../../src/engine/many';
import { compile } from '../../src/engine/simulate';

const need = (dex: number, keeps: (iv: number) => boolean, more: Partial<Need> = {}): Need => ({ dex, keep: Uint8Array.from({ length: 4096 }, (_, i) => +keeps(i)), weight: 1, ...more });
const all = () => true, hundo = (i: number) => i === 4095;
const built = (needs: Need[]): Built => runAll({ kind: 'many', needs, count: 1, options: { room: 4000, megaTerm: 'mega0' } }).built!;

it('leaves out a species by its number alone when all of it stays', () => {
  const { pastes } = built([need(183, all), need(16, hundo), need(19, hundo)]);
  expect(pastes).toHaveLength(1);
  expect(pastes[0].text.split('&')).toContain('!183');
  expect(pastes[0].text).not.toMatch(/,(&|$)|&&/);
  expect(pastes[0].length).toBe(pastes[0].text.length);
});
it('does so too when its 3-star ones stay for raids and its rules keep the rest', () => {
  const threeStars = (i: number) => { const sum = (i >> 8) + ((i >> 4) & 15) + (i & 15); return sum > 36 && sum < 45; };
  const { pastes } = built([need(183, (i) => !threeStars(i), { stars: true }), need(16, hundo), need(19, hundo)]);
  expect(pastes[0].text.split('&')).toContain('!183');
});
it('has no paste when everything stays', () => {
  expect(built([need(183, all), need(16, all)])).toMatchObject({ pastes: [], out: [] });
});
it('reads a blank term as an error, as little is known of what the game does with one', () => {
  for (const text of ['183&!183,', '183,,184', '183&!', ',183']) expect(() => compile(text), text).toThrow(/not modelled/);
});
