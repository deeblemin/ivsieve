import { BaseSequencer, type TestSpecification } from 'vitest/node';

/**
 * Seconds each slow test file takes on GitHub's machines (Jan 2027), to split them evenly across the CI shards.
 * Only the balance depends on it: a file that isn't listed, or whose time has changed, still runs exactly once.
 * Update it from the times in the CI logs when one shard takes much longer than the others.
 */
const SECONDS: Record<string, number> = {
  'integration/all-species': 215,
  'integration/all-species-nothing-extra': 170,
  'ui/short-link': 167,
  'ui/bulk': 145,
  'ui/options-more': 142,
  'ui/all-species': 133,
  'integration/all-species-exceptions': 125,
  'ui/typed-protection': 120,
  'integration/all-species-one-paste': 116,
  'ui/species-box-tap': 107,
  'ui/species-box-keyboard': 104,
  'integration/all-species-options': 100,
  'integration/advice': 97,
  'ui/consistency': 96,
  'ui/stale-copy': 89,
  'ui/limits-species': 85,
  'ui/all-species-more': 82,
  'ui/round-eight': 79,
  'ui/stale-parts': 79,
  'ui/before-copying': 78,
  'integration/second-opinion': 66,
  'ui/evolve-ask': 66,
  'ui/first-visit': 66,
  'ui/reopening': 61,
  'ui/limits': 52,
  'ui/all-workers': 49,
  'integration/safety': 48,
  'ui/setups-more': 42,
  'ui/results-more': 37,
  'ui/leaving-and-messages': 36,
  'ui/loose-or': 34,
  'ui/app-options': 32,
  'ui/clear-setup': 32,
  'ui/app-iv-undo': 30,
  'ui/round-eleven': 28,
  'unit/fast-paths': 28,
  'ui/storage-blocked': 27,
  'ui/a11y': 26,
  'ui/page-order': 26,
  'ui/starts': 26,
  'ui/all-not-loaded': 25,
  'ui/app-species': 25,
  'ui/bulk-more': 25,
  'ui/round-nine': 25,
  'integration/safety-multi-2': 20,
  'ui/results-explain': 20,
  'ui/safe-controls': 20,
  'ui/broken-link': 18,
  'ui/link-session': 18,
  'integration/safety-multi-1': 17,
  'ui/same-stats': 16,
  'ui/feedback': 15,
  'ui/lang': 15,
  'unit/iv-report': 15,
  'integration/all-species-iv-table': 14,
  'integration/related-targets': 14,
  'unit/all-keep': 14,
  'ui/spread-limits': 13,
  'unit/borrow': 13,
  'ui/collapse': 12,
  'ui/link-trims': 12,
  'ui/setups': 12,
  'ui/not-kept': 11,
  'ui/responsiveness': 11,
  'unit/name-search': 11,
  'unit/pool': 11,
  'ui/species-box': 10,
  'unit/costume-forms': 10,
  'ui/shared-ancestor': 9,
  'ui/tag-names': 9,
  'ui/names-offline': 8,
  'ui/round-ten': 8,
  'ui/round-twelve': 8,
  'ui/word-live': 8,
  'unit/buddy': 8,
  'unit/ranking-speed': 8,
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
