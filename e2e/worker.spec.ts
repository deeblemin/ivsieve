import { expect, test, type Page, type Route } from '@playwright/test';

// The background workers get the species table from the page, then load their engine. Tasks the page sends meanwhile
// must wait in the worker, never be lost; and a worker that can't start leaves the page to compute on its own.
const strings = (page: Page) => expect(page.locator('.piece code').first()).toBeVisible({ timeout: 45_000 });
/** Requests a worker makes for its engine: imported from its first file, workerEntry. */
const fromWorkerEntry = (route: Route) => /workerEntry-/.test(route.request().headers()['referer'] ?? '');

test('tasks sent while a worker is still loading its engine are answered', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'one engine is enough for the routing');
  await page.route('**/assets/worker-*.js', async (route) => {
    if (fromWorkerEntry(route)) await new Promise((r) => setTimeout(r, 2000)); // a slow phone's engine download
    await route.continue();
  });
  await page.goto('./');
  await strings(page);
  await expect(page.locator('html')).toHaveAttribute('data-engine', 'worker');
});

test("a worker whose engine can't load leaves the page to compute on its own", async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'one engine is enough for the routing');
  await page.route('**/assets/worker-*.js', (route) => (fromWorkerEntry(route) ? route.abort() : route.continue()));
  await page.goto('./');
  await strings(page);
  await expect(page.locator('html')).toHaveAttribute('data-engine', 'inline');
});
