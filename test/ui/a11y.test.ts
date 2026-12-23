// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vitest';
import axe from 'axe-core';
import { $, $$, boot, settle, type } from './setup';

let clip: string[];
beforeAll(async () => { ({ clip } = await boot()); }, 60_000);

async function audit() {
  document.querySelectorAll('details').forEach((d) => (d.open = true));
  const r = await axe.run(document, {
    runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'],
    rules: { 'color-contrast': { enabled: false } }, // jsdom has no layout; contrast is tested from the CSS tokens
  });
  return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

describe('automated accessibility audit (axe)', () => {
  it('finds no violations on the default page', async () => {
    expect(await audit()).toEqual([]);
  });
  it('finds no violations with custom stat limits, two species and the IV checker filled in', async () => {
    $<HTMLButtonElement>('#add').click();
    await settle();
    type($$<HTMLInputElement>('[data-k="speciesName"]')[1], 'Medicham');
    type($('select[data-t="0"][data-r="0"][data-k="mode"]'), 'stats');
    await settle();
    for (const [j, v] of ['15', '15', '15'].entries()) type($(`[data-iv="0-${j}"]`), v);
    expect(await audit()).toEqual([]);
  });
});

describe('structure', () => {
  it('has landmarks, a skip link and labelled regions', () => {
    expect($('header.top')).not.toBeNull();
    expect($('main')).not.toBeNull();
    expect($('footer')).not.toBeNull();
    expect($('a.skip').getAttribute('href')).toBe('#result');
    expect($('#result').getAttribute('aria-labelledby')).toBe('result-h');
    expect($('#result-h')).not.toBeNull();
  });
  it('labels every form control', () => {
    for (const el of $$<HTMLInputElement>('input,select')) {
      const named = el.closest('label') || el.getAttribute('aria-label') || (el.id && document.querySelector(`label[for="${el.id}"]`));
      expect(named, el.outerHTML.slice(0, 80)).toBeTruthy();
    }
  });
  it('makes the scrolling IV table reachable by keyboard', () => {
    for (const s of $$('.scroll')) { expect(s.tabIndex).toBe(0); expect(s.getAttribute('aria-label')).toBeTruthy(); }
  });
});

describe('keyboard focus', () => {
  it('keeps focus on a control whose change redraws the form', async () => {
    $('[data-toggle="0"]').click(); // adding the second species closed it
    const sel = $<HTMLSelectElement>('select[data-t="0"][data-r="0"][data-k="mode"]');
    sel.focus();
    type(sel, 'top');
    await settle();
    expect(document.activeElement).toBe($('select[data-t="0"][data-r="0"][data-k="mode"]'));
    expect(document.activeElement).toBe(sel); // the very same one, so its open list or caret isn't lost either
  });
  it('keeps focus on the paste length select', async () => {
    const sel = $<HTMLSelectElement>('#o-len');
    sel.focus();
    type(sel, '10000');
    await settle();
    expect(document.activeElement?.id).toBe('o-len');
    type($('#o-len'), '5000');
    await settle();
  });
});

describe('screen reader announcements', () => {
  const announced = () => new Promise<string>((r) => setTimeout(() => r($('#announce').textContent!), 80));
  it('announces copies through a polite status region', async () => {
    expect($('#announce').getAttribute('aria-live')).toBe('polite');
    $<HTMLButtonElement>('[data-copy="0"]').click();
    await Promise.resolve();
    expect(clip.length).toBeGreaterThan(0);
    expect(await announced()).toMatch(/^Copied paste 1, for .+$/);
  });
  it('announces new results without making the whole result area live', async () => {
    expect($('#result').getAttribute('aria-live')).toBeNull();
    $<HTMLButtonElement>('[data-del="1"]').click();
    await settle();
    expect(await announced()).toMatch(/^Strings updated: \d+ pastes?, \d+\.\d% left to check\.$/);
  });
  it('reads out the single-IV check as it changes', () => {
    expect($('[data-ivout="0"]').getAttribute('aria-live')).toBe('polite');
  });
});

describe('color theme', () => {
  it('follows the device by default and remembers a manual choice', () => {
    const sel = $<HTMLSelectElement>('#theme');
    const pick = (v: string) => { sel.value = v; sel.dispatchEvent(new Event('input', { bubbles: true })); };
    expect(sel.value).toBe('system');
    expect(document.documentElement.dataset.theme).toBeUndefined();
    pick('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('ivsieve-theme')).toBe('dark');
    pick('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    pick('system');
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(localStorage.getItem('ivsieve-theme')).toBeNull();
  });
  it('does not touch the saved tool settings', () => {
    const before = location.hash;
    const sel = $<HTMLSelectElement>('#theme');
    sel.value = 'dark';
    sel.dispatchEvent(new Event('input', { bubbles: true }));
    expect(location.hash).toBe(before);
  });
});
