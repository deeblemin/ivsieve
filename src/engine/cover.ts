/* Gathers keepers into as few boxes as possible on the game's appraisal grid. */
import type { Cell } from './appraisal';

export type Range = readonly [lo: number, hi: number];
export type Box = readonly Range[];

const RANGES: Range[] = [];
for (let a = 0; a < 5; a++) for (let b = a; b < 5; b++) RANGES.push([a, b]);

export function cellsOfBox(box: Box): Cell[] {
  let out: number[][] = [[]];
  for (const [lo, hi] of box) {
    const next: number[][] = [];
    for (const p of out) for (let v = lo; v <= hi; v++) next.push([...p, v]);
    out = next;
  }
  return out;
}

/** A cell as one number, base 5 (each digit 0 to 4). */
const cellIndex = (c: Cell) => c.reduce<number>((a, v, i) => a + v * 5 ** i, 0);

/** The cells of a box as numbers, in the same order as cellsOfBox. */
function boxCells(box: Box): number[] {
  let out = [0];
  box.forEach(([lo, hi], d) => {
    const next: number[] = [];
    for (const p of out) for (let v = lo; v <= hi; v++) next.push(p + v * 5 ** d);
    out = next;
  });
  return out;
}

const memo = new Map<string, Box[]>();

/**
 * Cover every keeper cell with boxes made only of keeper cells (greedy set cover over
 * all maximal boxes). Every keeper cell ends up inside some box, which is what makes
 * the resulting transfer string safe; fewer boxes means a shorter string.
 * Cells are numbers rather than text, and each answer is remembered: every strategy asks again for the same keepers.
 */
export function coverCells(keeperCells: Iterable<Cell>, dims: number): Box[] {
  const keep = new Uint8Array(5 ** dims);
  for (const c of keeperCells) keep[cellIndex(c)] = 1;
  let size = 0;
  for (const k of keep) size += k;
  if (size === 0) return [];
  const key = `${dims}:${[...keep.keys()].filter((i) => keep[i]).join(',')}`;
  const known = memo.get(key);
  if (known) return known.slice();
  // Candidate boxes, each range index counting up, the first dimension fastest: every cell a keeper cell.
  // Worked out from the last dimension inwards: once its range is chosen, what is left is the cells that are keepers all
  // along it, one dimension fewer. A range that leaves none is dropped with everything inside it.
  const candidates: { box: Box; id: number }[] = [];
  const isCand = new Set<number>();
  const walk = (d: number, left: Uint8Array, box: Box, id: number) => {
    if (d < 0) { candidates.push({ box, id }); isCand.add(id); return; }
    const step = 5 ** d;
    RANGES.forEach(([lo, hi], i) => {
      const all = left.slice(lo * step, (lo + 1) * step);
      for (let v = lo + 1; v <= hi; v++) for (let k = 0; k < step; k++) all[k] &= left[v * step + k];
      if (all.includes(1)) walk(d - 1, all, [RANGES[i], ...box], id + i * 15 ** d);
    });
  };
  walk(dims - 1, keep, [], 0);
  // Keep only maximal boxes: candidates are closed under shrinking, so a box is maximal
  // exactly when no box one step wider in a single dimension is a candidate.
  const rangeIdx = (lo: number, hi: number) => RANGES.findIndex(([a, b]) => a === lo && b === hi);
  const maximal = candidates.filter(({ box, id }) => box.every(([lo, hi], d) => {
    const here = rangeIdx(lo, hi);
    for (const [a, b] of [[lo - 1, hi], [lo, hi + 1]]) {
      if (a < 0 || b > 4) continue;
      if (isCand.has(id + (rangeIdx(a, b) - here) * 15 ** d)) return false;
    }
    return true;
  })).map(({ box }) => ({ box, cells: boxCells(box) }));
  const uncovered = keep.slice();
  let left = size;
  const chosen: Box[] = [];
  while (left) {
    let best = maximal[0];
    let bestGain = -1;
    for (const c of maximal) {
      let gain = 0;
      for (const k of c.cells) gain += uncovered[k];
      if (gain > bestGain || (gain === bestGain && c.cells.length > best.cells.length)) {
        best = c;
        bestGain = gain;
      }
    }
    if (bestGain <= 0) throw new Error('cover failed'); // cannot happen: every cell is its own box
    chosen.push(best.box);
    for (const k of best.cells) { left -= uncovered[k]; uncovered[k] = 0; }
  }
  // drop boxes whose cells are all covered by the other chosen boxes
  const inBox = (b: Box, c: Cell) => c.every((v, i) => b[i][0] <= v && v <= b[i][1]);
  for (let i = chosen.length - 1; i >= 0; i--) {
    const others = chosen.filter((_, j) => j !== i);
    if (cellsOfBox(chosen[i]).every((c) => others.some((o) => inBox(o, c)))) chosen.splice(i, 1);
  }
  if (memo.size >= 500) memo.clear(); // bounded: one entry per keeper set seen this session
  memo.set(key, chosen);
  return chosen.slice();
}
