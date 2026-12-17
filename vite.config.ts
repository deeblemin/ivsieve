import { defineConfig } from 'vite';
// Keep in step with "browserslist" in package.json (the oldest browsers we support).
export const TARGETS = ['chrome111', 'edge111', 'firefox115', 'safari16.4'];
export default defineConfig({
  base: './',
  // check.html is a hidden page for checking translated search words on a device.
  build: { target: TARGETS, modulePreload: { polyfill: false }, rollupOptions: { input: { index: 'index.html', check: 'check.html' } } },
});
