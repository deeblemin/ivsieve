/**
 * A second opinion on the strings, sharing no code with the site. The site's own check (engine/verify.ts) reads forms, stats,
 * levels and search words with the same functions the strings are built with, so a mistake there passes both. This one is written
 * from the game's rules and reads only the data files: keep it that way, and never import from src here.
 */
import { readFileSync } from 'node:fs';

interface Row {
  id: string; dex: number; base: { atk: number; def: number; hp: number }; mega?: string; from?: number;
  sizes?: string[]; costume?: true; types?: string[];
}
const read = (file: string) => JSON.parse(readFileSync(`src/data/${file}`, 'utf8'));
const ROWS: Row[] = read('species.json');
const WORDS: Record<string, { terms: Record<string, string> }> = read('terms.json').languages;
const STORED = ROWS.filter((r) => !r.mega);
const row = (id: string) => { const r = ROWS.find((x) => x.id === id); if (!r) throw new Error(`no species ${id}`); return r; };

// ---------- levels and stats: the multiplier of each whole level; a half level is the root of the mean of the squares beside it
const WHOLE = [0.094, 0.16639787, 0.21573247, 0.25572005, 0.29024988, 0.3210876, 0.34921268, 0.3752356, 0.39956728, 0.4225, 0.44310755, 0.4627984, 0.48168495, 0.49985844, 0.51739395, 0.5343543, 0.5507927, 0.5667545, 0.5822789, 0.5974, 0.6121573, 0.6265671, 0.64065295, 0.65443563, 0.667934, 0.6811649, 0.69414365, 0.7068842, 0.7193991, 0.7317, 0.7377695, 0.74378943, 0.74976104, 0.7556855, 0.76156384, 0.76739717, 0.7731865, 0.77893275, 0.784637, 0.7903, 0.7953, 0.8003, 0.8053, 0.8103, 0.8153, 0.8203, 0.8253, 0.8303, 0.8353, 0.8403, 0.8453];
const LEVELS = Array.from({ length: 101 }, (_, i) => 1 + i / 2);
/** Levels a catch that was never powered up can show: whole ones to 35, and any from 35 to 46 for a Mighty Pokemon, one of them for a best buddy. */
const UNPOWERED = LEVELS.map((L) => (L <= 35 ? L % 1 === 0 : L <= 46));
const SQUARE = LEVELS.map((L) => (L % 1 ? (WHOLE[L - 1.5] ** 2 + WHOLE[L - 0.5] ** 2) / 2 : WHOLE[L - 1] ** 2));
type Base = Row['base'];
type Iv = [atk: number, def: number, hp: number];
const IVS: Iv[] = Array.from({ length: 4096 }, (_, i) => [i >> 8, (i >> 4) & 15, i & 15]);
const cpAt = (b: Base, [a, d, s]: Iv, i: number) => Math.max(10, Math.floor(((b.atk + a) * Math.sqrt((b.def + d) * (b.hp + s)) * SQUARE[i]) / 10));
const hpAt = (b: Base, [, , s]: Iv, i: number) => Math.max(10, Math.floor((b.hp + s) * Math.sqrt(SQUARE[i])));

// ---------- forms: what the game's search can tell about a stored Pokemon
const VARIANTS: [RegExp, string][] = [[/_alolan/, 'alola'], [/_galarian/, 'galar'], [/_hisuian/, 'hisui'], [/_paldean|^tauros_(aqua|blaze|combat)$/, 'paldea']];
/** An answer about a row, worked out once. */
function once<T>(work: (r: Row) => T): (r: Row) => T {
  const known = new Map<Row, T>();
  return (r) => { if (!known.has(r)) known.set(r, work(r)); return known.get(r)!; };
}
const variant = once((r) => VARIANTS.find(([re]) => re.test(r.id))?.[1]);
const FIRST: [number, string][] = [[151, 'kanto'], [251, 'johto'], [386, 'hoenn'], [493, 'sinnoh'], [649, 'unova'], [721, 'kalos'], [809, 'alola'], [898, 'galar'], [905, 'hisui'], [1025, 'paldea']];
const home = (dex: number) => FIRST.find(([last]) => dex <= last)![1];
const isFemale = (r: Row) => /_female$/.test(r.id) && r.dex !== 29;
type Sex = 'male' | 'female';
/** The gender of a row the game keeps apart by gender; undefined for one that is both. */
const gender = once((r): Sex | undefined => (isFemale(r) ? 'female' : STORED.some((x) => x.dex === r.dex && variant(x) === variant(r) && isFemale(x)) ? 'male' : undefined));
const sexes = (r: Row): Sex[] => { const g = gender(r); return g ? [g] : ['male', 'female']; };
/** What makes rows one choice on the page: the same number, region, gender, sizes and costume. */
const pick = once((r) => [r.dex, variant(r), gender(r), r.sizes, r.costume].join('|'));
/** The same, with the type words that tell some of those apart (Rotom's). */
const look = (r: Row) => `${pick(r)}|${r.types}`;

