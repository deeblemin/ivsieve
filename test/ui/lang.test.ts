// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vitest';
import { $, $$, boot, pieces, settle, tick, type } from './setup';
import { verify, ALL_LEVELS } from '../../src/engine';
import { dexInfo } from '../../src/data';
import { decodeState } from '../../src/app/state';
import { plan } from '../../src/app/plan';

let clip: string[];
let english: string[];
const flush = () => new Promise((r) => setTimeout(r, 80));
beforeAll(async () => { ({ clip } = await boot()); english = pieces(); }, 60_000);

describe('game language (advanced)', () => {
  it('starts in English, collapsed, with every typeable language offered', () => {
    const box = $<HTMLDetailsElement>('.lang-box');
    expect(box.open).toBe(false);
    const opts = $$<HTMLOptionElement>('#o-lang option');
    expect(opts.map((o) => o.value)).toContain('spanish');
    expect(opts.map((o) => o.value)).not.toContain('thai');
    expect(opts.find((o) => o.value === 'spanish')!.textContent).toMatch(/checked on a device/);
    expect(opts.find((o) => o.value === 'german')!.textContent).toMatch(/not checked yet/);
    expect($('#o-langok')).toBeNull();
  });

  it('holds back strings in another language until the player confirms', async () => {
    type($<HTMLSelectElement>('#o-lang'), 'spanish');
    await settle();
    expect(pieces()).toEqual([]);
    expect($('#result').textContent).toMatch(/ready once you confirm/);
    expect($('#bar').hidden).toBe(true);
    expect($$('#lang-check > li')).toHaveLength(6);
    expect($('#lang-check').textContent).toContain('puntos de salud100-');
    expect($<HTMLInputElement>('#o-langok').checked).toBe(false);
  });

  it('shows the counts side by side and marks a mismatch', () => {
    type($<HTMLInputElement>('[data-lcount="en|0"]'), '1288');
    type($<HTMLInputElement>('[data-lcount="spanish|0"]'), '1284');
    expect($('[data-lmark="0"]').textContent).toMatch(/different/);
    type($<HTMLInputElement>('[data-lcount="spanish|0"]'), '1288');
    expect($('[data-lmark="0"]').textContent).toMatch(/same/);
    // Two zeros prove nothing (an unknown word finds nothing too), so they don't count as a match.
    type($<HTMLInputElement>('[data-lcount="en|5"]'), '0');
    type($<HTMLInputElement>('[data-lcount="spanish|5"]'), '0');
    expect($('[data-lmark="5"]').textContent).toMatch(/none to compare/);
    expect($('[data-lmark="5"]').textContent).not.toMatch(/same/);
  });

  it('copies both columns of the check', async () => {
    ($('[data-lcopy="spanish|3"]') as HTMLButtonElement).click();
    await flush();
    expect(clip.at(-1)).toBe('pc1500-&puntos de salud100-');
    ($('[data-lcopy="en|3"]') as HTMLButtonElement).click();
    await flush();
    expect(clip.at(-1)).toBe('cp1500-&hp100-');
  });

  it('after confirming, writes the strings in Spanish', async () => {
    tick($<HTMLInputElement>('#o-langok'), true);
    await settle();
    const es = pieces();
    expect(es.length).toBeGreaterThan(0);
    for (const p of es) {
      expect(p.length).toBeLessThanOrEqual(4999);
      expect(p).toContain('!variocolor');
      expect(p).not.toMatch(/shiny|lucky|attack|defense/);
    }
    for (const [i, p] of es.entries()) expect($$('.phead .meta')[i].textContent).toBe(`${p.length.toLocaleString('en-US')} of 4,999 characters`);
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
    expect(clip.at(-1)).toHaveLength(4999);
    expect(clip.at(-1)!.endsWith(',pc99999,puntos de salud10-')).toBe(true);
  });

  it('keeps the confirmation on this device but not in a shared link', () => {
    expect(localStorage.getItem('ivsieve-langok')).toContain('spanish:');
    const st = decodeState(new URLSearchParams(location.search).get('s')!);
    expect(st.lang).toBe('spanish');
    expect(JSON.stringify(st)).not.toContain('langOk');
  });

  it('asks again when a word is corrected, and uses the correction once confirmed', async () => {
    const hp = $<HTMLInputElement>('[data-word="hp"]');
    expect(hp.placeholder).toBe('puntos de salud');
    type(hp, 'PS');
    expect($<HTMLInputElement>('#o-langok').checked).toBe(false);
    expect($('#lang-check').textContent).toContain('ps100-');
    expect(decodeURIComponent($<HTMLAnchorElement>('#report-fix').href)).toContain('hp: "puntos de salud" should be "ps"');
    await settle();
    expect(pieces()).toEqual([]);
    tick($<HTMLInputElement>('#o-langok'), true);
    await settle();
    expect(pieces().length).toBeGreaterThan(0);
    expect(pieces().join('')).not.toContain('puntos de salud');
  });

  it('back in English, the strings are exactly the English ones again', async () => {
    type($<HTMLSelectElement>('#o-lang'), 'english');
    await settle();
    expect(pieces()).toEqual(english);
    const st = decodeState(new URLSearchParams(location.search).get('s')!);
    expect(st.words).toEqual({});
    const v = verify(plan(st).entries, pieces().map((text) => ({ text, note: '' })), dexInfo, ALL_LEVELS, []);
    expect(v.failures).toEqual([]);
  });
});
