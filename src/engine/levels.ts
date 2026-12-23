// What the IV checker needs from the search model, apart from the string builder (so the page can load without it).
import { compile, type Mon } from './simulate';
import { flagsOf, type Form } from './forms';
import { cpOf, hpOf } from './stats';
import type { BaseStats, IV } from './types';

export interface DexInfo { base: BaseStats; family: number[]; native: string; variants: string[]; /** The region of the form each of this dex number's Megas comes from: two entries for Mewtwo's X and Y. */ megas?: string[]; forms: (Form & { base: BaseStats })[] }

/** How many Megas a Pokemon in this form can become (a costume form with its own stats none: Armored Mewtwo, by the game's data). */
export const megaCount = (info: DexInfo, f: Form): number => (f.costume === 'costume' ? 0 : info.megas?.filter((r) => r === f.region).length ?? 0);

/** A Pokemon with nothing special about it (no flags, tags or age), as the checks assume. Its level is left out on purpose:
 * the keeper check must hold at every level by IVs, CP and HP alone, never because "!candyxl" happens to hide a keeper. */
export const plain = (dex: number, info: DexInfo, iv: IV, level: number, form: Form = { region: info.native }, base = info.base): Mon => {
  const { region, gender, types } = form, megas = megaCount(info, form);
  return {
    dex, family: info.family, iv, cp: cpOf(base, iv, level), hp: hpOf(base, iv, level),
    flags: new Set(flagsOf(form)), tags: new Set(), ageDays: 0, region, ...(megas ? { mega: Array(megas).fill(0) } : {}), ...(gender ? { gender } : {}), ...(types ? { types } : {}),
  };
};

/** The levels (of those given) at which any of these strings would select a plain Pokémon with these IVs. */
export function selectedLevels(texts: readonly string[], dex: number, info: DexInfo, iv: IV, base: BaseStats, form: Form, levels: readonly number[]): number[] {
  const preds = texts.map((t) => compile(t));
  return levels.filter((L) => preds.some((p) => p({ ...plain(dex, info, iv, L, form, base), level: L })));
}

/**
 * The levels a keeper could be at: a list for every keeper, or, for catches that were never powered up, one list for most
 * IVs and a longer one for IVs of 13 or more in every stat. Mighty Pokémon (from GO Wild Area events) have such IVs and
 * arrive at levels 35 to 45, above the usual wild cap of 35.
 */
export type KeeperLevels = readonly number[] | { readonly all: readonly number[]; readonly mighty: readonly number[] };
/** The IV floor of a Mighty Pokémon, in every stat. */
export const MIGHTY_MIN_IV = 13;
/** The levels, in ascending order, a keeper with these IVs could be at. */
export const levelsFor = (k: KeeperLevels, iv: IV): readonly number[] =>
  'all' in k ? (iv.every((v) => v >= MIGHTY_MIN_IV) ? k.mighty : k.all) : k;
