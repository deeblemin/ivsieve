// Does the main tasks in the oldest browsers we support, which today's Playwright can't start: an older one brings them. Takes the built
// site at an address, and the folder that older playwright-core is in.
// Usage: node scripts/oldest-browsers.mjs <folder of playwright-core> <chromium|firefox|webkit> [address]
// ci.yml runs it on every pull request, in the container that has those browsers. It stops if they aren't the versions named under
// "browserslist" in package.json, so the two can't drift apart.
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const [, , folder, engine, address = 'http://localhost:4173/'] = process.argv;
const playwright = createRequire(import.meta.url)(resolve(folder));
const oldest = { chromium: 'chrome', firefox: 'firefox', webkit: 'safari' }[engine];
const listed = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).browserslist.find((x) => x.startsWith(`${oldest} `)).split(' ').at(-1);
const PICTURES = 'test-results/oldest-browsers';
mkdirSync(PICTURES, { recursive: true });

const browser = await playwright[engine].launch({ args: engine === 'chromium' ? ['--no-sandbox'] : [] });
const version = browser.version(), name = `${engine} ${version}`;
let failed = 0;
const fail = (what, why) => { failed++; console.log(`✘ ${name}: ${what}: ${why}`); };
if (version !== listed && !version.startsWith(`${listed}.`)) fail('the browser', `package.json says the oldest is ${oldest} ${listed}, and this is ${version}`);

const same = (got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`); };
/** A page whose errors count, except those about styles that Playwright's own screenshots add. */
async function open(at, viewport) {
  const context = await browser.newContext({ viewport, locale: 'en-US' });
  context.setDefaultTimeout(15_000);
  const page = await context.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
  // What was copied: these browsers don't all let a test read the clipboard.
  await page.addInitScript(() => {
    const real = navigator.clipboard?.writeText.bind(navigator.clipboard);
    if (real) navigator.clipboard.writeText = (text) => { window.copied = text; return real(text); };
  });
  await page.goto(at);
  return { page, errors, close: () => context.close() };
}
const ready = (page) => page.waitForFunction(() => { const r = document.querySelector('#result'); return !!r?.querySelector('.copy') && !r.matches('.busy, .stale'); }, null, { timeout: 60_000 });
const text = (page, css) => page.$eval(css, (e) => e.textContent.replace(/\s+/g, ' ').trim());
const names = (page) => page.$$eval('.card h3', (a) => a.map((e) => e.textContent));
async function pick(page, box, typed) {
  await page.click(box);
  await page.fill(box, '');
  await page.type(box, typed);
  await page.click(`#${await page.getAttribute(box, 'aria-controls')} [data-pick="0"]`);
  return page.inputValue(box);
}

/** Nothing wider than the screen, and the switch at the top fills its row, each side on one line: a layout these browsers don't know shows there first. */
const layout = (page) => page.evaluate(() => {
  const wrong = [], room = document.querySelector('.settings').getBoundingClientRect();
  if (document.documentElement.scrollWidth > innerWidth) wrong.push(`the page is ${document.documentElement.scrollWidth} px wide on a screen of ${innerWidth}`);
  const sides = [...document.querySelectorAll('#kind label')].map((e) => e.getBoundingClientRect());
  if (Math.abs(sides[1].right - room.right) > 2) wrong.push(`the switch ends ${Math.round(room.right - sides[1].right)} px before its column`);
  if (sides[0].top !== sides[1].top || sides.some((s) => s.height > 50)) wrong.push('the switch takes more than one line');
  const title = document.querySelector('#kind > :first-child').getBoundingClientRect();
  if (title.right > sides[0].left + 1) wrong.push('the switch is not beside its name');
  return wrong;
});

/** Runs one task on a page. The next ones are tried even if it fails. */
const tasks = (page, size) => async (what, run) => {
  try { await run(); console.log(`✓ ${name}, ${size}: ${what}`); } catch (e) {
    fail(`${size}, ${what}`, String(e.message).split('\n')[0]);
    await page.screenshot({ path: `${PICTURES}/${engine}-${size}-${what.replace(/\W+/g, '-')}.png` }).catch(() => {});
  }
};

