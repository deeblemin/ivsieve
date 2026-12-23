import { ALL_IVS, atShown, bestStats } from './stats';
import { cpmAt } from './cpm';
import type { BaseStats, Bound, IV, KeeperSpec } from './types';

const within = (v: number, b?: Bound) => !b || ((b.min === undefined || v >= b.min) && (b.max === undefined || v <= b.max));

export function qualifies(base: BaseStats, iv: IV, spec: KeeperSpec, maxLevel: number): boolean {
  const s = bestStats(base, iv, spec.cap, maxLevel);
  if (!s) return false;
  return within(atShown(s.atk), spec.atk) && within(atShown(s.def), spec.def) && within(s.hp, spec.hp) && within(s.product, spec.product) && within(s.def * s.hp, spec.bulk) && within(s.cp, spec.cp);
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
 * (so a minimum never leaves fewer than N when enough IVs reach it).
 */
export function topKeepers(base: BaseStats, cap: number | null, maxLevel: number, bestBuddy: boolean, n: number, by: RankBy, minCp = 0, minAtk = 0): IV[] {
  const keep = new Uint8Array(ALL_IVS.length); // by place in ALL_IVS
  const levels = bestBuddy ? [maxLevel, maxLevel + 1] : [maxLevel];
  for (const L of levels) {
    const scores = Float64Array.from(ALL_IVS, (iv) => {
      const s = bestStats(base, iv, cap, L);
      return s && atShown(s.atk) >= minAtk && s.cp >= minCp ? (by === 'product' ? s.product : s.def * s.hp) : -1;
    });
    const ranked = scores.filter((v) => v >= 0).sort(); // numbers alone, lowest first: far quicker than sorting the IVs
    if (!ranked.length || n <= 0) continue;
    const cut = ranked[ranked.length - Math.min(n, ranked.length)];
    scores.forEach((v, i) => { if (v >= 0 && v >= cut - 1e-9) keep[i] = 1; });
  }
  return ALL_IVS.filter((_, i) => keep[i]);
}

/** 15/15/x spreads with exactly the same stats as a hundo at this level (HP rounds down to the same value). */
export function functionalHundos(base: BaseStats, level: number): IV[] {
  const c = cpmAt(level);
  const hp = (s: number) => Math.floor((base.hp + s) * c);
  return Array.from({ length: 16 }, (_, s) => [15, 15, s] as IV).filter((iv) => hp(iv[2]) === hp(15));
}

export const HUNDO: IV = [15, 15, 15];
export const NUNDO: IV = [0, 0, 0];
