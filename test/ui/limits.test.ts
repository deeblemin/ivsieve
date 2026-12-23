// @vitest-environment jsdom
/**
 * Limits hold on every path: no button adds past the list's caps (they turn off and say why), and a number
 * outside its range is an error to fix, never quietly moved into range.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, $$, boot, pieces, settle, type } from './setup';
import { MAX_RULES, MAX_TARGETS } from '../../src/app/state';

beforeAll(async () => { await boot(); }, 60_000);

/** Every button that adds a card or a spread. */
const ADDERS = '#add, [data-addrule], [data-duprule], [data-evo-add], [data-evo-all]';
const cards = () => $$('.card').length;
const maxRules = () => Math.max(...$$('.card').map((c) => c.querySelectorAll('.rule').length));

describe('numbers outside their range', () => {
  it('How many: blank, 0 and 4,097 hold the strings with the range, and the IV count shows a dash', async () => {
    for (const v of ['', '0', '4097']) {
      type($<HTMLInputElement>('[data-k="topN"]'), v);
      await settle();
      expect(pieces()).toEqual([]);
      expect($('#result').textContent).toContain('How many: Use a whole number from 1 to 4,096.');
      expect($('[data-ksum="0"]').textContent).toBe('Keeper IVs: —');
    }
    type($<HTMLInputElement>('[data-k="topN"]'), '100');
    await settle();
    expect(pieces().length).toBeGreaterThan(0);
    expect($('[data-ksum="0"]').textContent).toMatch(/Keeper IVs: [\d,]+ of 4,096/);
  });
  it('days: 0 and 3,651 are errors, not "any age" or a quiet 3,650', async () => {
    for (const v of ['0', '3651']) {
      type($<HTMLInputElement>('#o-days'), v);
      await settle();
      expect(pieces()).toEqual([]);
      expect($('#o-days').getAttribute('aria-invalid')).toBe('true');
    }
    type($<HTMLInputElement>('#o-days'), '');
    await settle();
    expect(pieces().length).toBeGreaterThan(0);
  });
  it('custom paste length: blank, too short and too long are errors, and the device limit stays as it was', async () => {
    const len = $<HTMLSelectElement>('#o-len');
    type(len, 'custom');
    await settle();
    const before = localStorage.getItem('ivsieve-max-len');
    for (const v of ['', '0', '999', '100001']) {
      type($<HTMLInputElement>('#o-max'), v);
      await settle();
      expect(pieces()).toEqual([]);
      expect($('#result').textContent).toContain('This device, Characters per paste: Use a whole number from 1,000 to 100,000.');
      expect(localStorage.getItem('ivsieve-max-len')).toBe(before);
    }
    type($<HTMLInputElement>('#o-max'), '5000');
    await settle();
    expect(pieces().length).toBeGreaterThan(0);
  });
});

describe('extra protections', () => {
  it('a character a search cannot use is an error, and the strings wait', async () => {
    const box = $<HTMLInputElement>('#o-extra');
    type(box, '!traded&https://x.example');
    await settle();
    expect(box.getAttribute('aria-invalid')).toBe('true');
    expect(pieces()).toEqual([]);
    type(box, '!traded');
    await settle();
    expect(pieces()[0]).toContain('!traded');
    type(box, '');
    await settle();
  });
});

describe('terms that would select instead of exclude', () => {
  const box = () => $<HTMLInputElement>('#o-extra');
  it('asks before any string is written, and turns them around in one tap', async () => {
    type(box(), '!shiny&#pvp');
    await settle();
    expect(pieces()).toEqual([]);
    expect($('#result').textContent).toContain('You added #pvp to the terms to exclude, without a “!”.');
    $('[data-only-out="#pvp"]').click();
    await settle();
    expect(box().value).toBe('!shiny&!#pvp');
    expect(pieces().every((p) => p.includes('!#pvp'))).toBe(true);
  });
  it('never drops a term that no longer fits once turned around: it is marked, to be shortened', async () => {
    const long = `${'!#a&'.repeat(124)}#pvp`; // 500 characters, all of them allowed
    type(box(), long);
    await settle();
    $('[data-only-out="#pvp"]').click();
    await settle();
    expect(box().value).toBe(long.replace('&#pvp', '&!#pvp'));
    expect(box().getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(box());
    expect($('#result').textContent).toContain('At most 500 characters');
    expect(pieces()).toEqual([]);
    type(box(), '');
    await settle();
  });
  it('sorts only those when asked to, and asks once', async () => {
    type(box(), 'hatched');
    await settle();
    $('[data-only-ok="hatched"]').click();
    await settle();
    expect(pieces().every((p) => /(^|&)hatched(&|$)/.test(p))).toBe(true);
    type(box(), '');
    await settle();
    type(box(), 'hatched');
    await settle();
    expect(pieces().length).toBeGreaterThan(0);
    type(box(), '');
    await settle();
  });
});

describe('a full-width keyboard', () => {
  it('its digits are read as digits, once the word is finished', async () => {
    const n = $<HTMLInputElement>('[data-k="topN"]');
    n.value = '５０';
    n.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true }));
    expect(n.value).toBe('５０'); // never rewritten mid-word
    n.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
    await settle();
    expect(n.value).toBe('50');
    expect(n.getAttribute('aria-invalid')).not.toBe('true');
    expect(pieces().length).toBeGreaterThan(0);
    type(n, '100');
    await settle();
  });
});

describe('caps', () => {
  it('spreads: the add and duplicate buttons turn off at the cap, and nothing gets past it', async () => {
    $<HTMLButtonElement>('[data-addrule="0"][data-league="ultra"]').click();
    for (let i = 0; i < MAX_RULES + 3; i++) $<HTMLButtonElement>('[data-duprule="0-0"]').click();
    await settle();
    expect(maxRules()).toBe(MAX_RULES);
    expect($$<HTMLButtonElement>('[data-addrule="0"][aria-pressed="false"], [data-duprule^="0-"]').every((b) => b.disabled)).toBe(true);
    expect($('#targets').textContent).toContain(`${MAX_RULES} league rules is the most one species holds.`);
  }, 60_000);

  it('cards: "Add another species" turns off at the cap with the reason', async () => {
    for (let i = 0; i < MAX_TARGETS + 5; i++) $<HTMLButtonElement>('#add').click();
    await settle();
    expect(cards()).toBe(MAX_TARGETS);
    expect($<HTMLButtonElement>('#add').disabled).toBe(true);
    expect($('#add-full').hidden).toBe(false);
    expect($('#add-full').textContent).toContain(`${MAX_TARGETS} species`);
  }, 60_000);

  it('at the caps, no add button anywhere grows the list, and no note counts negative room', async () => {
    for (let round = 0; round < 3; round++) {
      for (const b of $$<HTMLButtonElement>(ADDERS)) { b.disabled = false; b.click(); } // the handlers refuse too, not only the buttons
      await settle();
    }
    expect(cards()).toBe(MAX_TARGETS);
    expect(maxRules()).toBeLessThanOrEqual(MAX_RULES);
    expect(document.body.textContent).not.toMatch(/room for -/);
  }, 60_000);

  it('removing a card turns the add button back on', async () => {
    $<HTMLButtonElement>(`[data-del="${MAX_TARGETS - 1}"]`).click();
    await settle();
    expect($<HTMLButtonElement>('#add').disabled).toBe(false);
    expect($('#add-full').hidden).toBe(true);
  });
});
