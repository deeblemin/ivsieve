import { expect, test } from '@playwright/test';
import { openPicked } from './open';

// These addresses differ only after "#", where a plain goto doesn't load the page afresh: start from a blank page.
const open = async (page: import('@playwright/test').Page, url: string) => { await page.goto('about:blank'); await page.goto(url); };
const strings = (page: import('@playwright/test').Page) => expect(page.locator('.piece code').first()).toBeVisible({ timeout: 45_000 });

test('a shared link never overwrites saved settings, and setups survive a reload', async ({ page, context }) => {
  await openPicked(page);
  await strings(page);
  await page.locator('[data-k="speciesName"]').fill('Medicham');
  await page.locator('[data-k="speciesName"]').press('Tab');
  await expect(page.locator('.card h3')).toHaveText('Medicham');
  await strings(page);
  const mine = page.url();

  // a friend's link, in another tab
  const friend = await context.newPage();
  await openPicked(friend);
  await strings(friend);
  const before = friend.url();
  await friend.locator('[data-k="speciesName"]').fill('Registeel');
  await friend.locator('[data-k="speciesName"]').press('Tab');
  await expect.poll(() => friend.url()).not.toBe(before);
  const link = friend.url();
  // The first tab follows that edit, and notes the address as its own: once it has, so nothing is written after the clearing below.
  await expect.poll(() => page.url()).toBe(link);
  await friend.close();
  // that tab's edit saved Registeel into the same device's only setup; start over with a clean device
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await open(page, mine);
  await strings(page);
  await page.locator('[data-k="topN"]').fill('80'); // an edit saves Medicham as a setup named after it
  await expect.poll(() => page.evaluate(() => localStorage.getItem('ivsieve-setups'))).toContain('"80"');

  await open(page, link);
  await strings(page);
  await expect(page.locator('.shared-note')).toContainText('You opened settings from a link');
  await page.getByRole('button', { name: 'Back to my settings' }).click();
  await expect(page.locator('.card h3')).toHaveText('Medicham');

  await open(page, link);
  await page.getByRole('button', { name: 'Add to my setups' }).click();
  const panel = page.getByRole('dialog', { name: 'Add setup' });
  await expect(panel.getByLabel('Name')).toHaveValue('Registeel');
  await panel.getByLabel('Name').fill('From a friend');
  await panel.getByRole('button', { name: 'Add setup' }).click();
  await expect(page.locator('#setup-pick option')).toHaveText(['Medicham', 'From a friend']);
  await page.reload();
  await strings(page);
  await expect(page.locator('.card h3')).toHaveText('Registeel');
  await expect(page.locator('.shared-note')).toHaveCount(0);
  await page.locator('#setup-pick').selectOption({ label: 'Medicham' });
  await expect(page.locator('.card h3')).toHaveText('Medicham');
  await strings(page);
});

test('two tabs on different setups keep their own', async ({ page, context }) => {
  await openPicked(page);
  await strings(page);
  await page.locator('#setup-manage > summary').click();
  await page.getByRole('button', { name: 'Duplicate' }).click();
  await expect(page.locator('#setup-pick')).toBeVisible();
  const other = await context.newPage();
  await openPicked(other);
  await strings(other);
  await other.locator('#setup-pick').selectOption({ index: 0 });
  await other.locator('[data-k="topN"]').fill('25');
  await strings(other);
  await page.bringToFront();
  await page.locator('[data-k="topN"]').fill('75');
  await strings(page);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('ivsieve-setups')!).setups.map((s: { state: { targets: { rules: { topN: string }[] }[] } }) => s.state.targets[0].rules[0].topN))).toEqual(['25', '75']);
  await page.reload();
  await expect(page.locator('[data-k="topN"]')).toHaveValue('75');
});

test('new setups start with the player\'s own choices, on this device only', async ({ page, browser }) => {
  await openPicked(page);
  await strings(page);
  await page.locator('.guards-box > summary').click();
  await page.locator('[data-guard="!xxs"]').uncheck();
  await page.locator('#starts-save').click();
  await expect(page.locator('#starts')).toBeFocused();
  await page.reload();
  await page.locator('#setup-manage > summary').click();
  await page.locator('#setup-new').click();
  await expect(page.locator('#setup-pick option')).toHaveCount(2);
  await expect(page.locator('[data-k="speciesName"]')).toBeFocused();
  await expect(page.locator('[data-k="speciesName"]')).toBeInViewport();
  await expect(page.locator('[data-guard="!xxs"]')).not.toBeChecked();
  await page.locator('[data-k="speciesName"]').fill('Registeel');
  await page.locator('[data-k="speciesName"]').press('Tab');
  await expect(page.locator('#result')).toContainText('Not kept, as you chose for new setups: XXS.', { timeout: 45_000 });
  const link = page.url();
  const other = await browser.newPage(); // another device, where nobody chose anything
  await open(other, link);
  await strings(other);
  await expect(other.locator('[data-guard="!xxs"]')).not.toBeChecked();
  await expect(other.locator('.shared-note')).toContainText('This link turns off protection for XXS');
  await other.locator('#setup-manage > summary').click();
  await other.locator('#setup-new').click();
  await expect(other.locator('[data-guard="!xxs"]')).toBeChecked();
  await other.close();
});

test('an edit that saves a link says so, clear of the field being typed in', async ({ page }) => {
  await openPicked(page);
  await strings(page);
  const link = page.url();
  await page.locator('[data-k="speciesName"]').fill('Medicham');
  await page.locator('[data-k="speciesName"]').press('Tab');
  await expect.poll(() => page.url()).not.toBe(link);
  await open(page, link);
  await strings(page);
  const field = page.locator('[data-k="topN"]');
  await field.evaluate((e) => e.scrollIntoView({ block: 'end' })); // as low as it can be
  await field.fill('30');
  const note = page.locator('#toast');
  await expect(note).toContainText('Saved as a new setup, “Azumarill”.');
  await expect(field).toBeFocused();
  await expect.poll(async () => { const f = (await field.boundingBox())!, n = (await note.boundingBox())!; return f.y + f.height <= n.y || f.x >= n.x + n.width || f.x + f.width <= n.x; }).toBe(true);
  await note.getByRole('button', { name: 'Rename it' }).click();
  await page.locator('#setup-name').fill('From Kim');
  await expect(page.locator('#setup-pick option')).toHaveText(['Medicham', 'From Kim']);
});