/** The rows that evolve into this one, a step back. */
function parents(r: Row): Row[] {
  const before = STORED.filter((x) => x.dex === r.from && x.dex !== r.dex);
  const region = variant(r) ?? home(r.dex);
  // Alolan Raichu comes from no Alolan Pikachu; Obstagoon, native to Galar, comes from the Galarian Linoone; Linoone from the original.
  const local = before.filter((x) => variant(x) === region);
  const from = variant(r) || local.length ? local : before.filter((x) => !variant(x));
  return from.filter((x) => (!gender(x) || !gender(r) || gender(x) === gender(r)) && (!x.sizes || !r.sizes || `${x.sizes}` === `${r.sizes}`));
}
const line = (r: Row): Row[] => [r, ...parents(r).flatMap(line)];

// ---------- keepers: a top list, or every IV within limits
export type Limits = Partial<Record<'atk' | 'def' | 'hp' | 'cp' | 'product' | 'bulk', [min?: number, max?: number]>>;
/** With limits, topN counts for nothing; topAtk and topCp say what an IV must reach to be ranked in a top list at all. */
export interface Spread { league: 'little' | 'great' | 'ultra' | 'master'; topN: number; bulk?: boolean; topAtk?: number; topCp?: number; limits?: Limits; maxLevel?: number; bestBuddy?: boolean }
export interface Card { species: string; family: boolean; spreads: Spread[] }
const CAP = { little: 500, great: 1500, ultra: 2500, master: Infinity };
/** The places in IVS of what a spread keeps at this level limit, each judged at its best level under the cap. near: with near ties for last place too. */
function keeps(b: Base, s: Spread, maxLevel: number, near = false): number[] {
  const at = IVS.map((iv) => {
    let i = (maxLevel - 1) * 2;
    while (i >= 0 && cpAt(b, iv, i) > CAP[s.league]) i--;
    if (i < 0) return null;
    const m = Math.sqrt(SQUARE[i]), atk = (b.atk + iv[0]) * m, def = (b.def + iv[1]) * m, hp = hpAt(b, iv, i);
    return { atk, def, hp, cp: cpAt(b, iv, i), bulk: def * hp, product: atk * def * hp };
  });
  // Only what is clearly in: on a near tie, or right at a limit, the last digits of the multipliers decide.
  const over = (v: number, min: number) => v >= min * (1 + (near ? -1e-7 : 1e-7));
  if (s.limits) {
    const limits = Object.entries(s.limits) as [keyof Limits, [number?, number?]][];
    const within = (v: number, whole: boolean, [min = 0, max = Infinity]: [number?, number?]) => (whole ? v >= min && v <= max : (!min || over(v, min)) && over(max, v));
    return at.flatMap((x, k) => (x && limits.every(([stat, l]) => within(x[stat], stat === 'hp' || stat === 'cp', l)) ? [k] : []));
  }
  const scores = at.map((x) => (x && x.cp >= (s.topCp ?? 0) && (!s.topAtk || over(x.atk, s.topAtk)) ? (s.bulk ? x.bulk : x.product) : -1));
  const cut = [...scores].sort((x, y) => y - x)[s.topN - 1];
  return scores.flatMap((v, k) => (v >= 0 && (cut < 0 || over(v, cut)) ? [k] : []));
}

type Kept = Map<Row, Partial<Record<Sex, Int16Array>>>;
/**
 * For every stored row the cards sort, by gender (a male Espurr never becomes a female Meowstic): up to which level, as a place
 * in LEVELS, each IV must never be selected; -1: it isn't kept.
 */
function protections(cards: readonly Card[], near = false): Kept {
  const out: Kept = new Map();
  for (const c of cards) {
    const target = row(c.species), stored = target.mega ? row(target.mega) : target;
    const group = STORED.filter((x) => pick(x) === pick(stored));
    for (const kind of new Set(group.map(look))) {
      const alike = group.filter((x) => look(x) === kind), keep = new Int16Array(4096).fill(-1);
      const judged = alike.includes(stored) && target.mega ? [target, ...alike.filter((x) => x !== stored)] : alike;
      for (const f of judged) for (const s of c.spreads) for (const L of s.bestBuddy === false ? [s.maxLevel ?? 50] : [s.maxLevel ?? 50, (s.maxLevel ?? 50) + 1]) {
        for (const k of keeps(f.base, s, L, near)) {
          let last = LEVELS.length - 1; // a Mega's CP is scaled down to the cap, so it is kept at any level
          if (!f.mega) while (last >= 0 && cpAt(f.base, IVS[k], last) > CAP[s.league]) last--;
          keep[k] = Math.max(keep[k], last);
        }
      }
      keep[0] = keep[4095] = LEVELS.length - 1; // 0/0/0 and 15/15/15
      for (const r of new Set(c.family ? alike.flatMap(line) : alike)) {
        const here = out.get(r) ?? {};
        for (const g of sexes(r)) if (sexes(alike[0]).includes(g)) here[g] = here[g]?.map((v, k) => Math.max(v, keep[k])) ?? keep;
        out.set(r, here);
      }
    }
  }
  return out;
}

