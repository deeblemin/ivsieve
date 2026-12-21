import { expect, test } from '@playwright/test';

// Azumarill with Great and Little League spreads, then Medicham (best-buddy keeps), on a 360 px phone.
const LINK = './#s=3.eyJ0IjpbeyJzcGVjaWVzIjoiYXp1bWFyaWxsIiwiZmFtaWx5IjpmYWxzZSwiciI6W3t9LHsibGVhZ3VlIjoibGl0dGxlIn1dfSx7InNwZWNpZXMiOiJtZWRpY2hhbSIsImZhbWlseSI6ZmFsc2V9XX0';

test('the matching IVs fit a phone, one table per spread', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(LINK);
  const sums = page.locator('summary', { hasText: 'Matching IVs' });
  await sums.nth(0).click();
  await sums.nth(1).click();
  await expect(page.locator('[data-klist="0"] .ivt-h')).toHaveText([/^Great League · /, /^Little League · /]);
  await expect(page.locator('[data-klist="1"] .ivt-bb')).toContainText('Also kept as a best buddy (level 51)');
  // No table is wider than its box: all seven columns fit without scrolling sideways.
  const over = await page.locator('.ivt').evaluateAll((els) => els.map((e) => e.scrollWidth - e.clientWidth));
  expect(over).toEqual([0, 0, 0]);
  const littleCps = await page.locator('[data-klist="0"] .ivt').nth(1).locator('tbody td:nth-child(3)').allTextContents();
  expect(Math.max(...littleCps.map(Number))).toBeLessThanOrEqual(500);
});
