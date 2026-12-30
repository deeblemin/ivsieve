import type { IV } from './types';

/** Per-stat appraisal digit used by searches like "3attack": 0, 1-5, 6-10, 11-14, 15. */
export function digit(v: number): number {
  return v === 0 ? 0 : v <= 5 ? 1 : v <= 10 ? 2 : v <= 14 ? 3 : 4;
}

/** Overall star rating used by searches like "3*": IV total 0-22, 23-29, 30-36, 37-44, 45. */
export function stars(iv: IV): number {
  const s = iv[0] + iv[1] + iv[2];
  return s === 45 ? 4 : s >= 37 ? 3 : s >= 30 ? 2 : s >= 23 ? 1 : 0;
}

/** Which 3-star ones of a species stay, whatever their IVs are ranked: none, all, or those with 15 Attack, the most there is. */
export type KeepStars = boolean | 'attack';
/** Whether one with this Attack bar and these stars stays by that. */
export const starKept = (keep: KeepStars | undefined, attackBar: number, stars: number) => !!keep && stars === 3 && (keep !== 'attack' || attackBar === 4);

export type Cell = readonly number[]; // [atkDigit, defDigit, hpDigit] or with stars appended

export function cellOf(iv: IV, useStars: boolean): Cell {
  const c = [digit(iv[0]), digit(iv[1]), digit(iv[2])];
  if (useStars) c.push(stars(iv));
  return c;
}

export const cellKey = (c: Cell) => c.join(',');
