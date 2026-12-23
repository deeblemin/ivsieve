import { ALL_LEVELS, CPMS } from './cpm';
import { compile, stage } from './simulate';
import { levelsFor, plain, type DexInfo, type KeeperLevels } from './levels';

export { selectedLevels, type DexInfo } from './levels';
import { ALL_IVS, cpsOf, hpsOf, ivIndex, statTable } from './stats';
import type { BaseStats, IV } from './types';
import { capOf, type Entry, type Piece } from './build';
import { formKey, formPasses, formsOf, mentionsGender, type Form } from './forms';


const WILD = [1, 5, 10, 15, 20, 25, 30, 35];

export interface Verification {
  ok: boolean;
  failures: string[];      // keepers some piece would transfer (must be empty)
  leftoverShare: number;   // share of non-keeper IVs no piece transfers, 0..1
  blind?: string[];        // labels of entries the strings can't select a single Pokémon of (a guard contradicts its form, say)
}


/** Distinct base stats of the forms of this dex with this region, gender and size (at least one, so plain regions still get checked). */
function basesIn(info: DexInfo, f: Form): BaseStats[] {
  const fits = (a?: string, b?: string) => !a || !b || a === b;
  const bs = info.forms.filter((x) => x.region === f.region && fits(x.gender, f.gender) && fits(x.size, f.size)).map((x) => x.base);
  const all = bs.length ? bs : [info.base];
  return [...new Map(all.map((b) => [`${b.atk},${b.def},${b.hp}`, b])).values()];
}

/** Forms of this dex that pass the entry's form terms, and those it leaves out. */
function formsFor(e: Entry, dex: number, info: DexInfo, genders: boolean): { covered: Form[]; left: Form[] } {
  const all = formsOf(info, genders);
  const terms = e.formTerms ?? [];
  return { covered: all.filter((f) => formPasses(dex, f, terms)), left: all.filter((f) => !formPasses(dex, f, terms)) };
}

/** Whether any form term or string tells genders apart, so the checks must try both. */
const usesGender = (entries: Entry[], pieces: Piece[]) => mentionsGender(entries.flatMap((e) => e.formTerms ?? [])) || mentionsGender(pieces.map((p) => p.text));

/** Brute force: no keeper of any entry, at any level, in any Pokedex number it covers, may match any piece. */
export function verify(entries: Entry[], pieces: Piece[], dexInfo: (dex: number) => DexInfo, keeperLevels: KeeperLevels = ALL_LEVELS, assumeTrue: readonly string[] = []): Verification {
  const { failures, stopped } = keeperCheck(entries, pieces, dexInfo, keeperLevels, assumeTrue);
  return { ok: failures.length === 0, failures, leftoverShare: stopped ? NaN : leftoverShare(entries, pieces, dexInfo, assumeTrue), blind: blindEntries(entries, pieces, dexInfo, assumeTrue) };
}

/**
 * Entries the strings can't select a single non-keeper of, in any form or wild level they cover. Whatever the cause
 * (XXL protection on a Super Size Gourgeist, an extra exclude that matches the species), the player should hear it
 * rather than see a high "left to check". Stops at the first Pokémon a string selects, so it's quick unless blind.
 */
export function blindEntries(entries: Entry[], pieces: Piece[], dexInfo: (dex: number) => DexInfo, assumeTrue: readonly string[] = []): string[] {
  if (!pieces.length) return [];
  const genders = usesGender(entries, pieces);
  return entries.filter((e) => {
    const keep = new Set(e.keepers.map((k) => k.join(',')));
    if (keep.size >= ALL_IVS.length) return false; // every IV is kept: nothing to select
    for (const d of e.scope) {
      const info = dexInfo(d);
      for (const f of formsFor(e, d, info, genders).covered) {
        for (const base of basesIn(info, f)) {
          const staged = pieces.map((p) => stage(p.text, assumeTrue, plain(d, info, [0, 0, 0], 1, f.region, base, f.gender, f.size)));
          const t = statTable(base);
          for (const iv of ALL_IVS) {
            if (keep.has(iv.join(','))) continue;
            const tests = staged.map((s) => s(iv));
            if (tests.some((x) => x === true)) return false;
            const row = ivIndex(iv) * CPMS.length;
            for (const x of tests) if (typeof x === 'function' && WILD.some((L) => x(t.cp[row + (L - 1) * 2], t.hp[row + (L - 1) * 2]))) return false;
          }
        }
      }
    }
    return true;
  }).map((e) => e.label);
}

