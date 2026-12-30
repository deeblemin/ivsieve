// Nothing moves or changes size under the finger, or beside it, when something is tapped, chosen or typed.
import { expect, test, type Page } from '@playwright/test';
import { openPicked } from './open';

const link = (settings: object) => `/#s=5.${Buffer.from(JSON.stringify(settings)).toString('base64url')}`;
const SWAMPERT = link({ t: [{ species: 'swampert' }] });

async function open(page: Page, at: string, size: { width: number; height: number }) {
  await page.setViewportSize(size);
  if (at === '/') await openPicked(page); else await page.goto(at);
  await expect(page.locator('#result .copy').first()).toBeVisible({ timeout: 45_000 });
  // Safari doesn't keep the page in place by itself when something above changes. Without that here too, the page has to.
  await page.addStyleTag({ content: '*{overflow-anchor:none!important}' });
}
/** Watches where these are on the screen in every frame, from before `act` until the new strings are there. Returns what moved or
 * changed size, in pixels (x, y, width, height; `places`: which of these count).
 * A pixel is let pass: Safari can only scroll by whole ones, and what is on the page has places in between. */
async function moved(page: Page, watch: string, act: () => Promise<unknown>, places = [0, 1, 2, 3]): Promise<string[]> {
  await page.evaluate((s) => {
    const w = window as unknown as { on: boolean; far: Map<Element, number[]> };
    const all = [...document.querySelectorAll(s)].filter((e) => e.getBoundingClientRect().height > 0);
    const box = (e: Element) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; };
    const was = new Map(all.map((e) => [e, box(e)]));
    w.on = true; w.far = new Map(all.map((e) => [e, [0, 0, 0, 0]]));
    const look = () => {
      for (const [e, far] of w.far) if (e.isConnected) box(e).forEach((v, k) => { far[k] = Math.max(far[k], Math.abs(v - was.get(e)![k])); });
      if (w.on) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  }, watch);
  await act();
  await page.waitForTimeout(500);
  await expect(page.locator('#result.busy, #result.stale')).toHaveCount(0, { timeout: 45_000 });
  await page.waitForTimeout(100);
  return page.evaluate((ks) => {
    const w = window as unknown as { on: boolean; far: Map<Element, number[]> };
    w.on = false;
    return [...w.far].filter(([, far]) => ks.some((k) => far[k] >= 1.5)).map(([e, far]) => `${e.id || e.textContent!.trim().slice(0, 30) || e.getAttribute('data-k')}: ${far.map(Math.round)}`);
  }, places);
}
const middle = (page: Page, s: string) => page.locator(s).first().evaluate((e) => e.scrollIntoView({ block: 'center' }));

