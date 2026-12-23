import { cellOf, type Cell } from './appraisal';
import { coverCells, type Box, type Range } from './cover';
import { ALL_LEVELS, CPMS } from './cpm';
import { ALL_IVS, ivIndex, statTable } from './stats';
import { FULL, boxGroups, restrictionTerms, type BoxGroup } from './writer';
import type { BaseStats, IV } from './types';
import { GENDERS, SIZES, formKey, formPasses, mentionsGender, type Form } from './forms';
import { levelsFor, type KeeperLevels } from './levels';

export interface Entry {
  label: string;          // for messages, e.g. "Azumarill"
  scope: number[];        // Pokedex numbers the string applies to (target, or whole family)
  formTerms?: string[];   // AND-ed terms that pin the form, e.g. ["galar"] or ["!galar", "!alola"], or for one dex only, "!105,!kanto"
  keepers: IV[];
  /**
   * Highest level each keeper ("a,d,s") needs protecting at. A Pokemon past its league's CP cap
   * can't be used there, so it stops being a keeper. Keepers not listed are protected at every level.
   */
  levelCaps?: Record<string, number>;
}

/** Highest level this keeper must be protected at (Infinity when it has no cap). */
export const capOf = (caps: Record<string, number> | undefined, iv: IV): number => caps?.[iv.join(',')] ?? Infinity;

export interface BuildOptions {
  useStars: boolean;
  guards: string[];
  extraTerms: string[];   // e.g. ["age0"]
  maxLen: number;
  /** Characters a string takes once it is written for the player, where that differs from its English length. It must add
   * up: the size of "a,b" is that of "a", one for the comma, and that of "b". */
  size?: (text: string) => number;
  /** Base stats of every form a dex number can be under these form terms. Enables CP refinement. */
  formBases?: (dex: number, formTerms: string[]) => BaseStats[];
  /** The forms each Pokedex number comes in (regions and size classes; genders are added as needed). Lets entries whose form terms differ share one string. */
  forms?: (dex: number) => Form[];
  /** Regions whose form of a Pokedex number can Mega Evolve, among the forms these terms let through. Without it, no string carries the Mega Evolved protection. */
  megas?: (dex: number, formTerms: readonly string[]) => readonly string[];
  /** Levels a keeper could be at. Default: every level 1 to 51. Narrower only in "fresh catches" mode. */
  keeperLevels?: KeeperLevels;
  /** With CP refinement, give each Pokedex number in a family its own groups (more precise, longer). */
  perDex?: boolean;
  /**
   * How full to pack several species into one paste before refining, as a share of maxLen.
   * 1 packs as many as fit (fewest pastes); lower values leave room for CP and HP terms; 0 gives each species its own paste.
   */
  pack?: number;
}

export interface Piece { text: string; note: string }

export interface BuildResult {
  pieces: Piece[];
  warnings: string[];
  refined: boolean;       // whether CP terms were added
}

const sizeOf = (o: BuildOptions, text: string) => (o.size ? o.size(text) : text.length);
const dimsOf = (o: BuildOptions) => (o.useStars ? 4 : 3);
const fullRestriction = (o: BuildOptions): Range[] => Array.from({ length: dimsOf(o) }, () => FULL);

/** Levels used to estimate how often a non-keeper shows a given CP: whole levels of wild catches. */
const WILD_LEVELS = Array.from({ length: 35 }, (_, i) => i + 1);

