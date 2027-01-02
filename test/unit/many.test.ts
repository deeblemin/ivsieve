/** The strings for all species, for made-up species with made-up stats, so that no change of the rankings or the game's stats changes them.
 * Players keep their strings as favorites and compare them with the page's, so a change that isn't meant to alter them must not. */
import { expect, it } from 'vitest';
import { runAll, type Built } from '../../src/app/all/job';
import { starKept, digit, stars as starsOf } from '../../src/engine/appraisal';
import { topKeeperSet } from '../../src/engine/keepers';
import { ManyBuilder, leftIn, sorted, type ManyOptions, type Need } from '../../src/engine/many';
import { ALL_IVS } from '../../src/engine/stats';

const needs: Need[] = Array.from({ length: 36 }, (_, i) => {
  const base = { atk: 90 + ((i * 37) % 190), def: 80 + ((i * 53) % 170), hp: 100 + ((i * 29) % 160) }, keep = new Uint8Array(4096);
  const best = (cap: number, n: number) => topKeeperSet(base, cap, 50, false, n, 'product').forEach((k, j) => { if (k) keep[j] = 1; });
  if (i % 3) best(1500, 20); else { best(1500, 40); best(2500, 20); }
  keep[4095] = 1;
  return { dex: 3 + i * 5, keep, weight: i % 4 ? 1 : 0.3, stars: i % 7 === 1 ? true : i % 7 === 4 ? 'attack' : undefined, mega: i % 9 === 2 ? [[]] : i === 15 ? [['alola'], ['galar']] : undefined };
});
/** As long as some language's, which has no word of its own for "galar". */
const words = { attack: 7, defense: 12, hp: 4, mega: 12, forms: { alola: 9 } };
const other = (text: string) => text.replaceAll('attack', 'angriff').replaceAll('defense', 'verteidigung').replaceAll('hp', 'kpkp').replaceAll('alola', 'alolaform');
const built = (count: number, options: ManyOptions, of = needs, from?: [number, number][]): Built => runAll({ kind: 'many', needs: of, count, options, from }).built!;
const mega = { megaTerm: 'mega0,shadow', words };
const keepsAnd = (of: Need[], ...ivs: number[]) => of.map((x) => { const keep = new Uint8Array(4096); for (const i of ivs) keep[i] = 1; return { ...x, keep }; });
const few = keepsAnd(needs, 4095), nearlyFew = needs.map((x, i) => keepsAnd([x], 4095, ...(i % 3 ? [i % 3 === 1 ? 255 : 240] : []))[0]);

const CASES: [string, () => Built][] = [
  ['one long paste', () => built(1, { room: 5000, ...mega })],
  ['one short paste', () => built(1, { room: 1200, ...mega })],
  ['two', () => built(2, { room: 900, ...mega })],
  ['three, too short for so many', () => built(3, { room: 600, ...mega })],
  ['in English, with no term for Megas', () => built(2, { room: 700, megaTerm: '' })],
  ['no room for some', () => built(3, { room: 190, megaTerm: '' })],
  ['the same little kept of each: one does as well as three', () => built(3, { room: 900, megaTerm: '' }, few)],
  ['a little that differs: one still does', () => built(3, { room: 900, megaTerm: '' }, nearlyFew)],
  ['four new ones among those settled before', () => built(2, { room: 900, ...mega }, needs, built(2, { room: 900, ...mega }).groups.filter(([d]) => d % 4 !== 3))],
];
it('the strings are the same as before', async () => {
  const text = CASES.map(([name, run]) => { const b = run(); return [`# ${name}: ${(b.left * 100).toFixed(3)}% left${b.out.length ? `, without ${b.out.join()}` : ''}`, ...b.pastes.map((p) => p.text)].join('\n'); }).join('\n\n');
  // Meant to change them? Run this test with -u, and see that less is left, or why more is.
  await expect(`${text}\n`).toMatchFileSnapshot('many-strings.txt');
}, 30_000);
it('a paste is as long in the language of the game as it says, and no longer than there is room for', () => {
  for (const [count, room] of [[1, 1200], [3, 600]]) for (const p of built(count, { room, ...mega }).pastes) {
    expect(p.length).toBe(other(p.text).length);
    expect(p.length).toBeLessThanOrEqual(room);
    expect(p.length).toBeGreaterThan(room * 0.9); // what room there is gets used
  }
});
it('the share left is what the strings leave of catches as likely as wild, weather boosted and raid ones are', () => {
  const [a, b] = [needs[1], needs[2]].map(sorted), options = { room: 2000, megaTerm: '' }, p = new ManyBuilder(options).paste([a, b])!;
  /** By the strings' own rule, IV by IV: a catch stays when its appraisal is one left out for all, or one some keeper of its species has. */
  const box = (iv: readonly number[]) => [...iv.map(digit), starsOf(iv as never)].join();
  const likely = (iv: readonly number[]) => 0.6 / 16 ** 3 + (Math.min(...iv) >= 4 ? 0.25 / 12 ** 3 : 0) + (Math.min(...iv) >= 10 ? 0.15 / 6 ** 3 : 0);
  let left = 0;
  const shared = new Set<string>();
  for (const s of [a, b]) for (const c of s.kept) if (p.shared[c]) ALL_IVS.forEach((iv, i) => { if (s.need.keep[i] && sorted({ ...s.need, keep: new Uint8Array(4096).fill(1, i, i + 1) }).kept.includes(c)) shared.add(box(iv)); });
  for (const { need } of [a, b]) {
    const own = new Set<string>();
    ALL_IVS.forEach((iv, i) => { if (need.keep[i] && !starKept(need.stars, digit(iv[0]), starsOf(iv))) own.add(box(iv)); });
    ALL_IVS.forEach((iv, i) => { if (need.keep[i] || own.has(box(iv)) || shared.has(box(iv)) || starKept(need.stars, digit(iv[0]), starsOf(iv))) left += likely(iv) * need.weight; });
  }
  expect(leftIn([a, b], p.shared)).toBeCloseTo(left, 9);
});
