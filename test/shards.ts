import { BaseSequencer, type TestSpecification } from 'vitest/node';

/**
 * Seconds each slow test file takes on GitHub's machines (Dec 2026), to split them evenly across the CI shards.
 * Only the balance depends on it: a file that isn't listed, or whose time has changed, still runs exactly once.
 * Update it from the times in the CI logs when one shard takes much longer than the others.
 */
const SECONDS: Record<string, number> = {
  'integration/second-opinion': 88,
  'integration/advice': 80,
  'ui/limits-species': 78,
  'ui/evolve-ask': 69,
  'ui/consistency': 67,
  'ui/stale-copy': 62,
  'ui/before-copying': 61,
  'ui/stale-parts': 53,
  'ui/round-eight': 52,
  'ui/reopening': 46,
  'integration/safety': 41,
  'ui/bulk': 38,
  'ui/leaving-and-messages': 32,
  'ui/loose-or': 32,
  'ui/limits': 31,
  'unit/fast-paths': 31,
  'ui/round-nine': 30,
  'ui/a11y': 29,
  'ui/app-options': 28,
  'ui/app-species': 28,
  'ui/short-link': 26,
  'ui/app-iv-reset': 23,
  'ui/round-eleven': 22,
  'ui/starts': 22,
  'ui/safe-controls': 20,
  'ui/lang': 17,
  'ui/link-session': 17,
  'ui/results-explain': 16,
  'ui/collapse': 13,
  'integration/safety-multi-2': 12,
  'ui/setups': 12,
  'unit/costume-forms': 12,
  'unit/iv-report': 12,
  'integration/related-targets': 11,
  'ui/responsiveness': 11,
  'unit/perf': 11,
  'unit/pool': 11,
  'integration/safety-multi-1': 10,
  'ui/round-twelve': 9,
  'ui/link-trims': 8,
  'ui/species-box': 8,
  'ui/word-live': 8,
  'unit/name-search': 8,
};
const UNLISTED = 2;

const seconds = (path: string) => SECONDS[/test\/(.+)\.test\.ts$/.exec(path)?.[1] ?? ''] ?? UNLISTED;
/** Slowest first, then by name, so every machine works out the same order. */
export const slowestFirst = (a: string, b: string) => seconds(b) - seconds(a) || (a < b ? -1 : a > b ? 1 : 0);

/** Splits files into `count` groups of about equal time: each file, slowest first, goes to the group with the least so far. */
export function split(paths: string[], count: number): string[][] {
  const groups = Array.from({ length: count }, () => ({ total: 0, paths: [] as string[] }));
  for (const path of [...paths].sort(slowestFirst)) {
    const least = groups.reduce((a, b) => (b.total < a.total ? b : a));
    least.total += seconds(path);
    least.paths.push(path);
  }
  return groups.map((g) => g.paths);
}

/** Vitest's own split gives each shard the same number of files, whatever they take: one took twice as long as another. */
export default class BalancedSequencer extends BaseSequencer {
  async shard(files: TestSpecification[]) {
    const { index, count } = this.ctx.config.shard!;
    const mine = new Set(split(files.map((f) => f.moduleId), count)[index - 1]);
    return files.filter((f) => mine.has(f.moduleId));
  }
  /** The slowest files start first, so none is left running alone at the end. */
  async sort(files: TestSpecification[]) {
    return [...files].sort((a, b) => slowestFirst(a.moduleId, b.moduleId));
  }
}
