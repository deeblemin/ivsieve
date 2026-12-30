import { expect, test } from '@playwright/test';
import { openPicked } from './open';

// Service workers are tested in Chromium (Android and desktop Chrome); other engines' test builds vary in support.
test.skip(({ browserName }) => browserName !== 'chromium', 'service worker test runs in Chromium');

const strings = (page: import('@playwright/test').Page) => expect(page.locator('.piece code').first()).toBeVisible({ timeout: 45_000 });

test('works offline after the first visit', async ({ page, context }) => {
  await openPicked(page);
  await strings(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // now controlled by the service worker, which saves what the page loads
  await strings(page);

  await context.setOffline(true);
  await page.reload();
  await strings(page);
  await expect(page.locator('html')).toHaveAttribute('data-engine', 'worker');
  await page.locator('input[name=kind][value=all]').check(); // opened for the first time, and in the workers too
  await expect(page.locator('.piece')).toHaveCount(6, { timeout: 45_000 });
  await context.setOffline(false);
});

test('shows a new release on the next visit (pages come from the network first)', async ({ page, context }) => {
  await openPicked(page);
  await strings(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await strings(page);
  await context.route((u) => u.pathname === '/', async (route) => {
    const res = await route.fetch();
    const body = (await res.text()).replace('<h1>', '<h1 data-release="new">');
    await route.fulfill({ response: res, body });
  });
  await page.reload();
  await expect(page.locator('h1')).toHaveAttribute('data-release', 'new');
});

test('a new release whose script gets lost on the way shows the saved page, not a blank one', async ({ page, context }) => {
  await openPicked(page);
  await strings(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await strings(page);
  await context.route((u) => u.pathname === '/', async (route) => {
    const res = await route.fetch();
    const body = (await res.text()).replace('<h1>', '<h1 data-release="new">').replace(/assets\/index-[\w-]+\.js/g, 'assets/index-NEW.js');
    await route.fulfill({ response: res, body });
  });
  await context.route('**/assets/index-NEW.js', (route) => route.abort());
  await page.reload();
  await strings(page);
  await expect(page.locator('h1')).not.toHaveAttribute('data-release', 'new');
});
