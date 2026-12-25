/* The types the engine's files share. */
export interface BaseStats { atk: number; def: number; hp: number }
export type IV = readonly [atk: number, def: number, sta: number];

export interface Species {
  id: string;            // pvpoke speciesId, e.g. "azumarill"
  name: string;          // display name, e.g. "Azumarill" or "Stunfisk (Galarian)"
  searchName: string;    // what to type in the game, e.g. "azumarill"
  dex: number;
  base: BaseStats;
  familyId?: string;
  shadowEligible?: boolean;
}

export interface Bound { min?: number; max?: number }

export interface KeeperSpec {
  cap: number | null;          // CP cap, or null for no cap
  maxLevel: 40 | 50;           // highest level without Best Buddy
  bestBuddy: boolean;          // also keep IVs that qualify at maxLevel + 1
  atk?: Bound;
  def?: Bound;
  hp?: Bound;
  product?: Bound;             // stat product Atk x Def x HP
  bulk?: Bound;                // bulk product Def x HP
  cp?: Bound;                  // CP at the best level, e.g. at least 1490 for Great League
}

export interface BestStats { level: number; atk: number; def: number; hp: number; cp: number; product: number }
