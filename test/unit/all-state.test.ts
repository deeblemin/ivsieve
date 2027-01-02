/** The part of a setup for all species that a link or the storage brings: anything can be in it, and only what makes sense gets in. */
import { describe, expect, it } from 'vitest';
import { allPart, decodeState, encodeState, example, MAX_EXCEPTIONS, migrate, readCompact, SCHEMA, type AllPart } from '../../src/app/state';

const clean = (all: unknown): AllPart | undefined => migrate({ targets: [], all }).all;

describe('the part for all species', () => {
  it('has the usual choice for whatever is missing or is no choice', () => {
    for (const all of [{}, [], { leagues: 'great', cups: 'a', megas: 'yes', amount: 'all', own: 5, raid: 7, raidAttack: 1, sort: 'legendary', pastes: 2 }, { own: 'x', leagues: null, cups: { 0: 'a' } }]) expect(clean(all)).toEqual(allPart());
    for (const all of [null, 0, 'x', true, undefined]) expect(clean(all)).toBeUndefined(); // not one for all species then
  });
  it('takes each choice there is', () => {
    const all = { ...allPart(), leagues: ['little', 'great'], cups: ['a-1500', 'b'], megas: false, amount: 'own', own: { species: '1', top: '2', master: '3', rest: '4', score: '5', near: '6' }, raid: '5', raidAttack: true, sort: ['legendary', 'ultrabeast'], pastes: 'fewer' };
    expect(clean(all)).toEqual(all);
    expect(clean({ megas: true })!.megas).toBe(true);
  });
  it('lists leagues in their own order and cups by name, each once, at most 100, and none that is no name of one', () => {
    expect(clean({ leagues: ['master', 'nope', 'great', 'great'] })!.leagues).toEqual(allPart().leagues.filter((l) => l === 'great' || l === 'master'));
    expect(clean({ cups: ['b', 'a', 'b', 'C', '', 5, null, '<b>', 'x'.repeat(61)] })!.cups).toEqual(['a', 'b']);
    const many = clean({ cups: Array.from({ length: 150 }, (_, i) => `c${String(i).padStart(3, '0')}`).reverse() })!.cups;
    expect([many.length, many[0], many[99]]).toEqual([100, 'c000', 'c099']);
  });
  it("cuts the player's numbers short, and reads ones that aren't written as text", () => {
    expect(clean({ own: { species: 50, top: '1'.repeat(40), master: null, rest: {}, score: true } })!.own).toEqual({ ...allPart().own, species: '50', top: '1'.repeat(12) });
  });
});

describe('exceptions', () => {
  const one = (t: object, all: unknown = {}) => migrate({ all, targets: [t] }).targets[0];
  it('have what to do and their 3-star ones only in a setup for all species, and only as there is to choose', () => {
    expect(one({ species: 'x', how: 'none', stars: 'attack', rules: [] })).toMatchObject({ how: 'none', stars: 'attack' });
    expect(one({ species: 'x', how: 'leave', stars: false, rules: [] })).toMatchObject({ how: 'leave', stars: false });
    for (const t of [one({ species: 'x', how: 'rules', stars: 'yes', rules: [] }), one({ species: 'x', how: 'none', stars: true, rules: [] }, null)]) { expect(t).not.toHaveProperty('how'); expect(t).not.toHaveProperty('stars'); }
  });
  it('stop at the most one setup holds, which is said in their own words', () => {
    const t = (k: number) => Array.from({ length: k }, () => ({ species: 'azumarill', rules: [] })), said: string[] = [];
    expect(migrate({ all: {}, targets: t(MAX_EXCEPTIONS) }, said).targets).toHaveLength(MAX_EXCEPTIONS);
    expect(said).toEqual([]);
    expect(migrate({ all: {}, targets: t(MAX_EXCEPTIONS + 1) }, said).targets).toHaveLength(MAX_EXCEPTIONS);
    expect(said.join()).toMatch(/^This link had \d+ exceptions, more than the [\d,]+ one setup holds/);
  });
  it('may be none at all there, while picked species always have a card', () => {
    expect(migrate({ all: {}, targets: [] }).targets).toEqual([]);
    expect(migrate({ all: {} }).targets).toEqual([]);
    expect(migrate({ targets: [] }).targets).toHaveLength(1);
  });
});

it('a link for all species brings back what made it, and one cut to nothing for it the usual choices', () => {
  const st = migrate({ ...example(), targets: [{ species: 'azumarill', how: 'none', rules: [] }], catchDays: 30, all: { ...allPart(), leagues: ['great'], raid: 'none', cups: ['a'] } });
  expect(decodeState(encodeState(st))).toEqual(st);
  expect(readCompact(SCHEMA, { all: {} }).all).toEqual(allPart());
  expect(readCompact(SCHEMA, { all: { raid: 'none' } }).all).toEqual({ ...allPart(), raid: 'none' });
  for (const all of [0, 'x', null]) expect(readCompact(SCHEMA, { all }).all).toBeUndefined();
});
