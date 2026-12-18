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

test('the policy lets the visit counter load and report, and nothing else from outside', async ({ page, browserName }) => {
  // Every engine reports what the policy blocks as a securitypolicyviolation event; collect them from the start.
  await page.addInitScript(() => {
    const w = window as unknown as { __blocked: string[] };
    w.__blocked = [];
    document.addEventListener('securitypolicyviolation', (e) => { w.__blocked.push(`${e.effectiveDirective} ${e.blockedURI}`); });
  });
  const reported: string[] = [];
  await page.route('**/*', async (route) => {
    const url = route.request().url();
    if (url.startsWith('https://static.cloudflareinsights.com/')) {
      // A stand-in for Cloudflare's script (no real network in tests): it runs, then reports the way the real one does.
      return route.fulfill({ contentType: 'text/javascript', body: "window.__ran = true; fetch('https://cloudflareinsights.com/cdn-cgi/rum', { method: 'POST', body: '{}' }).finally(() => { window.__sent = true; });" });
    }
    if (url.startsWith('https://cloudflareinsights.com/')) { reported.push(url); return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } }); }
    if (url.startsWith('https://example.com/')) return route.fulfill({ contentType: 'text/javascript', body: 'window.__outside = true;' });
    const res = await route.fetch();
    await route.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': csp } });
  });
  await page.goto('/');
  await expect(page.locator('[data-copy="0"]')).toBeVisible({ timeout: 30_000 });
  const flag = (name: string) => page.evaluate((n) => (window as unknown as Record<string, unknown>)[n] === true, name);
  const blocked = () => page.evaluate(() => (window as unknown as { __blocked: string[] }).__blocked.join(' | '));

  // The policy is checked before anything loads, so violations are the engine-independent signal. (WebKit under
  // Playwright never finishes loading a routed cross-origin script, so whether it ran is checked only where it does.)
  await page.evaluate(() => {
    const s = document.createElement('script'); s.src = 'https://static.cloudflareinsights.com/beacon.min.js'; document.head.append(s);
    fetch('https://cloudflareinsights.com/cdn-cgi/rum', { method: 'POST', body: '{}' }).catch(() => undefined);
  });
  // A refused load is reported within milliseconds (see the example.com checks below); give it ample time.
  await page.waitForTimeout(1500);
  expect(await blocked()).not.toContain('cloudflareinsights'); // neither the script nor its report was refused
  if (browserName !== 'webkit') {
    await expect.poll(() => flag('__ran')).toBe(true); // it loaded and ran
    await expect.poll(() => flag('__sent')).toBe(true);
    expect(reported.length).toBeGreaterThan(0);
  }

  await page.evaluate(() => { const s = document.createElement('script'); s.src = 'https://example.com/x.js'; document.head.append(s); });
  await expect.poll(blocked).toContain('example.com');
  expect(await flag('__outside')).toBe(false);
  await page.evaluate(() => fetch('https://example.com/collect', { method: 'POST', body: '{}' }).catch(() => undefined));
  await expect.poll(blocked).toMatch(/connect-src https:\/\/example\.com/);
  // Where the browser lets the test see them (all but WebKit), the reports really went out.
  for (const r of reported) expect(r).toContain('/cdn-cgi/rum');
});
