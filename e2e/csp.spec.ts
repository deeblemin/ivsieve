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

test('the policy lets the visit counter load and report, and nothing else from outside', async ({ page }) => {
  const blocked: string[] = [];
  const reported: string[] = [];
  page.on('console', (m) => { if (/Content.Security.Policy|Refused to/i.test(m.text())) blocked.push(m.text()); });
  await page.route('**/*', async (route) => {
    const url = route.request().url();
    if (url.startsWith('https://static.cloudflareinsights.com/')) {
      // a stand-in for Cloudflare's script (no real network in tests): it reports the way the real one does
      return route.fulfill({ contentType: 'text/javascript', body: "fetch('https://cloudflareinsights.com/cdn-cgi/rum', { method: 'POST', body: '{}' });" });
    }
    if (url.startsWith('https://cloudflareinsights.com/')) { reported.push(url); return route.fulfill({ status: 204 }); }
    const res = await route.fetch();
    await route.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': csp } });
  });
  await page.goto('/');
  await expect(page.locator('[data-copy="0"]')).toBeVisible({ timeout: 30_000 });
  await page.evaluate(() => { const s = document.createElement('script'); s.src = 'https://static.cloudflareinsights.com/beacon.min.js'; document.head.append(s); });
  await expect.poll(() => reported.length).toBe(1);
  await page.evaluate(() => { const s = document.createElement('script'); s.src = 'https://example.com/x.js'; document.head.append(s); });
  await expect.poll(() => blocked.length).toBeGreaterThan(0);
  expect(blocked.join(' ')).toContain('example.com');
  expect(blocked.join(' ')).not.toMatch(/'https:\/\/(static\.)?cloudflareinsights/); // only the directive text names it
});
