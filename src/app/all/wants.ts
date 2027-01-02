/* What a setup for all species keeps, species by species: the general rules, read off the rankings, and the player's exceptions, which
   always win. Pure: it depends only on the settings and the rankings it is given. */
import { MEGAS, SPECIES, coveredLine, earlierDex, storageForm, type SpeciesRow } from '../../data';
import type { Ranked, Rankings } from '../../data/rankings';
import type { KeepStars } from '../../engine/appraisal';
import { cpOf } from '../../engine/stats';
import { eventSources } from '../evolve';
import { byId } from '../plan';
import { AMOUNTS, CAPS, LEAGUES, rule, type AllPart, type League, type OwnNumbers, type Rule, type State, type Target } from '../state';

export type AllState = State & { all: AllPart };
/** Species limited cups count as their top: the rest of a cup's ranking isn't in the data. */
export const CUP_TOP = 50;
/** The part of the CP cap, in percent, a species that no ranking has must reach to be kept, where the player's own number for that is off. */
const UNRANKED_NEAR = 90;

export const noPvp = (a: AllPart) => !a.leagues.length && !a.cups.length;
/** The numbers in use, from the level chosen or the player's own. */
export const numbersOf = (a: AllPart): OwnNumbers => (a.amount === 'own' ? a.own : AMOUNTS[a.amount]);

/** Why the general rules keep the best `n` of a species for a league: its place or score there, a cup it does well in, or that no ranking has it. */
export interface General { league: League; n: number; why: 'top' | 'score' | 'near' | 'cup' | 'unranked'; place: number; score: number; cp?: number; cup?: string }

/** A species as everything here names it: forms that are picked together are one. */
const same = (id: string) => byId.get(id)?.id ?? id;

/** A form by its own id, with its own stats: in a pick of several, Rotom's other forms have more CP than the plain one. */
const rowOf = new Map([...SPECIES, ...MEGAS].map((s) => [s.id, s]));
/** The most CP a species can have, without a Best Buddy. */
export const mostCp = (id: string) => { const s = rowOf.get(id); return s ? cpOf(s.base, [15, 15, 15], 50) : 0; };

/** What the general rules keep, by species. */
export function generalRules(a: AllPart, data: Rankings): Map<string, General[]> {
  const v = numbersOf(a), num = (s: string) => Math.floor(Number(s)) || 0;
  const species = num(v.species), top = num(v.top), master = num(v.master), rest = num(v.rest), score = Number(v.score) || 0, near = Number(v.near) || 0;
  const out = new Map<string, General[]>();
  const keep = (id: string, g: General) => {
    if (g.n < 1) return;
    const key = same(id), had = out.get(key) ?? [], was = had.find((x) => x.league === g.league);
    if (!was) out.set(key, [...had, g]);
    else if (g.n > was.n) Object.assign(was, g);
  };
  const each = (league: League, list: readonly Ranked[] = []) => list.forEach(([id, s, at], i) => {
    const place = at ?? i + 1, best = league === 'master' ? master : top;
    if (place <= species) keep(id, { league, n: best, why: 'top', place, score: s });
    // Past its best, Master League is no place for a species whose stats are too low, however good its IVs.
    else if (league !== 'master') {
      if (s >= score) keep(id, { league, n: rest, why: 'score', place, score: s });
      // A move update can take a weak species to the top of a league: about one a season did in 2022 to 2026, and its score before told
      // nothing. All of those could reach the league's CP cap, or nearly.
      else if (near) { const cp = mostCp(id); if (cp >= CAPS[league] * near / 100) keep(id, { league, n: rest, why: 'near', place, score: s, cp }); }
    }
  });
  for (const league of LEAGUES) {
    if (!a.leagues.includes(league)) continue;
    each(league, data.open[league]);
    // Nobody can say how good a species is that no ranking has, and Smeargle and Shuckle led some Little Cups. So it counts as a top one wherever
    // it has the CP to matter. In Master League, which has no cap to compare with, those are far too weak.
    if (league !== 'master') for (const s of SPECIES) if (data.unranked.includes(s.dex) && !s.mega) {
      const cp = mostCp(s.id);
      if (cp >= CAPS[league] * (near || UNRANKED_NEAR) / 100) keep(s.id, { league, n: top, why: 'unranked', place: 0, score: 0, cp });
    }
    if (a.megas) each(league, data.mega[league]);
  }
  for (const c of data.cups) if (a.cups.includes(c.id)) c.species.slice(0, CUP_TOP).forEach((id, i) => keep(id, { league: c.league, n: c.league === 'master' ? master : top, why: 'cup', place: i + 1, score: 0, cup: c.name }));
  return out;
}

/** Keepers to work out: the best of a species by some rules, for the Pokédex numbers that are or can become it. */
export interface Want { id: string; dexes: number[]; rules: Rule[] }
/** Everything the strings are built from. */
export interface Asks {
  wants: Want[];
  /** The numbers the strings sort. Any other is never named in one, so never selected. */
  dexes: number[];
  /** Those whose 3-star ones are kept: all of them, or only with 15 Attack. */
  stars: Map<number, KeepStars>;
}

