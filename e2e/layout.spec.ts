// The page holds still while it loads, and nothing the player tabs to hides behind the bottom bar, at any zoom.
import { expect, test } from '@playwright/test';
import { openPicked } from './open';

for (const kind of ['all', 'picked']) for (const late of [false, true]) test(`the first load barely moves anything${late ? ', nor do fonts that arrive late' : ''}: ${kind}`, async ({ page }) => {
  if (late) {
    await page.route('**/*.woff2', async (route) => { await new Promise((r) => setTimeout(r, 1500)); await route.continue(); });
    // A device whose own font is much wider than the page's: swapping them would move everything.
    await page.route('**/*.css', async (route) => {
      const res = await route.fetch();
      await route.fulfill({ response: res, body: `${(await res.text()).replaceAll('system-ui', 'wide-one')}@font-face{font-family:wide-one;src:local("DejaVu Sans"),local("Verdana"),local("Liberation Sans")}` });
    });
  }
  if (kind === 'picked') { await openPicked(page); await page.waitForSelector('[data-copy]'); } // reloaded below, it opens there
  await page.addInitScript(() => {
    const w = window as unknown as { shift: number };
    w.shift = 0;
    new PerformanceObserver((l) => { for (const e of l.getEntries()) w.shift += (e as unknown as { value: number }).value; }).observe({ type: 'layout-shift', buffered: true });
  });
  if (kind === 'picked') await page.reload(); else await page.goto('/');
  await page.waitForSelector('[data-copy]');
  await expect(page.locator(`input[name=kind][value=${kind}]`)).toBeChecked();
  await page.waitForTimeout(late ? 2000 : 300);
  expect(await page.evaluate(() => (window as unknown as { shift: number }).shift)).toBeLessThan(0.1); // it was 0.54
  if (kind === 'picked') await expect(page.locator('#add')).toBeEnabled();
  await expect(page.locator('#theme')).toBeEnabled();
});

