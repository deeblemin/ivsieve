// @vitest-environment node
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { changed, type Part } from '../../e2e-looks/parts';
// @ts-expect-error plain JS module without types
import { meantIn, playwrightIn } from '../../scripts/looks-lib.mjs';

it('reads which pictures are meant to look different from the commit messages', () => {
  expect(meantIn('Move the bar\n\nLooks-different: first-visit, All-open\n\nCo-Authored-By: x\nTypo\n\nlooks-different: all-open,two-setups,\n')).toEqual(['first-visit', 'all-open', 'two-setups']);
  expect(meantIn('It looks-different: all\n\nSay "Looks-different: all" to allow it')).toEqual([]);
  expect(meantIn('')).toEqual([]);
});

it('reads the version of Playwright from package-lock.json', () => {
  expect(playwrightIn(readFileSync('package-lock.json', 'utf8'))).toMatch(/^\d+\.\d+\.\d+$/);
});

it('tells what another version of a browser cut off, squeezed or hid, and not that its letters are a little different', () => {
  const part = (name: string, wide: number, tall: number, ink: number): Part => ({ name, wide, tall, ink });
  const was = [part('select', 380, 44, 505), part('label', 161, 44, 300), part('b', 40, 18, 90), part('b', 60, 18, 90)];
  expect(changed(was, [part('select', 381, 44, 495), part('label', 158, 46, 320), part('b', 40, 18, 84), part('b', 60, 18, 90)])).toEqual([]);
  // The first is what Safari 26.4 did to our lists, and the second what 16.4 did to the switch.
  expect(changed(was, [part('select', 380, 44, 383), part('label', 118, 44, 300), part('b', 40, 18, 90), part('p', 60, 18, 90)])).toEqual([
    'select has less drawn in it: 76% of what it had', 'label was 161 by 44 px, and is 118 by 44', 'b no longer shows', "p didn't show before",
  ]);
});
