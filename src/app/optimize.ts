import { buildTransfer, verify, ALL_LEVELS, type BuildResult, type Entry, type Verification } from '../engine';
import { dexInfo, formBases } from '../data';

export interface OptimizeInput {
  entries: Entry[];
  guards: string[];        // protection terms, AND-ed at the end of every piece
  userTerms: string[];     // the subset of guards the user typed (not modelled by the simulator)
  extraTerms: string[];    // e.g. ["age0"]
  maxLen: number;
  keeperLevels?: readonly number[];
}

export interface Config { useStars: boolean; perDex: boolean }

export interface Outcome {
  result: BuildResult;
  check: Verification;
  config: Config;
  tried: number;
}

/** Fewer pastes first, then fewer non-keepers left over. */
export const better = (a: Outcome, b: Outcome) =>
  a.result.pieces.length !== b.result.pieces.length ? a.result.pieces.length < b.result.pieces.length : a.check.leftoverShare < b.check.leftoverShare - 1e-12;

export function configsFor(entries: Entry[]): Config[] {
  const family = entries.some((e) => e.scope.length > 1);
  const out: Config[] = [];
  for (const useStars of [true, false]) for (const perDex of family ? [false, true] : [false]) out.push({ useStars, perDex });
  return out;
}

/** One build with a given strategy, checked by brute force. */
export function attempt(inp: OptimizeInput, config: Config): Outcome {
  const result = buildTransfer(inp.entries, {
    useStars: config.useStars, perDex: config.perDex, guards: inp.guards, extraTerms: inp.extraTerms,
    maxLen: inp.maxLen, formBases, keeperLevels: inp.keeperLevels,
  });
  const check = verify(inp.entries, result.pieces, dexInfo, inp.keeperLevels ?? ALL_LEVELS, inp.userTerms);
  return { result, check, config, tried: 1 };
}

/**
 * Try every strategy and keep the best one that passes the safety check:
 * the fewest pastes within the length limit, then the fewest non-keepers left to check by hand.
 */
export function optimize(inp: OptimizeInput, configs: Config[] = configsFor(inp.entries)): Outcome | null {
  let best: Outcome | null = null;
  let failed: Outcome | null = null;
  for (const c of configs) {
    const o = attempt(inp, c);
    if (!o.check.ok) { failed ??= o; continue; }
    if (!best || better(o, best)) best = o;
  }
  if (best) best.tried = configs.length;
  return best ?? failed;
}

/**
 * A device test string of exactly n characters. Pasted in full it matches every Pokemon
 * (the last term, "hp10-", is true for all of them). If the device cuts it short anywhere,
 * only impossible terms remain and the search shows nothing.
 */
export function canary(n: number): string {
  const tail = ',hp10-';
  const filler = 'cp99999'; // no Pokemon has this CP, and neither do its cut-off prefixes
  if (!Number.isInteger(n) || n < filler.length + tail.length) throw new Error(`canary length too short: ${n}`);
  const count = Math.floor((n - tail.length + 1) / (filler.length + 1));
  const parts = Array.from({ length: count }, () => filler);
  const len = count * (filler.length + 1) - 1 + tail.length;
  parts[0] += '9'.repeat(n - len); // widen the first term to hit the exact length
  return parts.join(',') + tail;
}
