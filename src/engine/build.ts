/* Writes the strings: which Pokémon share a paste, how a long one is split, and the terms each one gets. */
import { cellOf, type Cell as BarCell } from './appraisal';
import { coverCells, type Box, type Range } from './cover';
import { ALL_LEVELS, CPMS } from './cpm';
import { tellApart, dexTerms, type Cell } from './forms';
import { basesOf, capOf, judge, type Case, type Entry, type Group, type InfoOf } from './judge';
import { megaCount } from './levels';
import { ALL_IVS, ivIndex, ivSet, statTable } from './stats';
import { coreOf, type Piece } from './piece';
import { FULL, boxGroups, restrictionTerms, type BoxGroup } from './writer';

export type { Entry } from './judge';
export { coreOf, type Piece };

export interface BuildOptions {
  /** What the game's data says about each Pokedex number: its forms, their stats and Megas. */
  infoOf: InfoOf;
  useStars: boolean;
  /** Protection terms, AND-ed at the end of every string. */
  guards: string[];
  /** Terms the player typed, added after those as they are. They can only narrow a search, and nothing here relies on what
   * they say: the string without them (its core) is what is built, checked and measured. */
  own?: readonly string[];
  extraTerms: string[];   // e.g. ["age0"]
  maxLen: number;
  /** Characters a string takes once it is written for the player, where that differs from its English length. It must add
   * up: the size of "a,b" is that of "a", one for the comma, and that of "b". */
  size?: (text: string) => number;
  /** Characters the player's own terms take, where that differs from their length as typed. */
  ownSize?: number;
  /** Spend spare characters on CP and HP terms (default: yes). */
  refine?: boolean;
  /** Levels a keeper could be at, ascending. Default: every level 1 to 51. Narrower only in "fresh catches" mode. */
  keeperLevels?: readonly number[];
  /** Give each Pokedex number its own terms (more precise CP and HP terms, longer) rather than writing them once for all judged alike. */
  perDex?: boolean;
  /**
   * How full to pack several species into one paste before refining, as a share of maxLen.
   * 1 packs as many as fit (fewest pastes); lower values leave room for CP and HP terms; 0 gives each species its own paste.
   */
  pack?: number;
}

export interface BuildResult {
  pieces: Piece[];
  warnings: string[];
  refined: boolean;       // whether CP terms were added
}

const sizeOf = (o: BuildOptions, text: string) => (o.size ? o.size(text) : text.length);
/** Room for a string's core: the player's own terms take the rest. */
const coreMax = (o: BuildOptions) => (o.own?.length ? o.maxLen - 1 - (o.ownSize ?? o.own.join('&').length) : o.maxLen);
const dimsOf = (o: BuildOptions) => (o.useStars ? 4 : 3);

/** Levels used to estimate how often a non-keeper shows a given CP: whole levels of wild catches, 1 to 35. */
const WILD_LEVELS = 35;

/** "Outside this keeper box", for the Pokemon it applies to; every other one passes by one of the words. */
interface Clause extends BoxGroup {
  words: string[];
  cells: Cell[];          // the numbers and forms whose CPs and HPs this clause must respect
  judged: Case;
  extra: string[];        // CP and HP terms added by refinement
}

const clauseText = (g: Clause) => [...g.words, ...g.lits, ...g.extra].join(',');

function inBox(c: BarCell, b: Box) {
  return c.every((v, i) => b[i][0] <= v && v <= b[i][1]);
}

/** Indexes 0..n-1 ordered by value (ties by index), by counting: values are CPs and HPs, small whole numbers. */
function countingOrder(vals: Uint16Array): Int32Array {
  let max = 0;
  for (const v of vals) if (v > max) max = v;
  const start = new Int32Array(max + 2);
  for (const v of vals) start[v + 1]++;
  for (let v = 1; v < start.length; v++) start[v] += start[v - 1];
  const order = new Int32Array(vals.length);
  vals.forEach((v, i) => { order[start[v]++] = i; });
  return order;
}

/**
 * Spend spare characters on CP and HP terms that let a clause select more non-keepers.
 * A clause says "this Pokemon is outside keeper box B". Adding "cpX-Y" or "hpX-Y" (OR) also lets it
 * say "inside B, but at a CP (or HP) no keeper in B can have" -- safe because those sets include
 * every keeper IV in B, at every level it could be at, for every form the clause covers.
 * Candidates are the gaps between keeper values; a greedy pass picks the most newly selected
 * non-keepers per character, re-scoring as it goes so CP and HP terms don't double count.
 */
