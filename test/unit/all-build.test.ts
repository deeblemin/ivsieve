/** Between the rules and the strings of a setup for all species: how numbers are dealt out to pastes, and which are dealt out anew when
 * an exception changes. The workers' part is made up here where only the page's is tested. */
import { describe, expect, it } from 'vitest';
import { runAll, type AllResult, type AllTask, type Build, type Built } from '../../src/app/all/job';
import { solveAll } from '../../src/app/all/solve';
import { asksOf, type AllState } from '../../src/app/all/wants';
import { wordsFor } from '../../src/app/i18n';
import { allPart, migrate, rule, type AllPart, type Target } from '../../src/app/state';
import { RANKINGS } from '../../src/data/rankings';
import { dexInfo } from '../../src/data';
import type { Need } from '../../src/engine/many';
import { plain } from '../../src/engine/levels';
import { compile } from '../../src/engine/simulate';
import { ALL_IVS } from '../../src/engine/stats';

const need = (dex: number, keeps: (iv: readonly number[]) => boolean, weight = 1): Need => ({ dex, keep: Uint8Array.from(ALL_IVS, (iv) => +keeps(iv)), weight });
const lowAttack = ([a, d, h]: readonly number[]) => a === 0 && d === 15 && h === 15, highAttack = ([a, d, h]: readonly number[]) => a === 15 && d === 0 && h === 0;
/** Keeps something in nearly every box, in no pattern a few boxes could cover. */
const scattered = (dex: number) => ([a, d, h]: readonly number[]) => (a * 7 + d * 11 + h * 13 + dex) % 17 === 0 && (Math.ceil(a / 5) + Math.ceil(d / 5) + Math.ceil(h / 5) + dex) % 2 === 0;
const built = (needs: Need[], room: number, more: Partial<Build> = {}): Built => runAll({ kind: 'many', needs, count: 1, options: { room, megaTerm: '' }, ...more }).built!;
const where = (b: Built) => b.pastes.map((p) => p.dexes);

describe('dealing numbers out to pastes', () => {
  it('uses more pastes when one is too short for all, each number in one of them, and none is over the length', () => {
    const needs = Array.from({ length: 24 }, (_, i) => need(i * 3 + 1, i % 2 ? lowAttack : highAttack)), all = needs.map((x) => x.dex);
    expect(where(built(needs, 2000))).toEqual([all]);
    const b = built(needs, 95);
    expect(b.pastes.length).toBeGreaterThan(1);
    expect(b.out).toEqual([]);
    expect(where(b).flat().sort((x, y) => x - y)).toEqual(all);
    for (const p of b.pastes) expect(p.length).toBeLessThanOrEqual(95);
    expect(b.groups.map(([d, k]) => b.pastes[k].dexes.includes(d))).toEqual(all.map(() => true));
    expect(runAll({ kind: 'sure', texts: b.pastes.map((p) => p.text), needs, never: [2] }).wrong).toEqual([]);
  });
  it('leaves out only a number that is too long by itself, not those it was dealt out with', () => {
    const needs = [need(1, lowAttack), need(4, scattered(4)), need(7, lowAttack), need(10, lowAttack), need(13, lowAttack), need(16, lowAttack), need(19, lowAttack)];
    const b = built(needs, 90);
    expect(b.out).toEqual([4]);
    expect(where(b).flat().sort((x, y) => x - y)).toEqual([1, 7, 10, 13, 16, 19]);
    expect(b.pastes.length).toBeLessThanOrEqual(3); // halved, not taken apart one by one
  });
  it('leaves those settled before where they are, and puts each new one where it loses least', () => {
    const needs = [1, 2, 3, 4, 5, 6, 7, 8].map((d) => need(d, d % 2 ? lowAttack : highAttack));
    // Settled the other way round, and not by what they keep: 2 sits with the odd ones.
    const from: [number, number][] = [[1, 5], [3, 5], [2, 5], [4, 0], [6, 0]], b = built(needs, 2000, { from });
    expect(where(b)).toEqual([[1, 2, 3, 5, 7], [4, 6, 8]]);
    expect(b.groups.filter(([, k]) => k === 1).map(([d]) => d)).toEqual([4, 6, 8]);
    expect(b.out).toEqual([]);
    // Nothing new: as it was.
    expect(where(built(needs.slice(0, 2), 2000, { from: [[1, 0], [2, 1]] }))).toEqual([[1], [2]]);
  });
  it('gives a paste that is full already nothing more', () => {
    const many = Array.from({ length: 24 }, (_, i) => need(i * 3 + 1, i % 2 ? lowAttack : highAttack));
    const b = built([...many, need(2, lowAttack), need(5, lowAttack)], 95, { from: [...many.map((x): [number, number] => [x.dex, 0]), [2, 1]] });
    expect(b.pastes.length).toBeGreaterThan(2); // that one doesn't fit any more, so it is taken apart
    expect(where(b)).toContainEqual([2, 5]);
  });
  it('counts what is left as a share of the catches there are, by how often each species is caught', () => {
    const nothing = built([need(1, () => false)], 2000);
    expect(nothing.left).toBe(0);
    const most = ([a]: readonly number[]) => a > 0, some = built([need(1, lowAttack), need(4, most)], 2000).left, rare = built([need(1, lowAttack), need(4, most, 0.01)], 2000).left, one = built([need(1, lowAttack)], 2000).left;
    expect(some).toBeGreaterThan(0);
    expect(some).toBeLessThan(0.6);
    expect(Math.abs(rare - one)).toBeLessThan(Math.abs(some - one));
  });
  it('writes strings that take everything else of each', () => {
    const b = built([need(1, lowAttack), need(4, highAttack)], 2000), takes = (dex: number, iv: [number, number, number]) => b.pastes.some((p) => compile(p.text)(plain(dex, dexInfo(dex), iv, 20)));
    expect([takes(1, [0, 15, 15]), takes(1, [7, 7, 7]), takes(4, [15, 0, 0]), takes(4, [7, 7, 7]), takes(7, [7, 7, 7])]).toEqual([false, true, false, true, false]);
  });
});

