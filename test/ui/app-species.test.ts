// @vitest-environment jsdom
/** Adding and changing species and their spreads. (each file starts from a fresh page, so the files can run in parallel). */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { $, $$, boot, pieces, settle, tick, type } from './setup';
import { verify, compile, ALL_LEVELS } from '../../src/engine';
import { mon } from '../helpers';
import { dexInfo } from '../../src/data';
import { decodeState, guardsFor, GUARD_LABELS } from '../../src/app/state';
import { plan } from '../../src/app/plan';

let clip: string[];
const flush = () => new Promise((r) => setTimeout(r, 80));
beforeAll(async () => { ({ clip } = await boot()); }, 60_000);

/** Independently re-check what is on screen against the state saved in the URL. */
function recheck(levels: readonly number[] = ALL_LEVELS) {
  const st = decodeState(new URLSearchParams(location.hash.slice(1)).get('s')!);
  const { entries } = plan(st);
  const user = guardsFor(st).filter((g) => !GUARD_LABELS.some(([t]) => t === g));
  const v = verify(entries, pieces().map((text) => ({ text, note: '' })), dexInfo, levels, user);
  expect(v.failures).toEqual([]);
  return st;
}

describe('species and rules', () => {
  it('adds a species by name and builds strings for both', async () => {
    $<HTMLButtonElement>('#add').click();
    await settle();
    expect($$('.card')).toHaveLength(2);
    type($$<HTMLInputElement>('[data-k="speciesName"]')[1], 'Medicham');
    await settle();
    expect($$('.card h3')[1].textContent).toBe('Medicham');
    expect(pieces().join()).toMatch(/(^|[,&!])308([,&]|$)/);
    recheck();
  });
  it('ignores names that are not species, and says so when leaving the box', async () => {
    const el = $$<HTMLInputElement>('[data-k="speciesName"]')[1];
    el.focus();
    type(el, 'Medizzzz');
    await settle();
    expect($$('.card h3')[1].textContent).toBe('Medicham');
    expect($$('[data-shint]')[1].textContent).toMatch(/Nothing matches "Medizzzz"/);
    expect($$('[data-shint]')[1].classList.contains('warn')).toBe(false);
    el.blur();
    expect($$('[data-shint]')[1].textContent).toMatch(/still using Medicham/);
    expect($$('[data-shint]')[1].classList.contains('warn')).toBe(true);
    type(el, 'medicham');
    expect($$('[data-shint]')[1].textContent).toBe('');
  });
  it('suggests species as you type, forgiving typos, and picks with the keyboard or a tap', async () => {
    const el = $$<HTMLInputElement>('[data-k="speciesName"]')[1];
    el.focus();
    type(el, 'medi');
    const ul = document.getElementById(el.getAttribute('aria-controls')!)!;
    expect(el.getAttribute('aria-expanded')).toBe('true');
    expect(ul.hidden).toBe(false);
    const names = () => [...ul.querySelectorAll('[role=option] span')].map((x) => x.textContent);
    expect(names().slice(0, 2)).toEqual(['Meditite', 'Medicham']);
    expect(el.getAttribute('aria-activedescendant')).toBe(ul.children[0].id);
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(el.getAttribute('aria-activedescendant')).toBe(ul.children[1].id);
    expect(ul.children[1].getAttribute('aria-selected')).toBe('true');
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(el.value).toBe('Medicham');
    expect(el.getAttribute('aria-expanded')).toBe('false');
    expect(ul.hidden).toBe(true);
    type(el, 'azumaril');
    expect(names()[0]).toBe('Azumarill');
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(ul.hidden).toBe(true);
    type(el, 'galar stun');
    expect(names()[0]).toBe('Stunfisk (Galarian)');
    (ul.children[0] as HTMLElement).click();
    await settle();
    expect(el.value).toBe('Stunfisk (Galarian)');
    expect($$('.card h3')[1].textContent).toBe('Stunfisk (Galarian)');
    type(el, 'Medicham');
    el.blur();
    await settle();
    expect($$('.card h3')[1].textContent).toBe('Medicham');
    expect(ul.hidden).toBe(true);
  });
  it('shows suggestions again when the box is tapped with text left in it', async () => {
    const el = $$<HTMLInputElement>('[data-k="speciesName"]')[1];
    const ul = document.getElementById(el.getAttribute('aria-controls')!)!;
    el.focus();
    type(el, 'azu');
    el.blur();
    expect(ul.hidden).toBe(true);
    el.focus();
    await new Promise((r) => setTimeout(r, 10));
    expect(ul.hidden).toBe(false);
    expect([...ul.querySelectorAll('[role=option] span')].map((x) => x.textContent)).toContain('Azumarill');
    expect($$('[data-shint]')[1].classList.contains('warn')).toBe(false); // the "isn't a species name" note gives way to the list
    type(el, 'Medicham');
    el.blur();
    await settle();
    expect($$('.card h3')[1].textContent).toBe('Medicham');
  });
  it('removes a species', async () => {
    $<HTMLButtonElement>('[data-del="1"]').click();
    await settle();
    expect($$('.card')).toHaveLength(1);
  });
  it('adds and removes a league', async () => {
    $<HTMLButtonElement>('[data-addrule="0"][data-league="little"]').click();
    await settle();
    expect($$('.rule')).toHaveLength(2);
    $<HTMLButtonElement>('[data-delrule="0-1"]').click();
    await settle();
    expect($$('.rule')).toHaveLength(1);
  });
  it('adds a second spread for a league that already has one, and duplicates a spread', async () => {
    $<HTMLButtonElement>('[data-addrule="0"][data-league="great"]').click();
    await settle();
    expect($$('.rhead').map((h) => h.textContent)).toEqual(['Great #1 League spread', 'Great #2 League spread']);
    type($('select[data-t="0"][data-r="1"][data-k="rankBy"]'), 'bulk');
    await settle();
    $<HTMLButtonElement>('[data-duprule="0-0"]').click();
    await settle();
    expect($$('.rule')).toHaveLength(3);
    expect($$<HTMLSelectElement>('select[data-k="rankBy"]').map((x) => x.value)).toEqual(['product', 'product', 'bulk']);
    recheck();
    $<HTMLButtonElement>('[data-delrule="0-2"]').click();
    await settle();
    $<HTMLButtonElement>('[data-delrule="0-1"]').click();
    await settle();
    expect($$('.rhead').map((h) => h.textContent)).toEqual(['Great League spread']);
  });
  it('switches a rule to custom stat limits with a range hint, and holds the strings when nothing qualifies', async () => {
    type($('select[data-t="0"][data-r="0"][data-k="mode"]'), 'stats');
    await settle();
    expect($('[data-range="0-0"]').textContent).toMatch(/^Possible with levels up to 50/);
    type($('input[data-t="0"][data-r="0"][data-k="defMin"]'), '9999');
    await settle();
    expect(pieces()).toEqual([]);
    expect($('#result').textContent).toContain('Defense at least: No Azumarill can meet this, so nothing would be kept.');
    expect($('input[data-t="0"][data-r="0"][data-k="defMin"]').getAttribute('aria-invalid')).toBe('true');
    type($('input[data-t="0"][data-r="0"][data-k="defMin"]'), '');
    type($('select[data-t="0"][data-r="0"][data-k="mode"]'), 'top');
    await settle();
  });
  it('a minimum CP still keeps the top N and verifies', async () => {
    const count = () => Number($('[data-ksum="0"]').textContent!.match(/: ([\d,]+) of/)![1].replace(',', ''));
    const before = count();
    type($('input[data-t="0"][data-r="0"][data-k="cpMin"]'), '1495');
    await settle();
    expect(count()).toBeGreaterThanOrEqual(100);
    recheck();
    type($('input[data-t="0"][data-r="0"][data-k="cpMin"]'), '');
    await settle();
    expect(count()).toBe(before);
  });
  it('explains how to read the paste test', () => {
    expect($('.canary').textContent).toMatch(/All your Pokémon show up/);
    expect($('.canary').textContent).toMatch(/,cp99999,hp1-/);
  });
  it('family toggle limits the scope to one Pokedex number', async () => {
    tick($('[data-k="family"]'), false);
    await settle();
    expect(pieces()[0].startsWith('184&')).toBe(true);
    tick($('[data-k="family"]'), true);
    await settle();
    expect(pieces()[0].startsWith('183,184,298&')).toBe(true);
  });
  it('Best Buddy toggle updates the label level when max level changes', async () => {
    type($('select[data-t="0"][data-r="0"][data-k="maxLevel"]'), '40');
    await settle();
    expect($('.rule label.check').textContent).toMatch(/level 41/);
    type($('select[data-t="0"][data-r="0"][data-k="maxLevel"]'), '50');
    await settle();
  });
});
