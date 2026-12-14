import { buildTransfer, verify, ALL_LEVELS, type BuildResult, type Entry, type Verification } from '../engine';
import { dexInfo, formBases } from '../data';

export interface OptimizeInput {
  entries: Entry[];
  guards: string[];        // protection terms, AND-ed at the end of every piece
  userTerms: string[];     // the subset of guards the user typed (not modelled by the simulator)
  extraTerms: string[];    // e.g. ["age0"]
  maxLen: number;
  keeperLevels?: readonly number[];
  /** "pastes" (default): fewest pastes, then fewest left. "left": fewest left to check, even if that takes more pastes. */
  prefer?: Prefer;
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
  const result = buildTransfer(inp.entries, {
    useStars: config.useStars, perDex: config.perDex, guards: inp.guards, extraTerms: inp.extraTerms,
    maxLen: inp.maxLen, formBases, keeperLevels: inp.keeperLevels, pack: config.pack,
  });
  const check = verify(inp.entries, result.pieces, dexInfo, inp.keeperLevels ?? ALL_LEVELS, inp.userTerms);
  return { result, check, config, tried: 1 };
}

/**
 * Try every strategy and keep the best one that passes the safety check:
 * the fewest pastes within the length limit, then the fewest non-keepers left to check by hand.
 */
export function optimize(inp: OptimizeInput, configs: Config[] = configsFor(inp.entries, inp.prefer)): Outcome | null {
  let best: Outcome | null = null;
  let failed: Outcome | null = null;
  for (const c of configs) {
    const o = attempt(inp, c);
    if (!o.check.ok) { failed ??= o; continue; }
    if (!best || better(o, best, inp.prefer)) best = o;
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