for (const [size, viewport] of [['phone', { width: 390, height: 800 }], ['desktop', { width: 1280, height: 800 }]]) {
  const { page, errors, close } = await open(address, viewport);
  const step = tasks(page, size);
  await step('strings for all species, from the background workers', async () => {
    await ready(page);
    same([await page.$$eval('.piece', (a) => a.length), await page.evaluate(() => document.documentElement.dataset.engine)], [6, 'worker']);
  });
  await step('layout, all species', async () => same(await layout(page), []));
  await step('look a species up, and make an exception', async () => {
    same(await pick(page, '#rule-sp', 'treec'), 'Treecko');
    await page.click('#rule-out [data-look-add]');
    await page.waitForSelector('#card-h-0');
  });
  await step('copy a string, after the question about tags', async () => {
    await ready(page);
    await page.click('[data-copy="0"]');
    await page.click('[data-tags-ok]');
    await page.waitForFunction(() => document.querySelector('[data-copy="0"]')?.textContent.startsWith('Copied'));
    same(await page.evaluate(() => window.copied), await page.$eval('.piece > code', (e) => e.textContent));
  });
  await step('check the IVs of one that stayed', async () => {
    if (!await page.$eval('#rest', (d) => d.open)) await page.click('#rest > summary');
    same(await pick(page, '#look-sp', 'medich'), 'Medicham');
    for (const [i, iv] of ['0', '15', '15'].entries()) await page.fill(`[data-look-iv="${i}"]`, iv);
    await page.waitForFunction(() => document.querySelector('#look-says').textContent.includes('0/15/15'));
  });
  await close();

  const other = await open(address, viewport), p = other.page;
  const picked = tasks(p, size);
  let one = '', several = '';
  await picked('pick species', async () => {
    await p.waitForSelector('#kind input:checked', { state: 'attached' });
    await p.click('#kind label:nth-of-type(2)');
    await p.waitForSelector('#sp-0');
    same(await pick(p, '#sp-0', 'regist'), 'Registeel');
    await p.click('#add');
    same(await pick(p, '#sp-1', 'swampe'), 'Swampert');
    await ready(p);
    same(await names(p), ['Registeel', 'Swampert']);
  });
  await picked('layout, picked species', async () => same(await layout(p), []));
  await picked('the table of keeper IVs', async () => {
    await p.evaluate(() => { for (const d of document.querySelectorAll('.card:last-of-type details')) d.open = true; });
    await p.click('.ivt-open >> visible=true');
    await p.waitForSelector('dialog.iv-panel tbody tr');
    await p.keyboard.press('Escape');
    await p.waitForSelector('dialog.iv-panel', { state: 'detached' });
  });
  await picked('remove a species, and undo', async () => {
    await p.click('[data-del] >> visible=true');
    await p.waitForFunction(() => document.querySelectorAll('.card h3').length === 1);
    await p.click('#undo');
    await p.waitForFunction(() => document.querySelectorAll('.card h3').length === 2);
  });
  await picked('copy a link to one setup, and to several', async () => {
    await p.click('#setup-manage > summary');
    await p.click('#share');
    await p.waitForFunction(() => window.copied?.includes('#'));
    one = await p.evaluate(() => window.copied);
    await p.click('#setup-dup, #setup-save');
    await p.waitForSelector('#setup-pick');
    if (!await p.$eval('#setup-manage', (d) => d.open)) await p.click('#setup-manage > summary');
    await p.click('#bulk-copy');
    await p.click('dialog #bulk-link:not([disabled])');
    await p.waitForFunction((was) => window.copied !== was, one);
    several = await p.evaluate(() => window.copied);
    await p.click('#bulk-close');
  });
  await picked('another game language, still there after a reload', async () => {
    await p.evaluate(() => { for (let d = document.querySelector('#o-lang').closest('details'); d; d = d.parentElement.closest('details')) d.open = true; });
    await p.selectOption('#o-lang', 'german');
    await p.waitForFunction(() => [...document.querySelectorAll('.card h3')].some((e) => e.textContent.startsWith('Sumpex')));
    await p.reload();
    await p.waitForFunction(() => [...document.querySelectorAll('.card h3')].some((e) => e.textContent.startsWith('Sumpex')));
  });
  await picked('open those links', async () => {
    const at = (link) => address + link.slice(link.indexOf('#'));
    const a = await open(at(one), viewport);
    await ready(a.page);
    same(await names(a.page), ['Registeel', 'Swampert']);
    await a.close();
    const b = await open(at(several), viewport);
    await b.page.click('dialog #bulk-add');
    await ready(b.page);
    same(await names(b.page), ['Registeel', 'Swampert']);
    await b.close();
    other.errors.push(...a.errors, ...b.errors);
  });
  await other.close();
  for (const e of new Set([...errors, ...other.errors])) fail(`${size}, an error on the page`, e);
}
await browser.close();
console.log(failed ? `\n${failed} failed in ${name}. Pictures of the page then are in ${PICTURES}.` : `\nEverything works in ${name}.`);
process.exitCode = failed ? 1 : 0;
