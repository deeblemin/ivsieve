import { buildTransfer, keeperCheck, leftoverShare, verify, ALL_LEVELS, type BuildResult, type Entry, type Verification } from '../engine';
import { dexInfo, formBases } from '../data';
import { keepTokens, translateWith } from './translate';

export interface OptimizeInput {
  entries: Entry[];
  guards: string[];        // protection terms, AND-ed at the end of every piece
  userTerms: string[];     // the subset of guards the user typed (not modelled by the simulator)
  extraTerms: string[];    // e.g. ["age0"]
  maxLen: number;
  keeperLevels?: readonly number[];
  /** "pastes" (default): fewest pastes, then fewest left. "left": fewest left to check, even if that takes more pastes. */
  prefer?: Prefer;
  /** Game language words (English word -> that language). Strings are built in English and sized by their translated length. */
  words?: Readonly<Record<string, string>>;
}

export type Prefer = 'pastes' | 'left';
export interface Config { useStars: boolean; perDex: boolean; pack?: number }

export interface Outcome {
  result: BuildResult;
  check: Verification;
  config: Config;
  tried: number;
}

/** Fewer pastes first, then fewer non-keepers left over; or the other way round when preferring fewer left. */
export const better = (a: Outcome, b: Outcome, prefer: Prefer = 'pastes') => {
  const pa = a.result.pieces.length, pb = b.result.pieces.length;
  const la = a.check.leftoverShare, lb = b.check.leftoverShare;
  if (prefer === 'left') return Math.abs(la - lb) > 1e-12 ? la < lb : pa < pb;
  return pa !== pb ? pa < pb : la < lb - 1e-12;
};

/**
 * Strategies to try. With several species, preferring fewer left also tries packing fewer species
 * per paste (leaving room for CP and HP terms), down to one paste per species.
 */
export function configsFor(entries: Entry[], prefer: Prefer = 'pastes'): Config[] {
  const family = entries.some((e) => e.scope.length > 1);
  const packs = prefer === 'left' && entries.length > 1 ? [1, 0.5, 0] : [1];
  const out: Config[] = [];
  for (const pack of packs) for (const useStars of [true, false]) for (const perDex of family ? [false, true] : [false]) out.push({ useStars, perDex, pack });
  return out;
}

/** One build with a given strategy, checked by brute force. */
export function attempt(inp: OptimizeInput, config: Config): Outcome {
  const result = buildWith(inp, config);
  const check = verify(inp.entries, result.pieces, dexInfo, inp.keeperLevels ?? ALL_LEVELS, inp.userTerms);
  return { result, check, config, tried: 1 };
}

/** One build with a given strategy, not yet checked. */
function buildWith(inp: OptimizeInput, config: Config): BuildResult {
  const build = (maxLen: number) => buildTransfer(inp.entries, {
    useStars: config.useStars, perDex: config.perDex, guards: inp.guards, extraTerms: inp.extraTerms,
    maxLen, formBases, keeperLevels: inp.keeperLevels, pack: config.pack,
  });
  let result = build(inp.maxLen);
  if (inp.words) {
    // Another language's words are usually longer: shrink the English limit until every translated paste fits.
    const keep = keepTokens(inp.userTerms);
    const longest = (r: BuildResult) => Math.max(0, ...r.pieces.map((p) => translateWith(p.text, inp.words!, keep).length));
    const warned = result.warnings.length;
    let len = inp.maxLen;
    for (let i = 0, l = longest(result); l > inp.maxLen && i < 12; i++, l = longest(result)) {
      len = Math.max(1, Math.min(len - 1, Math.floor((len * inp.maxLen) / l)));
      const next = build(len);
      if (next.warnings.length > warned) break; // a piece can't get that short: keep the last build and say so below
      result = next;
    }
    const l = longest(result);
    if (l > inp.maxLen) result.warnings.push(`In this language a paste is ${l} characters, over the ${inp.maxLen}-character limit. Raise the limit or turn off some protections.`);
  }
  return result;
}

/**
 * Try every strategy and keep the best one that passes the safety check:
 * the fewest pastes within the length limit, then the fewest non-keepers left to check by hand.
 * The full keeper check is the slow part, so it runs on the best candidate first, and on the next
 * best only if that one fails: the same answer as checking every strategy, in a fraction of the time.
 */
export function optimize(inp: OptimizeInput, configs: Config[] = configsFor(inp.entries, inp.prefer)): Outcome | null {
  const levels = inp.keeperLevels ?? ALL_LEVELS;
  const all = configs.map((config) => {
    const result = buildWith(inp, config);
    return { result, config, left: leftoverShare(inp.entries, result.pieces, dexInfo, inp.userTerms), checked: null as Verification | null };
  });
  const outcome = (x: (typeof all)[number]): Outcome => ({ result: x.result, check: x.checked!, config: x.config, tried: 1 });
  const open = all.slice();
  while (open.length) {
    // The best remaining, picked as checking every strategy in order would pick it.
    let best = open[0];
    const as = (x: (typeof all)[number]) => ({ result: x.result, check: { ok: true, failures: [], leftoverShare: x.left }, config: x.config, tried: 1 });
    for (const x of open.slice(1)) if (better(as(x), as(best), inp.prefer)) best = x;
    const { failures, stopped } = keeperCheck(inp.entries, best.result.pieces, dexInfo, levels, inp.userTerms);
    best.checked = { ok: !failures.length, failures, leftoverShare: stopped ? NaN : best.left };
    if (!failures.length) return { ...outcome(best), tried: configs.length };
    open.splice(open.indexOf(best), 1);
  }
  // Nothing passed: report the first strategy's failure, as before.
  return all.length ? outcome(all[0]) : null;
}

/**
 * A device test string of exactly n characters. Pasted in full it matches every Pokemon
 * (the last term, "hp1-", is true for all of them: HP is never below 10). If the device cuts it short anywhere,
 * only impossible terms remain and the search shows nothing. A cut of one character leaves "hp1", which no Pokemon has
 * (where "hp10-" would leave "hp10", which some low-level Pokemon have).
 */
export function canary(n: number, cp = 'cp', hp = 'hp'): string {
  const tail = `,${hp}1-`;
  const filler = `${cp}99999`; // no Pokemon has this CP, and neither do its cut-off prefixes
  if (!Number.isInteger(n) || n < filler.length + tail.length) throw new Error(`canary length too short: ${n}`);
  const count = Math.floor((n - tail.length + 1) / (filler.length + 1));
  const parts = Array.from({ length: count }, () => filler);
  const len = count * (filler.length + 1) - 1 + tail.length;
  parts[0] += '9'.repeat(n - len); // widen the first term to hit the exact length
  return parts.join(',') + tail;
}
