import { expect, test } from '@playwright/test';
import { openPicked } from './open';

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
  await openPicked(page);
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

test('a link opened in the same tab loads its setup, though only the part after # changed', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'one engine is enough: the page logic is the same everywhere');
  await openPicked(page);
  await expect(page.locator('.card h3')).toHaveText('Azumarill');
  await page.goto('./#s=1.eyJ0IjpbeyJzcGVjaWVzIjoicmVnaXN0ZWVsIn1dfQ');
  await expect(page.locator('.card h3')).toHaveText('Registeel');
});

test('a copied link is short, and opens the setup on another device', async ({ page, browser }) => {
  await openPicked(page);
  const name = page.locator('[data-k="speciesName"]');
  await name.fill('Registeel'); await name.press('Tab');
  await expect(page.locator('.card h3')).toHaveText('Registeel');
  await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => { (window as unknown as { copied: string }).copied = t; } } }); });
  await page.locator('#setup-manage > summary').click();
  const copied = async () => { await page.locator('#share').click(); return page.evaluate(() => (window as unknown as { copied: string }).copied); };
  await expect.poll(copied).toMatch(/#z=\d+\.[\w-]+$/);
  const link = await copied(), device = await browser.newContext(), other = await device.newPage();
  await openPicked(other);
  await expect(other.locator('.card h3')).toHaveText('Azumarill');
  await other.goto(link); // in the open page: only the part after # changes
  await expect(other.locator('.card h3')).toHaveText('Registeel');
  expect(new URL(other.url()).hash).toBe(new URL(page.url()).hash); // the address keeps the long form
  await other.reload();
  await expect(other.locator('.card h3')).toHaveText('Registeel');
  await other.goto(link.slice(0, -6));
  await expect(other.locator('.shared-note')).toContainText("couldn't be read");
  await expect(other.locator('.card h3')).toHaveText('Registeel');
  await device.close();
});
