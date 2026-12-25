// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vitest';
import axe from 'axe-core';
import { announce } from '../../src/app/dom';
import { $, $$, boot, pause, settle, type, until } from './setup';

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
  const announced = () => new Promise<string>((r) => setTimeout(() => r($('#announce').lastElementChild?.textContent ?? ''), 80));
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
  it('keeps a message readable when another follows at once', async () => {
    const league = () => $<HTMLButtonElement>('[data-league="ultra"]');
    league().click();
    await settle();
    league().focus();
    league().click();
    await settle();
    const said = () => [...$('#announce').children].map((x) => x.textContent!);
    const off = () => said().findIndex((x) => /^Ultra League is off, .* Undo is available for 10 seconds\.$/.test(x));
    await until(() => off() >= 0 && said().slice(off() + 1).some((x) => x.startsWith('Strings updated')));
    expect($('#announce').getAttribute('aria-atomic')).toBe('false'); // or each new message would repeat the ones before it
    $<HTMLButtonElement>('#undo-close').click();
    expect(document.activeElement).toBe(league());
  });
  it('speaks inside an open panel, as everything behind it is silent', async () => {
    const dlg = document.createElement('dialog');
    dlg.setAttribute('open', '');
    document.body.append(dlg);
    announce('Copied');
    await pause(80);
    expect(dlg.querySelector('[role=status][aria-live=polite]')!.textContent).toBe('Copied');
    dlg.remove();
  });
  it('names each string by its length, and offers a way past its text', () => {
    const code = $('#p-0');
    expect(code.getAttribute('role')).toBe('group');
    expect(code.getAttribute('aria-label')).toMatch(/^(The string|String 1), [\d,]+ characters$/);
    const past = $<HTMLButtonElement>('[data-past="0"]');
    expect(past.tabIndex).toBe(-1); // not another stop for the Tab key
    expect(past.compareDocumentPosition(code) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    past.click();
    expect(document.activeElement).toBe($('[data-copy="0"]'));
  });
  it('leaves the species box its own name on arriving, before any suggestion', async () => {
    const box = $<HTMLInputElement>('#sp-0');
    box.focus();
    await pause(30);
    expect(box.getAttribute('aria-expanded')).toBe('true');
    expect(box.hasAttribute('aria-activedescendant')).toBe(false);
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.getElementById(box.getAttribute('aria-activedescendant')!)?.getAttribute('aria-selected')).toBe('true');
    box.blur();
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
