/* The game's formulas: CP, HP and stats at each level, for every IV. */
import { ALL_LEVELS, CPMS, cpmAt } from './cpm';
import type { BaseStats, BestStats, IV } from './types';

const rawCp = (b: BaseStats, iv: IV, level: number) => { const c = cpmAt(level); return ((b.atk + iv[0]) * Math.sqrt(b.def + iv[1]) * Math.sqrt(b.hp + iv[2]) * c * c) / 10; };
const rawHp = (b: BaseStats, iv: IV, level: number) => (b.hp + iv[2]) * cpmAt(level);
const shown = (v: number) => Math.max(10, Math.floor(v));

export const cpOf = (b: BaseStats, iv: IV, level: number): number => shown(rawCp(b, iv, level));
export const hpOf = (b: BaseStats, iv: IV, level: number): number => shown(rawHp(b, iv, level));

/**
 * The game rounds CP and HP down from its own arithmetic, whose last digits we don't know: at 605.99999 it may show 605
 * or 606. Within this share of a whole number, a keeper counts as showing either.
 */
const NEAR = 1e-6;
/** The other value the game could show for this unrounded one, or 0 when there is only one. */
function otherShown(v: number): number {
  const up = Math.floor(v * (1 + NEAR)), down = Math.floor(v * (1 - NEAR));
  return up === down || up <= 10 ? 0 : shown(v) === up ? Math.max(10, down) : up;
}
const both = (v: number): number[] => { const o = otherShown(v); return o ? [shown(v), o] : [shown(v)]; };
/** Every CP, and every HP, the game could show for this Pokemon. */
export const cpsOf = (b: BaseStats, iv: IV, level: number): number[] => both(rawCp(b, iv, level));
export const hpsOf = (b: BaseStats, iv: IV, level: number): number[] => both(rawHp(b, iv, level));

/** Stats at the highest level <= maxLevel whose CP is within the cap. Null if even level 1 exceeds it. */
export function bestStats(b: BaseStats, iv: IV, cap: number | null, maxLevel: number): BestStats | null {
  // highest level index allowed by maxLevel
  let hi = Math.min(ALL_LEVELS.length - 1, Math.floor((maxLevel - 1) * 2 + 1e-9));
  if (hi < 0) return null;
  // As rawCp, multiplied in the same order so every digit agrees, with the part that has no level in it once (as in statTable).
  const stats = (b.atk + iv[0]) * Math.sqrt(b.def + iv[1]) * Math.sqrt(b.hp + iv[2]);
  const cpAt = (li: number) => shown((stats * CPMS[li] * CPMS[li]) / 10);
  let bestIdx = hi;
  if (cap !== null && cpAt(hi) > cap) {
    // CP never falls as level rises, so binary search for the last level within the cap
    if (cpAt(0) > cap) return null;
    let lo = 0; // cp(lo) <= cap < cp(hi)
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cpAt(mid) <= cap) lo = mid; else hi = mid; }
    bestIdx = lo;
  }
  const c = CPMS[bestIdx];
  const atk = (b.atk + iv[0]) * c;
  const def = (b.def + iv[1]) * c;
  const hp = shown((b.hp + iv[2]) * c);
  return { level: ALL_LEVELS[bestIdx], atk, def, hp, cp: cpAt(bestIdx), product: atk * def * hp };
}

export const ALL_IVS: readonly IV[] = (() => {
  const out: IV[] = [];
  for (let a = 0; a < 16; a++) for (let d = 0; d < 16; d++) for (let s = 0; s < 16; s++) out.push([a, d, s]);
  return out;
})();

/** Position of an IV in a stat table: attack, defense and stamina as base-16 digits. */
export const ivIndex = (iv: IV) => iv[0] * 256 + iv[1] * 16 + iv[2];

/** Which IVs these are, as a table: 1 at the ivIndex of each. */
export function ivSet(ivs: Iterable<IV>): Uint8Array {
  const has = new Uint8Array(ALL_IVS.length);
  for (const iv of ivs) has[ivIndex(iv)] = 1;
  return has;
}

export interface StatTable {
  cp: Uint16Array; hp: Uint16Array;
  /** For the few entries where the game could show either of two values, the other one (see cpsOf). */
  otherCp: Map<number, number>; otherHp: Map<number, number>;
}
const tables = new Map<string, StatTable>();

/**
 * CP and HP of every IV at every level (1 to 55 in half steps), worked out once per set of base stats.
 * Entry ivIndex(iv) * CPMS.length + (level - 1) * 2 holds exactly cpOf / hpOf at that level.
 */
export function statTable(b: BaseStats): StatTable {
  const key = `${b.atk},${b.def},${b.hp}`;
  let t = tables.get(key);
  if (!t) {
    const n = CPMS.length;
    t = { cp: new Uint16Array(4096 * n), hp: new Uint16Array(4096 * n), otherCp: new Map(), otherHp: new Map() };
    for (const iv of ALL_IVS) {
      // As rawCp and rawHp, multiplied in the same order so every digit agrees, with the part that has no level in it once.
      const stats = (b.atk + iv[0]) * Math.sqrt(b.def + iv[1]) * Math.sqrt(b.hp + iv[2]), stamina = b.hp + iv[2], row = ivIndex(iv) * n;
      for (let li = 0; li < n; li++) {
        const c = CPMS[li], at = row + li, cp = (stats * c * c) / 10, hp = stamina * c;
        t.cp[at] = shown(cp);
        t.hp[at] = shown(hp);
        const cp2 = otherShown(cp), hp2 = otherShown(hp);
        if (cp2) t.otherCp.set(at, cp2);
        if (hp2) t.otherHp.set(at, hp2);
      }
    }
    if (tables.size >= 64) tables.clear(); // bounded: about 1 MB per entry
    tables.set(key, t);
  }
  return t;
}

/** A stat as the page shows it (Attack and Defense to one decimal). */
export const atShown = (v: number) => Math.round(v * 10) / 10;

const scales = new Map<number, number>();
/** 10 for a limit with one decimal, 100 for two, and so on. */
function scaleOf(limit: number): number {
  let s = scales.get(limit);
  if (s === undefined) { s = 10 ** (String(limit).split('.')[1]?.length ?? 0); if (scales.size >= 500) scales.clear(); scales.set(limit, s); }
  return s;
}
/**
 * A stat, rounded as a limit it is compared with was typed: 94.82 is compared with two decimals, 105 with those the page shows
 * (Attack and Defense: one, so a table row reading "Attack 105.0" passes "at least 105"; products: none). Never coarser than the
 * limit: a stat of 94.823 shown as 94.8 does reach 94.82. So whatever really meets a limit always passes.
 */
export function asTyped(v: number, limit: number, shownDecimals: 0 | 1 = 1): number {
  const s = Math.max(shownDecimals ? 10 : 1, scaleOf(limit));
  return s > 1e6 ? v : Math.round(v * s) / s; // past six decimals, as it is: rounding would be up to chance
}
