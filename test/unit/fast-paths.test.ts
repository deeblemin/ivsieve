// The faster code paths must give exactly what the straightforward versions they replaced gave.
import { describe, expect, it } from 'vitest';
import { ALL_IVS, ALL_LEVELS, CPMS, bestStats, buildTransfer, cellsOfBox, compile, coverCells, cpOf, cpmAt, cpsOf, hpOf, ivIndex, leftoverShare, stage, statTable, topKeepers, type Box, type Cell, type Entry, type Piece } from '../../src/engine';
import { attempt, better, configsFor, optimize, type OptimizeInput, type Outcome } from '../../src/app/optimize';
import { levelCapFor, plan } from '../../src/app/plan';
import { n } from '../../src/app/num';
import { CAPS, example, guardsFor, rule, type League, type State } from '../../src/app/state';
import { SPECIES, dexInfo } from '../../src/data';
import { mon, prng } from '../helpers';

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
  it('the best level under a cap, and the stats there', () => {
    const { pick } = prng(29);
    for (let t = 0; t < 3000; t++) {
      const b = pick(SPECIES).base, iv = pick(ALL_IVS), cap = pick([500, 1500, 2500, null]), max = pick([1, 1.5, 20, 40, 50, 51]);
      const L = ALL_LEVELS.filter((x) => x <= max && (cap === null || cpOf(b, iv, x) <= cap)).at(-1);
      const c = L === undefined ? 0 : cpmAt(L), atk = (b.atk + iv[0]) * c, def = (b.def + iv[1]) * c;
      const want = L === undefined ? null : { level: L, atk, def, hp: hpOf(b, iv, L), cp: cpOf(b, iv, L), product: atk * def * hpOf(b, iv, L) };
      expect(bestStats(b, iv, cap, max), `${JSON.stringify(b)} ${iv} ${cap} ${max}`).toEqual(want);
    }
  });
  it('top lists (ranked by numbers alone, ties and minimums included)', () => {
    const { rand, pick } = prng(17);
    for (let t = 0; t < 40; t++) {
      const b = pick(SPECIES).base, cap = pick([500, 1500, 2500, null]), max = pick([40, 50]), buddy = rand() < 0.5, by = pick(['product', 'bulk'] as const);
      const count = pick([0, 1, 5, 100, 5000]), minCp = pick([0, 0, 1400]), minAtk = pick([0, 0, 110]);
      const keep = new Set<string>();
      for (const L of buddy ? [max, max + 1] : [max]) {
        const scored = ALL_IVS.flatMap((iv) => { const s = bestStats(b, iv, cap, L); return s && Math.round(s.atk * 10) / 10 >= minAtk && s.cp >= minCp ? [{ iv, v: by === 'product' ? s.product : s.def * s.hp }] : []; }).sort((x, y) => y.v - x.v);
        if (count) for (const x of scored) if (x.v >= scored[Math.min(count, scored.length) - 1].v - 1e-9) keep.add(x.iv.join());
      }
      const want = ALL_IVS.filter((iv) => keep.has(iv.join()));
      expect(topKeepers(b, cap, max, buddy, count, by, minCp, minAtk)).toEqual(want);
      expect(topKeepers(b, cap, max, buddy, count, by, minCp, minAtk)).toEqual(want); // remembered ranking
      const shorter = topKeepers(b, cap, max, buddy, Math.ceil(count / 2), by, minCp, minAtk); // another length, cut from the same ranking
      expect(shorter.every((iv) => keep.has(iv.join()))).toBe(true);
      expect(topKeepers(b, cap, max, buddy, count, by, minCp, minAtk)).toEqual(want);
    }
  });
  it('the last level a keeper is protected at', () => {
    const { pick } = prng(23);
    for (let t = 0; t < 3000; t++) {
      const s = pick(SPECIES.filter((x) => !x.mega)), iv = pick(ALL_IVS), league = pick(['little', 'great', 'ultra'] as const);
      let want = 0;
      for (const L of ALL_LEVELS) { if (Math.min(...cpsOf(s.base, iv, L)) <= CAPS[league]!) want = L; else break; }
      expect(levelCapFor(s, rule(league), iv), `${s.id} ${iv} ${league}`).toBe(want);
    }
  });
  it('numbers with commas', () => {
    for (const x of [0, 7, 999, 1000, 4096, 12345, 999999, 1000000, 123456789, -1234, 1e15, 1234.5, 0.25, 1234.5678, NaN]) expect(n(x)).toBe(x.toLocaleString('en-US'));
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
      const inp: OptimizeInput = { entries: p.entries, guards: guardsFor(st), extraTerms: [], maxLen: st.maxLen, prefer: st.prefer };
      const got = optimize(inp), want = referenceOptimize(inp);
      expect(got?.config).toEqual(want?.config);
      expect(got?.result.pieces).toEqual(want?.result.pieces);
      expect(got?.check).toEqual(want?.check);
      expect(got?.tried).toBe(want?.tried);
    }
  }, 120_000);
});

