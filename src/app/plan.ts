// Direct imports, not the engine's index: the page loads this, and the string builder stays out of its script.
import { asTyped, bestStats, cpsOf, ALL_IVS } from '../engine/stats';
import { ALL_LEVELS } from '../engine/cpm';
import { keepers, topKeepers, functionalHundos, HUNDO, NUNDO } from '../engine/keepers';
import { judgedBy, union, usesGender, type Entry } from '../engine/judge';
import { formPasses, formsOf, type Form } from '../engine/forms';
import type { IV, KeeperSpec, Bound } from '../engine/types';
import { PICKABLE, SPECIES, coveredLine, displayName, lineDex, formTerms, kindsOf, megasOf, dexInfo, pickedForms, sameStats, sameStatsName, storageForm, variantRegion, type SpeciesRow } from '../data';
import { CAPS, GUARD_LABELS, MAX_RULES, MAX_TARGETS, SHORT, inLeague, minCp, rule, shadowsOf, spreadName, type League, type Rule, type State, type Target } from './state';
import { eventSources, laterForms, topCp } from './evolve';
import { KEEPS } from './linkSafety';
import { n } from './num';
import { inUse, ruleProblems, type FieldProblem } from './fields';

export const byId = new Map(PICKABLE.map((s) => [s.id, s]));
/** Forms picked together (Giratina Altered and Origin): each one's own name and id find the shared entry. */
const ALIASES: [name: string, s: SpeciesRow][] = [];
for (const s of PICKABLE) for (const f of pickedForms(s)) if (f.id !== s.id || f.name !== s.name) { if (!byId.has(f.id)) byId.set(f.id, s); ALIASES.push([f.name, s]); }
export const byName = new Map([...PICKABLE.map((s) => [s.name.toLowerCase(), s] as const), ...ALIASES.map(([n, s]) => [n.toLowerCase(), s] as const)]);

/** Full-width letters as plain ones, lower case, without accents. */
const latin = (x: string) => x.normalize('NFKC').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const OTHER_LETTERS = /[^\P{L}a-z]/u;
/** What players call some species, where the letters alone would lead elsewhere. */
const NICKNAMES = new Map(Object.entries({ ttar: 'tyranitar', dnite: 'dragonite', mence: 'salamence', chomp: 'garchomp', ggross: 'metagross' }));
/** Other ways to write a word of a name. */
const SHORTHANDS = new Map(Object.entries({ f: 'female', m: 'male', hembra: 'female', macho: 'male', galar: 'galarian', alola: 'alolan', alolan: 'alolan', hisui: 'hisuian', paldea: 'paldean' }));
/** A name to search by: "all" in "Rotom (all 6 forms)" is the page's word, not part of a name. */
const searchName = (name: string) => name.replace(/\ball \d+ forms\b/, '');

/**
 * A forgiving key for species names: case, accents, punctuation and word order don't matter, and
 * common shorthands are understood ("galarian stunfisk", "farfetchd", "nidoran f", "Flabebe").
 */
export function nameKey(name: string): string {
  if (OTHER_LETTERS.test(latin(name))) return '';
  const words = latin(name)
    .replace(/♀/g, ' female ').replace(/♂/g, ' male ')
    .replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean)
    .map((w) => SHORTHANDS.get(w) ?? w)
    .filter((w, _, all) => !(/^(de|d|di|von)$/.test(w) && all.length > 2)); // "Slowbro de Galar"
  return words.sort().join(' ');
}
/** Every name as searches compare it, worked out the first time one is typed (or read) that isn't written exactly so: a visit starts sooner without. */
let names: { s: SpeciesRow; n: string; words: string[]; key: string }[] | undefined;
const searchNames = () => names ??= [...PICKABLE.map((s) => [s.name, s] as const), ...ALIASES].map(([name, s]) => { const n = plain(searchName(name)); return { s, n, words: n.split(' '), key: nameKey(name) }; });
let keys: Map<string, SpeciesRow> | undefined;
/** The first species with this key. */
const byKey = (key: string) => (keys ??= new Map(searchNames().map((e) => [e.key, e.s] as const).reverse())).get(key);

/** Search by game-language names, set while that language's names are loaded (see localNames.ts). */
export interface LocalSearch { find(typed: string): SpeciesRow | undefined; search(typed: string): { s: SpeciesRow; score: number }[] }
let local: LocalSearch | null = null;
export const setLocalSearch = (l: LocalSearch | null) => { local = l; };

let shadowWords = ['shadow'];
/** The game language's own word for Shadow, understood as well as the English one ("Crypto Impergator"). */
export const setShadowWord = (w?: string) => { shadowWords = [...new Set(['shadow', ...(w ? [w.toLowerCase()] : [])])]; };
/** A typed name without "Shadow" before or after it, and whether it had one: Shadow Pokémon are the same species, and which
 * ones to sort is a choice about the catches. Every reading of a typed name goes through this. */
