/**
 * Strings for hundreds of species at once. A string has room for a few appraisal boxes for each of a few species, not of 900. But
 * species kept for the same league keep much the same IVs, so here many share their boxes: a paste lists its numbers, then leaves out
 * the boxes any of them needs ("shared"), then, for a keeper of a few species only, a box for that number alone ("!183,…"). Every
 * number is in one paste, and no term reads CP or HP, so a string is as safe at any level. What is built here is checked by
 * verify.ts, which reads the finished text.
 */
import { cellKey, cellOf, starKept, type KeepStars } from './appraisal';
import { dexTerms } from './forms';
import { ALL_IVS } from './stats';

/** One Pokédex number to sort. keep: 1 at each IV (by ivIndex) to leave alone. */
export interface Need {
  dex: number; keep: Uint8Array;
  /** Leaves its 3-star ones alone too, or those of them with 15 Attack. */
  stars?: KeepStars;
  /** Has a Mega, so it needs a term for ones that have Mega Evolved. Each is a list of words that let its forms without one through, such as "alola" for Raichu: often none. */
  mega?: readonly string[][];
  /** How often players catch one, beside the others: 1 for what is found in the wild, less for evolutions. */
  weight: number;
}
export interface ManyOptions {
  /** Characters a paste holds, without what every paste ends with (protections, days). */
  room: number;
  /** The lengths of "attack", "defense" and "hp" in the game's language, of "mega0" (with what follows it), and of the words for forms. */
  words?: { attack: number; defense: number; hp: number; mega: number; forms: Readonly<Record<string, number>> };
  /** The term for a number with a Mega, after "!N," and the words for its forms without one: "mega0", or "mega0,shadow" where Shadow ones are sorted. '' for none. */
  megaTerm: string;
}
export interface Paste { dexes: number[]; text: string; length: number }

/** The distinct appraisals (three bars and stars), and which each IV has. */
const CELLS: (readonly number[])[] = [];
const CELL_OF = new Uint8Array(ALL_IVS.length);
{
  const seen = new Map<string, number>();
  ALL_IVS.forEach((iv, i) => {
    const c = cellOf(iv, true), k = cellKey(c);
    if (!seen.has(k)) { seen.set(k, CELLS.length); CELLS.push(c); }
    CELL_OF[i] = seen.get(k)!;
  });
}
const NC = CELLS.length;
/** Every combination of three bars and stars by place, though most never occur (0 bars with 4 stars): a box may cover those freely. */
const place = (a: number, d: number, h: number, s: number) => a + 5 * d + 25 * h + 125 * s;
const CELL_AT = new Int16Array(625).fill(-1);
CELLS.forEach((c, i) => { CELL_AT[place(c[0], c[1], c[2], c[3])] = i; });

/** How likely a catch has each IV: most are wild ones, some weather boosted (4 or more in each), some from raids, eggs and research (10 or more). */
const LIKELY = (() => {
  const w = new Float64Array(ALL_IVS.length);
  for (const [least, share] of [[0, 0.6], [4, 0.25], [10, 0.15]]) {
    const each = share / (16 - least) ** 3;
    ALL_IVS.forEach((iv, i) => { if (iv[0] >= least && iv[1] >= least && iv[2] >= least) w[i] += each; });
  }
  return w;
})();

/** Bars and stars from and to, both included. */
type Box = readonly (readonly [number, number])[];
const WORDS = ['attack', 'defense', 'hp'] as const;
const range = (a: number, b: number) => (a === b ? `${a}` : `${a}-${b}`);
/** What leaves a box out of a search: any bar or star outside it ("0-2attack,4attack,0*"). The game ignores "!" on bars. */
function outside(b: Box): string {
  const out: string[] = [];
  for (let d = 0; d < 3; d++) {
    if (b[d][0] > 0) out.push(range(0, b[d][0] - 1) + WORDS[d]);
    if (b[d][1] < 4) out.push(range(b[d][1] + 1, 4) + WORDS[d]);
  }
  for (let s = 0; s < 5; s++) if (s < b[3][0] || s > b[3][1]) out.push(`${s}*`);
  return out.join(',');
}
/** A term that finds nothing. */
const NOTHING = { text: '0*&1*', length: 5 };
/** The order in which a box grows from one cell: different ones find different boxes. */
const GROW = [[0, 1, 2, 3], [1, 2, 0, 3], [2, 1, 0, 3], [3, 0, 1, 2], [3, 2, 1, 0], [0, 3, 2, 1], [1, 3, 0, 2], [2, 3, 1, 0]];

