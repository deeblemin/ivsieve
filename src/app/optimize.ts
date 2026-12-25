/* Builds the strings in several ways and keeps the best one that passes the keeper check. */
import { blindEntries, buildTransfer, keeperCheck, leftover, verify, ALL_LEVELS, type BuildResult, type Entry, type Verification } from '../engine';
import { dexInfo } from '../data';
import { translateOwn, translateWith } from './translate';
import { configsFor, outcomeOf, pickNext, type Candidate, type Config, type Outcome, type Prefer } from './strategy';

export { better, canary, configsFor, outcomeOf, pickNext, type Candidate, type Config, type Outcome, type Prefer } from './strategy';

export interface OptimizeInput {
  entries: Entry[];
  guards: string[];        // protection terms, AND-ed at the end of every piece
  own?: string[];          // terms the player typed, added after those; nothing here relies on what they say
  extraTerms: string[];    // e.g. ["age0"]
  maxLen: number;
  keeperLevels?: readonly number[];
  /** "pastes" (default): fewest pastes, then fewest left. "left": fewest left to check, even if that takes more pastes. */
  prefer?: Prefer;
  /** Game language words (English word -> that language). Strings are built in English and sized by their translated length. */
  words?: Readonly<Record<string, string>>;
}

/** One build with a given strategy, checked by brute force. */
export function attempt(inp: OptimizeInput, config: Config): Outcome {
  const result = buildWith(inp, config);
  const check = verify(inp.entries, result.pieces, infoOf, inp.keeperLevels ?? ALL_LEVELS, inp.guards);
  return { result, check, config, tried: 1 };
}

/** The game's data for a number, worked out once: every way of packing species together asks again. */
const infos = new Map<number, ReturnType<typeof dexInfo>>();
const infoOf = (dex: number) => { let v = infos.get(dex); if (!v) infos.set(dex, v = dexInfo(dex)); return v; };

/** One build with a given strategy, not yet checked. Strings are built in English, and measured as they will be pasted. */
function buildWith(inp: OptimizeInput, config: Config): BuildResult {
  const { words, own } = inp;
  return buildTransfer(inp.entries, {
    infoOf, useStars: config.useStars, perDex: config.perDex, pack: config.pack, guards: inp.guards, own, extraTerms: inp.extraTerms,
    maxLen: inp.maxLen, keeperLevels: inp.keeperLevels,
    ...(words ? { size: (text: string) => translateWith(text, words).length, ownSize: translateOwn((own ?? []).join('&'), words).length } : {}),
  });
}

export function candidate(inp: OptimizeInput, config: Config): Candidate {
  const result = buildWith(inp, config);
  const left = leftover(inp.entries, result.pieces, infoOf, inp.guards);
  return { config, result, left: left.share, each: left.each };
}

/** The full keeper check of one candidate. */
export function checkCandidate(inp: OptimizeInput, c: Candidate): Verification {
  const { failures, stopped } = keeperCheck(inp.entries, c.result.pieces, infoOf, inp.keeperLevels ?? ALL_LEVELS);
  return { ok: !failures.length, failures, leftoverShare: stopped ? NaN : c.left, each: c.each, blind: blindEntries(inp.entries, c.result.pieces, infoOf) };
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
    if (check.ok) return outcomeOf(cands[i], check, configs.length, cands);
    failed.set(i, check);
  }
  // Nothing passed: report the first strategy's failure, as before.
  return cands.length ? outcomeOf(cands[0], failed.get(0)!, 1) : null;
}
