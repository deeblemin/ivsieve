import raw from './species.json';
import type { DexInfo } from '../engine/verify';

export interface SpeciesRow { id: string; name: string; dex: number; base: { atk: number; def: number; hp: number }; family: string | null }
export const SPECIES = raw as SpeciesRow[];

/** Dex numbers in the same family as this species (all forms collapse to their dex number). */
export function familyDex(s: SpeciesRow): number[] {
  if (!s.family) return [s.dex];
  return [...new Set(SPECIES.filter((x) => x.family === s.family).map((x) => x.dex))].sort((a, b) => a - b);
}

/** Other forms sharing this dex number but with different base stats (a search by number can't tell them apart). */
export function formsWithOtherStats(s: SpeciesRow): SpeciesRow[] {
  return SPECIES.filter((x) => x.dex === s.dex && x.id !== s.id &&
    (x.base.atk !== s.base.atk || x.base.def !== s.base.def || x.base.hp !== s.base.hp));
}

/**
 * Base stats used to simulate a Pokedex number. When forms differ, any form's stats work for
 * appraisal-only strings (they never look at CP or HP); verification checks every form anyway.
 */
export function dexInfo(dex: number): DexInfo {
  const s = SPECIES.find((x) => x.dex === dex);
  if (!s) throw new Error(`unknown dex ${dex}`);
  return { base: s.base, family: familyDex(s) };
}
