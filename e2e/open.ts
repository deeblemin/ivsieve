import { expect, type Page } from '@playwright/test';

/** Opens the page as a new visitor does, then goes to the species they pick: an example, Azumarill. With setups saved, the last one for picked species. */
export async function openPicked(page: Page, at = './') {
  await page.goto(at);
  await toPicked(page);
}
/** The switch shows neither kind until the page runs, so a tap before then isn't lost. */
export async function toPicked(page: Page) {
  await expect(page.locator('input[name=kind]:checked')).toHaveCount(1);
  await page.locator('input[name=kind][value=picked]').check();
  await expect(page.locator('.card h3').first()).toBeVisible();
}
