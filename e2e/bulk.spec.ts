import { expect, test, type Page } from '@playwright/test';
import { openPicked } from './open';

/** Two setups of its own: Medicham (named after it) and "UL team" with Registeel. */
async function twoSetups(page: Page) {
  await openPicked(page);
  const pick = async (name: string) => { const box = page.locator('[data-k="speciesName"]'); await box.fill(name); await box.press('Tab'); await expect(page.locator('.card h3')).toHaveText(name); };
  await pick('Medicham');
  await page.locator('#setup-manage > summary').click();
  await page.getByRole('button', { name: 'Duplicate' }).click();
  await page.locator('#setup-name').fill('UL team');
  await pick('Registeel');
  await expect(page.locator('#setup-pick option')).toHaveText(['Medicham', 'UL team']);
}
/** The link the panel hands to the clipboard (which tests can't read in every browser). */
async function copyAll(page: Page): Promise<string> {
  await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => { (window as unknown as { copied: string }).copied = t; } } }); });
  if (!await page.locator('#bulk-copy').isVisible()) await page.locator('#setup-manage > summary').click();
  await page.locator('#bulk-copy').click();
  const panel = page.getByRole('dialog', { name: 'Copy link to several setups' });
  await panel.getByRole('button', { name: 'Copy link' }).click();
  await expect(panel.locator('#bulk-size')).toHaveText('Copied a link to 2 setups. If you change them later, share a new link.');
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(page.locator('#bulk-copy')).toBeFocused();
  return page.evaluate(() => (window as unknown as { copied: string }).copied);
}

test('setups move to another device in one link', async ({ page, browser }) => {
  await twoSetups(page);
  const link = await copyAll(page);
  const device = await browser.newContext(), other = await device.newPage();
  await other.goto(link);
  const panel = other.getByRole('dialog', { name: 'Add setups' });
  await expect(panel.locator('.bulk-list .check b')).toHaveText(['Medicham', 'UL team']);
  await panel.locator('.bulk-see summary').first().click();
  await expect(panel.locator('.bulk-see').first()).toContainText('Great: top 100');
  await expect(panel.locator('[data-bulk]').first()).toBeChecked(); // looking doesn't untick it
  await other.reload(); // a phone may drop the page before the player gets to it
  await panel.getByRole('button', { name: 'Add 2 setups' }).click();
  await expect(panel).toBeHidden();
  await expect(other.locator('#setup-pick option')).toHaveText(['Medicham', 'UL team']);
  await expect(other.locator('.card h3')).toHaveText('Medicham');
  await expect(other.locator('.piece code').first()).toBeVisible({ timeout: 45_000 });
  await other.reload();
  await expect(other.locator('#setup-pick option')).toHaveText(['Medicham', 'UL team']);
  await expect(panel).toBeHidden();
  // The same link again, in the open page: nothing new in it.
  await other.goto(link);
  await expect(panel.locator('.bulk-list input:checked')).toHaveCount(0);
  await expect(panel.locator('.bulk-list')).toContainText('You already have this one.');
  await panel.getByRole('button', { name: 'Cancel' }).click();
  await expect(other.locator('#setup-pick option')).toHaveCount(2);
  await device.close();
});

test('a pasted message adds setups, and Undo takes them out', async ({ page, browser }) => {
  await twoSetups(page);
  const link = await copyAll(page);
  const device = await browser.newContext(), other = await device.newPage();
  await openPicked(other);
  await other.locator('[data-k="speciesName"]').fill('Lanturn');
  await other.locator('[data-k="speciesName"]').press('Tab');
  await expect(other.locator('.card h3')).toHaveText('Lanturn');
  await other.locator('#setup-manage > summary').click();
  await other.locator('.open-link > summary').click();
  await other.locator('#link-in').fill(`Here you go:\n${link}\nhave fun`);
  await other.locator('#link-open').click();
  await other.getByRole('button', { name: 'Rename UL team' }).click();
  await other.getByRole('dialog').getByLabel('Name of UL team').fill('UL team, from Kim');
  await other.getByRole('dialog').getByRole('button', { name: 'Add 2 setups' }).click();
  await expect(other.locator('#setup-pick option')).toHaveText(['Lanturn', 'Medicham', 'UL team, from Kim']);
  await other.getByRole('button', { name: 'Undo' }).click();
  await expect(other.locator('.card h3')).toHaveText('Lanturn');
  await expect(other.locator('#setup-pick')).toHaveCount(0);
  await device.close();
});

test('every setup in a long list can be reached by keyboard, clear of the head and foot', async ({ page }) => {
  await openPicked(page);
  await page.evaluate(() => {
    const setups = Array.from({ length: 30 }, (_, i) => ({ id: `s${i}`, name: `Setup ${i}`, typed: true, rev: 1, state: { targets: [{ species: 'medicham', family: true, rules: [{ league: 'great' }] }], catchDays: i } }));
    localStorage.setItem('ivsieve-setups', JSON.stringify({ v: 1, schema: 5, current: 's0', setups }));
  });
  await page.reload();
  await page.locator('#setup-manage > summary').click();
  await page.locator('#bulk-copy').click();
  await expect(page.locator('#bulk-link')).toBeEnabled();
  // Each box is looked at once the page has settled: Safari's engine scrolls to a focused box a moment after the focus.
  const covered = await page.locator('.bulk-list input').evaluateAll(async (all) => {
    const out: string[] = [], frame = () => new Promise((done) => requestAnimationFrame(done));
    for (const [i, el] of all.entries()) {
      (el as HTMLElement).focus();
      let top = NaN, still = 0;
      while (still < 3) { await frame(); const y = el.getBoundingClientRect().y; still = y === top ? still + 1 : 0; top = y; }
      const r = el.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      if (hit !== el) out.push(`${i} at ${Math.round(r.y)}: ${hit?.className || hit?.tagName}`);
    }
    return out;
  });
  expect(covered).toEqual([]);
});