for (const [name, width, height] of [['a phone', 390, 780], ['a laptop at 150%', 853, 480], ['a phone at 200%', 195, 390]] as const) {
  test(`the bar leaves room for its text and for the keyboard's place: ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openPicked(page);
    await page.waitForSelector('[data-copy]');
    const bar = await page.evaluate(() => {
      const r = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      const t = r('#bar-text'), b = r('#bar-go');
      return { share: r('#bar').height / innerHeight, overlap: t.right > b.left + 1 && t.bottom > b.top + 1, wide: document.documentElement.scrollWidth > innerWidth };
    });
    expect(bar.overlap).toBe(false);
    expect(bar.wide).toBe(false);
    expect(bar.share).toBeLessThan(0.34);
    // Whatever font the device has: with much wider letters, words wrap rather than widen the page.
    const wide = await page.addStyleTag({ content: '*{letter-spacing:.12em!important}' });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await wide.evaluate((x) => (x as Element).remove());
    const hidden: string[] = [];
    for (let i = 0; i < 45; i++) {
      await page.keyboard.press('Tab');
      const covered = () => page.evaluate(() => {
        const e = document.activeElement!, b = document.querySelector('#bar')!;
        if (e === document.body || b.contains(e)) return null;
        const a = e.getBoundingClientRect(), c = b.getBoundingClientRect();
        return Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > a.height / 2 ? e.id || e.textContent!.trim().slice(0, 30) : null;
      });
      let at = await covered();
      for (let k = 0; at && k < 10; k++) { await page.waitForTimeout(50); at = await covered(); } // Safari scrolls to it a moment later
      if (at) hidden.push(at);
    }
    expect(hidden).toEqual([]);
  });
}

test("on a tablet on its side, the strings' column ends above the bar: its last lines can be reached without scrolling the rest", async ({ page }) => {
  await page.setViewportSize({ width: 1133, height: 530 });
  await page.goto('/');
  await page.waitForSelector('[data-copy]');
  await page.evaluate(() => scrollTo(0, 900));
  const ends = () => page.evaluate(() => {
    const r = document.querySelector('#result')!, bar = document.querySelector('#bar')!.getBoundingClientRect();
    r.scrollTop = r.scrollHeight;
    return { bar: bar.height > 0, covered: Math.round(r.lastElementChild!.getBoundingClientRect().bottom - bar.top) > 0 };
  });
  await expect.poll(ends).toEqual({ bar: true, covered: false });
  await expect(page.locator('#bar-go')).toHaveText('Jump to strings ↑'); // the first Copy button is further up in the column
  await page.locator('#bar-go').click();
  await expect(page.locator('#bar')).toBeHidden();
});

for (const lang of ['german', 'thai', 'hindi']) for (const width of [195, 300, 320, 359, 390]) test(`what the keyboard reaches stops above the bar, however tall its text makes it: ${width} px wide, ${lang}`, async ({ page }) => {
  await page.setViewportSize({ width, height: 640 });
  await openPicked(page);
  await page.waitForSelector('[data-copy]');
  await page.locator('#o-lang').evaluate((e: HTMLSelectElement, l) => { e.value = l; e.dispatchEvent(new Event('input', { bubbles: true })); }, lang); // the longest text it has: words to check first
  await expect(page.locator('#bar-text')).toContainText(/words/i);
  const { bar, room } = await page.evaluate(() => {
    document.querySelector('#bar')!.classList.remove('away');
    return { bar: document.querySelector('#bar')!.getBoundingClientRect().height, room: parseFloat(getComputedStyle(document.documentElement).scrollPaddingBottom) };
  });
  expect(bar).toBeGreaterThan(40);
  expect(bar).toBeLessThanOrEqual(room);
});

for (const [size, text] of [['a phone', '100%'], ['a phone with large text', '150%']]) test(`boxes beside each other line up, however their labels wrap: ${size}`, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await openPicked(page);
  await expect(page.locator('.piece').first()).toBeVisible();
  await page.addStyleTag({ content: `label{font-size:calc(14px * ${parseInt(text) / 100})!important}` });
  const off = await page.evaluate(() => [...document.querySelectorAll('.grid')].flatMap((g) => {
    const boxes = [...g.querySelectorAll(':scope > label:not(.check)')].map((l) => ({ row: l.getBoundingClientRect(), box: l.querySelector('input,select')!.getBoundingClientRect(), name: l.firstChild!.textContent }));
    return boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => a.box.height && b.row.top < a.row.bottom && a.row.top < b.row.bottom && Math.abs(a.box.top - b.box.top) > 1).map((b) => `${a.name} / ${b.name}: ${a.box.top}+${a.box.height}, ${b.box.top}+${b.box.height}`));
  }));
  expect(off).toEqual([]);
});

test('a button in the note under the species box works by touch or mouse, though pressing it leaves the box', async ({ browser }) => {
  const page = await (await browser.newContext({ locale: 'de-DE' })).newPage();
  await openPicked(page);
  await expect(page.locator('.piece').first()).toBeVisible();
  await page.locator('#sp-0').fill('Impergator');
  await page.locator('[data-use-lang]').click();
  await expect(page.locator('#o-lang')).toHaveValue('german');
  await expect(page.locator('#sp-0')).toHaveValue(/^Impergator/);
  await expect(page.locator('#card-h-0')).toHaveText(/^Impergator/);
  await expect(page.locator('#shint-0')).toHaveText('');
});

for (const width of [170, 195, 320, 390, 1280]) test(`the Mega search: what “Why” opens is as wide as the note, and copying moves nothing: ${width} px wide`, async ({ page }) => {
  await page.setViewportSize({ width, height: 800 });
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {} } }));
  // The page's own font, however late: its taller lines matter where the button's words take two.
  await page.route('**/*.css', async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, body: (await res.text()).replaceAll('font-display:optional', 'font-display:block') });
  });
  await page.goto(`/#s=5.${Buffer.from(JSON.stringify({ t: [{ species: 'charizard' }] })).toString('base64url')}`);
  const button = page.locator('#two-megas [data-xcopy]'), why = page.locator('#two-megas summary');
  const boxes = () => page.evaluate(() => ['', ' [data-xcopy]', ' summary', ' details p', ' code'].map((s) => {
    const r = document.querySelector(`#two-megas${s}`)!.getBoundingClientRect();
    return { x: r.x, y: r.y + scrollY, width: r.width, bottom: r.bottom + scrollY };
  }));
  type Box = Awaited<ReturnType<typeof boxes>>[number];
  // How far anything moved or grew, in pixels. Firefox gives the same place with tiny differences once the page has scrolled.
  const moved = (from: Box[], to: Box[]) => Math.max(...from.flatMap((a, i) => (['x', 'y', 'width', 'bottom'] as const).map((k) => Math.abs(a[k] - to[i][k]))));
  await expect(button).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const [, , closed] = await boxes();
  await why.click();
  const open = await boxes(), [note, copy, summary, text, code] = open;
  expect(moved([closed], [summary])).toBeLessThan(0.1); // still under the finger that opened it
  for (const part of [text, code]) {
    expect(part.width).toBeGreaterThan(note.width - 20); // all but the note's border and padding
    expect(part.y).toBeGreaterThan(copy.bottom - 0.1);
  }
  await button.click();
  await expect(button).toHaveText('Copied ✓');
  expect(moved(open, await boxes())).toBeLessThan(0.1);
  await expect(button).toHaveText('Copy Mega search');
  expect(moved(open, await boxes())).toBeLessThan(0.1);
});

