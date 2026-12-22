/** The hidden attribute must hide an element whatever display its class sets: a stale bottom bar once showed on a blank setup. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../../src/style.css', import.meta.url), 'utf8');

describe('the hidden attribute', () => {
  it('always wins over a class display', () => {
    expect(css).toMatch(/(^|\n)\[hidden\]\{display:none!important\}/);
  });
});
