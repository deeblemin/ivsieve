import { ALL_IVS, bestStats } from './stats';
import { cpmAt } from './cpm';
import type { BaseStats, Bound, IV, KeeperSpec } from './types';

const within = (v: number, b?: Bound) => !b || ((b.min === undefined || v >= b.min) && (b.max === undefined || v <= b.max));

export function qualifies(base: BaseStats, iv: IV, spec: KeeperSpec, maxLevel: number): boolean {
  const s = bestStats(base, iv, spec.cap, maxLevel);
  if (!s) return false;
  return within(s.atk, spec.atk) && within(s.def, spec.def) && within(s.hp, spec.hp) && within(s.product, spec.product) && within(s.def * s.hp, spec.bulk) && within(s.cp, spec.cp);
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
 * With minCp, a ranked IV is kept only if its CP at that level reaches it (ranks are still out of every IV).
 * With minAtk (an Attack breakpoint), only IVs reaching that Attack at that level are ranked: the top N of those.
 */
export function topKeepers(base: BaseStats, cap: number | null, maxLevel: number, bestBuddy: boolean, n: number, by: RankBy, minCp = 0, minAtk = 0): IV[] {
  const keep = new Set<string>();
  const levels = bestBuddy ? [maxLevel, maxLevel + 1] : [maxLevel];
  for (const L of levels) {
    const scored = ALL_IVS.map((iv) => {
      const s = bestStats(base, iv, cap, L);
      return { iv, cp: s?.cp ?? 0, v: s && s.atk >= minAtk ? (by === 'product' ? s.product : s.def * s.hp) : -1 };
    }).filter((x) => x.v >= 0).sort((a, b) => b.v - a.v);
    if (!scored.length || n <= 0) continue;
    const cut = scored[Math.min(n, scored.length) - 1].v;
    for (const x of scored) if (x.v >= cut - 1e-9 && x.cp >= minCp) keep.add(x.iv.join(','));
  }
  return ALL_IVS.filter((iv) => keep.has(iv.join(',')));
}

/** 15/15/x spreads with exactly the same stats as a hundo at this level (HP rounds down to the same value). */
export function functionalHundos(base: BaseStats, level: number): IV[] {
  const c = cpmAt(level);
  const hp = (s: number) => Math.floor((base.hp + s) * c);
  return Array.from({ length: 16 }, (_, s) => [15, 15, s] as IV).filter((iv) => hp(iv[2]) === hp(15));
}

export const HUNDO: IV = [15, 15, 15];
export const NUNDO: IV = [0, 0, 0];
