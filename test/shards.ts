import { BaseSequencer, type TestSpecification } from 'vitest/node';

/**
 * Seconds each slow test file takes on GitHub's machines (Dec 2026), to split them evenly across the CI shards.
 * Only the balance depends on it: a file that isn't listed, or whose time has changed, still runs exactly once.
 * Update it from the times in the CI logs when one shard takes much longer than the others.
 */
const SECONDS: Record<string, number> = {
  'ui/evolve-ask': 109,
  'ui/stale-copy': 106,
  'ui/stale-parts': 93,
  'integration/safety': 84,
  'ui/reopening': 66,
  'ui/limits': 62,
  'ui/app-iv-reset': 47,
  'ui/app-species': 44,
  'ui/a11y': 40,
  'ui/app-options': 38,
  'ui/before-copying': 36,
  'integration/safety-multi-2': 32,
  'ui/consistency': 32,
  'integration/related-targets': 31,
  'unit/fast-paths': 28,
  'ui/link-session': 27,
  'unit/pool': 19,
  'unit/costume-forms': 18,
  'ui/leaving-and-messages': 18,
  'ui/spread-limits': 18,
  'ui/responsiveness': 18,
  'integration/safety-multi-1': 15,
  'integration/second-opinion': 15,
  'unit/buddy': 15,
  'unit/i18n': 14,
  'ui/link-trims': 14,
  'unit/build-verify': 14,
  'ui/setups': 12,
  'ui/results-explain': 12,
  'ui/species-box': 12,
  'ui/bulk': 25,
  'ui/collapse': 10,
  'ui/more-options': 10,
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
