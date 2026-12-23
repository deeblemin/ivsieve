import { defineConfig } from 'vitest/config';
// @ts-expect-error plain JS module without types
import { speciesPlugin } from './scripts/pack-species.mjs';
import BalancedSequencer from './test/shards.ts';
export default defineConfig({
  plugins: [speciesPlugin()], // tests load species.json the way the page does: packed, then unpacked
  test: {
    globals: true,
    include: ['test/**/*.test.ts'],
    sequence: { sequencer: BalancedSequencer },
    maxWorkers: process.env.CI ? '100%' : undefined, // by default one processor stays free, which a CI machine has no use for
    testTimeout: process.env.CI ? 90_000 : 30_000, // shared CI runners are slower, more so with coverage on
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts', 'scripts/data-lib.mjs'],
      exclude: ['src/vite-env.d.ts', 'src/engine/types.ts'],
      reporter: ['text', 'html', 'json-summary'],
      // In CI the tests run in parallel shards; the thresholds apply once their coverage is merged (VITEST_SHARD is set per shard).
      thresholds: process.env.VITEST_SHARD ? undefined : { lines: 90, functions: 90, branches: 80, statements: 90 },
    },
  },
});
