/* What "All species" goes by: pvpoke's PvP rankings, the best raid attackers, and which species are Legendary, Mythical or Ultra
   Beasts. Built by scripts/build-rankings.mjs on any night something changed. Loaded only for a setup of that kind. */
import raw from './rankings.json';

/** The leagues, by the names the settings use. */
type League = 'little' | 'great' | 'ultra' | 'master';
/** A species' id, its score (0 to 100) and, for Megas, its place among all that can enter. Best first. */
export type Ranked = readonly [id: string, score: number, place?: number];
export interface Cup { id: string; name: string; league: League; /** When it was ranked: a cup that has ended keeps its last ranking. */ date: string; ended?: true; species: readonly string[] }
export interface Rankings {
  date: string;
  open: Record<League, readonly Ranked[]>;
  mega: Partial<Record<League, readonly Ranked[]>>;
  cups: readonly Cup[];
  special: Record<'legendary' | 'mythical' | 'ultrabeast', readonly number[]>;
  /** Numbers that were in the game then, but that no ranking has, nor anything they evolve into. */
  unranked: readonly number[];
  /** The best attackers of each type as Pokédex numbers, best first. */
  raid: { types: Record<string, readonly number[]>; megas: Record<string, readonly number[]> };
}
export const RANKINGS = raw as unknown as Rankings;