export function splitShadow(typed: string): { name: string; shadow: boolean } {
  const parts = typed.trim().split(/[\s()-]+/).filter(Boolean), is = (w?: string) => !!w && shadowWords.includes(w.toLowerCase());
  if (parts.length < 2 || !(is(parts[0]) || is(parts[parts.length - 1]))) return { name: typed, shadow: false };
  const at = is(parts[0]) ? parts[0] : parts[parts.length - 1], t = typed.trim();
  const name = at === parts[0] ? t.slice(t.indexOf(at) + at.length).replace(/^[\s)-]+/, '') : t.slice(0, t.lastIndexOf(at)).replace(/[\s(-]+$/, '');
  return { name, shadow: true };
}

/** Find a species by what someone typed (either name, or both as shown: "Cheniselle · Wormadam"), or undefined. */
export function findSpecies(typed: string): SpeciesRow | undefined {
  const t = splitShadow(typed).name.trim();
  if (!t) return undefined;
  const both = t.split(' · ');
  return byName.get(t.normalize('NFKC').toLowerCase()) ?? byKey(nameKey(t) || '-') ?? byName.get(NICKNAMES.get(plain(t)) ?? '') ?? local?.find(t) ?? (both.length === 2 ? findSpecies(both[1]) ?? findSpecies(both[0]) : undefined);
}

/** Lower-case, accent-free words, for matching what people type against species names. Nothing for text with letters English
 * names never have: what is left of ポリゴンZ without them is "z", which matches Zubat. */
const plain = (x: string) => (OTHER_LETTERS.test(latin(x)) ? '' : latin(x))
  .replace(/♀/g, ' female ').replace(/♂/g, ' male ').replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** Edit distance with swaps counted as one edit, stopping early once it passes max. */
function typoDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let rowMin = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2][j - 2] + 1);
      d[i][j] = v; rowMin = Math.min(rowMin, v);
    }
    if (rowMin > max) return max + 1;
  }
  return d[a.length][b.length];
}
const isSubsequence = (q: string, n: string) => { let i = 0; for (const ch of n) if (ch === q[i]) i++; return i === q.length; };

/**
 * Autocomplete suggestions for the species box, best first. Matches the start of the name or any
 * word in it, then anywhere in it, then small typos ("azumaril", "medichamp"), then letters in order.
 */
export function searchSpecies(typed: string, limit = 8): SpeciesRow[] {
  return searchScored(typed, limit).map((x) => x.s);
}
/** A match good enough for Enter to pick: the name, its start, a word in it, inside it, or one typo away. */
export const CONFIDENT = 5;
/** As searchSpecies, with each match's score (lower is closer; see CONFIDENT). */
export function searchScored(typed: string, limit = 8): { s: SpeciesRow; score: number }[] {
  typed = splitShadow(typed).name;
  const q = NICKNAMES.get(plain(typed)) ?? plain(typed);
  const scored: { s: SpeciesRow; score: number }[] = local?.search(typed) ?? [];
  if (!q) return finish(scored, limit);
  const qWords = q.split(' ');
  const qKey = nameKey(typed);
  const dex = /^\d+$/.test(q) ? +q : 0;
  const maxTypos = q.length >= 7 ? 2 : q.length >= 4 ? 1 : 0;
  for (const e of searchNames()) {
    let score: number;
    if (dex) score = e.s.dex === dex ? 0 : Infinity;
    else if (e.n === q || e.key === qKey) score = 0;
    else if (e.n.startsWith(q)) score = 1;
    else if (qWords.every((w) => e.words.some((x) => x.startsWith(w)))) score = 2;
    else if (e.n.includes(q)) score = 3;
    else {
      const t = maxTypos ? Math.min(typoDistance(q, e.n.slice(0, q.length), maxTypos), typoDistance(q, e.n, maxTypos)) : maxTypos + 1;
      score = t <= maxTypos ? (e.n[0] === q[0] ? 4 + t : CONFIDENT + 2) : // a wrong first letter is a guess, never what Enter picks
        q.length >= 3 && isSubsequence(q, e.n) && e.n[0] === q[0] ? 8 : Infinity;
    }
    if (score < Infinity) scored.push({ s: e.s, score });
  }
  return finish(scored, limit);
}
function finish(scored: { s: SpeciesRow; score: number }[], limit: number): { s: SpeciesRow; score: number }[] {
  scored.sort((a, b) => a.score - b.score || a.s.name.length - b.s.name.length || a.s.dex - b.s.dex || a.s.name.localeCompare(b.s.name));
  const seen = new Set<SpeciesRow>();
  return scored.filter((x) => !seen.has(x.s) && !!seen.add(x.s)).slice(0, limit); // an entry found by several of its forms' names once, at its best score
}