describe('staged search (the leftover estimate)', () => {
  it('gives the same answers as the full simulator, for random searches and Pokemon', () => {
    const { rand, pick } = prng(21);
    const terms = ['184', '!184', '183-185', '!298', '+183', 'shiny', '!shiny', 'lucky', '!#', '#sieve', '!#sieve', 'galar', '!galar', 'johto',
      'age0-7', 'age3', '0attack', '1-2defense', '4hp', '3-4attack', '0*', '3*', '4*', 'cp500', 'cp-1500', 'cp1501-', 'cp10-400', 'hp100', 'hp-90', 'hp120-'];
    for (let t = 0; t < 300; t++) {
      const q = Array.from({ length: 1 + Math.floor(rand() * 5) }, () => Array.from({ length: 1 + Math.floor(rand() * 4) }, () => pick(terms)).join(',')).join('&');
      const base = mon([0, 0, 0], {
        dex: pick([183, 184, 298, 25]), region: pick(['johto', 'galar', 'kanto']), ageDays: pick([0, 3, 10]),
        flags: new Set(rand() < 0.3 ? ['shiny'] : []), tags: new Set(rand() < 0.3 ? ['sieve'] : []),
      });
      const full = compile(q), staged = stage(q, base);
      for (let i = 0; i < 40; i++) {
        const iv = pick(ALL_IVS), cp = pick([10, 400, 500, 1500, 1501, 3000]), hp = pick([10, 90, 100, 119, 120, 200]);
        const s = staged ? staged(iv) : false; // null: nothing of this kind can match
        const got = typeof s === 'function' ? s(cp, hp) : s;
        expect(got, `${q} / ${iv} ${cp} ${hp}`).toBe(full({ ...base, iv, cp, hp }));
      }
    }
  });
  it('leftover share matches the level-by-level count', () => {
    const { rand, pick } = prng(8);
    for (let t = 0; t < 6; t++) {
      const st: State = { ...example(), targets: Array.from({ length: 1 + Math.floor(rand() * 3) }, () => ({ species: pick(SPECIES).id, family: rand() < 0.7, rules: [rule('great')] })) };
      const p = plan(st);
      if (!p.entries.length) continue;
      for (const c of configsFor(p.entries)) {
        const r = buildTransfer(p.entries, { useStars: c.useStars, perDex: c.perDex, guards: guardsFor(st), extraTerms: [], maxLen: 5000, infoOf: dexInfo });
        expect(leftoverShare(p.entries, r.pieces, dexInfo, [])).toBeCloseTo(referenceLeftover(p.entries, r.pieces), 12);
      }
    }
  }, 120_000);
});

/** The original estimate: every non-keeper IV at 8 wild levels, through the full simulator, averaged over forms the search can't tell apart. */
function referenceLeftover(entries: Entry[], pieces: Piece[]): number {
  const preds = pieces.map((p) => compile(p.text));
  const SAMPLE_WILD_LEVELS = [1, 5, 10, 15, 20, 25, 30, 35];
  let left = 0, total = 0;
  const keep = new Map<number, Set<string>>();
  for (const e of entries) for (const d of e.scope) { const s = keep.get(d) ?? new Set<string>(); e.keepers.forEach((k) => s.add(k.join(','))); keep.set(d, s); }
  const regionOf = new Map<number, string>();
  for (const e of entries) for (const d of e.scope) {
    if (regionOf.has(d)) continue;
    const info = dexInfo(d), terms = e.formTerms ?? [];
    const pass = (r: string) => terms.every((t) => (t.startsWith('!') ? r !== t.slice(1) : r === t));
    regionOf.set(d, [info.native, ...info.variants].filter(pass)[0] ?? info.native);
  }
  for (const [dex, k] of keep) {
    const info = dexInfo(dex), region = regionOf.get(dex)!;
    const fs = info.forms.filter((f) => f.region === region).map((f) => f.base);
    const bases = [...new Map((fs.length ? fs : [info.base]).map((b) => [JSON.stringify(b), b])).values()];
    for (const base of bases) for (const iv of ALL_IVS) {
      if (k.has(iv.join(','))) continue;
      for (const L of SAMPLE_WILD_LEVELS) {
        total += 1 / bases.length;
        const m = { dex, family: info.family, iv, cp: cpOf(base, iv, L), hp: hpOf(base, iv, L), flags: new Set<string>(), tags: new Set<string>(), ageDays: 0, region };
        if (!preds.some((p) => p(m))) left += 1 / bases.length;
      }
    }
  }
  return total ? left / total : 0;
}
