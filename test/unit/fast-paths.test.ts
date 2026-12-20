// The faster code paths must give exactly what the straightforward versions they replaced gave.
import { describe, expect, it } from 'vitest';
import { ALL_IVS, ALL_LEVELS, CPMS, cellsOfBox, coverCells, cpOf, hpOf, ivIndex, statTable, type Box, type Cell } from '../../src/engine';
import { attempt, better, configsFor, optimize, type OptimizeInput, type Outcome } from '../../src/app/optimize';
import { plan } from '../../src/app/plan';
import { example, guardsFor, rule, type League, type State } from '../../src/app/state';
import { SPECIES } from '../../src/data';
import { prng } from '../helpers';

/** The original cover: text keys, every box tried, maximal boxes by pairwise containment. */
function referenceCover(keeperCells: Iterable<Cell>, dims: number): Box[] {
  const key = (c: Cell) => c.join(',');
  const RANGES: [number, number][] = [];
  for (let a = 0; a < 5; a++) for (let b = a; b < 5; b++) RANGES.push([a, b]);
  const keep = new Set<string>();
  for (const c of keeperCells) keep.add(key(c));
  if (!keep.size) return [];
  const candidates: { box: Box; cells: string[] }[] = [];
  const idx = new Array(dims).fill(0);
  for (let more = true; more; ) {
    const box = idx.map((i) => RANGES[i]);
    const cells = cellsOfBox(box).map(key);
    if (cells.every((k) => keep.has(k))) candidates.push({ box, cells });
    let d = 0;
    while (d < dims && ++idx[d] === RANGES.length) idx[d++] = 0;
    more = d < dims;
  }
  const contains = (a: Box, b: Box) => a.every(([lo, hi], i) => lo <= b[i][0] && b[i][1] <= hi);
  const maximal = candidates.filter((c) => !candidates.some((o) => o !== c && o.cells.length > c.cells.length && contains(o.box, c.box)));
  const uncovered = new Set(keep);
  const chosen: Box[] = [];
  while (uncovered.size) {
    let best = maximal[0], bestGain = -1;
    for (const c of maximal) {
      let gain = 0;
      for (const k of c.cells) if (uncovered.has(k)) gain++;
      if (gain > bestGain || (gain === bestGain && c.cells.length > best.cells.length)) { best = c; bestGain = gain; }
    }
    chosen.push(best.box);
    for (const k of best.cells) uncovered.delete(k);
  }
  const inBox = (b: Box, c: Cell) => c.every((v, i) => b[i][0] <= v && v <= b[i][1]);
  for (let i = chosen.length - 1; i >= 0; i--) {
    const others = chosen.filter((_, j) => j !== i);
    if (cellsOfBox(chosen[i]).every((c) => others.some((o) => inBox(o, c)))) chosen.splice(i, 1);
  }
  return chosen;
}

/** The original optimizer: build and fully check every strategy, keep the best that passes. */
function referenceOptimize(inp: OptimizeInput): Outcome | null {
  let best: Outcome | null = null, failed: Outcome | null = null;
  const configs = configsFor(inp.entries, inp.prefer);
  for (const c of configs) {
    const o = attempt(inp, c);
    if (!o.check.ok) { failed ??= o; continue; }
    if (!best || better(o, best, inp.prefer)) best = o;
  }
  if (best) best.tried = configs.length;
  return best ?? failed;
}

describe('fast paths match the originals', () => {
  it('box cover (random keeper sets, and asking again)', () => {
    const { rand } = prng(11);
    for (let t = 0; t < 40; t++) {
      const dims = rand() < 0.5 ? 3 : 4;
      const all = cellsOfBox(Array.from({ length: dims }, () => [0, 4] as const));
      const share = rand() * 0.6;
      const keep = all.filter(() => rand() < share);
      const want = referenceCover(keep, dims);
      expect(coverCells(keep, dims)).toEqual(want);
      expect(coverCells(keep, dims)).toEqual(want); // remembered answer
    }
  }, 120_000);
  it('CP and HP tables', () => {
    const { pick } = prng(5);
    for (let t = 0; t < 20; t++) {
      const b = pick(SPECIES).base, tab = statTable(b);
      for (let i = 0; i < 300; i++) {
        const iv = pick(ALL_IVS), L = pick(ALL_LEVELS), li = Math.round((L - 1) * 2);
        expect(tab.cp[ivIndex(iv) * CPMS.length + li]).toBe(cpOf(b, iv, L));
        expect(tab.hp[ivIndex(iv) * CPMS.length + li]).toBe(hpOf(b, iv, L));
      }
    }
  });
  it('optimizer: checking the best first picks what checking every strategy picked', () => {
    const { rand, pick } = prng(3);
    const leagues: League[] = ['little', 'great', 'ultra', 'master'];
    for (let t = 0; t < 6; t++) {
      const ex = example();
      const st: State = { ...ex, maxLen: pick([5000, 2000, 800]), prefer: pick(['pastes', 'left'] as const),
        targets: Array.from({ length: 1 + Math.floor(rand() * 3) }, () => ({ species: pick(SPECIES).id, family: rand() < 0.7, rules: [{ ...rule(pick(leagues)), topN: String(pick([20, 100])) }] })) };
      const p = plan(st);
      if (!p.entries.length) continue;
      const inp: OptimizeInput = { entries: p.entries, guards: guardsFor(st), userTerms: [], extraTerms: [], maxLen: st.maxLen, prefer: st.prefer };
      const got = optimize(inp), want = referenceOptimize(inp);
      expect(got?.config).toEqual(want?.config);
      expect(got?.result.pieces).toEqual(want?.result.pieces);
      expect(got?.check).toEqual(want?.check);
      expect(got?.tried).toBe(want?.tried);
    }
  }, 120_000);
});