const num = (s: string) => (s.trim() === '' ? undefined : Number(s));
const bound = (min: string, max: string): Bound | undefined => {
  const b: Bound = { min: num(min), max: num(max) };
  return b.min === undefined && b.max === undefined ? undefined : b;
};
export function specOf(r: Rule): KeeperSpec {
  return { cap: CAPS[r.league], maxLevel: r.maxLevel, bestBuddy: r.bestBuddy, atk: bound(r.atkMin, r.atkMax), def: bound(r.defMin, r.defMax), hp: bound(r.hpMin, r.hpMax), product: bound(r.productMin, ''), bulk: bound(r.bulkMin, ''), cp: bound(String(minCp(r) || ''), '') };
}

/** Small memo for the expensive per-rule work, so typing and toggling stay fast. */
function memo<T>(limit = 300) {
  const m = new Map<string, T>();
  return (key: string, make: () => T): T => {
    const hit = m.get(key);
    if (hit !== undefined) return hit;
    const v = make();
    if (m.size >= limit) m.delete(m.keys().next().value!);
    m.set(key, v);
    return v;
  };
}
/** Room for every setup's rules: each change is compared with all of them, and with too little none would be found here. */
const keeperMemo = memo<IV[]>(3000);
const hintMemo = memo<string>();
const scoreMemo = memo<Float64Array>(100);

const ruleKey = (s: SpeciesRow, r: Rule) => `${s.id}|${s.base.atk},${s.base.def},${s.base.hp}|${JSON.stringify(inUse(r))}`;

/** IVs kept by one rule (cached: the same species and rule always give the same answer). */
export function ruleKeepers(s: SpeciesRow, r: Rule): IV[] {
  return keeperMemo(ruleKey(s, r), () => computeRuleKeepers(s, r));
}

function computeRuleKeepers(s: SpeciesRow, r: Rule): IV[] {
  if (r.mode === 'top') return topKeepers(s.base, CAPS[r.league], r.maxLevel, r.bestBuddy, Math.max(0, Math.floor(Number(r.topN) || 0)), r.rankBy, minCp(r), Number(r.topAtkMin) || 0);
  return keepers(s.base, specOf(r));
}

export function rangeHint(s: SpeciesRow, r: Rule): string {
  return hintMemo(`${s.id}|${r.league}|${r.maxLevel}`, () => computeRangeHint(s, r));
}

/** For each form the strings judge by its own stats, or a limit read off one of them would leave none of another (Zacian). */
function computeRangeHint(s: SpeciesRow, r: Rule): string {
  const kinds = kindsOf(storageForm(s));
  if (s.mega || kinds.length < 2) return rangeOf(s, r);
  return kinds.map(([f]) => `${sameStatsName(f, s)}: ${rangeOf(f, r)}`).join(' ');
}
/** The highest bulk product is rounded down like the lowest, so that it can be typed as the least to keep. */
function rangeOf(s: SpeciesRow, r: Rule): string {
  const st = ALL_IVS.map((iv) => bestStats(s.base, iv, CAPS[r.league], r.maxLevel)).filter(Boolean) as NonNullable<ReturnType<typeof bestStats>>[];
  if (!st.length) return 'No IV combination fits under this cap.';
  const f = (k: 'atk' | 'def' | 'hp') => { const v = st.map((x) => x[k]); return `${Math.min(...v).toFixed(k === 'hp' ? 0 : 1)} to ${Math.max(...v).toFixed(k === 'hp' ? 0 : 1)}`; };
  const bulk = st.map((x) => x.def * x.hp);
  return `Possible with levels up to ${r.maxLevel}: Attack ${f('atk')}, Defense ${f('def')}, HP ${f('hp')}, bulk product (Defense × HP) ${n(Math.floor(Math.min(...bulk)))} to ${n(Math.floor(Math.max(...bulk)))}.`;
}

/** Every spread field that needs fixing: one that can't be read, or that leaves the spread nothing to keep. */
export function settingProblems(state: State): FieldProblem[] {
  const row = (ti: number) => byId.get(state.targets[ti].species);
  return ruleProblems(state, (id) => { const s = byId.get(id); return s && displayName(s); }, (ti, ri, blank) => {
    const s = row(ti);
    if (!s) return false;
    const r = blank ? { ...state.targets[ti].rules[ri], [blank]: '' } : state.targets[ti].rules[ri];
    return ![s, ...pickedForms(storageForm(s))].some((f) => ruleKeepers(f, r).length);
  });
}

/** Whether strings for `mine` can select something that `other` keeps: a Pokémon both are about, with IVs these don't keep, or
 * keep only up to a lower level. */
