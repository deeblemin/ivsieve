import { expect, test, type Page, type Route } from '@playwright/test';
import { openPicked } from './open';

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
  await openPicked(page);
  await strings(page);
  await expect(page.locator('html')).toHaveAttribute('data-engine', 'worker');
});

test.describe('files that never arrive', () => {
  test.use({ serviceWorkers: 'block' }); // a first visit, with nothing saved: the offline cache would answer instead
  test("a worker whose engine can't load leaves the page to compute on its own", async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'one engine is enough for the routing');
    await page.route('**/assets/worker-*.js', (route) => (fromWorkerEntry(route) ? route.abort() : route.continue()));
    await openPicked(page);
    await strings(page);
    await expect(page.locator('html')).toHaveAttribute('data-engine', 'inline');
  });

  test("when the builder can't load at all, the page says so and offers another try", async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'one engine is enough for the routing');
    await page.route(/\/assets\/worker/, (route) => route.abort());
    await openPicked(page); // for all species, the page can do without that file
    await expect(page.locator('#result')).toContainText("Couldn't load the part of IV Sieve that builds strings", { timeout: 30_000 });
    await page.unroute(/\/assets\/worker/);
    await page.locator('#try-again').click();
    await strings(page);
  });

  test("when the app's own script can't load, the page says so instead of staying blank", async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'one engine is enough for the routing');
    for (const file of [/\/assets\/index-[^/]*\.js/, /\/assets\/species-/]) { // the script itself, and one it imports
      await page.route(file, (route) => route.abort());
      await page.goto('./');
      await expect(page.locator('#load-failed')).toBeVisible();
      await page.unroute(file);
      await page.locator('#load-failed button').click();
      await strings(page);
      await expect(page.locator('#load-failed')).toHaveCount(0);
    }
  });

  test("a browser too old to read the app's script is told so, not left with a blank page", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 }); // a phone: the message must be on the first screen
    // What such a browser finds in it: syntax it doesn't know.
    await page.route(/\/assets\/index-[^/]*\.js/, (route) => route.fulfill({ contentType: 'text/javascript', body: 'let new syntax;' }));
    await page.goto('./');
    await expect(page.locator('#load-failed')).toBeVisible();
    await expect(page.locator('#load-failed button')).toBeInViewport();
    await expect(page.locator('#load-failed')).toContainText("couldn't start in this browser. Update the browser");
  });
});
