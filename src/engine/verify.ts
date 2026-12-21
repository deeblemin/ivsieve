import { ALL_LEVELS, CPMS } from './cpm';
import { compile, stage } from './simulate';
import { plain, type DexInfo } from './levels';

export { selectedLevels, type DexInfo } from './levels';
import { ALL_IVS, ivIndex, statTable } from './stats';
import type { BaseStats, IV } from './types';
import { capOf, type Entry, type Piece } from './build';
import { GENDERS, formKey, formPasses, mentionsGender, type Form } from './forms';


const WILD = [1, 5, 10, 15, 20, 25, 30, 35];

export interface Verification {
  ok: boolean;
  failures: string[];      // keepers some piece would transfer (must be empty)
  leftoverShare: number;   // share of non-keeper IVs no piece transfers, 0..1
}


/** Distinct base stats of the forms of this dex with this region and gender (at least one, so plain regions still get checked). */
function basesIn(info: DexInfo, f: Form): BaseStats[] {
  const bs = info.forms.filter((x) => x.region === f.region && (!f.gender || !x.gender || x.gender === f.gender)).map((x) => x.base);
  const all = bs.length ? bs : [info.base];
  return [...new Map(all.map((b) => [`${b.atk},${b.def},${b.hp}`, b])).values()];
}

/** Every form a Pokemon of this dex can have: its regions, and with genders when the strings or terms use them. */
function formsOf(info: DexInfo, genders: boolean): Form[] {
  const regions = [info.native, ...info.variants];
  return genders ? regions.flatMap((region) => GENDERS.map((gender) => ({ region, gender }))) : regions.map((region) => ({ region }));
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
      for (const f of covered) for (const base of basesIn(info, f)) for (const [ki, iv] of e.keepers.entries()) for (const L of levels) {
        if (L > caps[ki]) break; // past its league's CP cap: no longer a keeper (levels ascend)
        const m = plain(dex, info, iv, L, f.region, base, f.gender);
        const hit = preds.findIndex((p) => p(m));
        if (hit >= 0) {
          failures.push(`${e.label}: piece ${hit + 1} would transfer #${dex} (${formKey(f)}) ${iv.join('/')} at level ${L}`);
          if (failures.length > 20) return { failures, stopped: true };
        }
      }
      // forms no entry covers must never be selected, whatever their IVs
      for (const f of protectedForms) for (const iv of ALL_IVS) {
        if (preds.some((p) => p(plain(dex, info, iv, 20, f.region, undefined, f.gender)))) {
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
  for (const e of entries) for (const d of e.scope) if (!formFor.has(d)) formFor.set(d, formsFor(e, d, dexInfo(d), genders).covered[0] ?? formsOf(dexInfo(d), genders)[0]);
  const n = CPMS.length;
  for (const [dex, keep] of allKeep) {
    const info = dexInfo(dex);
    const f = formFor.get(dex)!;
    const base = basesIn(info, f)[0];
    // Each piece worked out ahead for this Pokemon (same answers as the full simulator, see stage()).
    const staged = pieces.map((p) => stage(p.text, assumeTrue, plain(dex, info, [0, 0, 0], 1, f.region, base, f.gender)));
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
