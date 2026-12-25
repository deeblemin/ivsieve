/* The keeper check, which decides whether strings may be shown, and how much they leave behind. docs/code-guide.md explains it to players: keep the two in step. */
import { ALL_LEVELS, CPMS } from './cpm';
import { compile, stage } from './simulate';
import { plain, type DexInfo } from './levels';
import { basesOf, capOf, judgedBy, usesGender, type Entry, type InfoOf } from './judge';

export { selectedLevels, type DexInfo } from './levels';
import { ALL_IVS, cpsOf, hpsOf, ivIndex, ivSet, statTable } from './stats';
import type { IV } from './types';
import { coreOf, type Piece } from './piece';
import { cellKey, formKey, formPasses, formsOf, type Form } from './forms';

/** Some of the levels wild catches come at (1 to 35), spread evenly, to estimate what the strings leave behind. The keeper check never uses these: it goes by every level a keeper could be at. */
const SAMPLE_WILD_LEVELS = [1, 5, 10, 15, 20, 25, 30, 35];

/**
 * How many non-keeper IVs the strings leave behind, as shares from 0 to 1: over everything they sort, and by entry label,
 * for that label's own Pokemon (null when it has no non-keepers to count).
 */
export interface Leftover { share: number; each: Record<string, number | null> }

export interface Verification {
  ok: boolean;
  failures: string[];      // keepers some piece would transfer (must be empty)
  leftoverShare: number;   // share of non-keeper IVs no piece transfers, 0..1
  each?: Record<string, number | null>; // the same by entry label
  blind?: string[];        // labels of entries the strings can't select a single Pokémon of (a guard contradicts its form, say)
}

/** Forms of this dex that pass these form terms, and those they leave out. */
function formsFor(x: { formTerms?: string[] }, dex: number, info: DexInfo, genders: boolean): { covered: Form[]; left: Form[] } {
  const all = formsOf(info, genders), terms = x.formTerms ?? [];
  return { covered: all.filter((f) => formPasses(dex, f, terms)), left: all.filter((f) => !formPasses(dex, f, terms)) };
}
const gendered = (entries: Entry[], pieces: Piece[]) => usesGender(entries, pieces.map(coreOf));

/** Brute force: no keeper of any entry, at any level, in any Pokedex number it covers, may match any piece. */
export function verify(entries: Entry[], pieces: Piece[], infoOf: InfoOf, keeperLevels: readonly number[] = ALL_LEVELS, guards: readonly string[] = []): Verification {
  const { failures, stopped } = keeperCheck(entries, pieces, infoOf, keeperLevels);
  const left = leftover(entries, pieces, infoOf, guards);
  return { ok: failures.length === 0, failures, leftoverShare: stopped ? NaN : left.share, each: left.each, blind: blindEntries(entries, pieces, infoOf) };
}

/**
 * Entries the strings can't select a single non-keeper of, in any form or wild level they cover. Whatever the cause
 * (costume protection on an Armored Mewtwo, a typed term that leaves out the very form sorted), the player should hear it
 * rather than see a high "left to check". Stops at the first Pokémon a string selects, so it's quick unless blind.
 */
export function blindEntries(entries: Entry[], pieces: Piece[], infoOf: InfoOf): string[] {
  if (!pieces.length) return [];
  const genders = gendered(entries, pieces);
  // Of the player's own terms, only what they say about forms can be told: "!alola" when sorting Alolan ones.
  const own = pieces.map((p) => p.text.slice(coreOf(p).length).split('&').filter(Boolean));
  const labels = [...new Set(entries.map((e) => e.label))];
  const blind = new Set(entries.filter((e) => {
    const keep = ivSet(e.keepers);
    if (!keep.includes(0)) return false; // every IV is kept: nothing to select
    for (const d of e.scope) {
      const info = infoOf(d);
      for (const f of formsFor(e, d, info, genders).covered) {
        for (const base of basesOf(info, f)) {
          const staged = pieces.flatMap((p, i) => (formPasses(d, f, own[i]) ? stage(coreOf(p), plain(d, info, [0, 0, 0], 1, f, base)) ?? [] : []));
          if (!staged.length) continue;
          const t = statTable(base);
          for (const iv of ALL_IVS) {
            if (keep[ivIndex(iv)]) continue;
            const tests = staged.map((s) => s(iv));
            if (tests.some((x) => x === true)) return false;
            const row = ivIndex(iv) * CPMS.length;
            for (const x of tests) if (typeof x === 'function' && SAMPLE_WILD_LEVELS.some((L) => x(t.cp[row + (L - 1) * 2], t.hp[row + (L - 1) * 2]))) return false;
          }
        }
      }
    }
    return true;
  }));
  return labels.filter((l) => entries.every((e) => e.label !== l || blind.has(e))); // a species of several entries is, when all are
}

/**
 * The safety half of verify: keepers some piece would transfer (none when safe). It reads the strings' cores: what the
 * player typed can only narrow them, so it is never what a keeper's safety rests on. Checks entry by entry, on purpose
 * without the builder's own idea of who is judged by what (judge.ts).
 * Stops early (stopped) after 21 of them, or at the first excluded form a piece would transfer.
 */
