// Setups for all species in real browsers, with the real rankings and strings: they are built and checked, can be copied, and nothing
// moves under the finger. What each choice means is tested in test/unit/all-wants.test.ts and test/ui/all-species.test.ts.
import { expect, test, type Page } from '@playwright/test';
import { openPicked, toPicked } from './open';

const SLOW = { timeout: 60_000 };
const ready = async (page: Page) => { await page.waitForTimeout(400); await expect(page.locator('#result.busy, #result.stale')).toHaveCount(0, SLOW); };
const link = (all: object, more: object = {}) => `/#s=6.${Buffer.from(JSON.stringify({ all, catchDays: 30, ...more })).toString('base64url')}`;
function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
}

test('switching to all species gives strings for hundreds of them, checked, and going back gives the setup from before', async ({ page, context, browserName }) => {
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const errors = watchErrors(page);
  await openPicked(page);
  await expect(page.locator('.piece code').first()).toBeVisible(SLOW);
  await ready(page);
  const before = await page.locator('.piece code').first().textContent();
  await page.locator('input[name=kind][value=all]').check();
  await expect(page.locator('.piece')).toHaveCount(6, SLOW);
  await ready(page);
  await expect(page.locator('#result .ok')).toContainText('Checked: no keeper under its CP cap is selected.');
  for (const text of await page.locator('.piece > code').allTextContents()) { expect(text.length).toBeLessThanOrEqual(5000); expect(text).toContain('&age0-29&'); expect(text).toContain('&!shiny&'); }
  const button = page.locator('[data-copy="0"]');
  await button.click();
  await page.getByRole('button', { name: 'No such tag: copy' }).click();
  await expect(button).toContainText('Copied paste 1 ✓');
  if (browserName === 'chromium') expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await page.locator('.piece > code').first().textContent());
  await page.reload();
  await expect(page.locator('.piece')).toHaveCount(6, SLOW);
  await page.locator('input[name=kind][value=picked]').check();
  await expect(page.locator('.piece code').first()).toHaveText(before!, SLOW);
  expect(errors).toEqual([]);
});

test.describe('on a slow connection', () => {
  test.use({ serviceWorkers: 'block' }); // or it answers from its cache
  test('going to picked species while the part for all species still loads, on a first visit or after a tap, stays there', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'one engine is enough for the routing');
    let go = () => {};
    const held = new Promise<void>((r) => { go = r; });
    await page.route(/\/assets\/(view|rankings)-/, async (route) => { await held; await route.continue(); });
    await page.goto('/');
    await expect(page.locator('#kind-hint')).toHaveText('Loading…');
    await toPicked(page);
    await expect(page.locator('.piece code').first()).toBeVisible(SLOW);
    await page.locator('input[name=kind][value=all]').check();
    await expect(page.locator('#kind-hint')).toHaveText('Loading…');
    await page.locator('input[name=kind][value=picked]').check();
    await expect(page.locator('#kind-hint')).toContainText('For a few species');
    go();
    await page.waitForTimeout(1000);
    await expect(page.locator('#pvp-h')).toHaveCount(0);
    await expect(page.locator('input[name=kind][value=picked]')).toBeChecked();
  });
});

test('a species is looked up while setting the rules, before the strings are ready, and becomes an exception', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  const box = page.getByRole('combobox', { name: "See what's kept for a species" });
  await box.click();
  await page.keyboard.type('marill');
  await page.locator('#rule-l [role=option]').first().click();
  await expect(page.locator('#rule-out')).toContainText(/As Azumarill\s*Great League: best 100/);
  await page.getByRole('button', { name: 'Check its IVs' }).click({ timeout: 5000 });
  await expect(page.locator('.piece')).toHaveCount(6, SLOW);
  await ready(page);
  await page.getByRole('button', { name: 'Check its IVs' }).click();
  await expect(page.locator('#look-iv')).toBeInViewport();
  for (const [k, v] of ['0', '15', '15'].entries()) await page.locator(`[data-look-iv="${k}"]`).fill(v);
  await expect(page.locator('#look-says')).toContainText('0/15/15 is a keeper');
  await page.getByRole('button', { name: 'Make an exception for Azumarill' }).first().click();
  await expect(page.locator('#card-h-0')).toHaveText('Azumarill');
  await expect(page.locator('#card-h-0')).toBeInViewport();
  await expect(box).toHaveValue('');
  await ready(page);
  await expect(page.locator('#result .ok')).toBeVisible();
  // With a long answer on screen, the new card is above it: its box still comes into view.
  await box.fill('Eevee');
  await page.getByRole('button', { name: '+ Add an exception' }).click();
  await expect(page.locator('#sp-1')).toBeFocused();
  await expect(page.locator('#sp-1')).toBeInViewport();
  expect(errors).toEqual([]);
});

test('100,000 characters take one paste, which is copied whole', async ({ page, context, browserName }) => {
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(link({}));
  await expect(page.locator('.piece')).toHaveCount(6, SLOW);
  await page.locator('#o-len').selectOption('100000');
  await expect(page.locator('.piece')).toHaveCount(1, SLOW);
  await ready(page);
  await expect(page.locator('#result .ok')).toBeVisible();
  const text = (await page.locator('.piece > code').textContent())!;
  expect(text.length).toBeGreaterThan(90_000);
  expect(text.length).toBeLessThanOrEqual(100_000);
  await page.locator('[data-copy="0"]').click();
  await page.getByRole('button', { name: 'No such tag: copy' }).click();
  await expect(page.locator('[data-copy="0"]')).toContainText('Copied');
  if (browserName === 'chromium') expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(text);
});

