import { expect, test } from '@playwright/test';

// Azumarill with Great and Little League spreads, then Medicham (best-buddy keeps), on a 360 px phone.
const LINK = './#s=3.eyJ0IjpbeyJzcGVjaWVzIjoiYXp1bWFyaWxsIiwiZmFtaWx5IjpmYWxzZSwiciI6W3t9LHsibGVhZ3VlIjoibGl0dGxlIn1dfSx7InNwZWNpZXMiOiJtZWRpY2hhbSIsImZhbWlseSI6ZmFsc2V9XX0';

test('each spread opens its whole table in a panel that fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(LINK);
  await page.locator('#card-h-0').click(); // with two species, cards open closed
  await page.locator('summary', { hasText: 'Matching IVs' }).first().click();
  const spreads = page.locator('[data-klist="0"] .ivt-open');
  await expect(spreads).toHaveCount(2);
  await expect(spreads.nth(1)).toContainText('Little League · ');
  await spreads.nth(1).click();
  const panel = page.locator('dialog.iv-panel');
  await expect(panel.locator('h2')).toHaveText('Azumarill: Little League');
  // Every row is there, and all seven columns fit without scrolling sideways.
  expect(await panel.locator('tbody tr').count()).toBeGreaterThanOrEqual(100);
  const over = await panel.locator('.ivt-scroll').evaluate((e) => e.scrollWidth - e.clientWidth);
  expect(over).toBe(0);
  const cps = await panel.locator('tbody td:nth-child(3)').allTextContents();
  expect(Math.max(...cps.map(Number))).toBeLessThanOrEqual(500);
  // The column names stay in view while the rows scroll.
  await panel.locator('.ivt-scroll').evaluate((e) => { e.scrollTop = 2000; });
  await expect(panel.locator('thead')).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await expect(spreads.nth(1)).toBeFocused();
});