function takesFrom(mine: Entry[], other: Entry): boolean {
  const all = [...mine, other], upTo = (e: Pick<Entry, 'levelCaps'>, iv: IV) => e.levelCaps?.[String(iv)] ?? Infinity;
  // also: Pikachu, for a setup with Alolan Raichu, which it becomes during some events. Its own strings leave Pikachu alone, but these may not.
  return judgedBy(all, dexInfo).some(({ by, also }) => {
    if (!by.some((i) => i < mine.length) || ![...by, ...also].includes(mine.length)) return false;
    const kept = union([...by, ...also].filter((i) => i < mine.length).map((i) => all[i])), ours = new Set(kept.keepers.map(String));
    return other.keepers.some((iv) => !ours.has(String(iv)) || upTo(kept, iv) < upTo(other, iv));
  });
}
const planMemo = memo<Entry[]>(4);
/** What these settings keep, worked out once however many cards ask. */
const entriesOf = (st: State) => planMemo(JSON.stringify([st.targets, st.keepHundo, st.keepFunctional, st.keepNundo]), () => plan(st).entries);
/**
 * Whether the strings already leave alone everything this card would keep, were it added (Gallade beside Gardevoir, whose stats are
 * the same). Judged by the IVs kept, never by a list of species: a pair new to the game counts by itself, and one whose stats
 * change apart no longer does.
 */
export function keptAlready(state: State, card: Target): boolean {
  const s = byId.get(card.species);
  if (!s || card.rules.some((r) => !ruleKeepers(s, r).length)) return false; // a field that can't be read keeps nothing
  return !plan({ ...state, targets: [card] }).entries.some((e) => takesFrom(entriesOf(state), e));
}

/** What another setup keeps of a species that these strings can select: the leagues it is for, and the choices under What to keep. */
export interface Clash { species: SpeciesRow; leagues: League[]; keeps: string[] }
/**
 * Setups with keepers these strings can select (Umbreon for Ultra League there, only for Great League here). For each, its name
 * and each such species. Judged by what each keeps, never by how its settings are written: other numbers can keep the same, or less.
 * why: also what causes it (clashes), which takes several times as long.
 */
export function clashingSetups(state: State, others: { name: string; state: State }[], why = true): { name: string; species: SpeciesRow[]; clashes: Clash[] }[] {
  let mine: Entry[] | undefined; // worked out only if there is something to compare
  const takes = (st: State, i: number) => plan(st, i).entries.some((e) => takesFrom(mine ??= entriesOf(state), e));
  /** Which of its leagues, and which of the choices for every species, hold keepers these strings can select: each tried alone. */
  const causes = (st: State, t: Target) => {
    const none = { keepHundo: false, keepFunctional: false, keepNundo: false };
    return {
      leagues: [...new Set(t.rules.filter((r) => takes({ ...st, ...none, targets: [{ ...t, rules: [r] }] }, 0)).map((r) => r.league))],
      keeps: KEEPS.filter(([k]) => st[k] && !state[k] && takes({ ...st, ...none, [k]: true, targets: [{ ...t, rules: [] }] }, 0)).map(([, l]) => l),
    };
  };
  const here = new Set(state.targets.flatMap((t) => { const s = byId.get(t.species); return s ? coveredLine(storageForm(s)) : []; })), sorts = shadowsOf(state);
  return others.flatMap(({ name, state: st }) => {
    const theirs = shadowsOf(st);
    if ((sorts === 'only' && theirs === 'none') || (sorts === 'none' && theirs === 'only')) return []; // one sorts Shadow ones, the other all the rest
    // A setup for all species counts here by the exceptions a player made there, not by its general rules: those would clash with nearly any setup.
    const hit = st.targets.flatMap((t, i) => {
      if (t.how) return [];
      const s = byId.get(t.species);
      return s && [...coveredLine(storageForm(s)), ...(eventSources(storageForm(s))?.scope ?? [])].some((d) => here.has(d)) && takes(st, i) ? [{ species: s, ...(why ? causes(st, t) : { leagues: [], keeps: [] }) }] : [];
    });
    return hit.length ? [{ name, species: [...new Set(hit.map((x) => x.species))], clashes: hit }] : [];
  });
}

/* ---------- “Protect them here too”: copying what another setup keeps into this one ---------- */
/** What to add: rules for cards here (by their place), cards for species that aren't here yet, and choices under What to keep. from: the names of the setups it comes from. */
export interface Borrowed { rules: { i: number; rule: Rule }[]; cards: Target[]; from: string[]; keeps: (typeof KEEPS)[number][0][] }

const sameRule = (a: Rule, b: Rule) => JSON.stringify(a) === JSON.stringify(b);
/**
 * Adds what the other setup keeps to a copy. It only ever adds, so nothing kept here is let go. A species that is here already
 * gets the rules on its own card, which goes on covering (or not) its earlier evolutions: a card beside it could sort more than
 * the player chose, so it gets one only if that isn't enough. False if there is no room.
 */
