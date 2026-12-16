import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

// vite preview doesn't apply public/_headers, so add the production CSP to the page here and check nothing is blocked.
const csp = /Content-Security-Policy: (.*)/.exec(readFileSync('public/_headers', 'utf8'))![1].replace('; upgrade-insecure-requests', '');

test('works under the production Content-Security-Policy', async ({ page }) => {
  const blocked: string[] = [];
  page.on('console', (m) => { if (/Content.Security.Policy|Refused to/i.test(m.text())) blocked.push(m.text()); });
  await page.route('**/*', async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': csp } });
  });
  await page.goto('/');
  await expect(page.locator('[data-copy="0"]')).toBeVisible({ timeout: 30_000 });
  expect(blocked).toEqual([]);
});