/** Builds the pastes for some numbers. Holds what it has worked out, so changing a few species is quick. */
export class ManyBuilder {
  private readonly covers = new Map<string, { text: string; length: number }[]>();
  private readonly extra: readonly number[];
  constructor(private readonly o: ManyOptions) {
    const w = o.words;
    this.extra = w ? [w.attack - 6, w.defense - 7, w.hp - 2] : [0, 0, 0];
  }

  /** Clauses that leave out all of these cells, and nothing but what may be left out. */
  private cover(need: number[], may: Uint8Array): { text: string; length: number }[] {
    const key = `${need.join()}|${String.fromCharCode(...may)}`, had = this.covers.get(key);
    if (had) return had;
    const free = new Uint8Array(625);
    for (let at = 0; at < 625; at++) free[at] = CELL_AT[at] < 0 || may[CELL_AT[at]] ? 1 : 0;
    const boxes = new Map<number, { clause: { text: string; length: number }; has: number[] }>();
    const lo = [0, 0, 0, 0], hi = [0, 0, 0, 0];
    for (const n of need) for (const order of GROW) {
      for (let i = 0; i < 4; i++) lo[i] = hi[i] = CELLS[n][i];
      for (const d of order) for (const up of [0, 1]) for (;;) {
        const edge = up ? hi[d] + 1 : lo[d] - 1;
        if (edge < 0 || edge > 4) break;
        const l = lo[d], h = hi[d];
        lo[d] = hi[d] = edge; // the slice the box would gain
        let ok = true;
        for (let s = lo[3]; ok && s <= hi[3]; s++) for (let z = lo[2]; ok && z <= hi[2]; z++) for (let y = lo[1]; ok && y <= hi[1]; y++) for (let x = lo[0]; ok && x <= hi[0]; x++) ok = free[place(x, y, z, s)] === 1;
        lo[d] = ok && !up ? edge : l; hi[d] = ok && up ? edge : h;
        if (!ok) break;
      }
      const k = place(lo[0], lo[1], lo[2], lo[3]) * 625 + place(hi[0], hi[1], hi[2], hi[3]);
      if (!boxes.has(k)) boxes.set(k, { clause: this.sized(outside(lo.map((v, i) => [v, hi[i]] as const))), has: need.filter((c) => CELLS[c].every((v, i) => v >= lo[i] && v <= hi[i])) });
    }
    // The box that leaves out most for its length, until all are out.
    const all = [...boxes.values()], left = new Set(need), out: { text: string; length: number }[] = [];
    while (left.size) {
      let best = all[0], most = -1;
      for (const x of all) {
        let gain = 0;
        for (const c of x.has) if (left.has(c)) gain++;
        const v = gain / (x.clause.length + 7);
        if (gain && v > most) { most = v; best = x; }
      }
      out.push(best.clause);
      for (const c of best.has) left.delete(c);
    }
    if (this.covers.size > 100_000) this.covers.clear();
    this.covers.set(key, out);
    return out;
  }
  private sized(text: string) {
    let length = text.length;
    WORDS.forEach((w, i) => { if (this.extra[i]) length += this.extra[i] * (text.split(w).length - 1); });
    return { text, length };
  }