function take(st: State, other: State, clashes: Clash[]): boolean {
  for (const c of clashes) {
    for (const [k, label] of KEEPS) if (c.keeps.includes(label)) st[k] = true;
    for (const t of other.targets.filter((x) => x.species === c.species.id)) {
      const rules = t.rules.filter((r) => c.leagues.includes(r.league));
      if (!rules.length) continue;
      const here = st.targets.find((x) => x.species === t.species), fresh = rules.filter((r) => !here?.rules.some((x) => sameRule(x, r)));
      // All there already, and still not enough: another card here sorts the Eevee that this species' own card leaves out.
      if (!here || !fresh.length) { st.targets.push({ ...t, rules: structuredClone(rules) }); continue; }
      here.rules.push(...structuredClone(fresh));
      if (here.rules.length > MAX_RULES) return false;
    }
  }
  return true;
}
/**
 * All it takes for these strings to leave the others' keepers alone, or null if that doesn't fit. hits: what clashes now, if known. A species added can share a
 * Pokémon with one more of theirs (Eevee), so it looks again until nothing is left, which takes a few times at most.
 */
export function borrow(state: State, others: { name: string; state: State }[], hits = clashingSetups(state, others)): Borrowed | null {
  const st = structuredClone(state), from = new Set<string>();
  for (let round = 0; ; round++) {
    if (!hits.length) break;
    if (round > 4 || !hits.every((h) => take(st, others.find((o) => o.name === h.name)!.state, h.clashes))) return null;
    hits.forEach((h) => from.add(h.name));
    hits = clashingSetups(st, others);
  }
  const cards = st.targets.slice(state.targets.length);
  if (cards.length && st.targets.length > MAX_TARGETS) return null;
  return { cards, from: [...from], keeps: KEEPS.map(([k]) => k).filter((k) => st[k] && !state[k]),
    rules: state.targets.flatMap((t, i) => st.targets[i].rules.slice(t.rules.length).map((rule) => ({ i, rule }))) };
}
/** Adds it, to the same cards: they stay as they are on screen, and Undo can put them back. */
export function lend(st: State, { rules, cards, keeps }: Borrowed) {
  rules.forEach(({ i, rule }) => st.targets[i].rules.push(rule));
  st.targets.push(...cards);
  keeps.forEach((k) => { st[k] = true; });
}

/** Whether the Mega Evolved protection has anything to say about the species here: it is written only for those with a Mega. */
export const hasMega = (state: State) => !!state.all || state.targets.some((t) => {
  const s = byId.get(t.species);
  if (!s) return false;
  const stored = storageForm(s), line = t.family ? lineDex(stored) : [stored.dex], terms = formTerms(stored, line);
  return line.some((d) => megasOf(d, terms).length > 0);
});

/** A Pokémon at or above this CP at its best is strong enough that players keep good ones for raids. */
const RAID_CP = 3000;
/** Species that are strong in raids (themselves or once evolved) and aren't sorted for Master League: their good ones can be selected. */
export const strongElsewhere = (state: State): SpeciesRow[] => (state.all ? [] : state.targets).flatMap((t) => {
  const s = byId.get(t.species);
  if (!s || t.rules.some((r) => r.league === 'master')) return [];
  return [s, ...laterForms(s)].some((x) => topCp(x, rule('master')) >= RAID_CP) ? [s] : [];
});

/** Some IVs to keep, and why. IVs are written "a/d/s". */
export interface Kept {
  keepers: IV[];
  why: Map<string, string[]>;   // the reasons each is kept, the most important first
  caps: Map<string, number>;    // the highest level each is protected at (Infinity: any)
  tops: Map<string, number>;    // how many a reason that is a top list asks for, before ties
}
/** The keepers of a species on the list, over all its forms. */
export interface TargetPlan extends Kept {
  species: SpeciesRow;
  /** The same for each part of the forms picked together that a search can tell from the rest (Rotom's Heat form from its
   * Wash form). One for most species. */
  kinds: (Kept & { forms: SpeciesRow[] })[];
}

/** Collects keepers with their reasons. */
function keptList(): Kept & { add(ivs: readonly IV[], tag: string, capFor?: (iv: IV) => number, top?: number): void } {
  const tops = new Map<string, number>(), why = new Map<string, string[]>(), caps = new Map<string, number>(), ks: IV[] = [];
  return {
    keepers: ks, why, caps, tops,
    add(ivs, tag, capFor = () => Infinity, top = undefined) {
      if (top !== undefined) tops.set(tag, top);
      for (const iv of ivs) {
        const k = iv.join('/'), had = why.get(k);
        if (!had) { why.set(k, [tag]); ks.push(iv); } else if (!had.includes(tag)) had.push(tag);
        caps.set(k, Math.max(caps.get(k) ?? -Infinity, capFor(iv)));
      }
    },
  };
}

