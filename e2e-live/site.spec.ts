import { expect, test } from '@playwright/test';

test('the published site opens, builds a checked string and copies it', async ({ page, context }) => {
  // Visits are counted by a script from Cloudflare. It gets an empty stand-in here, so a check is never counted.
  await context.route(/^https:\/\/([\w-]+\.)*cloudflareinsights\.com\//, (route) => route.fulfill({ contentType: 'text/javascript', body: '' }));
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  await page.goto('./');
  await expect(page.locator('.piece > code').first()).toBeVisible({ timeout: 45_000 });
  await expect(page.locator('#result .ok')).toContainText('Checked: no keeper under its CP cap is selected.');
  await expect(page.locator('html')).toHaveAttribute('data-engine', 'worker');

  await page.locator('input[name=kind][value=picked]').check();
  await expect(page.locator('.piece > code').first()).toContainText('183,184', { timeout: 45_000 });
  // A species of our own choosing, so the string is one the page had to build.
  await page.locator('#add').click();
  await page.locator('[data-k="speciesName"]').nth(1).fill('Medicham');
  await expect(page.locator('.piece > code').first()).toContainText('308', { timeout: 45_000 });
  await expect(page.locator('#result .ok')).toContainText('Checked: no keeper under its CP cap is selected.');

  await page.locator('[data-copy="0"]').click();
  await page.getByRole('button', { name: 'No such tag: copy' }).click(); // asked once, at the first copy
  await expect(page.locator('[data-copy="0"]')).toContainText('Copied ✓');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await page.locator('.piece > code').first().textContent());
  expect(errors).toEqual([]);
});
