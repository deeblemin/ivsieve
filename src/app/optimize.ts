import { blindEntries, buildTransfer, keeperCheck, leftoverShare, verify, ALL_LEVELS, type KeeperLevels, type BuildResult, type Entry, type Verification } from '../engine';
import { dexInfo, formBases } from '../data';
import { formsOf } from '../engine/forms';
import { keepTokens, translateWith } from './translate';
import { configsFor, outcomeOf, pickNext, type Candidate, type Config, type Outcome, type Prefer } from './strategy';

export { better, canary, configsFor, outcomeOf, pickNext, type Candidate, type Config, type Outcome, type Prefer } from './strategy';

export interface OptimizeInput {
  entries: Entry[];
  guards: string[];        // protection terms, AND-ed at the end of every piece
  userTerms: string[];     // the subset of guards the user typed (not modelled by the simulator)
  extraTerms: string[];    // e.g. ["age0"]
  maxLen: number;
  keeperLevels?: KeeperLevels;
  /** "pastes" (default): fewest pastes, then fewest left. "left": fewest left to check, even if that takes more pastes. */
  prefer?: Prefer;
  /** Game language words (English word -> that language). Strings are built in English and sized by their translated length. */
  words?: Readonly<Record<string, string>>;
}

/** One build with a given strategy, checked by brute force. */
export function attempt(inp: OptimizeInput, config: Config): Outcome {
  const result = buildWith(inp, config);
  const check = verify(inp.entries, result.pieces, dexInfo, inp.keeperLevels ?? ALL_LEVELS, inp.userTerms);
  return { result, check, config, tried: 1 };
}

const forms = (dex: number) => formsOf(dexInfo(dex), false);
const megas = (dex: number) => dexInfo(dex).megas ?? [];

/** One build with a given strategy, not yet checked. */
function buildWith(inp: OptimizeInput, config: Config): BuildResult {
  const build = (maxLen: number) => buildTransfer(inp.entries, {
    useStars: config.useStars, perDex: config.perDex, guards: inp.guards, extraTerms: inp.extraTerms,
    maxLen, formBases, forms, megas, keeperLevels: inp.keeperLevels, pack: config.pack,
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

export function candidate(inp: OptimizeInput, config: Config): Candidate {
  const result = buildWith(inp, config);
  return { config, result, left: leftoverShare(inp.entries, result.pieces, dexInfo, inp.userTerms) };
}

/** The full keeper check of one candidate. */
export function checkCandidate(inp: OptimizeInput, c: Candidate): Verification {
  const { failures, stopped } = keeperCheck(inp.entries, c.result.pieces, dexInfo, inp.keeperLevels ?? ALL_LEVELS, inp.userTerms);
  return { ok: !failures.length, failures, leftoverShare: stopped ? NaN : c.left, blind: blindEntries(inp.entries, c.result.pieces, dexInfo, inp.userTerms) };
}

/**
 * Try every strategy and keep the best one that passes the safety check:
 * the fewest pastes within the length limit, then the fewest non-keepers left to check by hand.
 * The full keeper check is the slow part, so it runs on the best candidate first, and on the next
 * best only if that one fails: the same answer as checking every strategy, in a fraction of the time.
 * The page's worker pool runs these same steps, spread over several threads.
 */
export function optimize(inp: OptimizeInput, configs: Config[] = configsFor(inp.entries, inp.prefer)): Outcome | null {
  const cands = configs.map((c) => candidate(inp, c));
  const failed = new Map<number, Verification>();
  for (let i = pickNext(cands, new Set(failed.keys()), inp.prefer); i >= 0; i = pickNext(cands, new Set(failed.keys()), inp.prefer)) {
    const check = checkCandidate(inp, cands[i]);
    if (check.ok) return outcomeOf(cands[i], check, configs.length);
    failed.set(i, check);
  }
  // Nothing passed: report the first strategy's failure, as before.
  return cands.length ? outcomeOf(cands[0], failed.get(0)!, 1) : null;
}