// ---------- the search: "&" is and, "," is or (and binds tighter), "!" is not
interface Seen { dex: number; words: Set<string>; mega: number[] | null; bars: number[]; stars: number; cp: number; hp: number; other: Record<string, number> }
type Test = (m: Seen) => boolean;
export const escaped = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function reader(lang: string): (term: string) => Test {
  const words = WORDS[lang].terms, english = new Map(Object.entries(words).map(([en, w]) => [w.toLowerCase(), en]));
  const one = (...en: string[]) => en.map((w) => escaped(words[w].toLowerCase())).join('|');
  const before = new RegExp(`^(${one('cp', 'hp', 'age', 'buddy', 'mega')})(\\d*)(-?)(\\d*)$`), after = new RegExp(`^(\\d)(?:(-)(\\d))?(${one('attack', 'defense', 'hp')})$`);
  const inside = (lo: string, dash: string, hi: string) => { const a = lo ? +lo : 0, b = dash ? (hi ? +hi : Infinity) : a; return (v: number) => v >= a && v <= b; };
  return (typed) => {
    const no = typed.startsWith('!'), t = no ? typed.slice(1) : typed;
    const not = (f: Test): Test => (no ? (m) => !f(m) : f);
    let x: RegExpExecArray | null;
    if ((x = /^(\d+)(?:(-)(\d+))?$/.exec(t))) { const ok = inside(x[1], x[2], x[3]); return not((m) => ok(m.dex)); }
    if ((x = /^([0-4])\*$/.exec(t)) && !no) { const n = +x[1]; return (m) => m.stars === n; }
    if ((x = after.exec(t)) && !no) {
      const ok = inside(x[1], x[2], x[3]), en = ['attack', 'defense', 'hp'].findIndex((w) => words[w].toLowerCase() === x![4]);
      return (m) => ok(m.bars[en]);
    }
    if ((x = before.exec(t)) && (x[2] || x[4])) {
      const en = ['cp', 'hp', 'age', 'buddy', 'mega'].find((w) => words[w].toLowerCase() === x![1])!, ok = inside(x[2], x[3], x[4]);
      if (en === 'mega') { if (no) throw new Error(`the game ignores "!" in ${typed}`); return (m) => !!m.mega?.some(ok); }
      return not((m) => ok(en === 'cp' ? m.cp : en === 'hp' ? m.hp : m.other[en] ?? 0));
    }
    if (t.startsWith('#')) return not((m) => (t === '#' ? [...m.words].some((w) => w.startsWith('#')) : m.words.has(t)));
    const slot = /^@(3?)(.+)$/.exec(t), en = english.get(slot ? slot[2] : t);
    if (!en) throw new Error(`"${typed}" is no word of the game's in ${lang}`);
    return not((m) => m.words.has(slot ? `@${slot[1]}${en}` : en));
  };
}
function parse(text: string, lang: string): Test[][] {
  const term = reader(lang);
  return text.toLowerCase().split('&').map((g) => g.split(',').map(term));
}
/** What one string selects. */
export function search(text: string, lang = 'english'): Test {
  const groups = parse(text, lang);
  return (m) => groups.every((g) => g.some((t) => t(m)));
}

const bar = (v: number) => (v === 15 ? 4 : v > 10 ? 3 : v > 5 ? 2 : v > 0 ? 1 : 0);
const starsOf = (sum: number) => (sum === 45 ? 4 : sum > 36 ? 3 : sum > 29 ? 2 : sum > 22 ? 1 : 0);
/** Every way a row's Pokemon can look to a search: each gender and size it comes in. */
const looks = once((r): (Omit<Seen, 'bars' | 'stars' | 'cp' | 'hp'> & { sex: Sex })[] => {
  const megas = r.costume ? 0 : ROWS.filter((m) => m.mega && look(row(m.mega)) === look(r)).length;
  return sexes(r).flatMap((g) => (r.sizes ?? ['m', 'xs', 'xl']).map((size) => ({
    sex: g, dex: r.dex, words: new Set([variant(r) ?? home(r.dex), g, size, ...(r.costume ? ['costume'] : []), ...(r.types ?? [])]), mega: megas ? Array(megas).fill(0) : null, other: {},
  })));
});
const NAME = (r: Row, k: number, i: number) => `${r.id} ${IVS[k].join('/')} at level ${LEVELS[i]}`;