  /** The string for these species, with these cells left out for all of them. */
  private write(species: readonly Sorted[], shared: Uint8Array): Paste {
    const dexes = species.map((s) => s.need.dex).sort((a, b) => a - b);
    const parts = [this.sized(dexTerms(dexes).join(','))];
    const all: number[] = [];
    for (let c = 0; c < NC; c++) if (shared[c]) all.push(c);
    // With every cell left out there is no "outside" to write, and the game may well read a blank term as "anything": no Pokémon has two star ratings.
    if (all.length) parts.push(...this.cover(all, shared).map((x) => (x.text ? x : NOTHING)));
    for (const s of species) {
      const own = s.kept.filter((c) => !shared[c]);
      if (!own.length) continue;
      const may = shared.slice();
      for (const c of s.may) may[c] = 1;
      for (const x of this.cover(own, may)) parts.push(this.sized([`!${s.need.dex}`, ...(x.text ? [x.text] : [])].join(','))); // alone where all of it stays
    }
    const mega = this.o.megaTerm, megaLength = this.o.words?.mega ?? mega.length;
    if (mega) for (const s of species) for (const forms of s.need.mega ?? []) {
      parts.push({ text: [`!${s.need.dex}`, ...forms, mega].join(','), length: megaLength + String(s.need.dex).length + 2 + forms.reduce((v, w) => v + (this.o.words?.forms[w] ?? w.length) + 1, 0) });
    }
    for (const [which, others] of [[true, ['0*', '1*', '2*']], ['attack', ['0*', '1*', '2*', '0-3attack']]] as const) {
      if (species.some((s) => s.need.stars === which)) parts.push(this.sized([...dexTerms(species.filter((s) => s.need.stars !== which).map((s) => s.need.dex)), ...others].join(',')));
    }
    return { dexes, text: parts.map((x) => x.text).join('&'), length: parts.reduce((n, x) => n + x.length + 1, -1) };
  }

  /**
   * The paste for these species that selects most. Each cell some of them keep is either left out for all, or only for those: the
   * price asked for a character decides, and is lowered as far as the paste has room. Then what room remains is used up, cell by cell.
   * Null when they don't fit however little the paste selects.
   */
  paste(species: readonly Sorted[]): (Paste & { shared: Uint8Array; price: number }) | null {
    const users = new Float64Array(NC), gain = new Float64Array(NC), { room } = this.o;
    for (const s of species) { for (const c of s.kept) users[c]++; for (let c = 0; c < NC; c++) gain[c] += s.loses[c]; }
    const at = (price: number) => Uint8Array.from(users, (n, c) => (n && gain[c] < price * n * CLAUSE ? 1 : 0));
    let shared = at(Infinity), price = 1, low = 1e-9;
    let best = this.write(species, shared);
    if (best.length > room) return null;
    for (let i = 0; i < 12; i++) {
      const middle = Math.sqrt(low * price), next = at(middle), w = this.write(species, next);
      if (w.length <= room) { price = middle; shared = next; best = w; } else low = middle;
    }
    for (let step = 0; step < 120; step++) {
      const order = [...gain.keys()].filter((c) => shared[c] && gain[c] > 1e-7).sort((a, b) => gain[b] / (users[b] * CLAUSE + 5) - gain[a] / (users[a] * CLAUSE + 5)).slice(0, 12);
      const found = order.some((c) => {
        if (users[c] * 12 > room - best.length + 60) return false;
        shared[c] = 0;
        const w = this.write(species, shared);
        if (w.length <= room) { best = w; return true; }
        shared[c] = 1;
        return false;
      });
      if (!found) break;
    }
    return { ...best, shared, price };
  }
}
/** About how long a clause for one species is. */
const CLAUSE = 30;

/** A need, as the builder reads it. */
export interface Sorted {
  need: Need;
  /** The cells its own keepers are in, and those that may be left out for it too: none of its catches there would be missed. */
  kept: number[]; may: number[];
  /** What leaving out each cell would lose: how many of its catches there could have been transferred. */
  loses: Float64Array;
}
export function sorted(need: Need): Sorted {
  const loses = new Float64Array(NC), holds = new Uint8Array(NC);
  for (let i = 0; i < CELL_OF.length; i++) if (need.keep[i]) holds[CELL_OF[i]] = 1; else loses[CELL_OF[i]] += LIKELY[i] * need.weight;
  const kept: number[] = [], may: number[] = [];
  for (let c = 0; c < NC; c++) {
    if (starKept(need.stars, CELLS[c][0], CELLS[c][3])) { loses[c] = 0; may.push(c); } // the paste's last clauses leave these alone
    else if (holds[c]) { kept.push(c); may.push(c); }
  }
  return { need, kept, may, loses };
}

