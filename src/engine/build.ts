import { cellOf } from './appraisal';
import { coverCells, type Box, type Range } from './cover';
import { FULL, groupsFor, restrictionTerms } from './writer';
import type { IV } from './types';

export interface Entry {
  label: string;          // for messages, e.g. "Azumarill (Great League)"
  scope: number[];        // Pokedex numbers the string applies to (target, or whole family)
  formTerms?: string[];   // AND-ed terms that pin the form, e.g. ["galar"] or ["!galar", "!alola"]
  keepers: IV[];
}

export interface BuildOptions {
  useStars: boolean;
  guards: string[];
  extraTerms: string[];   // e.g. ["age0"]
  maxLen: number;
}

export interface Piece { text: string; note: string }

export interface BuildResult {
  pieces: Piece[];
  warnings: string[];
  boxes: Box[][];         // per entry
}

const dimsOf = (o: BuildOptions) => (o.useStars ? 4 : 3);

function boxesFor(e: Entry, o: BuildOptions): Box[] {
  return coverCells(e.keepers.map((iv) => cellOf(iv, o.useStars)), dimsOf(o));
}

function describe(r: readonly Range[]): string {
  const t = restrictionTerms(r);
  return t.length ? `only Pokemon matching ${t.join(' & ')}` : 'all';
}

/** Build one entry's pieces, splitting the IV space until each piece fits maxLen. */
function buildEntry(e: Entry, boxes: Box[], o: BuildOptions, warnings: string[]): Piece[] {
  const scope = [e.scope.join(','), ...(e.formTerms ?? [])].join('&');
  const tail = [...o.extraTerms, ...o.guards];
  const out: Piece[] = [];
  const rec = (r: Range[]) => {
    const groups = groupsFor(boxes, r);
    if (groups === null) return; // every IV in this region could be a keeper: nothing to transfer here
    const text = [scope, ...restrictionTerms(r), ...groups, ...tail].join('&');
    if (text.length <= o.maxLen) {
      out.push({ text, note: `${e.label}: transfers ${describe(r)} that cannot be keepers` });
      return;
    }
    // split the widest dimension in half
    let dim = -1;
    let width = 0;
    r.forEach(([lo, hi], i) => { if (hi - lo > width) { width = hi - lo; dim = i; } });
    if (dim < 0) {
      warnings.push(`${e.label}: a piece is ${text.length} characters even after splitting; raise the length limit or turn off extra terms.`);
      return;
    }
    const [lo, hi] = r[dim];
    const mid = Math.floor((lo + hi) / 2);
    rec(r.map((x, i) => (i === dim ? [lo, mid] : x)) as Range[]);
    rec(r.map((x, i) => (i === dim ? [mid + 1, hi] : x)) as Range[]);
  };
  rec(Array.from({ length: dimsOf(o) }, () => FULL));
  return out;
}

/**
 * Entries that share a Pokedex number must be judged together: a Pokemon is safe to transfer
 * only if it is a keeper for none of them. Merge overlapping entries (union of scopes and of
 * keepers). Keeping the union for every dex in the merged scope only ever keeps more.
 */
export function mergeOverlapping(entries: Entry[]): Entry[] {
  const groups: Entry[] = [];
  for (const e of entries) {
    let cur: Entry = { label: e.label, scope: [...e.scope], formTerms: [...(e.formTerms ?? [])], keepers: [...e.keepers] };
    for (let i = groups.length - 1; i >= 0; i--) {
      if (groups[i].scope.some((d) => cur.scope.includes(d))) {
        const g = groups.splice(i, 1)[0];
        const seen = new Set(g.keepers.map((k) => k.join(',')));
        cur = {
          label: `${g.label} + ${cur.label}`,
          scope: [...new Set([...g.scope, ...cur.scope])],
          // judge the union of keepers against every form either entry covered
          formTerms: (g.formTerms ?? []).filter((t) => (cur.formTerms ?? []).includes(t)),
          keepers: [...g.keepers, ...cur.keepers.filter((k) => !seen.has(k.join(',')))],
        };
      }
    }
    groups.push(cur);
  }
  return groups;
}

export function buildTransfer(input: Entry[], o: BuildOptions): BuildResult {
  const warnings: string[] = [];
  const entries = mergeOverlapping(input);
  const boxes = entries.map((e) => boxesFor(e, o));
  entries.forEach((e, i) => {
    if (e.keepers.length === 0) warnings.push(`${e.label}: no IV combination meets these requirements, so every one of them would be transferred.`);
    if (groupsFor(boxes[i], Array.from({ length: dimsOf(o) }, () => FULL)) === null)
      warnings.push(`${e.label}: every appraisal combination could hide a keeper, so nothing can be transferred safely.`);
  });

  if (entries.length > 1 && entries.every((e) => !e.formTerms?.length)) {
    const full: Range[] = Array.from({ length: dimsOf(o) }, () => FULL);
    const scope = [...new Set(entries.flatMap((e) => e.scope))].join(',');
    const groups: string[] = [];
    let ok = true;
    entries.forEach((e, i) => {
      const g = groupsFor(boxes[i], full);
      if (g === null) { ok = false; return; }
      for (const dex of e.scope) for (const grp of g) groups.push(`!${dex},${grp}`);
    });
    const text = [scope, ...groups, ...o.extraTerms, ...o.guards].join('&');
    if (ok && text.length <= o.maxLen) {
      return { pieces: [{ text, note: `All ${entries.length} targets in one string` }], warnings, boxes };
    }
  }
  const pieces = entries.flatMap((e, i) => buildEntry(e, boxes[i], o, warnings));
  return { pieces, warnings, boxes };
}
