import { cellOf, type Cell } from './appraisal';
import { coverCells, type Box, type Range } from './cover';
import { ALL_LEVELS } from './cpm';
import { ALL_IVS, cpOf, hpOf } from './stats';
import { FULL, boxGroups, restrictionTerms, type BoxGroup } from './writer';
import type { BaseStats, IV } from './types';

export interface Entry {
  label: string;          // for messages, e.g. "Azumarill"
  scope: number[];        // Pokedex numbers the string applies to (target, or whole family)
  formTerms?: string[];   // AND-ed terms that pin the form, e.g. ["galar"] or ["!galar", "!alola"]
  keepers: IV[];
}

export interface BuildOptions {
  useStars: boolean;
  guards: string[];
  extraTerms: string[];   // e.g. ["age0"]
  maxLen: number;
  /** Base stats of every form a dex number can be under these form terms. Enables CP refinement. */
  formBases?: (dex: number, formTerms: string[]) => BaseStats[];
  /** Levels a keeper could be at. Default: every level 1 to 51. Narrower only in "fresh catches" mode. */
  keeperLevels?: readonly number[];
  /** With CP refinement, give each Pokedex number in a family its own groups (more precise, longer). */
  perDex?: boolean;
}

export interface Piece { text: string; note: string }

export interface BuildResult {
  pieces: Piece[];
  warnings: string[];
  refined: boolean;       // whether CP terms were added
}

const dimsOf = (o: BuildOptions) => (o.useStars ? 4 : 3);
const fullRestriction = (o: BuildOptions): Range[] => Array.from({ length: dimsOf(o) }, () => FULL);

/** Levels used to estimate how often a non-keeper shows a given CP: whole levels of wild catches. */
const WILD_LEVELS = Array.from({ length: 35 }, (_, i) => i + 1);

interface Group extends BoxGroup {
  prefix: string[];       // e.g. ["!183"] in a multi-species string
  dexes: number[];        // dex numbers whose CPs this group must respect
  formTerms: string[];
  keepers: IV[];
  extra: string[];        // CP terms added by refinement
}

const groupText = (g: Group) => [...g.prefix, ...g.lits, ...g.extra].join(',');

function inBox(c: Cell, b: Box) {
  return c.every((v, i) => b[i][0] <= v && v <= b[i][1]);
}

/**
 * Spend spare characters on CP and HP terms that let a group select more non-keepers.
 * A group says "this Pokemon is outside keeper box B". Adding "cpX-Y" or "hpX-Y" (OR) also lets it
 * say "inside B, but at a CP (or HP) no keeper in B can have" -- safe because those sets include
 * every keeper IV in B, at every level it could be at, for every form the string covers.
 * Candidates are the gaps between keeper values; a greedy pass picks the most newly selected
 * non-keepers per character, re-scoring as it goes so CP and HP terms don't double count.
 */
function refine(groups: Group[], budget: number, o: BuildOptions): boolean {
  if (!o.formBases || budget <= 4) return false;
  const levels = o.keeperLevels ?? ALL_LEVELS;
  interface Cand { g: number; text: string; items: Int32Array; cost: number; gain: number }
  const cands: Cand[] = [];
  const covered: Uint8Array[] = [];
  groups.forEach((g, gi) => {
    const keepSet = new Set(g.keepers.map((k) => k.join(',')));
    const inside = (iv: IV) => inBox(cellOf(iv, o.useStars), g.box);
    const ks = g.keepers.filter(inside);
    const Kcp = new Set<number>(), Khp = new Set<number>();
    const items: { cp: number; hp: number }[] = [];
    for (const dex of g.dexes) {
      const bases = o.formBases!(dex, g.formTerms);
      for (const b of bases) for (const iv of ks) for (const L of levels) { Kcp.add(cpOf(b, iv, L)); Khp.add(hpOf(b, iv, L)); }
      const b0 = bases[0];
      if (!b0) continue;
      for (const iv of ALL_IVS) {
        if (keepSet.has(iv.join(',')) || !inside(iv)) continue;
        for (const L of WILD_LEVELS) items.push({ cp: cpOf(b0, iv, L), hp: hpOf(b0, iv, L) });
      }
    }
    covered.push(new Uint8Array(items.length));
    if (!items.length) return;
    for (const [kind, K] of [['cp', Kcp], ['hp', Khp]] as const) {
      const sorted = [...K].sort((a, b) => a - b);
      const gaps: [number, number][] = [];
      let prev = 9; // CP and HP are never below 10
      for (const k of sorted) { if (k > prev + 1) gaps.push([prev + 1, k - 1]); prev = k; }
      gaps.push([prev + 1, Infinity]);
      for (const [lo, hi] of gaps) {
        const idx: number[] = [];
        items.forEach((it, i) => { const v = it[kind]; if (v >= lo && v <= hi) idx.push(i); });
        if (!idx.length) continue;
        const text = hi === Infinity ? `${kind}${lo}-` : lo === hi ? `${kind}${lo}` : `${kind}${lo}-${hi}`;
        cands.push({ g: gi, text, items: Int32Array.from(idx), cost: text.length + 1, gain: idx.length });
      }
    }
  });
  let left = budget;
  let any = false;
  // lazy greedy: gains only shrink, so re-score the top candidate until it stays on top
  const heap = cands.slice();
  while (heap.length) {
    heap.sort((a, b) => b.gain / b.cost - a.gain / a.cost);
    const c = heap[0];
    const cov = covered[c.g];
    let fresh = 0;
    for (const i of c.items) if (!cov[i]) fresh++;
    if (fresh !== c.gain) { c.gain = fresh; if (!fresh) heap.shift(); continue; }
    heap.shift();
    if (c.cost > left) continue;
    for (const i of c.items) cov[i] = 1;
    groups[c.g].extra.push(c.text);
    left -= c.cost;
    any = true;
  }
  const key = (t: string) => (t.startsWith('cp') ? 0 : 1e6) + parseInt(t.slice(2));
  for (const g of groups) g.extra.sort((a, b) => key(a) - key(b));
  return any;
}

