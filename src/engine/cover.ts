import { cellKey, type Cell } from './appraisal';

export type Range = readonly [lo: number, hi: number];
export type Box = readonly Range[];

const RANGES: Range[] = [];
for (let a = 0; a < 5; a++) for (let b = a; b < 5; b++) RANGES.push([a, b]);

function* boxesIn(dims: number): Generator<Box> {
  const idx = new Array(dims).fill(0);
  while (true) {
    yield idx.map((i) => RANGES[i]);
    let d = 0;
    while (d < dims && ++idx[d] === RANGES.length) idx[d++] = 0;
    if (d === dims) return;
  }
}

export function cellsOfBox(box: Box): Cell[] {
  let out: number[][] = [[]];
  for (const [lo, hi] of box) {
    const next: number[][] = [];
    for (const p of out) for (let v = lo; v <= hi; v++) next.push([...p, v]);
    out = next;
  }
  return out;
}

/**
 * Cover every keeper cell with boxes made only of keeper cells (greedy set cover over
 * all maximal boxes). Every keeper cell ends up inside some box, which is what makes
 * the resulting transfer string safe; fewer boxes means a shorter string.
 */
export function coverCells(keeperCells: Iterable<Cell>, dims: number): Box[] {
  const keep = new Set<string>();
  for (const c of keeperCells) keep.add(cellKey(c));
  if (keep.size === 0) return [];
  const candidates: { box: Box; cells: string[] }[] = [];
  for (const box of boxesIn(dims)) {
    const cells = cellsOfBox(box).map(cellKey);
    if (cells.every((k) => keep.has(k))) candidates.push({ box, cells });
  }
  // keep only maximal boxes (not contained in another candidate)
  const contains = (a: Box, b: Box) => a.every(([lo, hi], i) => lo <= b[i][0] && b[i][1] <= hi);
  const maximal = candidates.filter((c) => !candidates.some((o) => o !== c && o.cells.length > c.cells.length && contains(o.box, c.box)));
  const uncovered = new Set(keep);
  const chosen: Box[] = [];
  while (uncovered.size) {
    let best = maximal[0];
    let bestGain = -1;
    for (const c of maximal) {
      let gain = 0;
      for (const k of c.cells) if (uncovered.has(k)) gain++;
      if (gain > bestGain || (gain === bestGain && c.cells.length > best.cells.length)) {
        best = c;
        bestGain = gain;
      }
    }
    if (bestGain <= 0) throw new Error('cover failed'); // cannot happen: every cell is its own box
    chosen.push(best.box);
    for (const k of best.cells) uncovered.delete(k);
  }
  // drop boxes whose cells are all covered by the other chosen boxes
  const inBox = (b: Box, c: Cell) => c.every((v, i) => b[i][0] <= v && v <= b[i][1]);
  for (let i = chosen.length - 1; i >= 0; i--) {
    const others = chosen.filter((_, j) => j !== i);
    if (cellsOfBox(chosen[i]).every((c) => others.some((o) => inBox(o, c)))) chosen.splice(i, 1);
  }
  return chosen;
}
