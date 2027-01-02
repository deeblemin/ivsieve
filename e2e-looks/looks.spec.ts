/**
 * Pictures of the page as it was and as it is now, to notice what moved or broke by accident. Run with `npm run looks`
 * (scripts/looks.mjs), which first runs this on the page as it was. To add a picture, add a scene below.
 * When a change brings another version of the browser, it also runs this on the page as it is now in both, and then parts.ts compares.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { deflateSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';
import { changed, partsOf, type Part } from './parts';

// Links keep opening the same settings after every release (docs/compatibility.md), so both pages can show these.
const link = (settings: object) => `./#s=5.${Buffer.from(JSON.stringify(settings)).toString('base64url')}`;
const SEVERAL = link({
  t: [
    { species: 'azumarill' },
    { species: 'medicham', family: false, r: [{ rankBy: 'bulk', topAtkMin: '103.5' }, { league: 'little', maxLevel: 40, topN: '250' }] },
    { species: 'registeel', r: [{ league: 'ultra', mode: 'stats', cpMin: '2400', atkMax: '126', defMin: '240', hpMin: '160' }] },
  ],
  guardsOn: ['!traded'],
});
// The kind of link came with version 6.
const ALL = `./#s=6.${Buffer.from(JSON.stringify({
  all: { leagues: ['great', 'little'] }, catchDays: 30,
  x: [[['swampert'], { r: [{ rankBy: 'bulk', topN: '40' }] }], [['dratini'], { how: 'none' }], [['larvitar'], { how: 'leave' }]],
})).toString('base64url')}`;

const openAll = (page: Page) => page.evaluate(() => { for (const d of document.querySelectorAll('details')) d.open = true; });
const openSetups = (page: Page) => page.locator('#setup-manage > summary').click();
/** Every step a scene takes to get the page as it should look. Its name is what a commit message calls it. */
const SCENES: Record<string, (page: Page) => Promise<void>> = {
  'first-visit': async (page) => { await page.goto('./'); },
  // Three species with every kind of rule, and everything that folds open, the questions included.
  'all-open': async (page) => { await page.goto(SEVERAL); await settled(page); await openAll(page); },
  // A species with two Megas, whose note has a search of its own to copy.
  'two-megas': async (page) => { await page.goto(link({ t: [{ species: 'charizard' }] })); await settled(page); await page.locator('#two-megas summary').click(); },
  'shared-link': async (page) => {
    await picked(page);
    await settled(page);
    await page.locator('[data-k="topN"]').fill('80'); // settings of their own, so that the link's are a visitor's
    await settled(page);
    await page.goto('about:blank');
    await page.goto(SEVERAL);
    await expect(page.locator('.shared-note')).toBeVisible();
  },
  // Adding setups from a link to several, one being renamed, another opened to read.
  'add-several': async (page) => {
    await page.goto(`./#b=5.${deflateSync(JSON.stringify({ s: [{ n: 'GL sweep', t: [{ species: 'medicham' }] }, { t: [{ species: 'registeel' }] }] })).toString('base64url')}`);
    await page.locator('[data-bulk-rename="0"]').click({ timeout: 15_000 });
    await page.locator('.bulk-see summary').nth(1).click({ timeout: 15_000 });
  },
  // The one a link put on screen.
  'add-one': async (page) => {
    await SCENES['shared-link'](page);
    await page.locator('#shared-keep').click();
    await expect(page.getByRole('dialog')).toBeVisible();
  },
  'two-setups': async (page) => {
    await picked(page);
    await settled(page);
    await openSetups(page);
    await page.getByRole('button', { name: 'Duplicate' }).click();
    await expect(page.locator('#setup-pick')).toBeVisible();
  },
  // One that keeps fewer than the other: the warning above Copy, and its button.
  'other-setup': async (page) => {
    await SCENES['two-setups'](page);
    await page.locator('[data-k="topN"]').fill('50');
    await settled(page);
    await expect(page.locator('#clash')).toBeVisible();
  },
  // The first copy, which asks about the player's tags before it copies.
  'first-copy': async (page) => {
    await picked(page);
    await settled(page);
    await page.locator('[data-copy="0"]').click();
  },
  'copy-several': async (page) => {
    await SCENES['two-setups'](page);
    if (!await page.locator('#bulk-copy').isVisible()) await openSetups(page);
    await page.locator('#bulk-copy').click();
    await expect(page.getByRole('dialog')).toBeVisible();
  },
  'check-words': async (page) => {
    await picked(page);
    await settled(page);
    await page.locator('#o-lang').evaluate((e: HTMLSelectElement) => { e.value = 'german'; e.dispatchEvent(new Event('input', { bubbles: true })); });
    await expect(page.locator('#bar-text')).toContainText(/words/i);
    await page.locator('#words-open').evaluate((e: HTMLElement) => e.click());
    await expect(page.getByRole('dialog')).toBeVisible();
  },
  // Setups for all species: as they start, and with every part of one open: limited cups, exceptions of each sort, the look-up.
  'all-species': async (page) => { await page.goto('./'); await settled(page); await page.locator('input[name=kind][value=all]').check(); await settled(page); },
  'all-species-open': async (page) => {
    await page.goto(ALL);
    await settled(page);
    if (await page.locator('#rule-sp').count()) { await page.locator('#rule-sp').fill('Mudkip'); await page.locator('#rule-sp').blur(); } // not there before 2 Jan 2027
    await openAll(page);
  },
  'needs-fixing': async (page) => {
    await picked(page);
    await settled(page);
    await page.locator('[data-k="topN"]').fill('lots');
    await page.locator('[data-k="topN"]').press('Tab');
  },
};
/** Panels cover the screen, so theirs is a picture of the screen. The others are of the whole page. */
const SCREEN = ['add-several', 'add-one', 'copy-several', 'check-words'];