for (const [name, size] of [['a phone', { width: 393, height: 850 }], ['a small phone', { width: 320, height: 640 }], ['a desktop', { width: 1280, height: 800 }]] as const) {
  test(`${name}: the league buttons, and what is around them, stay put whichever are chosen`, async ({ page }) => {
    await open(page, '/', size); // Azumarill, which can't reach the Ultra League cap: what is said of that comes in below them
    await middle(page, '.leagues');
    // The only one on can't go off. The line below says so, in the room it had. (force: Playwright won't click what is marked as disabled, players do.)
    expect(await moved(page, '#sp-0, .leagues, .leagues *, [data-k=family]', () => page.locator('[data-league=great]').click({ force: true }))).toEqual([]);
    await expect(page.locator('.leagues .hint')).toHaveText('Great League is the only one on, so it stays on until you tap another.');
    for (const league of ['ultra', 'little', 'master', 'great', 'ultra']) {
      expect(await moved(page, '#sp-0, .leagues, .leagues *, [data-k=family]', () => page.locator(`[data-league=${league}]`).click()), league).toEqual([]);
    }
  });

  test(`${name}: what is tapped stays put when something further up comes or goes`, async ({ page }) => {
    await open(page, SWAMPERT, size);
    for (const s of ['[data-days]', '#o-shadows', '#setup-manage > summary', '.how-steps > summary']) {
      await middle(page, s);
      expect(await moved(page, s, () => (s === '#o-shadows' ? page.locator(s).selectOption('both') : page.locator(s).click())), s).toEqual([]);
    }
    // A second card brings a row of buttons in above the first.
    await middle(page, '[data-evo-add]');
    expect(await moved(page, '.evo-adds', () => page.locator('[data-evo-add]').first().click(), [1])).toEqual([]);
  });

  test(`${name}: the first change to a link's settings, which saves them, moves nothing`, async ({ page }) => {
    await open(page, '/', size);
    await page.locator('[data-k=topN]').fill('90'); // now there are setups of one's own, so a link isn't saved as it opens
    await page.waitForTimeout(500);
    await page.goto('about:blank');
    await open(page, SWAMPERT, size);
    await expect(page.locator('#shared-keep')).toBeVisible();
    await middle(page, '[data-league=ultra]');
    expect(await moved(page, '.leagues, .leagues *', () => page.locator('[data-league=ultra]').click())).toEqual([]);
    await expect(page.locator('#shared-keep')).toHaveCount(0);
  });

  test(`${name}: choosing what to keep doesn't resize the choice`, async ({ page }) => {
    await open(page, SWAMPERT, size);
    await middle(page, '[data-k=mode]');
    expect(await moved(page, '[data-k=mode], .rhead', () => page.locator('[data-k=mode]').selectOption('stats'))).toEqual([]);
    await middle(page, '#o-len');
    expect(await moved(page, '#o-len', () => page.locator('#o-len').selectOption('custom'))).toEqual([]);
  });

  test(`${name}: emptying a field and typing in it again moves nothing`, async ({ page }) => {
    await open(page, SWAMPERT, size);
    const many = page.locator('[data-k=topN]');
    await middle(page, '[data-k=topN]');
    expect(await moved(page, '.rule *', async () => { await many.fill(''); await page.waitForTimeout(500); await many.fill('50'); })).toEqual([]);
    // Left empty, it does say what is missing.
    await many.fill('');
    await many.press('Tab');
    await expect(page.locator('.field-err')).toBeVisible();
    await many.fill('50');
    await expect(page.locator('.field-err')).toBeHidden(); // gone before anything is measured again
    const days = page.locator('#o-days');
    await middle(page, '#o-days');
    expect(await moved(page, '#o-days, #o-fresh, #o-shadows', () => days.fill('3'))).toEqual([]);
  });

  test(`${name}: the strings and the bar stay put while new strings are made`, async ({ page }) => {
    await open(page, SWAMPERT, size);
    await page.evaluate(() => scrollTo(0, 0));
    expect(await moved(page, '#bar, .facts, #result .ok', () => page.locator('[data-k=topN]').evaluate((e: HTMLInputElement) => { e.value = '90'; e.dispatchEvent(new Event('input', { bubbles: true })); }))).toEqual([]);
  });
}

