/* The search terms themselves: the default protections, and "outside this box". */
import type { Box, Range } from './cover';

export const STAT_WORDS = ['attack', 'defense', 'hp'] as const;

export const DEFAULT_GUARDS = [
  '!shiny', '!lucky', '!favorite', '!shadow', '!purified', '!costume',
  '!#', '!xxs', '!xxl', '!background', '!specialbackground', '!locationbackground', '!hypertraining', '!gigantamax', '!dynamax', '!@special', '!adventureeffect', 'buddy0', '!candyxl', '@3move', 'mega0',
];

const rng = (lo: number, hi: number) => (lo === hi ? `${lo}` : `${lo}-${hi}`);

/**
 * Terms (to be OR-ed) that say "outside box dimension b, within restriction r".
 * Returns [] when the box spans the whole restriction in this dimension.
 */
function dimLiterals(dim: number, b: Range, r: Range): string[] {
  const lo = Math.max(b[0], r[0]);
  const hi = Math.min(b[1], r[1]);
  if (lo <= r[0] && hi >= r[1]) return [];
  if (dim < 3) {
    // Positive ranges only: the game does not apply "!" to a whole range like "!0-2attack" (device test, Dec 2026).
    const w = STAT_WORDS[dim];
    const out: string[] = [];
    if (lo > r[0]) out.push(`${rng(r[0], lo - 1)}${w}`);
    if (hi < r[1]) out.push(`${rng(hi + 1, r[1])}${w}`);
    return out;
  }
  // stars: list the allowed values explicitly (star ranges are not yet confirmed in-game)
  const out: string[] = [];
  for (let v = r[0]; v <= r[1]; v++) if (v < lo || v > hi) out.push(`${v}*`);
  return out;
}

export const FULL: Range = [0, 4];

export function intersects(b: Box, r: readonly Range[]): boolean {
  return b.every(([lo, hi], i) => lo <= r[i][1] && hi >= r[i][0]);
}

export interface BoxGroup { box: Box; lits: string[] } // box clipped to the restriction

/** One OR-group per box; null means a box covers the whole restriction (nothing is safe to transfer). */
export function boxGroups(boxes: Box[], restriction: readonly Range[]): BoxGroup[] | null {
  const groups: BoxGroup[] = [];
  for (const b of boxes) {
    if (!intersects(b, restriction)) continue;
    const lits = b.flatMap((range, dim) => dimLiterals(dim, range, restriction[dim]));
    if (lits.length === 0) return null;
    const box = b.map(([lo, hi], i) => [Math.max(lo, restriction[i][0]), Math.min(hi, restriction[i][1])] as Range);
    groups.push({ box, lits });
  }
  return groups;
}

export function groupsFor(boxes: Box[], restriction: readonly Range[]): string[] | null {
  const g = boxGroups(boxes, restriction);
  return g && g.map((x) => x.lits.join(','));
}

/** Positive terms that pin a piece to its restriction, e.g. "0-1attack". */
export function restrictionTerms(restriction: readonly Range[]): string[] {
  return restriction.flatMap((r, dim) => {
    if (r[0] === 0 && r[1] === 4) return [];
    if (dim < 3) return [`${rng(r[0], r[1])}${STAT_WORDS[dim]}`];
    const v: string[] = [];
    for (let s = r[0]; s <= r[1]; s++) v.push(`${s}*`);
    return [v.join(',')];
  });
}