function refine(groups: Clause[], budget: number, o: BuildOptions): boolean {
  if (o.refine === false || budget <= 4) return false;
  const levels = o.keeperLevels ?? ALL_LEVELS;
  interface Cand { g: number; text: string; items: Int32Array; cost: number; gain: number }
  const cands: Cand[] = [];
  const covered: Uint8Array[] = [];
  const barCells = ALL_IVS.map((iv) => cellOf(iv, o.useStars));
  const keepSets = new Map<Case, Uint8Array>();
  groups.forEach((g, gi) => {
    let keepSet = keepSets.get(g.judged);
    if (!keepSet) keepSets.set(g.judged, keepSet = ivSet(g.judged.keepers));
    const ks = g.judged.keepers.filter((iv) => inBox(cellOf(iv, o.useStars), g.box));
    const caps = ks.map((iv) => capOf(g.judged.levelCaps, iv));
    const Kcp = new Uint8Array(65536), Khp = new Uint8Array(65536); // 1 at each value a keeper could show
    const n = CPMS.length;
    const stats = new Map(g.cells.flatMap((c) => basesOf(o.infoOf(c.dex), c.form).map((b) => [`${c.dex} ${b.atk},${b.def},${b.hp}`, b] as const)));
    // The non-keepers in the box, each at every level a wild one could be, for each set of stats.
    const others = ALL_IVS.filter((iv, i) => !keepSet[ivIndex(iv)] && inBox(barCells[i], g.box));
    const count = others.length * WILD_LEVELS * stats.size;
    const itemCp = new Uint16Array(count), itemHp = new Uint16Array(count);
    let item = 0;
    for (const b of stats.values()) {
      const t = statTable(b);
      ks.forEach((iv, k) => {
        const row = ivIndex(iv) * n;
        for (const L of levels) if (L <= caps[k]) {
          const at = row + Math.round((L - 1) * 2), cp2 = t.otherCp.get(at), hp2 = t.otherHp.get(at);
          Kcp[t.cp[at]] = 1; Khp[t.hp[at]] = 1;
          if (cp2) Kcp[cp2] = 1;
          if (hp2) Khp[hp2] = 1;
        }
      });
      for (const iv of others) {
        const row = ivIndex(iv) * n;
        for (let li = 0; li < WILD_LEVELS * 2; li += 2) { itemCp[item] = t.cp[row + li]; itemHp[item++] = t.hp[row + li]; }
      }
    }
    covered.push(new Uint8Array(count));
    if (!count) return;
    for (const [kind, K] of [['cp', Kcp], ['hp', Khp]] as const) {
      // Items ordered by value, so each gap's items are one slice found by binary search.
      const vals = kind === 'cp' ? itemCp : itemHp;
      const order = countingOrder(vals);
      const firstAtLeast = (v: number) => {
        let lo = 0, hi = order.length;
        while (lo < hi) { const m = (lo + hi) >> 1; if (vals[order[m]] < v) lo = m + 1; else hi = m; }
        return lo;
      };
      const gaps: [number, number][] = [];
      let prev = 9; // CP and HP are never below 10
      for (let k = K.indexOf(1); k >= 0; k = K.indexOf(1, k + 1)) { if (k > prev + 1) gaps.push([prev + 1, k - 1]); prev = k; }
      gaps.push([prev + 1, Infinity]);
      for (const [lo, hi] of gaps) {
        const idx = order.subarray(firstAtLeast(lo), hi === Infinity ? order.length : firstAtLeast(hi + 1));
        if (!idx.length) continue;
        const text = hi === Infinity ? `${kind}${lo}-` : lo === hi ? `${kind}${lo}` : `${kind}${lo}-${hi}`;
        cands.push({ g: gi, text, items: idx, cost: sizeOf(o, text) + 1, gain: idx.length });
      }
    }
  });
  let left = budget;
  let any = false;
  // lazy greedy: gains only shrink, so re-score the top candidate until it stays on top
  // The list stays sorted best first (a stable sort, as one full re-sort per step would leave it): only the top's
  // gain changes, and it goes back in ahead of any candidates with the same ratio, where that re-sort would put it.
  const heap = cands.slice().sort((a, b) => b.gain / b.cost - a.gain / a.cost);
  while (heap.length) {
    const c = heap[0];
    const cov = covered[c.g];
    let fresh = 0;
    for (const i of c.items) if (!cov[i]) fresh++;
    if (fresh !== c.gain) {
      c.gain = fresh;
      heap.shift();
      if (fresh) {
        const r = fresh / c.cost;
        let lo = 0, hi = heap.length;
        while (lo < hi) { const m = (lo + hi) >> 1; if (heap[m].gain / heap[m].cost > r) lo = m + 1; else hi = m; }
        heap.splice(lo, 0, c);
      }
      continue;
    }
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

/** Everything one paste says, before it is put together. */
interface Draft { scope: string; fixed: string[]; limits: string[]; clauses: Clause[]; tail: string[] }
const textOf = (d: Draft) => [d.scope, ...d.fixed, ...d.limits, ...d.clauses.map(clauseText), ...d.tail].join('&');

/**
 * The protection terms for one paste. "mega0" (never Mega Evolved) also leaves out every Pokemon that can't Mega Evolve,
 * so it is written for those with a Mega only ("!6,mega0"), letting other numbers and regional forms through, and
 * Shadow ones when the player sorts those: none can Mega Evolve. "!xxl" would hide a form that is XXL by definition (Super
 * Size Gourgeist), so where one is sorted its number is let through ("!xxl,711"): its other sizes are never XXL.
 */
function guardTail(sorted: readonly Cell[], o: BuildOptions): string[] {
  const shadows = o.guards.includes('!shadow') ? [] : ['shadow'];
  const xxl = sorted.filter((c) => c.form.size === 'xxl').map((c) => c.dex);
  return o.guards.flatMap((g) => (g === '!xxl' ? [[g, ...dexTerms(xxl)].join(',')] : g !== 'mega0' ? g.split('&') : tellApart(sorted.filter((c) => megaCount(o.infoOf(c.dex), c.form)), sorted).map((x) => [...x.words, 'mega0', ...shadows].join(','))));
}

/** A builder for one set of options: remembers each case's boxes, which the packing asks for again and again. */
function drafter(o: BuildOptions) {
  const known = new Map<Case, Box[] | null>();
  /** The keeper boxes of a case; null when every IV is a keeper at any level, so nothing can go. */
  const boxesOf = (c: Case) => {
    if (!known.has(c)) known.set(c, c.keepers.length >= ALL_IVS.length && !Object.values(c.levelCaps ?? {}).some(Number.isFinite) ? null : coverCells(c.keepers.map((iv) => cellOf(iv, o.useStars)), dimsOf(o)));
    return known.get(c)!;
  };
  /** The keeper boxes within these bars; null when they could all hide a keeper. */
  const within = (c: Case, r: readonly Range[]) => { const b = boxesOf(c); return b && boxGroups(b, r); };
  const full: Range[] = Array.from({ length: dimsOf(o) }, () => FULL);
  /** One paste for these groups, within these bars; null when it has nothing to select. */
  const draft = (groups: readonly Group[], r: readonly Range[] = full): Draft | null => {
    const sorts = groups.flatMap((g) => g.cases.flatMap((c) => { const boxes = within(c, r); return boxes ? [{ c, boxes }] : []; }));
    if (!sorts.length) return null;
    const sorted = sorts.flatMap((x) => x.c.cells), dexes = new Set(sorted.map((c) => c.dex));
    const kept = groups.flatMap((g) => [...g.out, ...g.cases.filter((c) => !sorts.some((x) => x.c === c)).flatMap((c) => c.cells)]).filter((c) => dexes.has(c.dex));
    const tail = [...o.extraTerms, ...guardTail(sorted, o)];
    // The words that keep other forms out; a protection may say it already ("!costume").
    const fixed = [...new Set(tellApart(kept, sorted).map((x) => x.words.join(',')))].filter((t) => !tail.includes(t));
    const clauses = sorts.flatMap(({ c, boxes }) => {
      const parts = o.perDex ? [...new Set(c.cells.map((x) => x.dex))].flatMap((d) => tellApart(c.cells.filter((x) => x.dex === d), sorted)) : tellApart(c.cells, sorted);
      return parts.flatMap(({ cells, words }) => boxes.map((b) => ({ ...b, words, cells, judged: c, extra: [] })));
    });
    return { scope: dexTerms(dexes).join(','), fixed, limits: restrictionTerms(r), clauses, tail };
  };
  return { draft, within, full };
}

export function buildTransfer(entries: Entry[], o: BuildOptions): BuildResult {
  const warnings: string[] = [];
  const groups = judge(entries, o.infoOf);
  const { draft, within, full } = drafter(o);
  const max = coreMax(o);
  for (const e of entries) if (!e.keepers.length) warnings.push(`${e.label}: no IV combination meets these requirements, so every one of them would be transferred.`);
  // Nothing to transfer: every bar combination could hide a keeper, or every IV is one at any level.
  for (const g of groups) {
    const stuck = g.cases.filter((c) => !within(c, full));
    if (!stuck.length) continue;
    const names = [...new Set(stuck.flatMap((c) => c.cells.map((x) => c.by.map((i) => entries[i].names?.[x.dex]).find(Boolean) ?? `#${x.dex}`)))];
    warnings.push(stuck.length === g.cases.length ? `${g.label}: every appraisal combination could hide a keeper, so nothing can be transferred safely.`
      : `${g.label}: every appraisal combination of ${names.join(', ')} could hide a keeper, so ${names.length === 1 ? 'it stays' : 'they stay'}.`);
  }

  let refined = false;
  const finish = (d: Draft): Omit<Piece, 'note'> => {
    if (refine(d.clauses, max - sizeOf(o, textOf(d)), o)) refined = true;
    const core = textOf(d);
    return o.own?.length ? { text: [core, ...o.own].join('&'), core } : { text: core };
  };
  /** One group's pastes, splitting the IV space until each fits. */
  const split = (g: Group, r: Range[]): Draft[] => {
    const d = draft([g], r);
    if (!d) return []; // every IV in this region could be a keeper: nothing to transfer here
    const size = sizeOf(o, textOf(d));
    if (size <= max) return [d];
    let dim = -1, width = 0;
    r.forEach(([lo, hi], i) => { if (hi - lo > width) { width = hi - lo; dim = i; } });
    if (dim < 0) {
      warnings.push(`${g.label}: a piece is ${size + o.maxLen - max} characters even after splitting; raise the length limit or turn off extra terms.`);
      return [];
    }
    const [lo, hi] = r[dim], mid = Math.floor((lo + hi) / 2);
    return [[lo, mid], [mid + 1, hi]].flatMap((half) => split(g, r.map((x, i) => (i === dim ? half : x)) as Range[]));
  };
  const alone = (gs: readonly Group[]) => { const d = draft(gs); return d ? sizeOf(o, textOf(d)) : 0; };
  /** Items packed into shared pastes: first fit, largest first, each up to `cap` before CP and HP terms. */
  const packed = (items: readonly Group[], cap: number): Group[][] => {
    const size = new Map(items.map((g) => [g, alone([g])]));
    const bins: Group[][] = [];
    for (const g of [...items].sort((a, b) => size.get(b)! - size.get(a)!)) {
      const bin = size.get(g)! > cap ? undefined : bins.find((b) => size.get(b[0])! <= cap && alone([...b, g]) <= cap);
      if (bin) bin.push(g); else bins.push([g]);
    }
    return bins;
  };
  // A family too long for one paste is divided by what its Pokemon can still become (Eevee apart from its evolutions).
  const items = groups.filter((g) => alone([g])).flatMap((g): Group[] => {
    if (alone([g]) <= max || g.cases.length < 2) return [g];
    const parts = g.cases.filter((c) => within(c, full)).map((c): Group => ({ ...g, cases: [c], out: [...g.out, ...g.cases.filter((x) => x !== c).flatMap((x) => x.cells)].filter((x) => c.cells.some((y) => y.dex === x.dex)) }));
    return packed(parts, max).map((bin) => joined(g, bin));
  });
  const order = new Map(items.map((g, i) => [g, i]));
  const bins = packed(items, Math.floor((o.pack ?? 1) * max)).map((b) => b.sort((x, y) => order.get(x)! - order.get(y)!)).sort((x, y) => order.get(x[0])! - order.get(y[0])!);
  const drafts = bins.flatMap((bin) => (bin.length > 1 ? [{ labels: bin.map((g) => g.label), d: draft(bin)! }] : split(bin[0], full).map((d) => ({ labels: [bin[0].label], d }))));
  const parts = (label: string) => drafts.filter((x) => x.labels.length === 1 && x.labels[0] === label);
  const pieces = drafts.map((x) => {
    const same = x.labels.length === 1 ? parts(x.labels[0]) : [];
    const note = x.labels.length > 1 ? `${x.labels.join(', ')} in one string` : same.length > 1 ? `${x.labels[0]}, part ${same.indexOf(x) + 1} of ${same.length}` : `${x.labels[0]}: transfers only IVs that can't be keepers`;
    return { ...finish(x.d), note };
  });
  return { pieces, warnings, refined };
}

/** Parts of a divided group that share a paste: what one leaves out may be another's to sort. */
function joined(g: Group, bin: readonly Group[]): Group {
  const cases = bin.flatMap((b) => b.cases), mine = new Set(cases.flatMap((c) => c.cells));
  return { ...g, cases, out: [...new Set(bin.flatMap((b) => b.out))].filter((x) => !mine.has(x)) };
}