/** The page has the answer to everything it asked its background workers, and has drawn it. */
/** The example of picked species, which a first visit showed before there was a switch. */
async function picked(page: Page) {
  await page.goto('./');
  const kind = page.locator('input[name=kind]');
  if (!await kind.count()) return;
  await expect(page.locator('input[name=kind]:checked')).toHaveCount(1);
  await page.locator('input[name=kind][value=picked]').check();
  await expect(page.locator('.card h3').first()).toBeVisible();
}
async function settled(page: Page) {
  await expect.poll(() => page.evaluate(async () => {
    const w = window as unknown as { asked: number };
    if (document.querySelector('#result noscript')) return false; // as it arrived: its script hasn't drawn anything yet
    const quiet = () => w.asked === 0 && !document.querySelector('#result.busy, #result.stale') && !!document.querySelector('#result')!.childElementCount;
    if (!quiet()) return false;
    await new Promise((r) => setTimeout(r, 400)); // longer than the page waits after a keystroke before it builds
    return quiet();
  }), { timeout: 60_000 }).toBe(true);
}

const turn = process.env.LOOKS_TURN, before = turn === 'before';
/** Pictures that a commit message says are meant to look different (see scripts/looks-lib.mjs). */
const meant = (process.env.LOOKS_MEANT ?? '').split(',').filter(Boolean);
const unknown = meant.filter((n) => n !== 'all' && !(n in SCENES));
if (turn === 'after' && unknown.length) throw new Error(`"Looks-different" names ${unknown.join(', ')}, but the pictures are: ${Object.keys(SCENES).join(', ')}, or all.`);

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-01-15T12:00:00Z'));
  await page.addInitScript(() => {
    const w = window as unknown as { asked: number };
    w.asked = 0;
    const Real = window.Worker;
    window.Worker = class extends Real {
      constructor(url: string | URL, options?: WorkerOptions) { super(url, options); this.addEventListener('message', () => { w.asked--; }); }
      postMessage(m: object) { if (!('species' in m)) w.asked++; super.postMessage(m); } // the species table gets no answer
    };
  });
  // The page does without its font when that arrives late, so on a busy machine the picture would be of another font.
  await page.route('**/*.css', async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, body: (await res.text()).replaceAll('font-display:optional', 'font-display:block') });
  });
});

for (const [name, steps] of Object.entries(SCENES)) test(name, async ({ page }, info) => {
  await steps(page);
  await settled(page);
  await page.evaluate(() => document.fonts.ready);
  const shots = [name];
  if (name === 'first-visit') shots.unshift('first-screen'); // with the bar at the bottom, as it is before scrolling
  const different: string[] = [];
  for (const shot of shots) {
    if (shot !== 'first-screen' && !SCREEN.includes(name)) {
      // As tall as the page, since on a wide screen the strings scroll in a column of their own.
      const { width } = page.viewportSize()!;
      for (let tall = 0, k = 0; k < 5; k++) {
        // Once it stays the same for a while: the bar at the bottom goes, with the room kept for it, a moment after the strings come into view.
        const now = await page.evaluate(async () => {
          const height = () => Math.max(document.documentElement.scrollHeight, document.querySelector('#result')!.scrollHeight);
          let h = height();
          for (let same = 0; same < 5; same++) { await new Promise((r) => setTimeout(r, 50)); if (height() !== h) { h = height(); same = -1; } }
          return h;
        });
        if (now === tall) break;
        await page.setViewportSize({ width, height: tall = now });
      }
      await page.evaluate(() => scrollTo(0, 0));
    }
    if (turn === 'old-browser' || turn === 'new-browser') {
      const kept = info.snapshotPath(`${shot}.json`), take = () => page.screenshot({ scale: 'css', animations: 'disabled', caret: 'hide' });
      let picture = await take();
      // Until two are the same, as toHaveScreenshot does: the bar at the bottom takes a moment to go.
      for (let k = 0; k < 10; k++) { await page.waitForTimeout(300); const next = await take(), same = next.equals(picture); picture = next; if (same) break; }
      const parts = await partsOf(page, picture);
      if (turn === 'old-browser') { mkdirSync(dirname(kept), { recursive: true }); writeFileSync(kept, JSON.stringify(parts)); writeFileSync(kept.replace(/json$/, 'png'), picture); continue; }
      if (!existsSync(kept)) { different.push(`${shot}: it couldn't be taken in the version of the browser from before this change.`); continue; }
      const lines = changed(JSON.parse(readFileSync(kept, 'utf8')) as Part[], parts);
      if (!lines.length) continue;
      await info.attach(`${shot}, browser as it was`, { path: kept.replace(/json$/, 'png') });
      await info.attach(`${shot}, browser as it is now`, { body: picture, contentType: 'image/png' });
      different.push(`${shot}:\n  ${lines.join('\n  ')}`);
      continue;
    }
    if (!before && !existsSync(info.snapshotPath(`${shot}.png`))) { different.push(`${shot}: there is no picture of it before this change, because it is new or the page couldn't be brought there.`); continue; }
    try { await expect(page).toHaveScreenshot(`${shot}.png`, { timeout: 20_000 }); } catch (e) { if (before) throw e; different.push(`${shot}: ${(e as Error).message}`); }
  }
  if (!different.length) return;
  if (meant.includes(name) || meant.includes('all')) { info.annotations.push({ type: 'meant to look different', description: name }); return; }
  throw new Error(`"${name}" looks different.\n${different.join('\n')}`);
});
