import { expect, test, type Page } from '@playwright/test';
import { openPicked } from './open';

/** Collect script errors so any browser-specific crash fails the test. */
function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
}

async function ready(page: Page) {
  await openPicked(page);
  await expect(page.locator('.piece code').first()).toBeVisible({ timeout: 45_000 });
}

test('builds and checks strings in this browser, in the background worker', async ({ page }) => {
  const errors = watchErrors(page);
  await ready(page);
  await expect(page.locator('#result .ok')).toContainText('Checked: no keeper under its CP cap is selected.');
  for (const text of await page.locator('.piece > code').allTextContents()) {
    expect(text.length).toBeLessThanOrEqual(5000);
    expect(text).toMatch(/^183,184,298&/);
  }
  await expect(page.locator('html')).toHaveAttribute('data-engine', 'worker');
  expect(errors).toEqual([]);
});

test('copies a paste', async ({ page, context, browserName }) => {
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await ready(page);
  const button = page.locator('[data-copy="0"]');
  await button.click();
  await page.getByRole('button', { name: 'No such tag: copy' }).click(); // asked once, at the first copy
  await expect(button).toContainText('Copied ✓');
  if (browserName === 'chromium') {
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toBe(await page.locator('.piece > code').first().textContent());
  }
});

test('updates when a setting changes and keeps focus', async ({ page }) => {
  await ready(page);
  const before = await page.locator('[data-ksum="0"]').textContent();
  await page.locator('input[data-k="topN"]').first().fill('20');
  await expect(page.locator('[data-ksum="0"]')).not.toHaveText(before!);
  const mode = page.locator('select[data-t="0"][data-r="0"][data-k="mode"]');
  await mode.focus(); // selectOption sets the value without focusing, unlike a real user
  await mode.selectOption('stats');
  await expect(page.locator('[data-range="0-0"]')).toContainText('Possible with levels up to 50:');
  await expect(page.locator('select[data-t="0"][data-r="0"][data-k="mode"]')).toBeFocused();
});

test('adds a species by name', async ({ page }) => {
  await ready(page);
  await page.locator('#add').click();
  await page.locator('[data-k="speciesName"]').nth(1).fill('Medicham');
  await expect(page.locator('.card h3').nth(1)).toHaveText('Medicham');
  await expect(page.locator('.piece > code').first()).toContainText('308', { timeout: 45_000 });
});

test('follows the device color scheme and the manual theme choice', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await ready(page);
  const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(await bg()).toBe('rgb(26, 26, 25)');
  await page.locator('#theme').selectOption('light');
  expect(await bg()).toBe('rgb(255, 255, 255)');
  await page.reload();
  await expect(page.locator('#theme')).toHaveValue('light');
  expect(await bg()).toBe('rgb(255, 255, 255)');
});

test('restores settings from a share link', async ({ page }) => {
  await ready(page);
  const first = page.url();
  await page.locator('input[data-k="topN"]').first().fill('7');
  await expect.poll(() => page.url()).not.toBe(first); // saved after a short typing pause
  const url = page.url();
  const other = await page.context().newPage();
  await other.goto(url);
  await expect(other.locator('input[data-k="topN"]').first()).toHaveValue('7');
});

test('fits a phone screen without sideways scrolling', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone layout only');
  await ready(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  const width = await page.locator('[data-copy="0"]').evaluate((b) => b.getBoundingClientRect().width);
  expect(width).toBeGreaterThan(280);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.locator('#bar')).toBeVisible();
  await expect(page.locator('#bar-go')).toHaveText('Jump to strings ↓');
  await page.locator('#bar-go').click();
  await expect(page.locator('#bar')).toBeHidden();
  await expect.poll(() => page.locator('#result').evaluate((r) => Math.round(r.getBoundingClientRect().top))).toBeLessThan(40);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(page.locator('#bar-go')).toHaveText('Jump to strings ↑');
});

test('the jump button points the right way after a fling past the strings', async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 700 });
  await ready(page);
  // One instant jump from below the strings to the top never shows them, so the visibility observer alone stays silent.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(page.locator('#bar-go')).toHaveText('Jump to strings ↑');
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.locator('#bar-go')).toHaveText('Jump to strings ↓');
});

test('without background workers, the page downloads the builder and computes on its own', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(window, 'Worker', { value: undefined }); });
  await ready(page);
  await expect(page.locator('html')).toHaveAttribute('data-engine', 'inline');
  await expect(page.locator('#result .ok')).toContainText('Checked: no keeper under its CP cap is selected.');
});

test('long names without spaces wrap instead of widening the page', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone layout only');
  await ready(page);
  const name = page.locator('#setup-name').first();
  if (await name.isVisible()) { await name.fill('W'.repeat(60)); await name.press('Tab'); }
  await page.locator('[data-k="speciesName"]').first().fill('Galarian Darmanitan Zen');
  await page.locator('[data-k="speciesName"]').first().press('Tab');
  await page.locator('[data-k="topN"]').first().fill('7'); // saves the setup under the long name
  await page.waitForTimeout(800);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});


test('a keyboard that composes English words, as many on Android do, still gets suggestions', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'only Chromium lets a test compose words');
  await openPicked(page);
  const box = page.locator('#sp-0'), list = page.locator(`#${await box.getAttribute('aria-controls')}`);
  await box.click();
  await expect(list).toBeVisible(); // for the name that is there
  const keyboard = await context.newCDPSession(page);
  for (const text of ['t', 'tr', 'tre']) await keyboard.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length });
  await expect(list.locator('li').first()).toContainText('Treecko');
  await list.locator('li').first().click();
  await expect(box).toHaveValue('Treecko');
  await expect(list).toBeHidden();
  await expect(page.locator('.card h3').first()).toHaveText('Treecko');
});
