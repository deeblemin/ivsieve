import { defineConfig, devices } from '@playwright/test';

// End-to-end tests against the built site in real browser engines.
// CI runs every engine; locally, PW_CHANNEL=chrome runs just the installed Chrome.
const local = process.env.PW_CHANNEL;
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? '100%' : undefined, // every core of the CI machine; the default is half of them
  reporter: process.env.CI ? [['list'], ['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: 'http://localhost:4173/', trace: 'retain-on-failure' },
  webServer: { command: 'npx vite preview --port 4173 --strictPort', url: 'http://localhost:4173/', reuseExistingServer: true },
  projects: local
    ? [
        { name: 'chrome', use: { ...devices['Desktop Chrome'], channel: local } },
        { name: 'chrome-phone', use: { ...devices['Pixel 7'], channel: local } },
      ]
    : [
        { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
        { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
        { name: 'webkit', use: { ...devices['Desktop Safari'] } },
        { name: 'android-chrome', use: { ...devices['Pixel 7'] } },
        { name: 'iphone-safari', use: { ...devices['iPhone 14'] } },
      ],
});