export function keeperCheck(entries: Entry[], pieces: Piece[], infoOf: InfoOf, keeperLevels: readonly number[] = ALL_LEVELS): { failures: string[]; stopped: boolean } {
  const preds = pieces.map((p) => compile(coreOf(p)));
  const usesLevel = pieces.some((p) => /(^|[&,!])(cp|hp)\d/.test(coreOf(p)));
  const levels = usesLevel ? keeperLevels : [20];
  const failures: string[] = [];
  const genders = gendered(entries, pieces);
  // A form one entry leaves out may still be another entry's to judge (Stunfisk and Galarian Stunfisk together).
  const coveredSomewhere = new Set<string>(), scope = new Set(entries.flatMap((e) => e.scope));
  for (const e of entries) for (const dex of e.scope) for (const form of formsFor(e, dex, infoOf(dex), genders).covered) coveredSomewhere.add(cellKey({ dex, form }));
  for (const e of entries) {
    // What can also become this one is checked where another entry sorts it.
    const alsoIn = (e.also?.scope ?? []).filter((d) => scope.has(d)).map((dex) => ({ dex, covered: formsFor(e.also!, dex, infoOf(dex), genders).covered.filter((form) => coveredSomewhere.has(cellKey({ dex, form }))), left: [] as Form[] }));
    for (const { dex, covered, left } of [...e.scope.map((dex) => ({ dex, ...formsFor(e, dex, infoOf(dex), genders) })), ...alsoIn]) {
      const info = infoOf(dex);
      const protectedForms = left.filter((form) => !coveredSomewhere.has(cellKey({ dex, form })));
      const caps = e.keepers.map((iv) => (usesLevel ? capOf(e.levelCaps, iv) : Infinity));
      for (const f of covered) for (const base of basesOf(info, f)) for (const [ki, iv] of e.keepers.entries()) {
        const m = plain(dex, info, iv, 20, f, base); // one Pokemon, shown at each level's CP and HP in turn
        for (const L of levels) {
          if (L > caps[ki]) break; // past its league's CP cap: no longer a keeper (levels ascend)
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
      }
      // forms no entry covers must never be selected, whatever their IVs
      for (const f of protectedForms) for (const iv of ALL_IVS) {
        if (preds.some((p) => p(plain(dex, info, iv, 20, f, basesOf(info, f)[0])))) {
          failures.push(`${e.label}: a piece would transfer an excluded ${formKey(f)} form of #${dex}`);
          return { failures, stopped: true };
        }
      }
    }
  }
  return { failures, stopped: false };
}

/**
 * Share of non-keeper IVs, at typical wild levels, that no piece selects (left for the player to check). Each Pokedex number
 * counts once, as the average over its forms in the strings and the stats a search can't tell apart, so it doesn't matter in
 * what order species were added. Forms a protection hides altogether (Armored Mewtwo, with costumes protected) aren't
 * counted: nobody has to look through those.
 */
export function leftover(entries: Entry[], pieces: Piece[], infoOf: InfoOf, guards: readonly string[] = []): Leftover {
  const n = CPMS.length;
  const shields = guards.filter((g) => g !== 'mega0' && g !== '!xxl') // the builder lets forms that are always XXL through
    .map((g) => compile(g));
  const unions = new Map<string, Uint8Array>();
  const byDex = new Map<number, { left: number; total: number; for: number[] }[]>();
  let hidden = false;
  for (const { cell: { dex, form }, by, also } of judgedBy(entries, infoOf, gendered(entries, pieces))) {
    const info = infoOf(dex);
    if (!by.length) continue;
    if (!shields.every((p) => p(plain(dex, info, [0, 0, 0], 1, form)))) { hidden = true; continue; }
    const key = [...by, ...also].join();
    if (!unions.has(key)) unions.set(key, ivSet([...by, ...also].flatMap((i) => entries[i].keepers)));
    const keep = unions.get(key)!;
    // Forms the search can't tell apart each show their own CP: the share is the average over them.
    for (const base of basesOf(info, form)) {
      // Each piece worked out ahead for this Pokemon (same answers as the full simulator, see stage()).
      const staged = pieces.flatMap((p) => stage(coreOf(p), plain(dex, info, [0, 0, 0], 1, form, base)) ?? []);
      const t = statTable(base);
      let missed = 0, judged = 0;
      for (const iv of ALL_IVS) {
        if (keep[ivIndex(iv)]) continue;
        judged += SAMPLE_WILD_LEVELS.length;
        const tests = staged.map((s) => s(iv));
        if (tests.some((x) => x === true)) continue;
        const atLevel = tests.filter((x): x is (cp: number, hp: number) => boolean => typeof x === 'function');
        if (!atLevel.length) { missed += SAMPLE_WILD_LEVELS.length; continue; }
        const row = ivIndex(iv) * n;
        for (const L of SAMPLE_WILD_LEVELS) { const li = (L - 1) * 2; if (!atLevel.some((f) => f(t.cp[row + li], t.hp[row + li]))) missed++; }
      }
      byDex.set(dex, [...(byDex.get(dex) ?? []), { left: missed, total: judged, for: by }]);
    }
  }
  const over = (mine: (by: number[]) => boolean): number | null => {
    let left = 0, total = 0;
    for (const xs of byDex.values()) { const ys = xs.filter((x) => mine(x.for)); for (const y of ys) { left += y.left / ys.length; total += y.total / ys.length; } }
    return total ? left / total : null;
  };
  // With everything hidden, nothing is sorted and all of it stays.
  return { share: over(() => true) ?? (hidden ? 1 : 0), each: Object.fromEntries([...new Set(entries.map((e) => e.label))].map((label) => [label, over((by) => by.some((i) => entries[i].label === label))])) };
}
export const leftoverShare = (entries: Entry[], pieces: Piece[], infoOf: InfoOf, guards: readonly string[] = []) => leftover(entries, pieces, infoOf, guards).share;