interface Group extends BoxGroup {
  prefix: string[];       // e.g. ["!183"] in a multi-species string
  dexes: number[];        // dex numbers whose CPs this group must respect
  formTerms: string[];
  keepers: IV[];
  levelCaps?: Record<string, number>;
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
/** Indexes 0..n-1 ordered by value (ties by index), by counting: values are CPs and HPs, small whole numbers. */
function countingOrder(vals: readonly number[]): Int32Array {
  let max = 0;
  for (const v of vals) if (v > max) max = v;
  const start = new Int32Array(max + 2);
  for (const v of vals) start[v + 1]++;
  for (let v = 1; v < start.length; v++) start[v] += start[v - 1];
  const order = new Int32Array(vals.length);
  vals.forEach((v, i) => { order[start[v]++] = i; });
  return order;
}

function refine(groups: Group[], budget: number, o: BuildOptions): boolean {
  if (!o.formBases || budget <= 4) return false;
  const levels = o.keeperLevels ?? ALL_LEVELS;
  interface Cand { g: number; text: string; items: Int32Array; cost: number; gain: number }
  const cands: Cand[] = [];
  const covered: Uint8Array[] = [];
  const cells = ALL_IVS.map((iv) => cellOf(iv, o.useStars));
  groups.forEach((g, gi) => {
    const keepSet = new Set(g.keepers.map((k) => k.join(',')));
    const ks = g.keepers.filter((iv) => inBox(cellOf(iv, o.useStars), g.box));
    const Kcp = new Set<number>(), Khp = new Set<number>();
    const itemCp: number[] = [], itemHp: number[] = [];
    const n = CPMS.length;
    for (const dex of g.dexes) {
      const bases = o.formBases!(dex, g.formTerms);
      for (const iv of ks) {
        const cap = capOf(g.levelCaps, iv);
        for (const b of bases) {
          const t = statTable(b), row = ivIndex(iv) * n;
          for (const L of levelsFor(levels, iv)) if (L <= cap) {
            const at = row + Math.round((L - 1) * 2), cp2 = t.otherCp.get(at), hp2 = t.otherHp.get(at);
            Kcp.add(t.cp[at]); Khp.add(t.hp[at]);
            if (cp2) Kcp.add(cp2);
            if (hp2) Khp.add(hp2);
          }
        }
      }
      const b0 = bases[0];
      if (!b0) continue;
      const t0 = statTable(b0);
      for (let i = 0; i < ALL_IVS.length; i++) {
        const iv = ALL_IVS[i];
        if (keepSet.has(iv.join(',')) || !inBox(cells[i], g.box)) continue;
        const row = ivIndex(iv) * n;
        for (const L of WILD_LEVELS) { itemCp.push(t0.cp[row + (L - 1) * 2]); itemHp.push(t0.hp[row + (L - 1) * 2]); }
      }
    }
    const count = itemCp.length;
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
      const sorted = [...K].sort((a, b) => a - b);
      const gaps: [number, number][] = [];
      let prev = 9; // CP and HP are never below 10
      for (const k of sorted) { if (k > prev + 1) gaps.push([prev + 1, k - 1]); prev = k; }
      gaps.push([prev + 1, Infinity]);
      for (const [lo, hi] of gaps) {
        const idx = order.slice(firstAtLeast(lo), hi === Infinity ? order.length : firstAtLeast(hi + 1));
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

function describe(r: readonly Range[]): string {
  const t = restrictionTerms(r);
  return t.length ? `only Pokemon matching ${t.join(' & ')}` : 'all';
}

/**
 * The protection terms for one paste. "mega0" (never Mega Evolved) also leaves out every Pokemon that can't Mega Evolve,
 * so it is written per Pokedex number with a Mega the string can reach ("!6,mega0"), letting its other regional forms through, and
 * Shadow ones and a costume form with its own stats (Armored Mewtwo) when the player sorts those: none can Mega Evolve.
 */
function guardTail(entries: readonly Entry[], o: BuildOptions): string[] {
  const scope = [...new Set(entries.flatMap((e) => e.scope))];
  const shadows = o.guards.includes('!shadow') ? [] : ['shadow'];
  const costumes = o.guards.includes('!costume') ? [] : ['costume'];
  return o.guards.flatMap((g) => {
    if (g !== 'mega0') return [g];
    return scope.flatMap((dex) => {
      const can = entries.flatMap((e) => (e.scope.includes(dex) ? o.megas?.(dex, e.formTerms ?? []) ?? [] : []));
      if (!can.length) return [];
      const others = [...new Set((o.forms?.(dex) ?? []).map((f) => f.region))].filter((r) => !can.includes(r));
      return [[`!${dex}`, 'mega0', ...others, ...((o.forms?.(dex) ?? []).some((f) => f.costume) ? costumes : []), ...shadows].join(',')];
    });
  });
}

/** Build one entry's pieces, splitting the IV space until each piece fits maxLen. */
function buildEntry(e: Entry, boxes: Box[], o: BuildOptions, warnings: string[], state: { refined: boolean }): Piece[] {
  const tail = [...o.extraTerms, ...guardTail([e], o)];
  const scope = [e.scope.join(','), ...(e.formTerms ?? []).filter((t) => !tail.includes(t))].join('&'); // a protection may say it already: "!costume"
  const out: Piece[] = [];
  const rec = (r: Range[]) => {
    const bg = boxGroups(boxes, r);
    if (bg === null) return; // every IV in this region could be a keeper: nothing to transfer here
    const split = o.perDex && o.formBases && e.scope.length > 1;
    const groups: Group[] = split
      ? e.scope.flatMap((dex) => bg.map((g) => ({ ...g, prefix: [`!${dex}`], dexes: [dex], formTerms: e.formTerms ?? [], keepers: e.keepers, levelCaps: e.levelCaps, extra: [] })))
      : bg.map((g) => ({ ...g, prefix: [], dexes: e.scope, formTerms: e.formTerms ?? [], keepers: e.keepers, levelCaps: e.levelCaps, extra: [] }));
    const assemble = () => [scope, ...restrictionTerms(r), ...groups.map(groupText), ...tail].join('&');
    let text = assemble();
    const size = sizeOf(o, text);
    if (size <= o.maxLen) {
      if (refine(groups, o.maxLen - size, o)) { state.refined = true; text = assemble(); }
      out.push({ text, note: `${e.label}: transfers ${describe(r)} that cannot be keepers` });
      return;
    }
    let dim = -1;
    let width = 0;
    r.forEach(([lo, hi], i) => { if (hi - lo > width) { width = hi - lo; dim = i; } });
    if (dim < 0) {
      warnings.push(`${e.label}: a piece is ${size} characters even after splitting; raise the length limit or turn off extra terms.`);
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
export function mergeOverlapping(entries: Entry[], forms?: (dex: number) => Form[]): Entry[] {
  const groups: Entry[] = [];
  for (const e of entries) {
    let cur: Entry = { label: e.label, scope: [...e.scope], formTerms: [...(e.formTerms ?? [])], keepers: [...e.keepers], levelCaps: e.levelCaps };
    for (let i = groups.length - 1; i >= 0; i--) {
      if (groups[i].scope.some((d) => cur.scope.includes(d))) {
        const g = groups.splice(i, 1)[0];
        const seen = new Set(g.keepers.map((k) => k.join(','))), curSeen = new Set(cur.keepers.map((k) => k.join(',')));
        const keepers = [...g.keepers, ...cur.keepers.filter((k) => !seen.has(k.join(',')))];
        // a keeper of either entry is protected up to the higher of its two caps
        const capIn = (x: Entry, has: Set<string>, k: IV) => (has.has(k.join(',')) ? capOf(x.levelCaps, k) : -Infinity);
        const levelCaps: Record<string, number> = {};
        for (const k of keepers) { const c = Math.max(capIn(g, seen, k), capIn(cur, curSeen, k)); if (Number.isFinite(c)) levelCaps[k.join(',')] = c; }
        cur = {
          label: `${g.label} + ${cur.label}`,
          scope: [...new Set([...g.scope, ...cur.scope])],
          formTerms: mergedFormTerms(g, cur, forms),
          keepers,
          levelCaps: Object.keys(levelCaps).length ? levelCaps : undefined,
        };
      }
    }
    groups.push(cur);
  }
  return groups;
}

/** Terms (to be OR-ed) for "not this form attribute" ("!galar", "!female", "!xl"). Two have no word of their own: size "m"
 * (any size label instead) and "plain" (a costume instead). */
const SIZE_WORDS = SIZES.filter((x) => x !== 'm');
const notAttr = (attr: string): string => (attr === 'm' ? SIZE_WORDS.join(',') : attr === 'plain' ? 'costume' : `!${attr}`);

/**
 * Form terms for two merged entries: exactly the forms either covers. Meowth (!alola, !galar) with
 * Alolan Meowth (alola) gives !galar; Pikachu with Raichu (!alola) keeps !alola, as no Pikachu is Alolan.
 * Cubone with Alolan Marowak gives "!105,!kanto": keep Cubone, but only Alolan Marowak. With genders
 * (Indeedee): "!876,!male", or "!876,!galar,!male" when only some regions lose that gender; with sizes
 * (Pumpkaboo): "!710,!xl", or "!710,xxs,xs,xl,xxl" to leave out Average ones (no word of their own).
 * If the forms left out can't be said this way, keeps the terms both share; the safety check then refuses.
 */
function mergedFormTerms(a: Entry, b: Entry, formsAt0?: (dex: number) => Form[]): string[] {
  const shared = (a.formTerms ?? []).filter((t) => (b.formTerms ?? []).includes(t));
  if (!formsAt0) return shared;
  const genders = mentionsGender([...(a.formTerms ?? []), ...(b.formTerms ?? [])]);
  const formsAt = (dex: number): Form[] => formsAt0(dex).flatMap((f) => (genders ? GENDERS.map((gender) => ({ ...f, gender })) : [f]));
  const scope = [...new Set([...a.scope, ...b.scope])];
  const left = new Map<number, Form[]>(); // per dex: forms neither entry covers
  for (const dex of scope) {
    const covers = (e: Entry, f: Form) => e.scope.includes(dex) && formPasses(dex, f, e.formTerms ?? []);
    left.set(dex, formsAt(dex).filter((f) => !covers(a, f) && !covers(b, f)));
  }
  const isLeft = (dex: number, f: Form) => left.get(dex)!.some((x) => formKey(x) === formKey(f));
  const gone = (dex: number, keep: (f: Form) => boolean) => formsAt(dex).filter(keep).every((f) => isLeft(dex, f));
  const regionsAt = (dex: number) => [...new Set(formsAt(dex).map((f) => f.region))];
  // "!r" for the whole string where no dex covers any form of region r
  const allRegions = [...new Set(scope.flatMap(regionsAt))].sort();
  const global = allRegions.filter((r) => scope.every((dex) => !regionsAt(dex).includes(r) || gone(dex, (f) => f.region === r)));
  const out = global.map((r) => `!${r}`);
  for (const dex of scope) {
    let rest = left.get(dex)!.filter((f) => !global.includes(f.region));
    // one attribute (a region, a gender, a size or a costume) whose forms are all left out at this dex: one term for it
    for (const key of ['region', 'gender', 'size', 'costume'] as const) {
      for (const v of [...new Set(rest.map((f) => f[key]).filter((x): x is string => !!x))]) {
        if (!gone(dex, (f) => f[key] === v)) continue;
        out.push(`!${dex},${notAttr(v)}`);
        rest = rest.filter((f) => f[key] !== v);
      }
    }
    // the rest one form at a time: "not this dex, or not all of its words" (only for forms whose words say them exactly)
    for (const f of rest) {
      if (f.size === 'm') return shared;
      out.push(`!${dex},${[f.region, f.gender, f.size, f.costume].filter((w) => w !== undefined).map(notAttr).join(',')}`);
    }
  }
  return out;
}

/** Groups and fixed terms for several entries sharing one paste, or null if one has nothing to transfer. */
function combined(es: { e: Entry; box: Box[] }[], o: BuildOptions) {
  const groups: Group[] = [];
  const fixed: string[] = [];
  const dexes = [...new Set(es.flatMap(({ e }) => e.scope))];
  const tail = [...o.extraTerms, ...guardTail(es.map((x) => x.e), o)];
  for (const { e, box } of es) {
    const bg = boxGroups(box, fullRestriction(o));
    if (bg === null) return null;
    for (const dex of e.scope) {
      // "not this dex, or the right form": keeps other forms of a shared Pokedex number out
      for (const t of e.formTerms ?? []) if (!tail.includes(t)) fixed.push(`!${dex},${t}`);
      for (const g of bg) groups.push({ ...g, prefix: [`!${dex}`], dexes: [dex], formTerms: e.formTerms ?? [], keepers: e.keepers, levelCaps: e.levelCaps, extra: [] });
    }
  }
  const scope = dexes.join(',');
  const assemble = () => [scope, ...fixed, ...groups.map(groupText), ...tail].join('&');
  return { groups, assemble };
}

export function buildTransfer(input: Entry[], o: BuildOptions): BuildResult {
  const warnings: string[] = [];
  const entries = mergeOverlapping(input, o.forms);
  const boxes = entries.map((e) => coverCells(e.keepers.map((iv) => cellOf(iv, o.useStars)), dimsOf(o)));
  // Nothing to transfer: every bar combination could hide a keeper, or every IV is one at any level.
  const allKept = entries.map((e, i) => boxGroups(boxes[i], fullRestriction(o)) === null
    || (e.keepers.length >= ALL_IVS.length && !Object.values(e.levelCaps ?? {}).some(Number.isFinite)));
  entries.forEach((e, i) => {
    if (e.keepers.length === 0) warnings.push(`${e.label}: no IV combination meets these requirements, so every one of them would be transferred.`);
    if (allKept[i])
      warnings.push(`${e.label}: every appraisal combination could hide a keeper, so nothing can be transferred safely.`);
  });
  const state = { refined: false };
  const items = entries.map((e, i) => ({ e, box: boxes[i], i }));
  const transferable = items.filter((x) => !allKept[x.i]);

  // Pack species into shared pastes: first fit, largest first, up to pack x maxLen before CP and HP terms.
  const cap = Math.floor((o.pack ?? 1) * o.maxLen);
  const sizeAlone = new Map(transferable.map((x) => [x, sizeOf(o, combined([x], o)!.assemble())]));
  const bins: (typeof transferable)[] = [];
  const alone: typeof transferable = [];
  for (const x of [...transferable].sort((a, b) => sizeAlone.get(b)! - sizeAlone.get(a)!)) {
    if (sizeAlone.get(x)! > Math.max(cap, 0) || cap <= 0) { alone.push(x); continue; }
    const bin = bins.find((b) => sizeOf(o, combined([...b, x], o)!.assemble()) <= cap);
    if (bin) bin.push(x); else bins.push([x]);
  }
  const out: { order: number; pieces: Piece[] }[] = [];
  for (const bin of bins) {
    if (bin.length === 1) { alone.push(bin[0]); continue; }
    bin.sort((a, b) => a.i - b.i);
    const c = combined(bin, o)!;
    let text = c.assemble();
    if (refine(c.groups, o.maxLen - sizeOf(o, text), o)) { state.refined = true; text = c.assemble(); }
    out.push({ order: bin[0].i, pieces: [{ text, note: `${bin.map((x) => x.e.label).join(', ')} in one string` }] });
  }
  for (const x of alone) out.push({ order: x.i, pieces: buildEntry(x.e, x.box, o, warnings, state) });
  out.sort((a, b) => a.order - b.order);
  return { pieces: out.flatMap((x) => x.pieces), warnings, refined: state.refined };
}
