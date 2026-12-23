/**
 * Which IVs are keepers for each Pokemon the strings touch. The player lists species with rules (entries); a Pokemon in
 * storage is one Pokedex number in one form, and may be judged by several of them: an Eevee can become any of the
 * evolutions listed, an Umbreon only stays an Umbreon. So every number and form gets the keepers of exactly the entries
 * that cover it, never of a neighbour's, and those judged alike are handled together.
 */
import type { DexInfo } from './levels';
import { formPasses, formsOf, mentionsGender, type Cell } from './forms';
import type { BaseStats, IV } from './types';

export interface Entry {
  label: string;          // for messages, e.g. "Azumarill"
  scope: number[];        // Pokedex numbers the string applies to (target, or whole family)
  formTerms?: string[];   // AND-ed terms that pin the form, e.g. ["galar"] or ["!galar", "!alola"], or for one dex only, "!105,alola"
  keepers: IV[];
  /**
   * Highest level each keeper ("a,d,s") needs protecting at. A Pokemon past its league's CP cap
   * can't be used there, so it stops being a keeper. Keepers not listed are protected at every level.
   */
  levelCaps?: Record<string, number>;
  /** Pokemon that can become this one too, though the strings only sort them for another entry (a Pikachu, for Alolan
   * Raichu during some events): there, this entry's keepers are kept as well. */
  also?: { scope: number[]; formTerms?: string[] };
  /** Names of the numbers in scope, for messages. */
  names?: Record<number, string>;
}

/** Highest level this keeper must be protected at (Infinity when it has no cap). */
export const capOf = (caps: Record<string, number> | undefined, iv: IV): number => caps?.[iv.join(',')] ?? Infinity;

/** Pokemon judged alike: every number and form with the same keepers, for the same reasons. */
export interface Case { cells: Cell[]; keepers: IV[]; levelCaps?: Record<string, number>; by: number[] } // by: indexes of the entries
/** Entries that share a Pokedex number, and what they judge. Built and packed together. */
export interface Group { label: string; entries: number[]; cases: Case[]; /** Forms of these numbers that no entry covers: never to be selected. */ out: Cell[] }

export type InfoOf = (dex: number) => DexInfo;

const covers = (x: { scope: number[]; formTerms?: string[] }, c: Cell) => x.scope.includes(c.dex) && formPasses(c.dex, c.form, x.formTerms ?? []);
/** Whether checks must try both genders: only when some term tells them apart. */
export const usesGender = (entries: readonly Entry[], texts: readonly string[] = []) => mentionsGender([...entries.flatMap((e) => [...(e.formTerms ?? []), ...(e.also?.formTerms ?? [])]), ...texts]);

/** Every form of every number in some entry's scope, each with the entries whose keepers count for it (none: left alone). */
export function judgedBy(entries: readonly Entry[], infoOf: InfoOf, genders = usesGender(entries)): { cell: Cell; by: number[]; also: number[] }[] {
  return [...new Set(entries.flatMap((e) => e.scope))].flatMap((dex) => formsOf(infoOf(dex), genders).map((form) => {
    const cell = { dex, form };
    const by = entries.flatMap((e, i) => (covers(e, cell) ? [i] : []));
    return { cell, by, also: by.length ? entries.flatMap((e, i) => (!by.includes(i) && e.also && covers(e.also, cell) ? [i] : [])) : [] };
  }));
}

/** The keepers of several entries together, each protected up to the highest of its caps. */
export function union(entries: readonly Entry[]): Pick<Case, 'keepers' | 'levelCaps'> {
  if (entries.length === 1) return { keepers: entries[0].keepers, ...(entries[0].levelCaps ? { levelCaps: entries[0].levelCaps } : {}) };
  const caps = new Map<string, number>(), keepers: IV[] = [];
  for (const e of entries) for (const iv of e.keepers) {
    const k = iv.join(','), was = caps.get(k);
    if (was === undefined) keepers.push(iv);
    caps.set(k, Math.max(was ?? -Infinity, e.levelCaps?.[k] ?? Infinity));
  }
  const levelCaps = Object.fromEntries([...caps].filter(([, c]) => Number.isFinite(c)));
  return { keepers, ...(Object.keys(levelCaps).length ? { levelCaps } : {}) };
}

/** The entries in groups that share a Pokedex number, each group's Pokemon by the keepers they have. */
export function judge(entries: readonly Entry[], infoOf: InfoOf): Group[] {
  const groupOf = entries.map((_, i) => i);
  const root = (i: number): number => (groupOf[i] === i ? i : root(groupOf[i]));
  entries.forEach((e, i) => entries.slice(0, i).forEach((o, j) => { if (o.scope.some((d) => e.scope.includes(d))) { const [a, b] = [root(i), root(j)]; groupOf[Math.max(a, b)] = Math.min(a, b); } }));
  const judged = judgedBy(entries, infoOf);
  const unions = new Map<string, Pick<Case, 'keepers' | 'levelCaps'>>();
  return entries.flatMap((_, i) => {
    if (root(i) !== i) return [];
    const mine = entries.flatMap((_x, j) => (root(j) === i ? [j] : []));
    const scope = new Set(mine.flatMap((j) => entries[j].scope));
    const here = judged.filter((x) => scope.has(x.cell.dex));
    const cases = new Map<string, Case>();
    for (const { cell, by, also } of here) {
      if (!by.length) continue;
      const all = [...by, ...also].sort((a, b) => a - b), key = all.join();
      const known = cases.get(key);
      if (known) { known.cells.push(cell); continue; }
      if (!unions.has(key)) unions.set(key, union(all.map((j) => entries[j])));
      cases.set(key, { cells: [cell], by: all, ...unions.get(key)! });
    }
    // Pokemon with the same keepers are one case, whoever they are judged by
    const alike = new Map<string, Case>();
    for (const c of cases.values()) {
      const key = c.keepers.map((iv) => `${iv.join()}@${capOf(c.levelCaps, iv)}`).sort().join(' '), known = alike.get(key);
      if (known) { known.cells.push(...c.cells); known.by = [...new Set([...known.by, ...c.by])].sort((a, b) => a - b); } else alike.set(key, c);
    }
    // a number none of whose forms is covered isn't in the strings at all
    const covered = new Set([...alike.values()].flatMap((c) => c.cells.map((x) => x.dex)));
    return [{ label: [...new Set(mine.map((j) => entries[j].label))].join(' + '), entries: mine, cases: [...alike.values()], out: here.filter((x) => !x.by.length && covered.has(x.cell.dex)).map((x) => x.cell) }];
  });
}

const fits = (a?: string, b?: string) => !a || !b || a === b;
/** Distinct base stats of the forms of this dex that look like this one to a search (at least one, so plain regions still get checked). */
export function basesOf(info: DexInfo, f: Cell['form']): BaseStats[] {
  const bs = info.forms.filter((x) => x.region === f.region && fits(x.gender, f.gender) && fits(x.size, f.size) && fits(x.costume, f.costume) && (!x.types || !f.types || x.types.join() === f.types.join())).map((x) => x.base);
  return [...new Map((bs.length ? bs : [info.base]).map((b) => [`${b.atk},${b.def},${b.hp}`, b])).values()];
}
