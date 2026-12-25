import { defineConfig, devices } from '@playwright/test';

// One test of the published site, run after each release (the `live` job in .github/workflows/ci.yml).
// Run by hand: npm run test:live, or LIVE_URL=http://localhost:4173/ npm run test:live for a local preview.
export default defineConfig({
  testDir: 'e2e-live',
  timeout: 90_000,
  retries: 2, // a short network problem is not a broken site
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    ...devices['Pixel 7'],
    baseURL: process.env.LIVE_URL ?? 'https://ivsieve.com/',
    serviceWorkers: 'block', // so every request goes through the test, which keeps the visit counter out
    // A second lock on the visit counter: the browser can't find its address at all.
    launchOptions: { args: ['--host-resolver-rules=MAP *.cloudflareinsights.com ~NOTFOUND, MAP cloudflareinsights.com ~NOTFOUND'] },
  },
});