/**
 * Everything these strings select that they must not: a keeper at a level it is kept at, or any Pokemon no card sorts.
 * sorted: how many of the sorted rows some string selects anything of, so that a string that selects nothing isn't called safe; missed: the rest of them.
 * unpowered: the player says nothing was powered up, so keepers are looked for only at the levels catches come at.
 */
export function wronglySelected(texts: readonly string[], cards: readonly Card[], lang = 'english', unpowered = false): { wrong: string[]; sorted: string[]; missed: string[] } {
  const tests = texts.map((t) => search(t, lang)), kept = protections(cards), wrong: string[] = [], sorted: string[] = [], missed: string[] = [];
  const selects = (m: Seen) => tests.some((t) => t(m));
  const at = (l: ReturnType<typeof looks>[number], b: Base, k: number, i: number): Seen => ({ ...l, bars: IVS[k].map(bar), stars: starsOf(IVS[k][0] + IVS[k][1] + IVS[k][2]), cp: cpAt(b, IVS[k], i), hp: hpAt(b, IVS[k], i) });
  const terms = texts.flatMap((t) => parse(t, lang).flat());
  // Strings that say nothing of CP or HP select a Pokemon at every level or at none.
  const byLevel = texts.some((t) => new RegExp(`(^|[&,!])(${[WORDS[lang].terms.cp, WORDS[lang].terms.hp].map(escaped).join('|')})\\d`, 'i').test(t));
  for (const r of STORED) {
    let any = false;
    const tried = new Map<string, Int16Array>();
    for (const l of looks(r)) {
      const keep = kept.get(r)?.[l.sex];
      if (!keep) { // not sorted: a spread of IVs and levels is enough to see whether the words let it through
        for (let k = 0; k < 4096; k += 585) for (const i of [0, 38]) if (selects(at(l, r.base, k, i))) wrong.push(`${NAME(r, k, i)}, which nothing here sorts`);
        continue;
      }
      // Each term goes by the look or by the IVs and level, never both. So looks that get the same answer from every term, at any
      // one of those, always do (all sizes, where no string names one): one of them is enough.
      const one = at(l, r.base, 0, 0), answers = terms.map((t) => +t(one)).join('');
      if (tried.get(answers) === keep) continue;
      tried.set(answers, keep);
      for (let k = 0; k < 4096; k++) for (let i = 0; i <= (byLevel ? keep[k] : Math.min(0, keep[k])); i++) if ((!unpowered || UNPOWERED[i]) && selects(at(l, r.base, k, i))) { wrong.push(NAME(r, k, i)); break; }
      for (let k = 1; !any && k < 4095; k += 7) any = keep[k] < 0 && selects(at(l, r.base, k, 28));
    }
    if (any) sorted.push(r.id); else if (kept.has(r)) missed.push(r.id);
  }
  return { wrong, sorted, missed };
}
/** Protected kinds of Pokemon these strings select anyway: a perfectly worthless one of each sorted row, with one mark at a time. */
export function unprotected(texts: readonly string[], cards: readonly Card[], marks: Record<string, (m: Seen) => Partial<Seen>>, lang = 'english'): string[] {
  const tests = texts.map((t) => search(t, lang)), kept = protections(cards), out: string[] = [];
  for (const [r, by] of kept) for (const l of looks(r)) for (let k = 1; k < 4096; k += 97) {
    if ((by[l.sex]?.[k] ?? 0) >= 0) continue;
    const m: Seen = { ...l, bars: IVS[k].map(bar), stars: starsOf(IVS[k][0] + IVS[k][1] + IVS[k][2]), cp: cpAt(r.base, IVS[k], 28), hp: hpAt(r.base, IVS[k], 28) };
    for (const [name, change] of Object.entries(marks)) if (tests.some((t) => t({ ...m, ...change(m) }))) out.push(`${r.id}: ${name}`);
  }
  return [...new Set(out)];
}
/** The IVs that stay for each number, by the rules here: what any of its rows keeps at any level, at each one's place in IVS. */
export function keptByNumber(cards: readonly Card[], near = false): Map<number, Uint8Array> {
  const out = new Map<number, Uint8Array>();
  for (const [r, by] of protections(cards, near)) {
    const all = out.get(r.dex) ?? new Uint8Array(4096);
    out.set(r.dex, all);
    for (const keep of Object.values(by)) keep?.forEach((level, k) => { if (level >= 0) all[k] = 1; });
  }
  return out;
}
export const sortedRows = (cards: readonly Card[]) => [...protections(cards).keys()].map((r) => r.id);
/** How many IVs each spread keeps, by the rules here. */
export const keptCounts = (cards: readonly Card[]) => cards.flatMap((c) => c.spreads.map((s) => keeps(row(c.species).base, s, s.maxLevel ?? 50).length));