describe('when an exception changes', () => {
  /** Workers that deal by number, and keep as many IVs as the rule says: what matters here is what they are asked. */
  function workers() {
    const many: Extract<AllTask, { kind: 'many' }>[] = [], sure: Extract<AllTask, { kind: 'sure' }>[] = [];
    const one = (t: AllTask): AllResult => {
      if (t.kind === 'keep') return { kept: t.asked.map(({ spreads }) => { const k = new Uint8Array(4096); for (const s of spreads) if ('n' in s) k.fill(1, 0, s.n); return k; }) };
      if (t.kind === 'sure') { sure.push(t); return { wrong: [] }; }
      many.push(t);
      const sorted = t.needs.filter((x) => x.dex !== 7), half = (k: number) => sorted.filter((x) => x.dex % 2 === k).map((x) => x.dex);
      return { built: { pastes: [0, 1].map((k) => ({ dexes: half(k), text: half(k).join(), length: 1 })), left: 0, out: [7], groups: sorted.map((x): [number, number] => [x.dex, x.dex % 2]) } };
    };
    return { many, sure, run: async (tasks: AllTask[]) => tasks.map(one) };
  }
  const st = (targets: Target[] = [], all: Partial<AllPart> = {}): AllState => migrate({ catchDays: 30, targets, all: { ...allPart(), ...all } }) as AllState;
  const ex = (species: string, more: Partial<Target> = {}): Target => ({ species, family: false, rules: [{ ...rule('great'), topN: '7' }], ...more });
  const solve = (s: AllState, w: ReturnType<typeof workers>, t: object = {}) => solveAll(s, RANKINGS, { guards: ['!shiny', 'mega0'], own: [], extraTerms: ['age0-29'], maxLen: 5000, words: wordsFor('english'), ...t }, w.run);
  const settled = (w: ReturnType<typeof workers>) => { const { from, needs } = w.many.at(-1)!, had = new Set(from!.map(([d]) => d)); return needs.map((x) => x.dex).filter((d) => d !== 7 && !had.has(d)); };

  it('only its own numbers are dealt out again, and the rest is worked out once for the same rules', async () => {
    const w = workers();
    await solve(st(), w);
    expect(w.many).toHaveLength(1);
    expect(w.many[0].from).toBeUndefined();
    await solve(st([ex('medicham')]), w);
    expect(w.many).toHaveLength(3); // without the exceptions, then with them
    expect(w.many[1].from).toBeUndefined();
    expect(settled(w)).toEqual([308]);
    expect(w.many[2].from!.every(([d, k]) => k === d % 2)).toBe(true);
    await solve(st([ex('medicham'), ex('azumarill', { how: 'none' })]), w);
    expect(w.many).toHaveLength(4);
    expect(settled(w)).toEqual([184, 308]);
    await solve(st([ex('medicham')], { leagues: ['great'] }), w); // other rules
    expect(w.many).toHaveLength(6);
  });
  it('a number that keeps other 3-star ones than before is one of them, and one that keeps the same is not', async () => {
    const w = workers(), { stars } = asksOf(st(), RANKINGS);
    expect([stars.get(445), stars.has(184)]).toEqual([true, false]);
    await solve(st([ex('garchomp', { how: undefined, rules: [], stars: 'attack' }), ex('azumarill', { rules: [], stars: false })]), w);
    expect(settled(w)).toEqual([443, 444, 445]);
    await solve(st([ex('azumarill', { rules: [], stars: true })]), w);
    expect(settled(w)).toEqual([183, 184, 298]);
    // The very rule it has anyway.
    await solve(st([ex('medicham', { rules: [{ ...rule('great'), topN: '100' }] })]), w);
    expect(settled(w)).toEqual([]);
  });
  it('a paste leaves room for what every paste ends with, in the words of the game', async () => {
    const w = workers(), asks = async (t: object) => { await solve(st(), w, t); return w.many.at(-1)!.options; };
    const plainest = await asks({ guards: [], extraTerms: [] });
    expect([plainest.room, plainest.megaTerm, plainest.words!.mega]).toEqual([5000, '', 0]);
    const usual = await asks({ guards: ['!shiny', 'mega0', '!shadow'], extraTerms: ['age0-29'], own: ['!trade', '!buddy'] });
    expect([usual.room, usual.megaTerm, usual.words!.mega]).toEqual([5000 - '&age0-29&!shiny&!shadow&!trade&!buddy'.length, 'mega0', 5]);
    expect(usual.words!.forms).toMatchObject({ alola: 5 });
    // Where Shadow ones are sorted, the term must let those through as well.
    expect((await asks({ guards: ['mega0'] })).megaTerm).toBe('mega0,shadow');
    const words = wordsFor('german'), german = await asks({ guards: ['!shiny'], extraTerms: ['age0-29'], words });
    expect(german.room).toBe(5000 - `&${words.age}0-29&!${words.shiny}`.length);
    expect(german.words).toMatchObject({ attack: words.attack.length, defense: words.defense.length, hp: words.hp.length });
  });
  it('a check that gives no answer is as bad as one that finds a keeper', async () => {
    const w = workers(), o = await solveAll(st(), RANKINGS, { guards: [], own: [], extraTerms: [], maxLen: 5000, words: wordsFor('english') }, async (tasks) => (tasks[0]?.kind === 'sure' ? tasks.map((_, i) => (i ? { wrong: [] } : {})) : w.run(tasks)));
    expect(o.wrong).toEqual(['the check gave no answer']);
  });
  it('one that is left alone is dealt out to no paste, and the check has it among those never to be selected', async () => {
    const w = workers(), o = await solve(st([ex('medicham', { how: 'leave' })]), w);
    expect(w.many.at(-1)!.needs.map((x) => x.dex)).not.toContain(308);
    expect(w.sure.flatMap((t) => t.never)).toContain(308);
    expect(w.sure.flatMap((t) => t.needs).map((x) => x.dex)).not.toContain(308);
    expect(o.pieces.flatMap((p) => p.dexes)).not.toContain(308);
    expect(o.pieces[0].text).toMatch(/&age0-29&!shiny$/);
  });
  it('every number is checked once: those the strings sort by what they keep, all others as never to be selected', async () => {
    const w = workers(), o = await solve(st(), w), sorted = w.sure.flatMap((t) => t.needs.map((x) => x.dex)), never = w.sure.flatMap((t) => t.never);
    expect(sorted.sort((a, b) => a - b)).toEqual(o.pieces.flatMap((p) => p.dexes).sort((a, b) => a - b));
    expect(new Set([...sorted, ...never]).size).toBe(sorted.length + never.length);
    expect(never).toEqual(expect.arrayContaining([7, 150]));
    expect(o.out).toEqual([7]);
    for (const t of w.sure) expect(t.texts).toEqual(o.pieces.map((p) => p.core));
  });
});