/** What a species would lose in a paste: what the others' keepers leave out for it, and the room its own would take. */
function costIn(s: Sorted, { shared, price }: { shared: Uint8Array; price: number }): number {
  let v = 0;
  for (let c = 0; c < NC; c++) if (shared[c]) v += s.loses[c];
  for (const c of s.kept) v += shared[c] ? -s.loses[c] : price * CLAUSE;
  return v;
}
/** For each species, the paste it loses least in. */
export const regroup = (species: readonly Sorted[], pastes: readonly { shared: Uint8Array; price: number }[]): number[] => {
  const price = pastes.reduce((n, p) => n + p.price, 0) / pastes.length;
  return species.map((s) => { let best = 0, least = Infinity; pastes.forEach((p, k) => { const v = costIn(s, { shared: p.shared, price }); if (v < least - 1e-12) { least = v; best = k; } }); return best; });
};

/** Share of the catches of these species that the pastes leave, by how likely each IV is. Its own keepers count too. */
export function leftIn(species: readonly Sorted[], shared: Uint8Array): number {
  let left = 0;
  for (const s of species) {
    const own = new Set(s.kept);
    for (let c = 0; c < NC; c++) if (shared[c] || own.has(c)) left += s.loses[c];
    for (let i = 0; i < CELL_OF.length; i++) if (s.need.keep[i] || starKept(s.need.stars, CELLS[CELL_OF[i]][0], CELLS[CELL_OF[i]][3])) left += LIKELY[i] * s.need.weight;
  }
  return left;
}

/** A first grouping, from nothing: joins the two groups that lose least by it, until `count` are left. */
export function group(species: readonly Sorted[], count: number): number[] {
  interface Pile { members: number[]; holds: Uint8Array; loses: Float64Array; own: number }
  const piles = new Map<string, Pile>();
  species.forEach((s, i) => {
    const holds = new Uint8Array(NC);
    for (const c of s.kept) holds[c] = 1;
    const key = String.fromCharCode(...holds), p = piles.get(key) ?? { members: [], holds, loses: new Float64Array(NC), own: 0 };
    piles.set(key, p); p.members.push(i);
    for (let c = 0; c < NC; c++) { p.loses[c] += s.loses[c]; if (holds[c]) p.own += s.loses[c]; }
  });
  const all: (Pile | null)[] = [...piles.values()], near = new Int32Array(all.length).fill(-1), price = new Float64Array(all.length).fill(Infinity);
  const cost = (a: Pile, b: Pile) => { let t = -a.own - b.own; for (let c = 0; c < NC; c++) if (a.holds[c] | b.holds[c]) t += a.loses[c] + b.loses[c]; return t; };
  const look = (i: number) => {
    price[i] = Infinity; near[i] = -1;
    for (let j = i + 1; j < all.length; j++) if (all[j]) { const v = cost(all[i]!, all[j]!); if (v < price[i]) { price[i] = v; near[i] = j; } }
  };
  all.forEach((_, i) => look(i));
  for (let left = all.length; left > count; left--) {
    let i = -1;
    for (let k = 0; k < all.length; k++) if (all[k] && near[k] >= 0 && (i < 0 || price[k] < price[i])) i = k;
    const j = near[i], a = all[i]!, b = all[j]!;
    const holds = a.holds.map((x, c) => x | b.holds[c]), loses = a.loses.map((x, c) => x + b.loses[c]);
    all[i] = { members: [...a.members, ...b.members], holds, loses, own: a.own + b.own + price[i] };
    all[j] = null;
    look(i);
    for (let k = 0; k < all.length; k++) {
      if (!all[k] || k === i) continue;
      if (near[k] === i || near[k] === j) look(k);
      else if (k < i) { const v = cost(all[k]!, all[i]!); if (v < price[k]) { price[k] = v; near[k] = i; } }
    }
  }
  const of = new Array<number>(species.length).fill(0);
  all.filter((p) => p !== null).forEach((p, k) => p.members.forEach((m) => { of[m] = k; }));
  return of;
}
