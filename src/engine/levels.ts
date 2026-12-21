// What the IV checker needs from the search model, apart from the string builder (so the page can load without it).
import { compile, type Mon } from './simulate';
import { cpOf, hpOf } from './stats';
import type { BaseStats, IV } from './types';

export interface DexInfo { base: BaseStats; family: number[]; native: string; variants: string[]; forms: { region: string; gender?: string; size?: string; base: BaseStats }[] }

/** A Pokemon with nothing special about it (no flags, tags or age), as the checks assume. */
export const plain = (dex: number, info: DexInfo, iv: IV, level: number, region = info.native, base = info.base, gender?: string, size?: string): Mon => ({
  dex, family: info.family, iv, cp: cpOf(base, iv, level), hp: hpOf(base, iv, level),
  flags: new Set(size && size !== 'm' ? [size] : []), tags: new Set(), ageDays: 0, region, ...(gender ? { gender } : {}),
});

/** The levels (of those given) at which any of these strings would select a plain Pokémon with these IVs. */
export function selectedLevels(texts: readonly string[], dex: number, info: DexInfo, iv: IV, base: BaseStats, region: string, levels: readonly number[], assumeTrue: readonly string[] = [], gender?: string, size?: string): number[] {
  const preds = texts.map((t) => compile(t, assumeTrue));
  return levels.filter((L) => preds.some((p) => p(plain(dex, info, iv, L, region, base, gender, size))));
}