test('no sentence falls apart: words marked inside a label or row stay in its line', async ({ page }) => {
  // In a flex or grid box, every loose run of text beside an element becomes a box, on a line, of its own.
  await openPicked(page);
  await expect(page.locator('#result .copy').first()).toBeVisible();
  const broken = await page.evaluate(() => {
    for (const d of document.querySelectorAll('details')) d.open = true;
    return [...document.querySelectorAll('body *')].filter((e) => /flex|grid/.test(getComputedStyle(e).display)
      && [...e.childNodes].some((x) => x.nodeType === Node.TEXT_NODE && x.textContent!.trim()) && e.querySelector(':scope > :is(span:not(.err), b, i, code, a)')).map((e) => e.textContent);
  });
  expect(broken).toEqual([]);
});

for (const [kind, link] of [['picked species', { t: [{ species: 'swampert' }] }], ['all species', { all: { raidAttack: true }, catchDays: 30, x: [[['machamp'], {}]] }]] as const) test(`a list shows the whole of what is chosen in it, whatever that is: ${kind}`, async ({ page }) => {
  for (const width of [360, 375, 390, 412, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(`/?${width}#s=6.${Buffer.from(JSON.stringify(link)).toString('base64url')}`);
    await page.waitForSelector('[data-copy]');
    for (const b of await page.locator('.exc [data-toggle]').all()) await b.click();
    await page.evaluate(() => { for (const d of document.querySelectorAll<HTMLDetailsElement>('main details')) d.open = true; });
    const cut = await page.evaluate(() => [...document.querySelectorAll('select')].filter((s) => s.offsetWidth && s.id !== 'o-lang').flatMap((s) => [...s.options].filter((o) => {
      const alone = document.createElement('select');
      alone.style.cssText = 'position:absolute;width:auto';
      alone.append(new Option(o.text));
      s.after(alone);
      const needs = alone.offsetWidth;
      alone.remove();
      return needs > s.offsetWidth;
    }).map((o) => `${o.text}: ${s.offsetWidth} px`)));
    expect(cut, `${width} px wide`).toEqual([]);
  }
});
