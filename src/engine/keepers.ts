/* Which IVs are keepers: those within the limits, or at the top of a ranking. */
import { ALL_IVS, asTyped, bestStats } from './stats';
import { ALL_LEVELS, CPMS, cpmAt } from './cpm';
import type { BaseStats, Bound, IV, KeeperSpec } from './types';

const within = (v: number, b?: Bound) => !b || ((b.min === undefined || v >= b.min) && (b.max === undefined || v <= b.max));
/** The same for a stat with decimals, compared as finely as the limit was typed. */
const meets = (v: number, b?: Bound, shown: 0 | 1 = 1) => !b || ((b.min === undefined || asTyped(v, b.min, shown) >= b.min) && (b.max === undefined || asTyped(v, b.max, shown) <= b.max));

export function qualifies(base: BaseStats, iv: IV, spec: KeeperSpec, maxLevel: number): boolean {
  const s = bestStats(base, iv, spec.cap, maxLevel);
  if (!s) return false;
  return meets(s.atk, spec.atk) && meets(s.def, spec.def) && within(s.hp, spec.hp) && meets(s.product, spec.product, 0) && meets(s.def * s.hp, spec.bulk, 0) && within(s.cp, spec.cp);
}

/** All IV combinations that meet the spec. With Best Buddy on, an IV qualifies at either level limit. */
export function keepers(base: BaseStats, spec: KeeperSpec): IV[] {
  return ALL_IVS.filter(
    (iv) => qualifies(base, iv, spec, spec.maxLevel) || (spec.bestBuddy && qualifies(base, iv, spec, spec.maxLevel + 1)),
  );
}

export type RankBy = 'product' | 'bulk';

/**
 * Top N IVs by stat product (Atk x Def x HP) or bulk (Def x HP) at the best level; ties at the cut-off are all kept.
 * With minCp and minAtk, only IVs reaching that CP and that Attack at that level are ranked: the top N of those
 * (so a minimum never leaves fewer than N when enough IVs reach it). An IV just under the minimum, which reaches it only once
 * rounded, is kept if it scores as well, on top of the N: it never takes the place of one that does reach it.
 */
export function topKeepers(base: BaseStats, cap: number | null, maxLevel: number, bestBuddy: boolean, n: number, by: RankBy, minCp = 0, minAtk = 0): IV[] {
  const keep = topKeeperSet(base, cap, maxLevel, bestBuddy, n, by, minCp, minAtk);
  return ALL_IVS.filter((_, i) => keep[i]);
}
/** The same as a table: 1 at each kept IV's place in ALL_IVS (its ivIndex). */
export function topKeeperSet(base: BaseStats, cap: number | null, maxLevel: number, bestBuddy: boolean, n: number, by: RankBy, minCp = 0, minAtk = 0): Uint8Array {
  const keep = topAt(base, cap, maxLevel, n, by, minCp, minAtk);
  if (bestBuddy) topAt(base, cap, maxLevel + 1, n, by, minCp, minAtk).forEach((v, i) => { if (v) keep[i] = 1; });
  return keep;
}

interface Ranking { scores: Float64Array; ranked: Float64Array }
const rankings = new Map<string, Ranking>();
/**
 * Every IV's score at one level, by place in ALL_IVS (-1: not ranked), and the scores of those that reach the minimum Attack
 * unrounded, lowest first. Remembered, since a top 50 and a top 100 are cut from the same one.
 */
function ranking(base: BaseStats, cap: number | null, L: number, by: RankBy, minCp: number, minAtk: number): Ranking {
  const key = [base.atk, base.def, base.hp, cap, L, by, minCp, minAtk].join();
  const had = rankings.get(key);
  if (had) return had;
  // Plain loops here: Float64Array.from and filter take several times as long.
  const scores = new Float64Array(ALL_IVS.length).fill(-1), reached = new Float64Array(ALL_IVS.length);
  let count = 0;
  if (minCp || minAtk) for (let i = 0; i < ALL_IVS.length; i++) {
    const s = bestStats(base, ALL_IVS[i], cap, L);
    if (!s || (minAtk && asTyped(s.atk, minAtk) < minAtk) || s.cp < minCp) continue;
    scores[i] = by === 'product' ? s.product : s.def * s.hp;
    if (s.atk >= minAtk) reached[count++] = scores[i];
  } else count = eachScore(base, cap, L, by, scores, reached);
  const made = { scores, ranked: reached.subarray(0, count).sort() }; // numbers alone: far quicker than sorting the IVs
  if (rankings.size >= 250) rankings.clear(); // bounded: 64 KB each
  rankings.set(key, made);
  return made;
}
/** The scores without a minimum, as bestStats works them out, digit for digit, but without an object for each IV: hundreds of species
 * are ranked at once in a setup for all of them. Returns how many IVs fit under the cap. */
function eachScore(b: BaseStats, cap: number | null, L: number, by: RankBy, scores: Float64Array, reached: Float64Array): number {
  const top = Math.min(ALL_LEVELS.length - 1, Math.floor((L - 1) * 2 + 1e-9)), most = cap ?? Infinity, roots = Array.from({ length: 16 }, (_, k) => [Math.sqrt(b.def + k), Math.sqrt(b.hp + k)]);
  if (top < 0) return 0;
  const cp = (stats: number, li: number) => Math.max(10, Math.floor((stats * CPMS[li] * CPMS[li]) / 10));
  let count = 0, at = top;
  for (let i = 0; i < ALL_IVS.length; i++) {
    const iv = ALL_IVS[i], stats = (b.atk + iv[0]) * roots[iv[1]][0] * roots[iv[2]][1];
    // The last IV's level is this one's, or near it: a step or two in place of a search through all of them.
    while (at < top && cp(stats, at + 1) <= most) at++;
    while (at >= 0 && cp(stats, at) > most) at--;
    if (at < 0) { at = 0; continue; }
    const c = CPMS[at], bulk = (b.def + iv[1]) * c * Math.max(10, Math.floor((b.hp + iv[2]) * c));
    scores[i] = by === 'product' ? (b.atk + iv[0]) * c * ((b.def + iv[1]) * c) * Math.max(10, Math.floor((b.hp + iv[2]) * c)) : bulk;
    reached[count++] = scores[i];
  }
  return count;
}
/** The IVs topKeepers keeps at one level, by place in ALL_IVS. */
function topAt(base: BaseStats, cap: number | null, L: number, n: number, by: RankBy, minCp: number, minAtk: number): Uint8Array {
  const keep = new Uint8Array(ALL_IVS.length);
  if (n <= 0) return keep;
  const { scores, ranked } = ranking(base, cap, L, by, minCp, minAtk);
  const cut = ranked.length < n ? 0 : ranked[ranked.length - n];
  for (let i = 0; i < scores.length; i++) if (scores[i] >= 0 && scores[i] >= cut - 1e-9) keep[i] = 1;
  return keep;
}

/** 15/15/x spreads with exactly the same stats as a hundo at this level (HP rounds down to the same value). */
export function functionalHundos(base: BaseStats, level: number): IV[] {
  const c = cpmAt(level);
  const hp = (s: number) => Math.floor((base.hp + s) * c);
  return Array.from({ length: 16 }, (_, s) => [15, 15, s] as IV).filter((iv) => hp(iv[2]) === hp(15));
}

export const HUNDO: IV = [15, 15, 15];
export const NUNDO: IV = [0, 0, 0];
