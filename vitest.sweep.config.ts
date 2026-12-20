import { defineConfig } from 'vitest/config';
// The sweep (npm run sweep): slow, so not part of npm test. Its four shards run in parallel.
export default defineConfig({ test: { include: ['test/sweep/*.sweep.ts'] } });
