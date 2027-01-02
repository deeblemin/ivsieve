// @vitest-environment jsdom
/** What a setup for all species keeps of each number whatever it is ranked for, how the rules reach the workers, and what its strings end with. */
import { describe, expect, it } from 'vitest';
import { runAll, type AllTask } from '../../src/app/all/job';
import { asked, becomes, collected, isFirst, megaForms } from '../../src/app/all/keep';
import { needsOf, pasteCount, solveAll } from '../../src/app/all/solve';
import { asksOf, type AllState } from '../../src/app/all/wants';
import { wordsFor } from '../../src/app/i18n';
import { byId } from '../../src/app/plan';
import { allPart, migrate, rule, type AllPart, type Target } from '../../src/app/state';
import { RANKINGS, type Rankings } from '../../src/data/rankings';
import { functionalHundos } from '../../src/engine/keepers';
import { ivIndex } from '../../src/engine/stats';

const none = { keepHundo: false, keepFunctional: false, keepNundo: false };
const st = (all: Partial<AllPart> = {}, more: object = {}): AllState => migrate({ targets: [], catchDays: 30, all: { ...allPart(), ...all }, ...more }) as AllState;
const DATA: Rankings = { ...RANKINGS, open: { great: [['azumarill', 95], ['medicham', 90]], ultra: [], master: [], little: [] }, mega: {}, cups: [], unranked: [], raid: { types: {}, megas: {} } };
const run = async (tasks: AllTask[]) => tasks.map(runAll);

describe('what stays whatever it is ranked for', () => {
  it('is hundos, nundos and functional hundos, each only where chosen', () => {
    expect(collected(184, none)).toEqual([]);
    expect(collected(184, { ...none, keepHundo: true })).toEqual([ivIndex([15, 15, 15])]);
    expect(collected(184, { ...none, keepNundo: true })).toEqual([ivIndex([0, 0, 0])]);
  });
  it('counts a functional hundo for each species it can become, at either of the two highest levels, and never the hundo itself', () => {
    const only = { ...none, keepFunctional: true };
    for (const [dex, ids] of [[184, ['azumarill']], [183, ['azumarill', 'marill']], [281, ['gardevoir', 'gallade', 'kirlia']]] as const) {
      const want = new Set(ids.flatMap((id) => [50, 51].flatMap((L) => functionalHundos(byId.get(id)!.base, L))).map(ivIndex));
      want.delete(ivIndex([15, 15, 15]));
      expect(new Set(collected(dex, only)), String(dex)).toEqual(want);
      expect(collected(dex, only)).toEqual(collected(dex, only)); // the second time from memory
    }
    expect(collected(184, only).length).toBeGreaterThan(0);
  });
  it('knows all a number can become, and what it is when it is the first of its line', () => {
    expect(becomes(280).map((s) => s.id).sort()).toEqual(['gallade', 'gardevoir', 'kirlia', 'ralts']);
    expect(becomes(282).map((s) => s.id)).toEqual(['gardevoir']);
    expect(becomes(99999)).toEqual([]);
    expect([280, 281, 282, 475].map(isFirst)).toEqual([true, false, false, false]);
  });
  it('asks for a term against Mega Evolved ones only for a number with a Mega, and lets its forms without one through', () => {
    expect([184, 308, 26].map(megaForms)).toEqual([[], [[]], [['alola']]]);
  });
});

describe('the rules, as the workers take them', () => {
  it('read a number left blank as none, and a fraction as the whole number below', () => {
    const top = (r: object) => asked('azumarill', [{ ...rule('great'), ...r }]).spreads[0];
    expect(top({ topN: '20.9', topAtkMin: '' })).toMatchObject({ cap: 1500, n: 20, minAtk: 0 });
    expect(top({ topN: '', topAtkMin: '5' })).toMatchObject({ n: 0, minAtk: 5 });
    expect(top({ topN: '-3' })).toMatchObject({ n: 0 });
    expect(top({ mode: 'stats', atkMin: '12' })).toHaveProperty('spec');
    expect(asked('no-such-one', [rule('great')]).bases).toEqual([]);
  });
  it('by stat limits keep what the limits say', () => {
    const keep = runAll({ kind: 'keep', asked: [asked('azumarill', [{ ...rule('great'), mode: 'stats', atkMin: '999' }]), asked('azumarill', [{ ...rule('great'), mode: 'stats' }]), asked('azumarill', [{ ...rule('great'), topN: '0' }])] }).kept!;
    expect(keep.map((k) => k.reduce((a, b) => a + b, 0))).toEqual([0, 4096, 0]);
  });
});

describe('what each number keeps', () => {
  it('weighs what evolves less than what is found in the wild, and lists the same from memory', async () => {
    const needs = await needsOf(st(), DATA, run), of = (dex: number) => needs.find((x) => x.dex === dex)!;
    expect([183, 184, 298, 307, 308].map((d) => of(d).weight)).toEqual([0.3, 0.3, 1, 1, 0.3]);
    expect(await needsOf(st(), DATA, async (tasks) => { expect(tasks).toEqual([]); return []; })).toEqual(needs);
  });
  it('comes to the one that only evolves into it during an event', () => {
    const wants = asksOf(st(), { ...DATA, open: { ...DATA.open, great: [['mr_rime', 90]] } }).wants;
    expect(wants.map((w) => w.dexes)).toEqual([expect.arrayContaining([866])]);
  });
});

it('a setup has a paste more for each hundred exceptions, up to four more', () => {
  const count = (k: number, pastes: AllPart['pastes'] = 'usual', len = 5000) => pasteCount({ all: { ...allPart(), pastes }, targets: Array.from({ length: k }, (): Target => ({ species: 'azumarill', family: true, rules: [] })) }, len);
  expect([0, 99, 100, 199, 200, 400, 900].map((k) => count(k))).toEqual([6, 6, 7, 7, 8, 10, 10]);
  expect([count(0, 'fewer'), count(0, 'usual', 30_000), count(100, 'usual', 30_000), count(0, 'usual', 100_000)]).toEqual([3, 1, 2, 1]);
});

it("every string ends with the days, the protections and then the player's own terms", async () => {
  const terms = { guards: ['!shiny', 'mega0', '!favorite'], own: ['!traded', '!#old'], extraTerms: ['age0-29'], maxLen: 5000, words: wordsFor('english') };
  const { pieces, wrong } = await solveAll(st(), DATA, terms, run);
  expect(wrong).toEqual([]);
  expect(pieces.length).toBeGreaterThan(0);
  for (const p of pieces) { expect(p.text).toBe(`${p.core}&!traded&!#old`); expect(p.core).toMatch(/&age0-29&!shiny&!favorite$/); }
  const bare = await solveAll(st(), DATA, { ...terms, guards: [], own: [], extraTerms: [] }, run);
  for (const p of bare.pieces) { expect(p.text).toBe(p.core); expect(p.text).not.toMatch(/&$|&&/); }
});
