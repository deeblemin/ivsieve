import { expect, test } from '@playwright/test';

// Opened from a home screen icon there is no address bar, so links are pasted at the top of the page instead.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const real = window.matchMedia.bind(window);
    window.matchMedia = (q: string) => (q.includes('display-mode: standalone') ? ({ ...real(q), matches: true, media: q }) as MediaQueryList : real(q));
  });
});

test('the installed app opens a pasted link like a tapped one', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'one engine is enough: the page logic is the same everywhere');
  // A friend's link, never opened on this device (opening it here would save it: a new device has nothing to protect).
  await page.goto('./');
  const link = new URL('./#s=1.eyJ0IjpbeyJzcGVjaWVzIjoicmVnaXN0ZWVsIn1dfQ', page.url()).href;
  await expect(page.locator('.card h3')).toHaveText('Azumarill');

  await page.locator('#setup-manage > summary').click();
  const box = page.locator('.open-link');
  await box.locator('summary').click();
  await page.locator('#link-in').fill('not a link');
  await page.locator('#link-open').click();
  await expect(page.locator('#link-err')).toBeVisible();

  await page.locator('#link-in').fill(`Try my setup: ${link}`);
  await page.locator('#link-in').press('Enter');
  await expect(page.locator('.card h3')).toHaveText('Registeel');
  expect(new URL(page.url()).hash).toMatch(/^#s=\d+\./);
  expect(new URL(page.url()).search).toBe(''); // settings never go to the server
});

test('a browser tab has an address bar, so the box stays out of the way', async ({ browser }) => {
  const page = await browser.newPage();
  await page.goto('./');
  await expect(page.locator('#opts h2').first()).toBeVisible();
  await expect(page.locator('.open-link')).toHaveCount(0);
  await page.close();
});

test('a link opened in the same tab loads its setup, though only the part after # changed', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'one engine is enough: the page logic is the same everywhere');
  await page.goto('./');
  await expect(page.locator('.card h3')).toHaveText('Azumarill');
  await page.goto('./#s=1.eyJ0IjpbeyJzcGVjaWVzIjoicmVnaXN0ZWVsIn1dfQ');
  await expect(page.locator('.card h3')).toHaveText('Registeel');
});
