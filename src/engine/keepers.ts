/* Which IVs are keepers: those within the limits, or at the top of a ranking. */
import { ALL_IVS, asTyped, bestStats } from './stats';
import { cpmAt } from './cpm';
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
  const keep = new Uint8Array(ALL_IVS.length); // by place in ALL_IVS
  const levels = bestBuddy ? [maxLevel, maxLevel + 1] : [maxLevel];
  for (const L of levels) {
    const reaches = new Uint8Array(ALL_IVS.length); // the minimum Attack, unrounded
    const scores = Float64Array.from(ALL_IVS, (iv, i) => {
      const s = bestStats(base, iv, cap, L);
      if (!s || asTyped(s.atk, minAtk) < minAtk || s.cp < minCp) return -1;
      reaches[i] = s.atk >= minAtk ? 1 : 0;
      return by === 'product' ? s.product : s.def * s.hp;
    });
    const ranked = scores.filter((_, i) => reaches[i]).sort(); // numbers alone, lowest first: far quicker than sorting the IVs
    if (n <= 0) continue;
    const cut = ranked.length < n ? 0 : ranked[ranked.length - n];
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
