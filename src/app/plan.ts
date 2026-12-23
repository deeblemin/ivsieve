// Direct imports, not the engine's index: the page loads this, and the string builder stays out of its script.
import { atShown, bestStats, cpsOf, ALL_IVS } from '../engine/stats';
import { ALL_LEVELS } from '../engine/cpm';
import { keepers, topKeepers, functionalHundos, HUNDO, NUNDO } from '../engine/keepers';
import type { Entry } from '../engine/build';
import type { IV, KeeperSpec, Bound } from '../engine/types';
import { PICKABLE, SPECIES, coveredLine, displayName, lineDex, formTerms, inseparableForms, pickedForms, sameStatsName, storageForm, variantRegion, type SpeciesRow } from '../data';
import { CAPS, GUARD_LABELS, SHORT, inLeague, rule, spreadName, type Rule, type State } from './state';
import { eventBranches, laterForms, topCp } from './evolve';
import { ruleProblems, type FieldProblem } from './fields';

export const byId = new Map(PICKABLE.map((s) => [s.id, s]));
/** Forms picked together (Giratina Altered and Origin): each one's own name and id find the shared entry. */
const ALIASES: [name: string, s: SpeciesRow][] = [];
for (const s of PICKABLE) for (const f of pickedForms(s)) if (f.id !== s.id || f.name !== s.name) { if (!byId.has(f.id)) byId.set(f.id, s); ALIASES.push([f.name, s]); }
export const byName = new Map([...PICKABLE.map((s) => [s.name.toLowerCase(), s] as const), ...ALIASES.map(([n, s]) => [n.toLowerCase(), s] as const)]);

/** Full-width letters as plain ones, lower case, without accents. */
const latin = (x: string) => x.normalize('NFKC').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const OTHER_LETTERS = /[^\P{L}a-z]/u;
/** What players call some species, where the letters alone would lead elsewhere. */
const NICKNAMES: Record<string, string> = { ttar: 'tyranitar', dnite: 'dragonite', mence: 'salamence', chomp: 'garchomp', ggross: 'metagross' };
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
    .map((w) => ({ f: 'female', m: 'male', hembra: 'female', macho: 'male', galar: 'galarian', alola: 'alolan', alolan: 'alolan', hisui: 'hisuian', paldea: 'paldean' } as Record<string, string>)[w] ?? w)
    .filter((w, _, all) => !(/^(de|d|di|von)$/.test(w) && all.length > 2)); // "Slowbro de Galar"
  return words.sort().join(' ');
}
const byKey = new Map<string, SpeciesRow>();
for (const [n, s] of [...PICKABLE.map((s) => [s.name, s] as const), ...ALIASES]) if (!byKey.has(nameKey(n))) byKey.set(nameKey(n), s);

/** Search by game-language names, set while that language's names are loaded (see localNames.ts). */
export interface LocalSearch { find(typed: string): SpeciesRow | undefined; search(typed: string): { s: SpeciesRow; score: number }[] }
let local: LocalSearch | null = null;
export const setLocalSearch = (l: LocalSearch | null) => { local = l; };

/** Find a species by what someone typed (either name, or both as shown: "Cheniselle · Wormadam"), or undefined. */
export function findSpecies(typed: string): SpeciesRow | undefined {
  const t = typed.trim();
  if (!t) return undefined;
  const both = t.split(' · ');
  return byName.get(t.normalize('NFKC').toLowerCase()) ?? byKey.get(nameKey(t) || '-') ?? byName.get(NICKNAMES[plain(t)] ?? '') ?? local?.find(t) ?? (both.length === 2 ? findSpecies(both[1]) ?? findSpecies(both[0]) : undefined);
}

/** Lower-case, accent-free words, for matching what people type against species names. Nothing for text with letters English
 * names never have: what is left of ポリゴンZ without them is "z", which matches Zubat. */