/**
 * The safety half of verify: keepers some piece would transfer (none when safe).
 * Stops early (stopped) after 21 of them, or at the first excluded form a piece would transfer.
 */
export function keeperCheck(entries: Entry[], pieces: Piece[], dexInfo: (dex: number) => DexInfo, keeperLevels: KeeperLevels = ALL_LEVELS, assumeTrue: readonly string[] = []): { failures: string[]; stopped: boolean } {
  const preds = pieces.map((p) => compile(p.text, assumeTrue));
  const usesLevel = pieces.some((p) => /(^|[&,!])(cp|hp)\d/.test(p.text));
  const levelsOf = (iv: IV) => (usesLevel ? levelsFor(keeperLevels, iv) : [20]);
  const failures: string[] = [];
  const genders = usesGender(entries, pieces);
  // A form one entry leaves out may still be another entry's to judge (Stunfisk and Galarian Stunfisk together).
  const coveredSomewhere = new Set<string>();
  for (const e of entries) for (const dex of e.scope) for (const f of formsFor(e, dex, dexInfo(dex), genders).covered) coveredSomewhere.add(`${dex}:${formKey(f)}`);
  for (const e of entries) {
    for (const dex of e.scope) {
      const info = dexInfo(dex);
      const { covered, left } = formsFor(e, dex, info, genders);
      const protectedForms = left.filter((f) => !coveredSomewhere.has(`${dex}:${formKey(f)}`));
      const caps = e.keepers.map((iv) => (usesLevel ? capOf(e.levelCaps, iv) : Infinity));
      for (const f of covered) for (const base of basesIn(info, f)) for (const [ki, iv] of e.keepers.entries()) for (const L of levelsOf(iv)) {
        if (L > caps[ki]) break; // past its league's CP cap: no longer a keeper (levels ascend)
        const m = plain(dex, info, iv, L, f.region, base, f.gender, f.size);
        let hit = -1;
        // Every CP and HP the game could show for it: near a whole number, either side.
        for (const cp of usesLevel ? cpsOf(base, iv, L) : [m.cp]) for (const hp of usesLevel ? hpsOf(base, iv, L) : [m.hp]) {
          if (hit < 0) { m.cp = cp; m.hp = hp; hit = preds.findIndex((p) => p(m)); }
        }
        if (hit >= 0) {
          failures.push(`${e.label}: piece ${hit + 1} would transfer #${dex} (${formKey(f)}) ${iv.join('/')} at level ${L}`);
          if (failures.length > 20) return { failures, stopped: true };
        }
      }
      // forms no entry covers must never be selected, whatever their IVs
      for (const f of protectedForms) for (const iv of ALL_IVS) {
        if (preds.some((p) => p(plain(dex, info, iv, 20, f.region, basesIn(info, f)[0], f.gender, f.size)))) {
          failures.push(`${e.label}: a piece would transfer an excluded ${formKey(f)} form of #${dex}`);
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
  const genders = usesGender(entries, pieces);
  const formFor = new Map<number, Form>();
  // A number with no form the entry covers has nothing to select: counting it would only inflate "left to check".
  for (const e of entries) for (const d of e.scope) { const f = formsFor(e, d, dexInfo(d), genders).covered[0]; if (f && !formFor.has(d)) formFor.set(d, f); }
  const n = CPMS.length;
  for (const [dex, keep] of allKeep) {
    const info = dexInfo(dex);
    const f = formFor.get(dex);
    if (!f) continue;
    // Forms the search can't tell apart (Necrozma's) each show their own CP: the share is the average over them.
    const bases = basesIn(info, f), each = 1 / bases.length;
    for (const base of bases) {
      // Each piece worked out ahead for this Pokemon (same answers as the full simulator, see stage()).
      const staged = pieces.map((p) => stage(p.text, assumeTrue, plain(dex, info, [0, 0, 0], 1, f.region, base, f.gender, f.size)));
      const t = statTable(base);
      let missed = 0, judged = 0;
      for (const iv of ALL_IVS) {
        if (keep.has(iv.join(','))) continue;
        judged += WILD.length;
        const tests = staged.map((s) => s(iv));
        if (tests.some((x) => x === true)) continue;
        const atLevel = tests.filter((x): x is (cp: number, hp: number) => boolean => typeof x === 'function');
        if (!atLevel.length) { missed += WILD.length; continue; }
        const row = ivIndex(iv) * n;
        for (const L of WILD) { const li = (L - 1) * 2; if (!atLevel.some((f) => f(t.cp[row + li], t.hp[row + li]))) missed++; }
      }
      left += missed * each;
      total += judged * each;
    }
  }
  return total ? left / total : 0;
}
