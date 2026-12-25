// @vitest-environment node
import { expect, it } from 'vitest';
// @ts-expect-error plain JS module without types
import { meantIn } from '../../scripts/looks-lib.mjs';

it('reads which pictures are meant to look different from the commit messages', () => {
  expect(meantIn('Move the bar\n\nLooks-different: first-visit, All-open\n\nCo-Authored-By: x\nTypo\n\nlooks-different: all-open,two-setups,\n')).toEqual(['first-visit', 'all-open', 'two-setups']);
  expect(meantIn('It looks-different: all\n\nSay "Looks-different: all" to allow it')).toEqual([]);
  expect(meantIn('')).toEqual([]);
});
