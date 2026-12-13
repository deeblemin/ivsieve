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
  let best: number | null = null;
  for (const L of ALL_LEVELS) {
    if (L > maxLevel) break;
    if (cap === null || cpOf(b, iv, L) <= cap) best = L;
    else break; // CP rises with level, so nothing higher fits
  }
  if (best === null) return null;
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
