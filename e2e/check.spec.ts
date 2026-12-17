import { expect, test } from '@playwright/test';

test('language check page translates strings and compares counts', async ({ page }) => {
  await page.goto('/check.html?lang=german');
  await expect(page.locator('#lang')).toHaveValue('german');
  const row = page.locator('[data-row="protect"]');
  await expect(row.locator('code').nth(0)).toContainText('!shiny&!lucky');
  await expect(row.locator('code').nth(1)).toContainText('!schillernd&!glücks');
  await expect(page.locator('#rows')).not.toContainText('(no '); // every word translated
  await row.locator('[data-count^="en|"]').fill('412');
  await row.locator('[data-count^="german|"]').fill('412');
  await expect(row.locator('.lc-status')).toHaveText('✓');
  await row.locator('[data-count^="german|"]').fill('400');
  await expect(row.locator('.lc-status')).toHaveText('✗');
  await page.reload();
  await expect(page.locator('[data-row="protect"] .lc-status')).toHaveText('✗'); // counts are kept
  await expect(page.locator('#lang option[value="thai"]')).toBeDisabled();
  await page.selectOption('#lang', 'japanese');
  await expect(page.locator('[data-row="protect"] code').nth(1)).toContainText('!色違い');
  await expect(page.locator('[data-row="protect"] .lc-status')).toHaveText(''); // Japanese not counted yet
});
