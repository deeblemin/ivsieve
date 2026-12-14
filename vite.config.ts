import { defineConfig } from 'vite';
// Keep in step with "browserslist" in package.json (the oldest browsers we support).
export const TARGETS = ['chrome111', 'edge111', 'firefox115', 'safari16.4'];
export default defineConfig({ base: './', build: { target: TARGETS } });