/**
 * Highest level a keeper for this rule must be protected at: the last level at which this species
 * is still under the league's CP cap. Megas have no limit, because the game scales a Mega's CP
 * down to fit the league, and Master League has no cap.
 */
export function levelCapFor(s: SpeciesRow, r: Rule, iv: IV): number {
  const cap = CAPS[r.league];
  if (cap === null || s.mega) return Infinity;
  // CP never falls as level rises, so binary search for the last level within the cap (0: none)
  let lo = -1, hi = ALL_LEVELS.length;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (Math.min(...cpsOf(s.base, iv, ALL_LEVELS[mid])) <= cap) lo = mid; else hi = mid; }
  return lo < 0 ? 0 : ALL_LEVELS[lo];
}

/**
 * What to keep of some forms of species s, which a search can't tell apart: the union of its rules and the collector keeps.
 * Reasons are added most important first; the first reason of each IV is the one the breakdown counts.
 */
function keepersOf(state: State, s: SpeciesRow, rules: Rule[], forms: SpeciesRow[]): Kept {
  const { add, ...kept } = keptList();
  // The one picked goes first (a Mega in place of the form it is stored as), then forms with other stats.
  const stored = storageForm(s), here = forms.find((f) => f.id === stored.id), first = here ? s : forms[0];
  const others = forms.filter((f) => !sameStats(f, here ?? first));
  const several = pickedForms(stored).some((f) => !sameStats(f, stored));
  const pick = SPECIES.find((x) => x.id === s.id) ?? s;
  const capsFor = (f: SpeciesRow, r: Rule) => (iv: IV) => levelCapFor(f, r, iv);
  const desc = (r: Rule) => `${r.mode === 'top' ? ` top ${r.topN}${r.rankBy === 'bulk' ? ' bulk' : ''}${Number(r.topAtkMin) > 0 ? ` with Atk ${r.topAtkMin}+` : ''}` : ' custom'}${minCp(r) ? `, CP ${r.cpMin}+` : ''}`;
  // With forms picked together, say which form each count is for: "Great top 100 (Giratina (Altered))".
  const own = several ? ` (${sameStatsName(here ? pick : first, s)})` : '';
  rules.forEach((r, ri) => add(ruleKeepers(first, r.bestBuddy ? { ...r, bestBuddy: false } : r), `${spreadName(rules, ri)}${desc(r)}${own}`, capsFor(first, r), r.mode === 'top' ? Math.floor(Number(r.topN)) : undefined));
  // A best buddy is one level higher, which changes which IVs fit and rank best, so it adds its own keepers.
  rules.forEach((r, ri) => { if (r.bestBuddy) add(ruleKeepers(first, r), `${spreadName(rules, ri)}${desc(r)}${own} as a best buddy (up to level ${r.maxLevel + 1})`, capsFor(first, r)); });
  // The search can't tell these forms apart, so also keep what would be a keeper for them under the same rule.
  rules.forEach((r, ri) => { for (const o of others) add(ruleKeepers(o, r), `${spreadName(rules, ri)} (${sameStatsName(o, s)})`, capsFor(o, r)); });
  if (state.keepHundo) add([HUNDO], 'Hundo');
  if (state.keepFunctional) {
    const fh = [first, ...(here ? [stored] : []), ...others].flatMap((f) => [...functionalHundos(f.base, 50), ...functionalHundos(f.base, 51)]);
    add([...new Map(fh.filter((iv) => iv[2] !== 15).map((iv) => [iv.join(','), iv])).values()], 'Functional hundo');
  }
  if (state.keepNundo) add([NUNDO], 'Nundo');
  return kept;
}

const LIMITS = ['atkMin', 'atkMax', 'defMin', 'defMax', 'hpMin', 'hpMax', 'productMin', 'bulkMin'] as const;
const hasLimits = (r: Rule) => LIMITS.some((k) => r[k].trim());

/**
 * Turn the user's choices into engine entries: one per chosen species, or one per kind of its forms a search can tell apart.
 * only: work out just that card. Always with the whole list, because other cards can add to its keepers.
 */