test('a player with no PvP gets strings that keep nothing for it, and one league alone works', async ({ page }) => {
  await page.goto(link({}));
  await expect(page.locator('.piece')).toHaveCount(6, SLOW);
  await page.locator('#no-pvp').click();
  await expect(page.locator('#before')).toContainText('None are kept for PvP', SLOW);
  await ready(page);
  await expect(page.locator('.piece')).toHaveCount(1);
  await page.locator('[data-all-league=great]').click();
  await expect(page.locator('#all-says')).toContainText('top 100 species of Great League');
  await ready(page);
  await expect(page.locator('#result .ok')).toBeVisible();
  await expect(page.locator('#before')).not.toContainText('None are kept for PvP');
});

for (const [name, size] of [['a phone', { width: 393, height: 850 }], ['a small phone', { width: 320, height: 640 }], ['a desktop', { width: 1280, height: 800 }]] as const) {
  test(`${name}: what is tapped, and what is beside it, stays put`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize(size);
    const steps: [string, string, (() => Promise<unknown>)?][] = [
      ['[data-all-league=little]', '#pvp-h, .leagues, [data-all-league], #no-pvp'],
      ['[data-all-league=little]', '#pvp-h, .leagues, [data-all-league], #no-pvp'],
      ['#no-pvp', '#pvp-h, .leagues, [data-all-league], #no-pvp'],
      ['[data-all-league=great]', '#pvp-h, .leagues, [data-all-league], #no-pvp'],
      ['#all-amount', '#all-amount, [data-all-league]', () => page.locator('#all-amount').selectOption('fewer')],
      ['#all-own > summary', '#all-own > summary'],
      ['[data-all-own=top]', '[data-all-own]', () => page.locator('[data-all-own=top]').fill('40')],
      ['#all-cups > summary', '#all-cups > summary'],
      ['[data-all-cup]', '#all-cups label'],
      ['#all-megas', '#all-megas'],
      // From here on for a player with no PvP, as those strings are ready at once.
      ['no PvP', ''],
      ['.exc [data-toggle]', '.exc [data-toggle="0"]'],
      ['[data-ex-how="0|none"]', '[data-ex-how]'],
      ['[data-ex-how="0|leave"]', '[data-ex-how]'],
      ['[data-ex-how="0|rules"]', '[data-ex-how]'],
      ['[data-ex-stars]', '[data-ex-stars]', () => page.locator('[data-ex-stars]').selectOption('true')],
      ['.exc [data-toggle]', '.exc [data-toggle="0"]'],
      ['#add', '.exc-row'],
      ['#rule-sp', '#rule-sp, .exc-row', () => page.locator('#rule-sp').fill('Marill')],
      ['#keep summary', '#keep summary'],
      ['#all-raid', '#all-raid', () => page.locator('#all-raid').selectOption('15')],
      ['#all-raid-attack', '#all-raid, #all-raid-attack'],
      ['[data-all-special=legendary]', '[data-all-special]'],
      ['#rest > summary', '#rest > summary'],
      ['#look-sp', '#look-sp', () => page.locator('#look-sp').fill('Marill')],
      ['[data-look-iv="0"]', '[data-look-iv]', async () => { for (const [k, v] of ['0', '15', '15'].entries()) await page.locator(`[data-look-iv="${k}"]`).fill(v); }],
      ['input[name=kind][value=picked]', '#kind label'],
      ['input[name=kind][value=all]', '#kind label'],
    ];
    const moved: string[] = [];
    const open = async (all: object) => {
      await page.goto('about:blank');
      await page.goto(link(all, { x: [[['azumarill', 'medicham'], {}]] }));
      await expect(page.locator('#result .copy').first()).toBeVisible(SLOW);
      // Safari doesn't keep the page in place by itself when something above changes. Without that here too, the page has to.
      await page.addStyleTag({ content: '*{overflow-anchor:none!important}' });
    };
    await open({});
    for (const [tap, watch, act] of steps) {
      if (!watch) { await open({ leagues: [] }); continue; }
      await page.locator(tap).first().evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await page.evaluate((s) => {
        const w = window as unknown as { far: Map<Element, number[]> };
        const box = (e: Element) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; };
        const was = new Map([...document.querySelectorAll(s)].filter((e) => e.getBoundingClientRect().height > 0).map((e) => [e, box(e)]));
        const mine = w.far = new Map([...was.keys()].map((e) => [e, [0, 0, 0, 0]])); // a new one stops the watch before
        const look = () => { for (const [e, far] of mine) if (e.isConnected) box(e).forEach((v, k) => { far[k] = Math.max(far[k], Math.abs(v - was.get(e)![k])); }); if (w.far === mine) requestAnimationFrame(look); };
        requestAnimationFrame(look);
      }, watch);
      await (act ? act() : page.locator(tap).first().click());
      await ready(page);
      moved.push(...await page.evaluate((t) => {
        const w = window as unknown as { far: Map<Element, number[]> };
        const far = w.far;
        w.far = new Map();
        return [...far].filter(([, far]) => far.some((v) => v >= 1.5)).map(([e, far]) => `${t}: ${e.id || e.textContent!.trim().slice(0, 25)} by ${far.map(Math.round)}`);
      }, tap));
    }
    expect(moved).toEqual([]);
  });
}
