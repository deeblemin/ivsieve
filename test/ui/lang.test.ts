// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vitest';
import { $, $$, boot, pieces, settle, tick, type, openWords } from './setup';
import { verify, ALL_LEVELS } from '../../src/engine';
import { dexInfo } from '../../src/data';
import { decodeState } from '../../src/app/state';
import { plan } from '../../src/app/plan';

let clip: string[];
let english: string[];
const flush = () => new Promise((r) => setTimeout(r, 80));
beforeAll(async () => {
  localStorage.setItem('ivsieve-check-here', JSON.stringify(['spanish'])); // check each word here, not used like English
  ({ clip } = await boot()); english = pieces();
}, 60_000);

describe('game language (advanced)', () => {
  it('starts in English, collapsed, with every typeable language offered', () => {
    const box = $<HTMLDetailsElement>('.lang-box');
    expect(box.open).toBe(false);
    const opts = $$<HTMLOptionElement>('#o-lang option');
    expect(opts.map((o) => o.value)).toContain('spanish');
    for (const [value, name] of [['thai', 'ไทย'], ['hindi', 'हिन्दी']]) expect(opts.find((o) => o.value === value)!.textContent).toBe(`${name} (check words first)`);
    expect(opts.find((o) => o.value === 'spanish')!.textContent).toBe('Español (España) ✓'); // checked on a device
    expect(opts.find((o) => o.value === 'german')!.textContent).toBe('Deutsch (check words first)'); // says what the player does
    expect(opts.find((o) => o.value === 'english')!.textContent).toBe('English');
    expect($('[data-wrow]')).toBeNull();
  });

  it('holds back strings in another language until each word is checked', async () => {
    type($<HTMLSelectElement>('#o-lang'), 'spanish');
    await settle();
    expect(pieces()).toEqual([]);
    expect($('#result').textContent).toMatch(/To show strings in Español \(España\), check \d+ words in your game/);
    expect($('#bar').hidden).toBe(false); // a phone may show only the bar: it says why there are no strings
    expect($('#bar-text').textContent).toBe('No strings yet: check the words for your game language.');
    expect($('#words-status').textContent).toMatch(/^\d+ of \d+ words left to check$/);
    expect($('[data-wrow]')).toBeNull(); // the rows live in their own panel, so Options stays short
    await openWords();
    expect($<HTMLDialogElement>('#word-panel').open).toBe(true);
    expect(document.documentElement.classList.contains('panel-open')).toBe(true); // the page behind doesn't scroll
    // Switched-on protections, the regional forms, numbers and bars, and the attack types (for @3move), grouped; plain regions such as Kanto never.
    const rows = $$('#word-rows > [data-wrow]').map((r) => r.dataset.wrow); // the words this setup uses; the rest wait, closed, below
    expect(rows).toContain('shiny');
    expect(rows).toContain('alola');
    expect(rows).toContain('cp');
    expect(rows).not.toContain('kanto');
    expect($$('#word-rows h4').filter((h) => !h.closest('#extra-words')).map((h) => h.textContent)).toEqual(['Protections', 'Regional forms', 'Numbers and bars', 'Types']);
    expect($('[data-wrow="hp"]').textContent).toContain('puntos de salud100-');
    expect($('#words-left').textContent).toBe(`${rows.length} of ${rows.length} words left to check`);
  });

  it('copies each sample search in the game language', async () => {
    ($('[data-wcopy="cp|0"]') as HTMLButtonElement).click();
    await flush();
    expect(clip.at(-1)).toBe('pc1500-');
  });

  it('saves each answer at once, and opens the fix box for a word marked wrong', async () => {
    tick($<HTMLInputElement>('[data-wans="shiny"][value="wrong"]'), true);
    expect(($('[data-wrow="shiny"] .word-fix') as HTMLElement).hidden).toBe(false);
    expect(JSON.parse(localStorage.getItem('ivsieve-words')!).spanish.shiny).toEqual({ as: 'variocolor', s: 'wrong', bad: ['variocolor'] });
    await settle();
    expect($('#result').textContent).toMatch(/Marked as not working: shiny \(variocolor\)/);
  });

  it('after every word is answered, writes the strings in Spanish', async () => {
    for (const r of $$<HTMLInputElement>('[data-wans][value="ok"]')) tick(r, true);
    await settle();
    expect($('#words-left').textContent).toMatch(/^All \d+ words checked$/);
    const es = pieces();
    expect(es.length).toBeGreaterThan(0);
    for (const p of es) {
      expect(p.length).toBeLessThanOrEqual(5000);
      expect(p).toContain('!variocolor');
      expect(p).not.toMatch(/shiny|lucky|attack|defense/);
    }
    for (const [i, p] of es.entries()) expect($$('.phead .meta')[i].textContent).toBe(`${p.length.toLocaleString('en-US')} of 5,000 characters`);
    expect(es[0].endsWith($('.endcheck code').textContent!.replace(/^…/, ''))).toBe(true);
    expect($('#result').textContent).toMatch(/Written in Español \(España\)/);
    ($('[data-copy="0"]') as HTMLButtonElement).click();
    await flush();
    expect(clip.at(-1)).toBe(es[0]);
    ($('[data-xcopy="0"]') as HTMLButtonElement).click();
    await flush();
    expect(clip.at(-1)).toMatch(/&!#sieve$/);
    ($('[data-canary]') as HTMLButtonElement).click();
    await flush();
    expect(clip.at(-1)).toHaveLength(5000);
    expect(clip.at(-1)!.endsWith(',pc99999,puntos de salud1-')).toBe(true);
  });

  it('closes with Done, back to a short status line', async () => {
    ($('#words-done') as HTMLButtonElement).click();
    expect($<HTMLDialogElement>('#word-panel').open).toBe(false);
    expect(document.documentElement.classList.contains('panel-open')).toBe(false);
    expect($('#words-status').textContent).toMatch(/^✓ All \d+ words checked$/);
    expect($('#words-open').textContent).toBe('Review words');
    expect(document.activeElement?.id).toBe('words-open');
    await openWords();
    expect($('.checked-words summary').textContent).toMatch(/^Show \d+ checked words$/);
  });

  it('offers to report that the words work, listing each one', () => {
    const body = decodeURIComponent($<HTMLAnchorElement>('#report-works').href);
    expect(body).toContain('Words checked for Español');
    expect(body).toContain('- shiny: "variocolor"');
  });

  it('keeps the answers on this device but not in a shared link', () => {
    expect(localStorage.getItem('ivsieve-words')).toContain('"spanish"');
    const st = decodeState(new URLSearchParams(location.hash.slice(1)).get('s')!);
    expect(st.lang).toBe('spanish');
    expect(JSON.stringify(st)).not.toContain('variocolor');
  });

  it('asks again about a corrected word only, and uses the correction once checked', async () => {
    const hp = $<HTMLInputElement>('[data-word="hp"]');
    expect(hp.placeholder).toBe('puntos de salud');
    type(hp, 'PS');
    expect($('[data-wrow="hp"]').textContent).toContain('ps100-');
    expect($<HTMLInputElement>('[data-wans="hp"][value="ok"]').checked).toBe(false);
    expect($<HTMLInputElement>('[data-wans="cp"][value="ok"]').checked).toBe(true);
    expect($('#words-left').textContent).toMatch(/^1 of \d+ words left/);
    expect(decodeURIComponent($<HTMLAnchorElement>('#report-fix').href)).toContain('hp: "puntos de salud" should be "ps"');
    await settle();
    expect(pieces()).toEqual([]);
    tick($<HTMLInputElement>('[data-wans="hp"][value="ok"]'), true);
    await settle();
    expect(pieces().length).toBeGreaterThan(0);
    expect(pieces().join('')).not.toContain('puntos de salud');
  });

  it('back in English, the strings are exactly the English ones again', async () => {
    type($<HTMLSelectElement>('#o-lang'), 'english');
    await settle();
    expect(pieces()).toEqual(english);
    const st = decodeState(new URLSearchParams(location.hash.slice(1)).get('s')!);
    expect(st.words).toEqual({});
    const v = verify(plan(st).entries, pieces().map((text) => ({ text, note: '' })), dexInfo, ALL_LEVELS, []);
    expect(v.failures).toEqual([]);
  });
});
