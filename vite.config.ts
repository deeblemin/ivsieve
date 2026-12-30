import { defineConfig } from 'vite';
// @ts-expect-error plain JS module without types
import { rankingsPlugin, speciesPlugin } from './scripts/pack-species.mjs';
// @ts-expect-error plain JS module without types
import { assetListPlugin } from './scripts/asset-list.mjs';
// Keep in step with "browserslist" in package.json (the oldest browsers we support).
export const TARGETS = ['chrome111', 'edge111', 'firefox115', 'safari16.4'];
export default defineConfig({
  base: './',
  // species.json ships packed, in the page and in the worker (see scripts/pack-species.mjs)
  // index.html lists its release's files, for the offline cache (see scripts/asset-list.mjs)
  plugins: [speciesPlugin(), rankingsPlugin(), assetListPlugin()],
  // The worker gets the species table from the page (src/app/workerEntry.ts), so a visit downloads it once.
  worker: { format: 'es', plugins: () => [speciesPlugin({ fromPage: true })] },
  build: { target: TARGETS, modulePreload: { polyfill: false }, rollupOptions: {
    input: { index: 'index.html' },
    // The game-language word tables load as their own file, in parallel with the main script, as they did when a second page shared them.
    // The species table (packed, with its unpacker) too: it changes only when the data is rebuilt, so returning players
    // keep it cached across code-only releases. The rankings likewise: they change once a month, and only "All species" loads them.
    output: { manualChunks: (id) => (/src\/app\/i18n\.ts|src\/data\/terms\.json/.test(id) ? 'i18n' : id.includes('ivsieve-species') || /src\/data\/pack\.ts/.test(id) ? 'species' : id.includes('ivsieve-rankings') || id.includes('rankings-pack') ? 'rankings' : undefined) },
  } },
});
