import { defineConfig } from 'vite';
// @ts-expect-error plain JS module without types
import { speciesPlugin } from './scripts/pack-species.mjs';
// Keep in step with "browserslist" in package.json (the oldest browsers we support).
export const TARGETS = ['chrome111', 'edge111', 'firefox115', 'safari16.4'];
export default defineConfig({
  base: './',
  // species.json ships packed, in the page and in the worker (see scripts/pack-species.mjs)
  plugins: [speciesPlugin()],
  worker: { format: 'es', plugins: () => [speciesPlugin()] },
  build: { target: TARGETS, modulePreload: { polyfill: false }, rollupOptions: {
    input: { index: 'index.html' },
    // The game-language word tables load as their own file, in parallel with the main script, as they did when a second page shared them.
    output: { manualChunks: (id) => (/src\/app\/i18n\.ts|src\/data\/terms\.json/.test(id) ? 'i18n' : undefined) },
  } },
});
