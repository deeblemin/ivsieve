import { ALL_LEVELS, CPMS } from './cpm';
import { compile, stage, type Mon } from './simulate';
import { ALL_IVS, cpOf, hpOf, ivIndex, statTable } from './stats';
import type { BaseStats, IV } from './types';
import { capOf, type Entry, type Piece } from './build';

export interface DexInfo { base: BaseStats; family: number[]; native: string; variants: string[]; forms: { region: string; base: BaseStats }[] }

const WILD = [1, 5, 10, 15, 20, 25, 30, 35];

export interface Verification {
  ok: boolean;
  failures: string[];      // keepers some piece would transfer (must be empty)
  leftoverShare: number;   // share of non-keeper IVs no piece transfers, 0..1
}

const plain = (dex: number, info: DexInfo, iv: IV, level: number, region = info.native, base = info.base): Mon => ({
  dex, family: info.family, iv, cp: cpOf(base, iv, level), hp: hpOf(base, iv, level),
  flags: new Set(), tags: new Set(), ageDays: 0, region,
});

/** Distinct base stats of the forms of this dex in a region (at least one, so plain regions still get checked). */
function basesIn(info: DexInfo, region: string): BaseStats[] {
  const bs = info.forms.filter((f) => f.region === region).map((f) => f.base);
  const all = bs.length ? bs : [info.base];
  return [...new Map(all.map((b) => [`${b.atk},${b.def},${b.hp}`, b])).values()];
}

/** Regions a Pokemon of this dex can have that pass the entry's form terms. */
function regionsFor(e: Entry, info: DexInfo): { covered: string[]; protectedRegions: string[] } {
  const all = [info.native, ...info.variants];
  const terms = e.formTerms ?? [];
  const pass = (r: string) => terms.every((t) => (t.startsWith('!') ? r !== t.slice(1) : r === t));
  return { covered: all.filter(pass), protectedRegions: all.filter((r) => !pass(r)) };
}

/** The levels (of those given) at which any of these strings would select a plain Pokémon with these IVs. */
export function selectedLevels(texts: readonly string[], dex: number, info: DexInfo, iv: IV, base: BaseStats, region: string, levels: readonly number[], assumeTrue: readonly string[] = []): number[] {
  const preds = texts.map((t) => compile(t, assumeTrue));
  return levels.filter((L) => preds.some((p) => p(plain(dex, info, iv, L, region, base))));
}

/** Brute force: no keeper of any entry, at any level, in any Pokedex number it covers, may match any piece. */
export function verify(entries: Entry[], pieces: Piece[], dexInfo: (dex: number) => DexInfo, keeperLevels: readonly number[] = ALL_LEVELS, assumeTrue: readonly string[] = []): Verification {
  const { failures, stopped } = keeperCheck(entries, pieces, dexInfo, keeperLevels, assumeTrue);
  return { ok: failures.length === 0, failures, leftoverShare: stopped ? NaN : leftoverShare(entries, pieces, dexInfo, assumeTrue) };
}

/**
 * The safety half of verify: keepers some piece would transfer (none when safe).
 * Stops early (stopped) after 21 of them, or at the first excluded form a piece would transfer.
 */
export function keeperCheck(entries: Entry[], pieces: Piece[], dexInfo: (dex: number) => DexInfo, keeperLevels: readonly number[] = ALL_LEVELS, assumeTrue: readonly string[] = []): { failures: string[]; stopped: boolean } {
  const preds = pieces.map((p) => compile(p.text, assumeTrue));
  const usesLevel = pieces.some((p) => /(^|[&,!])(cp|hp)\d/.test(p.text));
  const levels = usesLevel ? keeperLevels : [20];
  const failures: string[] = [];
  for (const e of entries) {
    for (const dex of e.scope) {
      const info = dexInfo(dex);
      const { covered, protectedRegions } = regionsFor(e, info);
      const caps = e.keepers.map((iv) => (usesLevel ? capOf(e.levelCaps, iv) : Infinity));
      for (const region of covered) for (const base of basesIn(info, region)) for (const [ki, iv] of e.keepers.entries()) for (const L of levels) {
        if (L > caps[ki]) break; // past its league's CP cap: no longer a keeper (levels ascend)
        const m = plain(dex, info, iv, L, region, base);
        const hit = preds.findIndex((p) => p(m));
        if (hit >= 0) {
          failures.push(`${e.label}: piece ${hit + 1} would transfer #${dex} (${region}) ${iv.join('/')} at level ${L}`);
          if (failures.length > 20) return { failures, stopped: true };
        }
      }
      // forms the entry excludes must never be selected, whatever their IVs
      for (const region of protectedRegions) for (const iv of ALL_IVS) {
        if (preds.some((p) => p(plain(dex, info, iv, 20, region)))) {
          failures.push(`${e.label}: a piece would transfer an excluded ${region} form of #${dex}`);
          return { failures, stopped: true };
        }
      }
    }
  }
  return { failures, stopped: false };
}

/** Share of non-keeper IVs, at typical wild levels, that no piece selects (left for the player to check). */
export function leftoverShare(entries: Entry[], pieces: Piece[], dexInfo: (dex: number) => DexInfo, assumeTrue: readonly string[] = []): number {
  // for the first dex of each entry, non-keeper IVs at a typical wild level that no piece selects
  let left = 0, total = 0;
  const allKeep = new Map<number, Set<string>>();
  for (const e of entries) for (const d of e.scope) {
    const s = allKeep.get(d) ?? new Set<string>();
    e.keepers.forEach((k) => s.add(k.join(',')));
    allKeep.set(d, s);
  }
  const regionFor = new Map<number, string>();
  for (const e of entries) for (const d of e.scope) if (!regionFor.has(d)) regionFor.set(d, regionsFor(e, dexInfo(d)).covered[0] ?? dexInfo(d).native);
  const n = CPMS.length;
  for (const [dex, keep] of allKeep) {
    const info = dexInfo(dex);
    const region = regionFor.get(dex)!;
    const base = basesIn(info, region)[0];
    // Each piece worked out ahead for this Pokemon (same answers as the full simulator, see stage()).
    const staged = pieces.map((p) => stage(p.text, assumeTrue, plain(dex, info, [0, 0, 0], 1, region, base)));
    const t = statTable(base);
    for (const iv of ALL_IVS) {
      if (keep.has(iv.join(','))) continue;
      total += WILD.length;
      const tests = staged.map((s) => s(iv));
      if (tests.some((x) => x === true)) continue;
      const atLevel = tests.filter((x): x is (cp: number, hp: number) => boolean => typeof x === 'function');
      if (!atLevel.length) { left += WILD.length; continue; }
      const row = ivIndex(iv) * n;
      for (const L of WILD) { const li = (L - 1) * 2; if (!atLevel.some((f) => f(t.cp[row + li], t.hp[row + li]))) left++; }
    }
  }
  return total ? left / total : 0;
}
