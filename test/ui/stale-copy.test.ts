// @vitest-environment jsdom
/**
 * Copying can never hand out strings made for older settings. Between a change and the new strings arriving
 * (a debounce, then the background build), every result copy button refuses and says why, whatever changed.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { $, $$, boot, pieces, settle, tick, pause } from './setup';
import { WORDS_KEY } from '../../src/app/wordCheck';

let clip: string[];
beforeAll(async () => { ({ clip } = await boot()); }, 60_000);

const RESULT_COPIES = '[data-copy],[data-xcopy]';
const guard = (t: string) => $<HTMLInputElement>(`[data-guard="${t}"]`);
/** Click every result copy button now; returns how many texts reached the clipboard. */
async function copyAll() {
  const before = clip.length;
  for (const b of $$<HTMLButtonElement>(RESULT_COPIES)) b.click();
  await Promise.resolve(); await Promise.resolve();
  return clip.length - before;
}

describe('a copy right after a change', () => {
  it('copies nothing until the strings for the new settings are on screen, then copies those', async () => {
    tick(guard('!shiny'), false);
    await settle();
    expect(pieces()[0]).not.toContain('!shiny');
    tick(guard('!shiny'), true); // protection back on: the strings on screen still select shinies
    const btn = $<HTMLButtonElement>('[data-copy="0"]');
    expect(btn.getAttribute('aria-disabled')).toBe('true');
    expect(btn.textContent).toBe('Updating…');
    expect($('#result').classList.contains('stale')).toBe(true);
    expect(await copyAll()).toBe(0);
    await pause(80);
    expect($('#announce').textContent).toMatch(/Strings are updating/);
    await settle();
    $<HTMLButtonElement>('[data-copy="0"]').click();
    await Promise.resolve();
    expect(clip.at(-1)).toContain('!shiny');
    expect(clip.at(-1)).toBe(pieces()[0]);
  });

  it('refuses even when the settings changed without any control on the page (another tab, storage), and catches up', async () => {
    await settle();
    localStorage.setItem(WORDS_KEY, JSON.stringify({ german: { shiny: { as: 'schillernd', s: 'ok' } } }));
    expect(await copyAll()).toBe(0);
    await settle(); // the refused click asked for new strings
    expect(await copyAll()).toBeGreaterThan(0);
    localStorage.removeItem(WORDS_KEY);
    await copyAll(); await settle();
  });
});

describe('every control on the page', () => {
  /** Controls with their own handling (setups, links, the IV checker, the word check). */
  const EXEMPT = new Set(['theme', 'link-in', 'setup-pick', 'setup-name', 'o-len']);
  const isExempt = (el: HTMLElement) => EXEMPT.has(el.id) || el.dataset.iv !== undefined || el.closest('dialog, #word-panel') !== null;

  it('never lets a copy hand out anything but the strings for the settings now on the page', async () => {
    await settle();
    const sel = (el: HTMLElement) => el.id ? `#${el.id}` : `${el.tagName.toLowerCase()}${Object.entries(el.dataset).map(([k, v]) => `[data-${k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}="${v}"]`).join('')}`;
    // Cards and options are redrawn after some changes: find each control again by what identifies it.
    const selectors = [...new Set($$<HTMLInputElement | HTMLSelectElement>('#session input, #session select, #targets input, #targets select, #keep input, #keep select, #opts input, #opts select')
      .filter((el) => !isExempt(el) && !el.disabled && el.type !== 'hidden').map(sel))];
    const tested: string[] = [];
    let refused = 0;
    for (const name of selectors) {
      if (!$(RESULT_COPIES)) throw new Error(`no strings before ${name}`);
      const el = document.querySelector<HTMLInputElement | HTMLSelectElement>(name);
      if (!el || el.disabled) continue;
      const isRadio = el instanceof HTMLInputElement && el.type === 'radio';
      if (isRadio && (el as HTMLInputElement).checked) continue; // reached through the group's other choices
      const was = isRadio ? $$<HTMLInputElement>(`input[type=radio][name="${(el as HTMLInputElement).name}"]`).find((r) => r.checked) : undefined;
      const wasSel = was && sel(was);
      const old = el instanceof HTMLInputElement && el.type === 'checkbox' ? String(el.checked) : el.value;
      if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) el.checked = !el.checked;
      else if (el instanceof HTMLSelectElement) { const o = [...el.options].find((x) => x.value !== el.value && !x.disabled); if (!o) continue; el.value = o.value; }
      else el.value = el.type === 'number' || /^\d*$/.test(el.value) ? String((Number(el.value) || 0) + 1) : el.value + 'x';
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      // Whatever a copy hands out now must be exactly what the strings for the new settings are.
      const at = clip.length;
      await copyAll();
      const early = clip.slice(at);
      await settle();
      if (early.length) {
        const after = clip.length;
        await copyAll();
        expect({ control: name, copied: early }).toEqual({ control: name, copied: clip.slice(after) });
      } else refused++;
      tested.push(name);
      // Put it back, so the next control starts from strings that exist.
      {
        const el = document.querySelector<HTMLInputElement | HTMLSelectElement>(wasSel ?? name)!;
        if (wasSel) (el as HTMLInputElement).checked = true;
        else if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) el.checked = old === 'true'; else el.value = old;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        await settle();
      }
    }
    expect(tested.length).toBeGreaterThan(15); // the guards alone are 15
    expect(refused).toBeGreaterThan(15);
  }, 300_000); // builds the strings about 100 times: 48 s locally, 100 s or more on a CI machine
});

describe('every copy button for results goes through the up-to-date check', () => {
  it('has no copy button kind beyond the guarded ones and the word-check samples', () => {
    const src = readdirSync('src', { recursive: true }).filter((f) => String(f).endsWith('.ts')).map((f) => readFileSync(`src/${f}`, 'utf8')).join('\n');
    const kinds = new Set([...src.matchAll(/data-([a-z]*(?:copy|canary))\b/g)].map((m) => m[1]));
    // ccopy and wcopy copy a sample word for the word check, not strings that select Pokémon; the paste test (canary) depends only on the length and language beside it.
    expect([...kinds].sort()).toEqual(['canary', 'ccopy', 'copy', 'wcopy', 'xcopy']);
    const main = readFileSync('src/main.ts', 'utf8');
    expect(main).toMatch(/\(b\.dataset\.copy \|\| b\.dataset\.xcopy \|\| b\.dataset\.tagsOk\) && !upToDate\(\)/);
  });
});