/** Only 0/15/15. */
const lowAttackOnly = (iv: readonly number[]) => +lowAttack(iv);
it('the last check finds any IV that must stay, 3-star ones and numbers no string is for included', () => {
  const check = (texts: string[], needs: { dex: number; keep: Uint8Array; stars?: true | 'attack' }[], never: number[] = []) => runAll({ kind: 'sure', texts, needs, never }).wrong!;
  const none = new Uint8Array(4096), one = Uint8Array.from(ALL_IVS, lowAttackOnly);
  expect(check(['184&0*'], [{ dex: 184, keep: none }])).toEqual([]);
  expect(check(['184&3*'], [{ dex: 184, keep: none }])).toEqual([]);
  expect(check(['184&3*'], [{ dex: 184, keep: none, stars: true }]).join()).toContain('#184');
  expect(check(['184&3*'], [{ dex: 184, keep: none, stars: 'attack' }]).join()).toContain('#184');
  expect(check(['184&3*&0-3attack'], [{ dex: 184, keep: none, stars: 'attack' }])).toEqual([]); // 15 Attack is the fifth step of it
  expect(check(['184&0attack'], [{ dex: 184, keep: one }]).join()).toContain('#184');
  expect(check(['184&1-4attack'], [{ dex: 184, keep: one }])).toEqual([]);
  expect(check(['150,184&0*'], [{ dex: 184, keep: none }], [150]).join()).toContain('#150, which no string is for');
});