function describe(r: readonly Range[]): string {
  const t = restrictionTerms(r);
  return t.length ? `only Pokemon matching ${t.join(' & ')}` : 'all';
}

/** Build one entry's pieces, splitting the IV space until each piece fits maxLen. */
function buildEntry(e: Entry, boxes: Box[], o: BuildOptions, warnings: string[], state: { refined: boolean }): Piece[] {
  const scope = [e.scope.join(','), ...(e.formTerms ?? [])].join('&');
  const tail = [...o.extraTerms, ...o.guards];
  const out: Piece[] = [];
  const rec = (r: Range[]) => {
    const bg = boxGroups(boxes, r);
    if (bg === null) return; // every IV in this region could be a keeper: nothing to transfer here
    const split = o.perDex && o.formBases && e.scope.length > 1;
    const groups: Group[] = split
      ? e.scope.flatMap((dex) => bg.map((g) => ({ ...g, prefix: [`!${dex}`], dexes: [dex], formTerms: e.formTerms ?? [], keepers: e.keepers, extra: [] })))
      : bg.map((g) => ({ ...g, prefix: [], dexes: e.scope, formTerms: e.formTerms ?? [], keepers: e.keepers, extra: [] }));
    const assemble = () => [scope, ...restrictionTerms(r), ...groups.map(groupText), ...tail].join('&');
    let text = assemble();
    if (text.length <= o.maxLen) {
      if (refine(groups, o.maxLen - text.length, o)) { state.refined = true; text = assemble(); }
      out.push({ text, note: `${e.label}: transfers ${describe(r)} that cannot be keepers` });
      return;
    }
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
  rec(fullRestriction(o));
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
  const boxes = entries.map((e) => coverCells(e.keepers.map((iv) => cellOf(iv, o.useStars)), dimsOf(o)));
  entries.forEach((e, i) => {
    if (e.keepers.length === 0) warnings.push(`${e.label}: no IV combination meets these requirements, so every one of them would be transferred.`);
    if (boxGroups(boxes[i], fullRestriction(o)) === null)
      warnings.push(`${e.label}: every appraisal combination could hide a keeper, so nothing can be transferred safely.`);
  });
  const state = { refined: false };

  if (entries.length > 1 && entries.every((e) => !e.formTerms?.length)) {
    const scope = [...new Set(entries.flatMap((e) => e.scope))].join(',');
    const groups: Group[] = [];
    let ok = true;
    entries.forEach((e, i) => {
      const bg = boxGroups(boxes[i], fullRestriction(o));
      if (bg === null) { ok = false; return; }
      for (const dex of e.scope) for (const g of bg) groups.push({ ...g, prefix: [`!${dex}`], dexes: [dex], formTerms: [], keepers: e.keepers, extra: [] });
    });
    const assemble = () => [scope, ...groups.map(groupText), ...o.extraTerms, ...o.guards].join('&');
    let text = assemble();
    if (ok && text.length <= o.maxLen) {
      if (refine(groups, o.maxLen - text.length, o)) { state.refined = true; text = assemble(); }
      return { pieces: [{ text, note: `All ${entries.length} species in one string` }], warnings, refined: state.refined };
    }
  }
  const pieces = entries.flatMap((e, i) => buildEntry(e, boxes[i], o, warnings, state));
  return { pieces, warnings, refined: state.refined };
}
