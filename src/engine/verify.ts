import { ALL_LEVELS } from './cpm';
import { compile, type Mon } from './simulate';
import { ALL_IVS, cpOf, hpOf } from './stats';
import type { BaseStats, IV } from './types';
import type { Entry, Piece } from './build';

export interface DexInfo { base: BaseStats; family: number[]; native: string; variants: string[] }

export interface Verification {
  ok: boolean;
  failures: string[];      // keepers some piece would transfer (must be empty)
  leftoverShare: number;   // share of non-keeper IVs no piece transfers, 0..1
}

const plain = (dex: number, info: DexInfo, iv: IV, level: number, region = info.native): Mon => ({
  dex, family: info.family, iv, cp: cpOf(info.base, iv, level), hp: hpOf(info.base, iv, level),
  flags: new Set(), tags: new Set(), ageDays: 0, region,
});

/** Regions a Pokemon of this dex can have that pass the entry's form terms. */
function regionsFor(e: Entry, info: DexInfo): { covered: string[]; protectedRegions: string[] } {
  const all = [info.native, ...info.variants];
  const terms = e.formTerms ?? [];
  const pass = (r: string) => terms.every((t) => (t.startsWith('!') ? r !== t.slice(1) : r === t));
  return { covered: all.filter(pass), protectedRegions: all.filter((r) => !pass(r)) };
}

/** Brute force: no keeper of any entry, at any level, in any Pokedex number it covers, may match any piece. */
export function verify(entries: Entry[], pieces: Piece[], dexInfo: (dex: number) => DexInfo): Verification {
  const preds = pieces.map((p) => compile(p.text));
  const usesLevel = pieces.some((p) => /(^|[&,!])(cp|hp)\d/.test(p.text));
  const levels = usesLevel ? ALL_LEVELS : [20];
  const failures: string[] = [];
  for (const e of entries) {
    for (const dex of e.scope) {
      const info = dexInfo(dex);
      const { covered, protectedRegions } = regionsFor(e, info);
      for (const region of covered) for (const iv of e.keepers) for (const L of levels) {
        const m = plain(dex, info, iv, L, region);
        const hit = preds.findIndex((p) => p(m));
        if (hit >= 0) {
          failures.push(`${e.label}: piece ${hit + 1} would transfer #${dex} (${region}) ${iv.join('/')} at level ${L}`);
          if (failures.length > 20) return { ok: false, failures, leftoverShare: NaN };
        }
      }
      // forms the entry excludes must never be selected, whatever their IVs
      for (const region of protectedRegions) for (const iv of ALL_IVS) {
        if (preds.some((p) => p(plain(dex, info, iv, 20, region)))) {
          failures.push(`${e.label}: a piece would transfer an excluded ${region} form of #${dex}`);
          return { ok: false, failures, leftoverShare: NaN };
        }
      }
    }
  }
  // leftover: for the first dex of each entry, non-keeper IVs at a typical wild level that no piece selects
  let left = 0, total = 0;
  const allKeep = new Map<number, Set<string>>();
  for (const e of entries) for (const d of e.scope) {
    const s = allKeep.get(d) ?? new Set<string>();
    e.keepers.forEach((k) => s.add(k.join(',')));
    allKeep.set(d, s);
  }
  const regionFor = new Map<number, string>();
  for (const e of entries) for (const d of e.scope) if (!regionFor.has(d)) regionFor.set(d, regionsFor(e, dexInfo(d)).covered[0] ?? dexInfo(d).native);
  for (const [dex, keep] of allKeep) {
    const info = dexInfo(dex);
    for (const iv of ALL_IVS) {
      if (keep.has(iv.join(','))) continue;
      total++;
      if (!preds.some((p) => p(plain(dex, info, iv, 20, regionFor.get(dex))))) left++;
    }
  }
  return { ok: failures.length === 0, failures, leftoverShare: total ? left / total : 0 };
}