test('boxes above each other keep a gap between them, at any width', async ({ page }) => {
  for (const width of [360, 768, 960, 1280, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await openPicked(page);
    await expect(page.locator('#result .copy').first()).toBeVisible({ timeout: 45_000 });
    const tight = await page.evaluate(() => {
      const all = ['.card', '#add', '#session', '#keep', '#result', '#opts', '#faq'].map((s) => ({ s, r: document.querySelector(s)!.getBoundingClientRect() }));
      return all.flatMap((a) => all.filter((b) => b !== a && b.r.top >= a.r.bottom - 1 && b.r.top < a.r.bottom + 6 && a.r.left < b.r.right && b.r.left < a.r.right).map((b) => `${a.s} / ${b.s}: ${b.r.top - a.r.bottom}`));
    });
    expect(tight, `${width} px wide`).toEqual([]);
  }
});

test('boxes above each other line up at both edges, at any width', async ({ page }) => {
  for (const width of [320, 411, 480, 481, 768]) {
    await page.setViewportSize({ width, height: 900 });
    await openPicked(page);
    await expect(page.locator('#result .copy').first()).toBeVisible({ timeout: 45_000 });
    const edges = await page.evaluate(() => ['.card', '#add', '#session', '#keep', '.piece', '#opts'].map((s) => {
      const r = document.querySelector(s)!.getBoundingClientRect();
      return `${Math.round(r.left)} to ${Math.round(r.right)}`;
    }));
    expect([...new Set(edges)], `${width} px wide`).toHaveLength(1);
    // The frame around the open list of setups is wider than what is in it, but stays on the screen.
    await page.locator('#setup-manage > summary').click();
    expect(await page.locator('#setup-manage').evaluate((e) => e.getBoundingClientRect().left), `${width} px wide`).toBeGreaterThanOrEqual(0);
  }
});

/** A small phone, with what the browser does by itself about things that move switched off, as in Safari. */
async function smallPhone(page: Page, settings: object) {
  await page.setViewportSize({ width: 375, height: 548 });
  await page.goto(link(settings));
  await expect(page.locator('#result button').first()).toBeVisible({ timeout: 45_000 });
  await page.addStyleTag({ content: '*{overflow-anchor:none!important}' });
}
for (const [species, answer] of [['kirlia', '[data-evo-ok]'], ['kirlia', '[data-evo-to]'], ['eevee', '[data-evo-all]']]) {
  test(`answering the question where the strings go shows the strings: ${species}, ${answer}`, async ({ page }) => {
    await smallPhone(page, { t: [{ species }] });
    await middle(page, `#result ${answer}`);
    await page.locator(`#result ${answer}`).first().click();
    await expect(page.locator('#result .copy').first()).toBeVisible({ timeout: 45_000 });
    await page.waitForTimeout(300);
    // The button is gone by the time the strings are ready. They came in above what was then in the middle of the screen, out of sight.
    await expect(page.locator('#result .facts')).toBeInViewport();
  });
}

test('“Copied ✓” is on the screen after the question about tags, however tall that is', async ({ page }) => {
  await smallPhone(page, { t: [{ species: 'swampert' }] });
  await page.locator('[data-copy="0"]').click();
  await page.locator('[data-tags-ok]').click();
  await expect(page.locator('[data-copy="0"]')).toBeInViewport({ ratio: 1 });
});

test('a button pressed right after typing is heard, though leaving the field changes the page', async ({ page }) => {
  await open(page, SWAMPERT, { width: 1280, height: 800 });
  await page.locator('.guards-box > summary').click();
  const language = page.locator('.lang-box > summary');
  await middle(page, '#o-extra');
  await page.locator('#o-extra').pressSequentially('!shiny');
  const at = (await language.boundingBox())!;
  expect(at.y + at.height).toBeLessThan(800); // both are on the screen, or this shows nothing
  await page.mouse.move(at.x + 40, at.y + at.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(150); // as long as a press takes: Playwright's own click lets go at once
  await page.mouse.up();
  await expect(page.locator('.lang-box')).toHaveAttribute('open', '');
});

test('the ✓ of a chosen button is clear of its words, at any width', async ({ page }) => {
  for (const width of [320, 360, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(`/?${width}${link({ t: [{ species: 'swampert', r: [{ league: 'little' }, {}, { league: 'ultra' }, { league: 'master' }] }] }).slice(1)}`); // another address each time, so that it opens anew
    await expect(page.locator('#result .copy').first()).toBeVisible({ timeout: 45_000 });
    await page.locator('#sp-0').fill('shadow swampert');
    await page.locator('#sp-0').press('Enter');
    await expect(page.locator('[data-shadows]').first()).toBeVisible();
    const touching = await page.evaluate(() => [...document.querySelectorAll('button[aria-pressed]')].filter((b) => {
      const words = document.createRange();
      words.selectNodeContents(b);
      const mark = b.appendChild(Object.assign(document.createElement('span'), { textContent: '✓' })), wide = mark.getBoundingClientRect().width;
      mark.remove();
      return words.getBoundingClientRect().left < b.getBoundingClientRect().left + 1 + 8 + wide; // 8: its place in style.css
    }).map((b) => b.textContent));
    expect(touching, `${width} px wide`).toEqual([]);
  }
});
