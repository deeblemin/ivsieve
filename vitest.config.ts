import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    globals: true,
    include: ['test/**/*.test.ts'],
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
