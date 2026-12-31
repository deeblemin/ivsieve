import { defineConfig } from 'vitest/config';
// @ts-expect-error plain JS module without types
import { rankingsPlugin, speciesPlugin } from './scripts/pack-species.mjs';
import BalancedSequencer from './test/shards.ts';
export default defineConfig({
  plugins: [speciesPlugin(), rankingsPlugin()], // tests load species.json the way the page does: packed, then unpacked
  test: {
    globals: true,
    include: ['test/**/*.test.ts'],
    sequence: { sequencer: BalancedSequencer },
    // Shared CI runners are slower, more so with coverage on, and some are twice as slow as others. These only end a test that hangs.
    testTimeout: process.env.CI ? 180_000 : 60_000,
    hookTimeout: process.env.CI ? 180_000 : 60_000,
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
