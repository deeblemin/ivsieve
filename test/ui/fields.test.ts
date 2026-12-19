// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot, pieces, settle, type } from './setup';

beforeAll(async () => { await boot(); }, 60_000);

describe('a number the page cannot read', () => {
  it('in the age box: says so and holds the strings, instead of dropping the age filter', async () => {
    type($<HTMLInputElement>('#o-days'), '7');
    await settle();
    expect(pieces()[0]).toContain('age0-6');
    type($<HTMLInputElement>('#o-days'), '0.5');
    await settle();
    expect($('#o-days').getAttribute('aria-invalid')).toBe('true');
    expect($('#o-days').closest('label')!.querySelector('.field-err')!.textContent).toMatch(/whole days/);
    expect(pieces()).toEqual([]);
    expect($('#result').textContent).toMatch(/caught in the last … days/);
    type($<HTMLInputElement>('#o-days'), '1');
    await settle();
    expect($('#o-days').getAttribute('aria-invalid')).toBe('false');
    expect(pieces()[0]).toContain('age0');
  });
  it('in a spread: names the field and holds the strings until it is fixed', async () => {
    type($<HTMLInputElement>('[data-k="topN"]'), '1.5');
    await settle();
    expect(pieces()).toEqual([]);
    expect($('#result').textContent).toMatch(/Azumarill, Great League: How many \(N\): Use a whole number/);
    expect($('[data-k="topN"]').getAttribute('aria-invalid')).toBe('true');
    type($<HTMLInputElement>('[data-k="topN"]'), '50');
    await settle();
    expect(pieces().length).toBeGreaterThan(0);
    expect($('[data-k="topN"]').getAttribute('aria-invalid')).toBe('false');
  });
});