export function plan(state: State, only?: number): { entries: Entry[]; targets: (TargetPlan | null)[]; owners: number[]; warnings: string[] } {
  const entries: Entry[] = [], owners: number[] = []; // owners: which species on the list each entry is for
  const warnings: string[] = [];
  const targets = state.targets.map((t, ti) => {
    const s = byId.get(t.species);
    if (!s || (only !== undefined && ti !== only)) return null;
    // A Mega is stored as its regular form; the strings work on that form's Pokedex number and stats.
    const stored = storageForm(s);
    const scope = t.family ? coveredLine(stored) : [stored.dex]; // it and what it evolves from, never later evolutions
    const line = t.family ? lineDex(stored) : scope;
    const names = Object.fromEntries(scope.map((d) => [d, displayName(d === stored.dex ? stored : SPECIES.find((x) => x.dex === d)!)]));
    const also = t.family ? eventSources(stored) : null; // Pikachu, on another card: during some events it becomes Alolan Raichu
    t.rules.forEach((r, ri) => {
      if (ruleKeepers(s, r).length === ALL_IVS.length) warnings.push(`${displayName(s)}, ${inLeague(spreadName(t.rules, ri))}: every IV combination qualifies${r.mode !== 'stats' ? '' : hasLimits(r) ? ' (they all meet the stat limits)' : ' (no stat limits are set yet)'}, so nothing of this species can be transferred.`);
    });
    const apart = kindsOf(stored);
    // Limits that suit one form can leave another, judged by its own stats, with nothing kept: said, as its best would go.
    if (apart.length > 1) for (const l of new Set(t.rules.map((r) => r.league))) {
      const rules = t.rules.filter((r) => r.league === l), league = inLeague(SHORT[l]);
      const none = apart.filter((forms) => !(forms.some((f) => f.id === stored.id) ? [s, ...forms] : forms).some((f) => rules.some((r) => ruleKeepers(f, r).length || ruleKeepers(f, { ...r, bestBuddy: false }).length)));
      if (none.length && none.length < apart.length) warnings.push(`None of ${none.map((k) => sameStatsName(k[0], s)).join(' or ')}'s IVs meet your limits for ${league}, so its best for that league can be transferred. To keep them, add a second ${league} rule under More options, with limits only it can meet.`);
    }
    const kinds = apart.map((forms) => {
      const kept = keepersOf(state, s, t.rules, forms);
      const levelCaps = Object.fromEntries([...kept.caps].filter(([, c]) => Number.isFinite(c)).map(([k, c]) => [k.replace(/\//g, ','), c]));
      owners.push(ti);
      entries.push({ label: displayName(s), scope, formTerms: formTerms(forms[0], line), keepers: kept.keepers, names, ...(Object.keys(levelCaps).length ? { levelCaps } : {}), ...(also ? { also } : {}) });
      return { ...kept, forms };
    });
    if (kinds.length === 1) return { species: s, ...kinds[0], kinds };
    const all = keptList();
    for (const k of kinds) for (const [key, tags] of k.why) for (const tag of tags) all.add([key.split('/').map(Number) as unknown as IV], tag, () => k.caps.get(key)!, k.tops.get(tag));
    return { species: s, keepers: all.keepers, why: all.why, caps: all.caps, tops: all.tops, kinds };
  });
  return { entries, targets, owners, warnings };
}

/** Why IVs are kept, and how many of them. top: the length of a top list, so any more than that are tied for its last place. */
export interface Reason { reason: string; count: number; top?: number }
/** How many keepers each reason adds, counting every IV once under its first (most important) reason. counted: IVs already
 * counted, for a species with more than one card. */
export function keeperBreakdown(tp: TargetPlan, counted = new Set<string>()): Reason[] {
  const counts = new Map<string, number>();
  for (const [iv, tags] of tp.why) {
    if (counted.has(iv)) continue;
    counted.add(iv);
    counts.set(tags[0], (counts.get(tags[0]) ?? 0) + 1);
  }
  return [...counts].map(([reason, count]) => ({ reason, count, top: tp.tops.get(reason) }));
}
/** The keepers of all the cards, by reason and in all: each IV of a species once, however many cards it has. */
export function keeperTotals(targets: readonly (TargetPlan | null)[]): { total: number; breakdown: Reason[] } {
  const tps = targets.filter((tp): tp is TargetPlan => !!tp), counted = new Map<string, Set<string>>();
  const breakdown = tps.flatMap((tp) => {
    const seen = counted.get(tp.species.id) ?? new Set<string>();
    counted.set(tp.species.id, seen);
    return keeperBreakdown(tp, seen).map((b) => ({ ...b, reason: tps.length > 1 ? `${displayName(tp.species)}: ${b.reason}` : b.reason }));
  });
  return { total: breakdown.reduce((a, b) => a + b.count, 0), breakdown };
}

export const guardTerms = GUARD_LABELS.map(([t]) => t);

export interface RuleReport {
  league: string; by: 'product' | 'bulk'; rank: number; of: number; cp: number; level: number;
  /** Set when the spread ranks only IVs with at least this Attack and this IV falls short: its best Attack. */
  shortAtk?: { atk: number; min: number };
  /** Set when the rank is among only the IVs with at least this Attack. */
  amongAtk?: number;
  /** Set when the spread ranks only IVs reaching a CP and this IV falls short: its best CP under the cap. */
  shortCp?: { cp: number; min: number };
  /** Set when the rank is among only the IVs reaching this CP. */
  amongCp?: number;
  /** Its rank among every IV by stat product, the one PvP sites show, where the spread's own ranking is another. */
  plain?: number;
  /** Where it stands as a best buddy, one level higher, when the spread allows for that and it gains a level. */
  buddy?: { rank: number; cp: number; level: number };
}

/** Every IV's score at one level, sorted from best to worst (cached). With minAtk and minCp, only IVs reaching them (minAtk
 * unrounded, so that a rank never counts an IV that takes no place in the top N). */
export function scoresAt(s: SpeciesRow, cap: number | null, L: number, by: 'product' | 'bulk', minAtk = 0, minCp = 0): Float64Array {
  return scoreMemo(`${s.id}|${cap}|${L}|${by}|${minAtk}|${minCp}`, () => {
    const v: number[] = [];
    for (const o of ALL_IVS) { const b = bestStats(s.base, o, cap, L); if (b && b.atk >= minAtk && b.cp >= minCp) v.push(by === 'bulk' ? b.def * b.hp : b.product); }
    return Float64Array.from(v).sort().reverse();
  });
}

/** 1 + how many IVs score higher than this one. */
function rankIn(sorted: Float64Array, score: number): number {
  let lo = 0, hi = sorted.length; // binary search in the descending list
  while (lo < hi) { const mid = (lo + hi) >> 1; if (sorted[mid] > score + 1e-9) lo = mid + 1; else hi = mid; }
  return lo + 1;
}
/** Where one IV stands under each rule at its best level: its rank by the rule's own measure (rank 0: it can't fit the cap, or
 * falls short of a minimum). At the spread's level limit; as a best buddy, apart. */
export function ivReport(s: SpeciesRow, rules: Rule[], iv: IV): RuleReport[] {
  return rules.map((r) => {
    const cap = CAPS[r.league], league = SHORT[r.league];
    const by = r.mode === 'top' ? r.rankBy : 'product';
    const minAtk = r.mode === 'top' ? Number(r.topAtkMin) || 0 : 0;
    const leastCp = r.mode === 'top' ? minCp(r) : 0;
    const at = (L: number): RuleReport => {
      const me = bestStats(s.base, iv, cap, L);
      if (!me) return { league, by, rank: 0, of: 0, cp: 0, level: 0 };
      const facts = { league, by, cp: me.cp, level: me.level };
      if (asTyped(me.atk, minAtk) < minAtk) return { ...facts, rank: 0, of: 0, shortAtk: { atk: me.atk, min: minAtk } };
      if (me.cp < leastCp) return { ...facts, rank: 0, of: 0, shortCp: { cp: me.cp, min: leastCp } };
      const sorted = scoresAt(s, cap, L, by, minAtk, leastCp);
      const rank = rankIn(sorted, by === 'bulk' ? me.def * me.hp : me.product);
      return { ...facts, rank, of: Math.max(rank, sorted.length), ...(minAtk ? { amongAtk: minAtk } : {}), ...(leastCp ? { amongCp: leastCp } : {}),
        ...(by === 'bulk' || minAtk || leastCp ? { plain: rankIn(scoresAt(s, cap, L, 'product'), me.product) } : {}) };
    };
    const own = at(r.maxLevel);
    if (!r.bestBuddy) return own;
    const bb = at(r.maxLevel + 1);
    return bb.rank && bb.level > own.level ? { ...own, buddy: { rank: bb.rank, cp: bb.cp, level: bb.level } } : own;
  });
}

/** Pokemon a card's strings cover that keep this IV for another card, though the card itself doesn't: an Eevee, for Espeon on
 * an Umbreon card. What they are, and what for ("Espeon, Great top 100"). */
export function keptForOthers(state: State, i: number, iv: IV): { names: string[]; what: string }[] {
  const { targets, entries, owners } = plan(state), k = iv.join('/');
  const mine = entries.filter((_, j) => owners[j] === i), genders = usesGender(entries);
  const covers = (x: { scope: number[]; formTerms?: string[] }, dex: number, f: Form) => x.scope.includes(dex) && formPasses(dex, f, x.formTerms ?? []);
  const out = new Map<string, Set<string>>();
  entries.forEach((e, j) => {
    if (owners[j] === i || !e.keepers.some((x) => x.join('/') === k)) return;
    for (const own of mine) {
      if (own.keepers.some((x) => x.join('/') === k)) continue;
      for (const dex of own.scope) for (const f of formsOf(dexInfo(dex), genders)) {
        if (!covers(own, dex, f) || !(covers(e, dex, f) || (e.also && covers(e.also, dex, f)))) continue;
        const kind = targets[owners[j]]!.kinds.find((x) => x.why.has(k));
        const what = `${e.label}, ${kind?.why.get(k)?.[0] ?? ''}`;
        out.set(what, (out.get(what) ?? new Set()).add(own.names?.[dex] ?? ''));
      }
    }
  });
  return [...out].map(([what, names]) => ({ what, names: [...names].reverse() }));
}
