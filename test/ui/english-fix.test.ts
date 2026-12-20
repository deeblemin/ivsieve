// @vitest-environment jsdom
/** English words are built in, but the game can change: a player can check them, fix one, and report it. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot, pieces, settle, tick, type } from './setup';
import { decodeState } from '../../src/app/state';

let english: string[];
beforeAll(async () => { await boot(); english = pieces(); }, 60_000);

describe('checking and fixing English words', () => {
  it('is optional: strings show straight away, with a way in', () => {
    expect(english.length).toBeGreaterThan(0);
    expect($('#words-status').textContent).toMatch(/Checking is optional/);
    ($('#words-open') as HTMLButtonElement).click();
    expect($<HTMLDialogElement>('#word-panel').open).toBe(true);
    expect($('#word-panel').textContent).toMatch(/Optional in English/);
    expect($('#words-reset-wrap').hidden).toBe(true); // nothing to reset yet
  });
  it('holds the strings back while a changed word is unchecked', async () => {
    tick($<HTMLInputElement>('[data-wans="shiny"][value="wrong"]'), true);
    await settle();
    expect(pieces()).toEqual([]); // a word marked as not working holds the strings back
    expect($('#result').textContent).toMatch(/Marked as not working: shiny \(shiny\)/);
    type($<HTMLInputElement>('[data-word="shiny"]'), 'glossy');
    await settle();
    expect(pieces()).toEqual([]);
    expect($('#words-left').textContent).toMatch(/A changed word needs checking: shiny \(glossy\)/);
    expect($('#words-reset-wrap').hidden).toBe(false);
    expect(decodeURIComponent($<HTMLAnchorElement>('#report-fix').href)).toContain('shiny: "shiny" should be "glossy"');
  });
  it('uses the changed word once it is checked, and a link carries it', async () => {
    tick($<HTMLInputElement>('[data-wans="shiny"][value="ok"]'), true);
    await settle();
    expect(pieces().length).toBeGreaterThan(0);
    for (const p of pieces()) { expect(p).toContain('!glossy'); expect(p).not.toContain('!shiny'); }
    expect($('#result').textContent).toMatch(/Written with your word fixes \(shiny \(glossy\)\)/);
    expect(decodeState(new URLSearchParams(location.hash.slice(1)).get('s')!).words).toEqual({ shiny: 'glossy' });
  });
  it('goes back to the built-in words, but a word marked as not working here stays held back until checked again', async () => {
    ($('#words-reset') as HTMLButtonElement).click();
    await settle();
    expect(pieces()).toEqual([]);
    expect($('#result').textContent).toMatch(/Marked as not working: shiny \(shiny\)/);
    tick($<HTMLInputElement>('[data-wans="shiny"][value="ok"]'), true);
    await settle();
    expect(pieces()).toEqual(english);
  });
});
