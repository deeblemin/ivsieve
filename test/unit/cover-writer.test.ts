import { describe, expect, it } from 'vitest';
import { FULL, boxGroups, cellsOfBox, coverCells, groupsFor, intersects, restrictionTerms, type Box } from '../../src/engine';
import { prng } from '../helpers';

const k = (c: readonly number[]) => c.join(',');
const inBox = (b: Box, c: readonly number[]) => c.every((v, i) => b[i][0] <= v && v <= b[i][1]);

describe('box cover', () => {
  it('covers nothing when there are no keepers', () => {
    expect(coverCells([], 3)).toEqual([]);
  });
  it('covers the full grid with one box', () => {
    const all = cellsOfBox([FULL, FULL, FULL]);
    expect(all).toHaveLength(125);
    expect(coverCells(all, 3)).toEqual([[FULL, FULL, FULL]]);
  });
  it('covers every keeper cell, using only keeper cells (random sets)', () => {
    const { rand } = prng(7);
    for (let t = 0; t < 30; t++) {
      const dims = rand() < 0.5 ? 3 : 4;
      const all = cellsOfBox(Array.from({ length: dims }, () => FULL));
      const keep = all.filter(() => rand() < 0.15 + rand() * 0.2);
      const keys = new Set(keep.map(k));
      const boxes = coverCells(keep, dims);
      for (const c of keep) expect(boxes.some((b) => inBox(b, c))).toBe(true);
      for (const b of boxes) for (const c of cellsOfBox(b)) expect(keys.has(k(c))).toBe(true);
      // no redundant boxes
      for (const b of boxes) {
        const others = boxes.filter((o) => o !== b);
        expect(cellsOfBox(b).every((c) => others.some((o) => inBox(o, c)))).toBe(false);
      }
    }
  }, 120_000);
});

describe('writing groups', () => {
  it('says "outside this box" with positive ranges only', () => {
    const g = groupsFor([[[2, 3], FULL, [4, 4]]], [FULL, FULL, FULL])!;
    expect(g).toEqual(['0-1attack,4attack,0-3hp']);
    expect(g.join()).not.toContain('!');
  });
  it('returns null when a box fills the whole restriction', () => {
    expect(boxGroups([[FULL, FULL, FULL]], [FULL, FULL, FULL])).toBeNull();
    expect(boxGroups([[[0, 1], FULL, FULL]], [[0, 1], FULL, FULL])).toBeNull();
  });
  it('skips boxes outside the restriction and clips the rest', () => {
    const boxes: Box[] = [[[0, 0], FULL, FULL], [[3, 4], [1, 2], FULL]];
    const g = boxGroups(boxes, [[2, 4], FULL, FULL])!;
    expect(g).toHaveLength(1);
    expect(g[0].box).toEqual([[3, 4], [1, 2], FULL]);
    expect(g[0].lits).toEqual(['2attack', '0defense', '3-4defense']);
  });
  it('lists star values explicitly instead of ranges', () => {
    const g = groupsFor([[FULL, FULL, FULL, [3, 4]]], [FULL, FULL, FULL, FULL])!;
    expect(g).toEqual(['0*,1*,2*']);
  });
  it('writes restriction terms for split pieces', () => {
    expect(restrictionTerms([[0, 1], FULL, [4, 4]])).toEqual(['0-1attack', '4hp']);
    expect(restrictionTerms([FULL, FULL, FULL, [2, 3]])).toEqual(['2*,3*']);
    expect(restrictionTerms([FULL, FULL, FULL])).toEqual([]);
  });
  it('detects box intersection', () => {
    expect(intersects([[0, 1], FULL, FULL], [[2, 4], FULL, FULL])).toBe(false);
    expect(intersects([[0, 2], FULL, FULL], [[2, 4], FULL, FULL])).toBe(true);
  });
});
