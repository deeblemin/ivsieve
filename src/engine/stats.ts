import { ALL_LEVELS, cpmAt } from './cpm';
import type { BaseStats, BestStats, IV } from './types';

export function cpOf(b: BaseStats, iv: IV, level: number): number {
  const c = cpmAt(level);
  const v = Math.floor(((b.atk + iv[0]) * Math.sqrt(b.def + iv[1]) * Math.sqrt(b.hp + iv[2]) * c * c) / 10);
  return Math.max(10, v);
}

export function hpOf(b: BaseStats, iv: IV, level: number): number {
  return Math.max(10, Math.floor((b.hp + iv[2]) * cpmAt(level)));
}

/** Stats at the highest level <= maxLevel whose CP is within the cap. Null if even level 1 exceeds it. */
export function bestStats(b: BaseStats, iv: IV, cap: number | null, maxLevel: number): BestStats | null {
  // highest level index allowed by maxLevel
  let hi = Math.min(ALL_LEVELS.length - 1, Math.floor((maxLevel - 1) * 2 + 1e-9));
  if (hi < 0) return null;
  let bestIdx = hi;
  if (cap !== null && cpOf(b, iv, ALL_LEVELS[hi]) > cap) {
    // CP never falls as level rises, so binary search for the last level within the cap
    if (cpOf(b, iv, ALL_LEVELS[0]) > cap) return null;
    let lo = 0; // cp(lo) <= cap < cp(hi)
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cpOf(b, iv, ALL_LEVELS[mid]) <= cap) lo = mid; else hi = mid; }
    bestIdx = lo;
  }
  const best = ALL_LEVELS[bestIdx];
  const c = cpmAt(best);
  const atk = (b.atk + iv[0]) * c;
  const def = (b.def + iv[1]) * c;
  const hp = hpOf(b, iv, best);
  return { level: best, atk, def, hp, cp: cpOf(b, iv, best), product: atk * def * hp };
}

export const ALL_IVS: readonly IV[] = (() => {
  const out: IV[] = [];
  for (let a = 0; a < 16; a++) for (let d = 0; d < 16; d++) for (let s = 0; s < 16; s++) out.push([a, d, s]);
  return out;
})();