/** The answer for a species, worked out once: a setup asks about each of them, at every change. */
function once<T>(f: (s: SpeciesRow) => T): (s: SpeciesRow) => T {
  const known = new Map<SpeciesRow, T>();
  return (s) => { let v = known.get(s); if (v === undefined) known.set(s, v = f(s)); return v; };
}
/** A species and what it evolves from, as far as those can become it. */
export const lineOf = once((s: SpeciesRow): number[] => coveredLine(storageForm(s)));
/** The numbers that can become it, also during some events. */
const comesFrom = once((s: SpeciesRow): number[] => [...new Set([...lineOf(s), ...(eventSources(storageForm(s))?.scope ?? [])])]);
/** What an exception is about: its species, and unless it is for that one alone, what evolves into it. */
export const scopeOf = (t: Target, s: SpeciesRow): number[] => (t.family ? lineOf(s) : [storageForm(s).dex]);

/** Every number some ranking has, or that evolves into one. Those that were in the game then but in no ranking are `unranked`. Any other is too new to have a ranking, so nothing is known of it, and it is never sorted. */
let known: { of: Rankings; dexes: Set<number> } | undefined;
export function rankedDexes(data: Rankings): Set<number> {
  if (known?.of !== data) {
    const ids = [...Object.values(data.open), ...Object.values(data.mega)].flatMap((l) => l.map((r) => r[0]));
    known = { of: data, dexes: new Set(ids.flatMap((id) => { const s = byId.get(id); return s ? comesFrom(s) : []; })) };
  }
  return known.dexes;
}

/** The species whose 3-star ones stay for raids, by number, before what they evolve from: the list chosen, and the player's changes to it. */
export function raidDexes(st: AllState, data: Rankings): Map<number, KeepStars> {
  const { raid } = st.all, usual = usualStars(st.all), out = new Map<number, KeepStars>();
  if (raid !== 'none' && raid !== 'all') {
    for (const list of Object.values(data.raid.types)) list.slice(0, Number(raid)).forEach((d) => out.set(d, usual));
    for (const list of Object.values(data.raid.megas)) list.forEach((d) => out.set(d, usual));
  }
  for (const [dex, keep] of ownStars(st)) if (keep) out.set(dex, keep); else out.delete(dex);
  return out;
}
/** Which 3-star ones the general rule keeps, of the species it is for. */
const usualStars = (a: AllPart): KeepStars => (a.raidAttack ? 'attack' : true);
/** What the exceptions say about 3-star ones, by number. */
const ownStars = (st: AllState) => new Map(st.targets.flatMap((t): [number, KeepStars][] => { const s = byId.get(t.species); return s && t.stars !== undefined ? [[storageForm(s).dex, t.stars]] : []; }));

export function asksOf(st: AllState, data: Rankings): Asks {
  const { all } = st, general = generalRules(all, data);
  const exceptions = st.targets.flatMap((t) => { const s = byId.get(t.species); return s ? [{ t, s, scope: scopeOf(t, s) }] : []; });
  /** For these numbers, a species' general rules in these leagues no longer count: the exception says what does. */
  const dropped = new Map<string, { league: League | null; dexes: number[] }[]>();
  const drop = (id: string, league: League | null, dexes: number[]) => dropped.set(id, [...(dropped.get(id) ?? []), { league, dexes }]);
  const wants: Want[] = [];
  for (const { t, s, scope } of exceptions) {
    if (t.how === 'none') {
      drop(s.id, null, scope);
      if (t.family) for (const id of general.keys()) { const x = byId.get(id)!; if (x.id !== s.id && !x.mega && scope.includes(x.dex) && x.dex !== storageForm(s).dex) drop(id, null, scope); }
    } else if (!t.how) {
      for (const league of new Set(t.rules.map((r) => r.league))) drop(s.id, league, scope);
      wants.push({ id: s.id, dexes: scope, rules: t.rules });
    }
  }
  for (const [id, rules] of general) {
    const s = byId.get(id);
    if (!s) continue;
    const all = comesFrom(s), off = dropped.get(id) ?? [];
    // One want for each set of numbers: an exception for Azumarill alone leaves Marill under the general rules.
    const by = new Map<string, Want>();
    for (const g of rules) {
      const dexes = all.filter((d) => !off.some((x) => (x.league === null || x.league === g.league) && x.dexes.includes(d)));
      if (!dexes.length) continue;
      const key = dexes.join(), w = by.get(key) ?? { id, dexes, rules: [] };
      w.rules.push({ ...rule(g.league), topN: String(g.n) });
      by.set(key, w);
    }
    wants.push(...by.values());
  }
  const special = new Set((['legendary', 'mythical', 'ultrabeast'] as const).filter((k) => !all.sort.includes(k)).flatMap((k) => data.special[k]));
  const dexes = new Set([...rankedDexes(data), ...data.unranked].filter((d) => !special.has(d)));
  for (const { t, scope } of exceptions) if (t.how !== 'leave') scope.forEach((d) => dexes.add(d));
  for (const { t, scope } of exceptions) if (t.how === 'leave') scope.forEach((d) => dexes.delete(d));
  for (const s of SPECIES) if (s.stays) dexes.delete(s.dex); // the game never transfers it
  const stars = new Map<number, KeepStars>();
  /** One that can become two species keeps what either asks for. */
  const add = (d: number, keep: KeepStars) => { if (keep && stars.get(d) !== true) stars.set(d, keep); };
  if (all.raid === 'all') { const own = ownStars(st); for (const d of dexes) add(d, own.get(d) ?? usualStars(all)); }
  for (const [d, keep] of raidDexes(st, data)) { add(d, keep); for (const s of SPECIES) if (s.dex === d) earlierDex(s).forEach((x) => add(x, keep)); }
  return { wants, dexes: [...dexes].sort((a, b) => a - b), stars };
}
