import { defineConfig, devices } from '@playwright/test';

// Takes pictures of a built page, and compares them with those of another build. scripts/looks.mjs runs it: npm run looks.
const { LOOKS_PAGE: built, LOOKS_PICTURES: pictures, LOOKS_TURN: turn, LOOKS_BROWSER: executablePath } = process.env;
if (!built || !pictures || !turn) throw new Error('Run it with: npm run looks');
// Not the port of the other browser tests, whose server may be open, nor the same twice, as the first server may take a moment to close.
const port = turn === 'before' ? 4174 : 4175;
const url = `http://localhost:${port}/`;
const desktop = { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } };
const phone = devices['Pixel 7'];
export default defineConfig({
  testDir: 'e2e-looks',
  timeout: 90_000,
  retries: 1, // for a browser that stops or a slow machine: a real difference is there both times
  fullyParallel: true,
  workers: '100%',
  quiet: turn === 'before', // or it says of every picture that there was none yet
  outputDir: 'test-results/looks',
  reporter: turn === 'before' ? 'line' : [['list'], ['html', { open: 'never', outputFolder: 'playwright-report/looks' }]],
  updateSnapshots: turn === 'before' ? 'all' : 'none',
  snapshotPathTemplate: `${pictures}/{projectName}/{arg}{ext}`,
  // Both builds are drawn by the same browser on the same machine, so a difference comes from the page. The one exception: where the
  // page shows through the shade behind a panel, Chromium may round a color up or down, by 1 of 255. 0.004 lets that pass, but not 2 of 255.
  // Since Chromium 161 (159 didn't), the edges of the bottom bar's letters can differ a little when the page below got taller or shorter: then
  // "add-several" differs on a desktop though nothing in it changed. Look at the report, and if it is only that, name the picture.
  expect: { toHaveScreenshot: { threshold: 0.004, maxDiffPixels: 0, animations: 'disabled', caret: 'hide' } },
  use: { baseURL: url, serviceWorkers: 'block', locale: 'en-US', timezoneId: 'UTC', contextOptions: { reducedMotion: 'reduce' }, trace: 'off', launchOptions: { executablePath } },
  webServer: { command: `npx vite preview --port ${port} --strictPort --bypass-lock --outDir "${built}"`, url, reuseExistingServer: false },
  projects: [
    { name: 'phone-light', use: { ...phone, colorScheme: 'light' } },
    { name: 'phone-dark', use: { ...phone, colorScheme: 'dark' } },
    { name: 'desktop-light', use: { ...desktop, colorScheme: 'light' } },
    { name: 'desktop-dark', use: { ...desktop, colorScheme: 'dark' } },
  ],
});
