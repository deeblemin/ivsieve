// Choosing among strategies, without the builder itself: the page's worker pool needs only this part.
import type { BuildResult, Entry, Verification } from '../engine';

export type Prefer = 'pastes' | 'left';
export interface Config { useStars: boolean; perDex: boolean; pack?: number }

export interface Outcome {
  result: BuildResult;
  check: Verification;
  config: Config;
  tried: number;
  /** The fewest pastes any way of writing them takes, and what that leaves, where these take more. */
  fewest?: { pieces: number; left: number };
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

/** One strategy's strings and the share of non-keepers they leave, before the keeper check. */
export interface Candidate { config: Config; result: BuildResult; left: number; each?: Record<string, number | null> }

/**
 * The candidate to check next: the best of those not yet failed, picked as checking every strategy
 * in order and keeping the best that passes would pick it. -1 when all have failed.
 */
export function pickNext(cands: readonly Candidate[], failed: ReadonlySet<number>, prefer?: Prefer): number {
  const as = (x: Candidate): Outcome => ({ result: x.result, check: { ok: true, failures: [], leftoverShare: x.left }, config: x.config, tried: 1 });
  let best = -1;
  cands.forEach((x, i) => { if (!failed.has(i) && (best < 0 || better(as(x), as(cands[best]), prefer))) best = i; });
  return best;
}

export function outcomeOf(c: Candidate, check: Verification, tried: number, cands: readonly Candidate[] = []): Outcome {
  const least = cands.reduce<Candidate | null>((a, x) => (!a || x.result.pieces.length < a.result.pieces.length || (x.result.pieces.length === a.result.pieces.length && x.left < a.left) ? x : a), null);
  return { result: c.result, check, config: c.config, tried, ...(least && least.result.pieces.length < c.result.pieces.length ? { fewest: { pieces: least.result.pieces.length, left: least.left } } : {}) };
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
