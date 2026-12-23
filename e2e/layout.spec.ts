// The page holds still while it loads, and nothing the player tabs to hides behind the bottom bar, at any zoom.
import { expect, test } from '@playwright/test';

test('the first load barely moves anything', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { shift: number };
    w.shift = 0;
    new PerformanceObserver((l) => { for (const e of l.getEntries()) w.shift += (e as unknown as { value: number }).value; }).observe({ type: 'layout-shift', buffered: true });
  });
  await page.goto('/');
  await page.waitForSelector('[data-copy]');
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => (window as unknown as { shift: number }).shift)).toBeLessThan(0.1); // it was 0.54
  await expect(page.locator('#add')).toBeEnabled();
  await expect(page.locator('#theme')).toBeEnabled();
});

for (const [name, width, height] of [['a phone', 390, 780], ['a laptop at 150%', 853, 480], ['a phone at 200%', 195, 390]] as const) {
  test(`the bar leaves room for its text and for the keyboard's place: ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.waitForSelector('[data-copy]');
    const bar = await page.evaluate(() => {
      const r = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      const t = r('#bar-text'), b = r('#bar-go');
      return { share: r('#bar').height / innerHeight, overlap: t.right > b.left + 1 && t.bottom > b.top + 1, wide: document.documentElement.scrollWidth > innerWidth };
    });
    expect(bar.overlap).toBe(false);
    expect(bar.wide).toBe(false);
    expect(bar.share).toBeLessThan(0.34);
    const hidden: string[] = [];
    for (let i = 0; i < 45; i++) {
      await page.keyboard.press('Tab');
      const at = await page.evaluate(() => {
        const e = document.activeElement!, b = document.querySelector('#bar')!;
        if (e === document.body || b.contains(e)) return null;
        const a = e.getBoundingClientRect(), c = b.getBoundingClientRect();
        return Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > a.height / 2 ? e.id || e.textContent!.trim().slice(0, 30) : null;
      });
      if (at) hidden.push(at);
    }
    expect(hidden).toEqual([]);
  });
}