const plain = (x: string) => (OTHER_LETTERS.test(latin(x)) ? '' : latin(x))
  .replace(/♀/g, ' female ').replace(/♂/g, ' male ').replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const SEARCH = [...PICKABLE.map((s) => [s.name, s] as const), ...ALIASES].map(([name, s]) => { const n = plain(searchName(name)); return { s, n, words: n.split(' '), key: nameKey(name) }; });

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
  const q = NICKNAMES[plain(typed)] ?? plain(typed);
  const scored: { s: SpeciesRow; score: number }[] = local?.search(typed) ?? [];
  if (!q) return finish(scored, limit);
  const qWords = q.split(' ');
  const qKey = nameKey(typed);
  const dex = /^\d+$/.test(q) ? +q : 0;
  const maxTypos = q.length >= 7 ? 2 : q.length >= 4 ? 1 : 0;
  for (const e of SEARCH) {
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
  return { cap: CAPS[r.league], maxLevel: r.maxLevel, bestBuddy: r.bestBuddy, atk: bound(r.atkMin, r.atkMax), def: bound(r.defMin, r.defMax), hp: bound(r.hpMin, r.hpMax), product: bound(r.productMin, ''), bulk: bound(r.bulkMin, ''), cp: bound(r.cpMin, '') };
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
const keeperMemo = memo<IV[]>();
const hintMemo = memo<string>();
const scoreMemo = memo<Float64Array>(100);

const ruleKey = (s: SpeciesRow, r: Rule) => {
  const base = `${s.id}|${s.base.atk},${s.base.def},${s.base.hp}|${r.league}|${r.maxLevel}|${r.bestBuddy}|${r.mode}|${r.cpMin}`;
  return r.mode === 'top' ? `${base}|${r.rankBy}|${r.topN}|${r.topAtkMin}` : `${base}|${r.atkMin}|${r.atkMax}|${r.defMin}|${r.defMax}|${r.hpMin}|${r.hpMax}|${r.productMin}|${r.bulkMin}`;
};

/** IVs kept by one rule (cached: the same species and rule always give the same answer). */
export function ruleKeepers(s: SpeciesRow, r: Rule): IV[] {
  return keeperMemo(ruleKey(s, r), () => computeRuleKeepers(s, r));
}

function computeRuleKeepers(s: SpeciesRow, r: Rule): IV[] {
  if (r.mode === 'top') return topKeepers(s.base, CAPS[r.league], r.maxLevel, r.bestBuddy, Math.max(0, Math.floor(Number(r.topN) || 0)), r.rankBy, Number(r.cpMin) || 0, Number(r.topAtkMin) || 0);
  return keepers(s.base, specOf(r));
}

export function rangeHint(s: SpeciesRow, r: Rule): string {
  return hintMemo(`${s.id}|${r.league}|${r.maxLevel}`, () => computeRangeHint(s, r));
}

function computeRangeHint(s: SpeciesRow, r: Rule): string {
  const st = ALL_IVS.map((iv) => bestStats(s.base, iv, CAPS[r.league], r.maxLevel)).filter(Boolean) as NonNullable<ReturnType<typeof bestStats>>[];
  if (!st.length) return 'No IV combination fits under this cap.';
  const f = (k: 'atk' | 'def' | 'hp') => { const v = st.map((x) => x[k]); return `${Math.min(...v).toFixed(k === 'hp' ? 0 : 1)} to ${Math.max(...v).toFixed(k === 'hp' ? 0 : 1)}`; };
  const bulk = st.map((x) => x.def * x.hp);
  return `Possible with levels up to ${r.maxLevel}: Attack ${f('atk')}, Defense ${f('def')}, HP ${f('hp')}, bulk product (Defense × HP) ${Math.floor(Math.min(...bulk)).toLocaleString('en-US')} to ${Math.ceil(Math.max(...bulk)).toLocaleString('en-US')}.`;
}

/** Every spread field that needs fixing: one that can't be read, or that leaves the spread nothing to keep. */
export function settingProblems(state: State): FieldProblem[] {
  const row = (ti: number) => byId.get(state.targets[ti].species);
  return ruleProblems(state, (id) => { const s = byId.get(id); return s && displayName(s); }, (ti, ri, blank) => {
    const s = row(ti);
    if (!s) return false;
    const r = blank ? { ...state.targets[ti].rules[ri], [blank]: '' } : state.targets[ti].rules[ri];
    return ![s, ...inseparableForms(storageForm(s))].some((f) => ruleKeepers(f, r).length);
  });
}

/**
 * Setups that sort the same Pokémon by rules this one doesn't have (Umbreon for Ultra League there, only for Great League
 * here): these strings select their keepers. For each, its name and the species it sorts.
 */
export function clashingSetups(state: State, others: { name: string; state: State }[]): { name: string; species: SpeciesRow }[] {
  const lines = (st: State) => st.targets.flatMap((t) => {
    const s = byId.get(t.species);
    if (!s) return [];
    const own = storageForm(s);
    return [{ s, dexes: t.family ? coveredLine(own) : [own.dex], region: variantRegion(own), rules: t.rules.map((r) => `${s.id} ${JSON.stringify(r)}`) }];
  });
  const here = lines(state), rules = new Set(here.flatMap((x) => x.rules));
  return others.flatMap(({ name, state: st }) => {
    const hit = lines(st).find((x) => x.rules.some((r) => !rules.has(r)) && here.some((h) => h.region === x.region && h.dexes.some((d) => x.dexes.includes(d))));
    return hit ? [{ name, species: hit.s }] : [];
  });
}

/** A Pokémon at or above this CP at its best is strong enough that players keep good ones for raids. */
const RAID_CP = 3000;
/** Species that are strong in raids (themselves or once evolved) and aren't sorted for Master League: their good ones can be selected. */
export const strongElsewhere = (state: State): SpeciesRow[] => state.targets.flatMap((t) => {
  const s = byId.get(t.species);
  if (!s || t.rules.some((r) => r.league === 'master')) return [];
  return [s, ...laterForms(s)].some((x) => topCp(x, rule('master')) >= RAID_CP) ? [s] : [];
});

export interface TargetPlan {
  species: SpeciesRow;
  keepers: IV[];
  why: Map<string, string[]>;   // "a/d/s" -> reasons it is kept
  caps: Map<string, number>;    // "a/d/s" -> the highest level it is protected at (Infinity: any)
}

/**
 * Highest level a keeper for this rule must be protected at: the last level at which this species
 * is still under the league's CP cap. Megas have no limit, because the game scales a Mega's CP
 * down to fit the league, and Master League has no cap.
 */
export function levelCapFor(s: SpeciesRow, r: Rule, iv: IV): number {
  const cap = CAPS[r.league];
  if (cap === null || s.mega) return Infinity;
  let last = 0;
  for (const L of ALL_LEVELS) { if (Math.min(...cpsOf(s.base, iv, L)) <= cap) last = L; else break; }
  return last;
}

/**
 * Turn the user's choices into engine entries: one per chosen species, keepers = union of all its rules and collector keeps.
 * only: work out just that card. Always with the whole list, because other cards can add to its keepers.
 */
export function plan(state: State, only?: number): { entries: Entry[]; targets: (TargetPlan | null)[]; warnings: string[] } {
  const entries: Entry[] = [];
  const warnings: string[] = [];
  const targets = state.targets.map((t, ti) => {
    const s = byId.get(t.species);
    if (!s || (only !== undefined && ti !== only)) return null;
    const why = new Map<string, string[]>();
    // Highest level each keeper must be protected at: past its league's CP cap it can't be used there.
    const caps = new Map<string, number>();
    const add = (ivs: IV[], tag: string, capFor: (iv: IV) => number = () => Infinity) => ivs.forEach((iv) => {
      const k = iv.join('/');
      why.set(k, [...(why.get(k) ?? []), tag]);
      caps.set(k, Math.max(caps.get(k) ?? -Infinity, capFor(iv)));
    });
    // A Mega is stored as its regular form; the strings work on that form's Pokedex number and stats.
    const stored = storageForm(s);
    const others = inseparableForms(stored);
    const capsFor = (f: SpeciesRow, r: Rule) => (iv: IV) => levelCapFor(f, r, iv);
    // Reasons are added most important first; the first reason of each IV is the one the breakdown counts.
    const desc = (r: Rule) => `${r.mode === 'top' ? ` top ${r.topN}${r.rankBy === 'bulk' ? ' bulk' : ''}${Number(r.topAtkMin) > 0 ? ` with Atk ${r.topAtkMin}+` : ''}` : ' custom'}${Number(r.cpMin) > 0 ? `, CP ${r.cpMin}+` : ''}`;
    const all = t.rules.map((r) => ruleKeepers(s, r));
    // With forms picked together, say which form each count is for: "Great top 100 (Giratina (Altered))".
    const own = others.length ? ` (${sameStatsName(SPECIES.find((x) => x.id === s.id) ?? s, s)})` : '';
    t.rules.forEach((r, ri) => {
      const name = spreadName(t.rules, ri);
      const ks = all[ri];
      add(r.bestBuddy ? ruleKeepers(s, { ...r, bestBuddy: false }) : ks, `${name}${desc(r)}${own}`, capsFor(s, r));
      if (ks.length === 4096) warnings.push(`${displayName(s)}, ${inLeague(name)}: every IV combination qualifies${r.mode === 'stats' ? ' (no stat limits are set yet)' : ''}, so nothing of this species can be transferred.`);
    });
    // A best buddy is one level higher, which changes which IVs fit and rank best, so it adds its own keepers.
    t.rules.forEach((r, ri) => { if (r.bestBuddy) add(all[ri], `${spreadName(t.rules, ri)}${desc(r)}${own} as a best buddy (level ${r.maxLevel + 1})`, capsFor(s, r)); });
    // The search can't tell these forms apart, so also keep what would be a keeper for them under the same rule.
    t.rules.forEach((r, ri) => { for (const o of others) add(ruleKeepers(o, r), `${spreadName(t.rules, ri)} (${sameStatsName(o, s)})`, capsFor(o, r)); });
    // Pikachu on a Raichu card, with Raichu (Alolan) on the list too: during some events it can become that instead.
    if (t.family) for (const to of eventBranches(stored)) for (const x of state.targets) if (x.species === to.id && x.family) {
      x.rules.forEach((r, ri) => add(ruleKeepers(to, r), `${displayName(to)}, ${spreadName(x.rules, ri)}`, capsFor(to, r)));
    }
    if (state.keepHundo) add([HUNDO], 'Hundo');
    if (state.keepFunctional) {
      const fh = [s, stored, ...others].flatMap((f) => [...functionalHundos(f.base, 50), ...functionalHundos(f.base, 51)]);
      add([...new Map(fh.filter((iv) => iv[2] !== 15).map((iv) => [iv.join(','), iv])).values()], 'Functional hundo');
    }
    if (state.keepNundo) add([NUNDO], 'Nundo');
    const ks = [...why.keys()].map((k) => k.split('/').map(Number) as unknown as IV);
    const scope = t.family ? coveredLine(stored) : [stored.dex]; // it and what it evolves from, never later evolutions
    const levelCaps: Record<string, number> = {};
    for (const [k, c] of caps) if (Number.isFinite(c)) levelCaps[k.replace(/\//g, ',')] = c;
    entries.push({ label: displayName(s), scope, formTerms: formTerms(stored, t.family ? lineDex(stored) : scope), keepers: ks, ...(Object.keys(levelCaps).length ? { levelCaps } : {}) });
    // Forms picked together are explained under the species box, so the results don't repeat it as a warning.
    return { species: s, keepers: ks, why, caps };
  });
  return { entries, targets, warnings };
}

/** How many keepers each reason adds, counting every IV once under its first (most important) reason. */
export function keeperBreakdown(tp: TargetPlan): { reason: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const tags of tp.why.values()) counts.set(tags[0], (counts.get(tags[0]) ?? 0) + 1);
  return [...counts].map(([reason, count]) => ({ reason, count }));
}

export const guardTerms = GUARD_LABELS.map(([t]) => t);

export interface RuleReport {
  league: string; rank: number; of: number; cp: number; level: number;
  /** Set when the spread ranks only IVs with at least this Attack and this IV falls short: its best Attack. */
  shortAtk?: { atk: number; min: number };
  /** Set when the rank is among only the IVs with at least this Attack. */
  amongAtk?: number;
  /** Set when the spread ranks only IVs reaching a CP and this IV falls short: its best CP under the cap. */
  shortCp?: { cp: number; min: number };
  /** Set when the rank is among only the IVs reaching this CP. */
  amongCp?: number;
}

/** Every IV's score at one level, sorted from best to worst (cached). With minAtk and minCp, only IVs reaching them. */
export function scoresAt(s: SpeciesRow, cap: number | null, L: number, by: 'product' | 'bulk', minAtk = 0, minCp = 0): Float64Array {
  return scoreMemo(`${s.id}|${cap}|${L}|${by}|${minAtk}|${minCp}`, () => {
    const v: number[] = [];
    for (const o of ALL_IVS) { const b = bestStats(s.base, o, cap, L); if (b && atShown(b.atk) >= minAtk && b.cp >= minCp) v.push(by === 'bulk' ? b.def * b.hp : b.product); }
    return Float64Array.from(v).sort().reverse();
  });
}

/** Where one IV stands under each rule: its rank by the rule's measure at the best level (rank 0: it can't fit the cap). */
export function ivReport(s: SpeciesRow, rules: Rule[], iv: IV): RuleReport[] {
  return rules.map((r) => {
    const cap = CAPS[r.league];
    const levels = r.bestBuddy ? [r.maxLevel, r.maxLevel + 1] : [r.maxLevel];
    const by = r.mode === 'top' ? r.rankBy : 'product';
    const minAtk = r.mode === 'top' ? Number(r.topAtkMin) || 0 : 0;
    const minCp = r.mode === 'top' ? Number(r.cpMin) || 0 : 0;
    let best: RuleReport | null = null;
    let short: RuleReport | null = null;
    for (const L of levels) {
      const me = bestStats(s.base, iv, cap, L);
      if (!me) continue;
      if (atShown(me.atk) < minAtk) {
        if (!short || me.atk > short.shortAtk!.atk) short = { league: SHORT[r.league], rank: 0, of: 0, cp: me.cp, level: me.level, shortAtk: { atk: me.atk, min: minAtk } };
        continue;
      }
      if (me.cp < minCp) {
        if (!short || (short.shortCp && me.cp > short.shortCp.cp)) short = { league: SHORT[r.league], rank: 0, of: 0, cp: me.cp, level: me.level, shortCp: { cp: me.cp, min: minCp } };
        continue;
      }
      const mine = by === 'bulk' ? me.def * me.hp : me.product;
      const sorted = scoresAt(s, cap, L, by, minAtk, minCp);
      // rank = 1 + number of IVs with a strictly higher score (binary search in the descending list)
      let lo = 0, hi = sorted.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (sorted[mid] > mine + 1e-9) lo = mid + 1; else hi = mid; }
      const rank = lo + 1;
      if (!best || rank < best.rank) best = { league: SHORT[r.league], rank, of: sorted.length, cp: me.cp, level: me.level, ...(minAtk ? { amongAtk: minAtk } : {}), ...(minCp ? { amongCp: minCp } : {}) };
    }
    if (!best && short) return short;
    return best ?? { league: SHORT[r.league], rank: 0, of: 0, cp: 0, level: 0 };
  });
}
