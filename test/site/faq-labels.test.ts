/** The questions send players to buttons and sections by name: each name in “quotes” there must still be on the page. */
import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const src = ['src/main.ts', ...readdirSync(new URL('../../src/app', import.meta.url)).map((f) => `src/app/${f}`)].map(read).join('\n');
const page = read('index.html');
const at = page.indexOf('<section class="faq"');
const faq = page.slice(at, page.indexOf('</section>', at)).replace(/<\/?span[^>]*>/g, ''); // a word marked translate="no" is still that word

it('names only what is on the page', () => {
  const named = [...new Set([...faq.matchAll(/“([^”]{2,})”/g)].map((m) => m[1]))];
  expect(named.length).toBeGreaterThan(5);
  expect(named.filter((x) => !src.includes(x))).toEqual([]);
});

it('calls the sections by their names', () => {
  for (const name of ['What to keep', 'This device']) {
    expect(faq).toContain(name);
    expect(src).toMatch(new RegExp(`<h2[^>]*>${name}</h2>`));
  }
});
