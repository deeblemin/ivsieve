// @vitest-environment jsdom
/** The IV tools, and reset with Undo. (each file starts from a fresh page, so the files can run in parallel). */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { $, $$, boot, pieces, settle, tick, type, flush, until } from './setup';
import { verify, compile, ALL_LEVELS } from '../../src/engine';
import { mon } from '../helpers';
import { dexInfo } from '../../src/data';
import { decodeState, guardsFor, GUARD_LABELS } from '../../src/app/state';
import { plan } from '../../src/app/plan';

let clip: string[];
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

describe('IV tools', () => {
  it('lists each spread when opened, and opens its whole table in a panel', async () => {
    const d = $<HTMLDetailsElement>('[data-klist="0"]').closest('details')!;
    d.open = true;
    d.dispatchEvent(new Event('toggle'));
    await until(() => $('[data-klist="0"] .ivt-open')); // its code loads the first time
    const open = $$<HTMLButtonElement>('[data-klist="0"] .ivt-open');
    expect(open).toHaveLength(1);
    expect(open[0].textContent).toMatch(/^Great League · [\d,]+ IVstop 100, up to level 50/);
    open[0].click();
    await until(() => $('dialog.iv-panel'));
    const panel = $('dialog.iv-panel');
    expect(panel.querySelector('h2')!.textContent).toMatch(/: Great League$/);
    expect(panel.querySelectorAll('tbody tr').length).toBeGreaterThanOrEqual(100); // every row, not a sample
  });
  it('shows each IV\'s rank and stats, best first', () => {
    expect($$('dialog.iv-panel thead tr:last-child th').map((t) => t.textContent)).toEqual(['#', 'IVs', 'CP', 'Lvl', 'Atk', 'Def', 'HP']);
    const rows = $$('dialog.iv-panel tbody tr');
    const bb = rows.findIndex((tr) => /Also kept as a best buddy \(up to level 51\)/.test(tr.textContent!));
    const end = bb < 0 ? rows.length : bb; // this species may have no best-buddy-only keeps; the unit tests cover those
    rows.forEach((tr, k) => {
      if (k === bb) return;
      const c = [...tr.children].map((td) => td.textContent!);
      expect(+c[2]).toBeLessThanOrEqual(1500);
      expect(+c[3]).toBeLessThanOrEqual(k > end ? 51 : 50);
      expect(c[1]).toMatch(/^\d+\/\d+\/\d+$/);
    });
    const ranks = rows.slice(0, end).map((tr) => +tr.firstElementChild!.textContent!);
    expect(ranks[0]).toBe(1);
    expect(ranks).toEqual([...ranks].sort((a, z) => a - z));
    expect(Math.max(...ranks)).toBeLessThanOrEqual(100);
  });
  it('closes the panel with Done and returns to the spread', async () => {
    $<HTMLButtonElement>('dialog.iv-panel [data-ivclose]').click();
    await flush();
    expect(document.querySelector('dialog.iv-panel')).toBeNull();
    expect(document.documentElement.classList.contains('panel-open')).toBe(false);
    expect(document.activeElement).toBe($('[data-klist="0"] .ivt-open'));
  });
  it('checks a single IV', async () => {
    const box = (j: number) => $<HTMLInputElement>(`[data-iv="0-${j}"]`);
    type(box(0), '15'); await flush();
    expect($('[data-ivout="0"]').textContent).toMatch(/Enter three IVs/);
    type(box(1), '15'); type(box(2), '15'); await flush(); await flush();
    expect($('[data-ivout="0"]').textContent).toMatch(/Keeper \(.*Hundo.*\)\. The strings never select it\./);
    expect($('[data-ivout="0"]').textContent).toMatch(/Great: rank [\d,]+ of 4,096, CP [\d,]+ at level/);
    type(box(0), '9'); type(box(1), '3'); await flush(); await flush();
    expect($('[data-ivout="0"]').textContent).toMatch(/Not a keeper/);
    // A non-keeper also says what the strings do with it.
    const said = (iv: string[]) => { iv.forEach((v, j) => type(box(j), v)); };
    const seen = new Set<string>();
    for (const iv of [['0', '0', '1'], ['9', '3', '15'], ['0', '15', '15'], ['1', '15', '15'], ['2', '14', '15'], ['3', '15', '14']]) {
      said(iv); await flush(); await flush();
      const t = $('[data-ivout="0"]').textContent!;
      if (/^Keeper/.test(t)) continue;
      const m = /Not a keeper under these rules\. (The strings select it for transfer\.|The strings don't select it, so it stays for you to check by hand\.|The strings select it for transfer at levels [\d ,toand]+\. At levels [\d ,toand]+ it stays for you to check by hand\.)/.exec(t);
      expect(m, t).not.toBeNull();
      seen.add(m![1].slice(0, 22));
    }
    expect(seen.size).toBeGreaterThan(1);
    type(box(0), '9'); type(box(1), '3'); type(box(2), '15'); await flush(); await flush();
    type(box(2), '16'); await flush();
    expect($('[data-ivout="0"]').textContent).toMatch(/whole number from 0 to 15/);
  });
});

describe('reset to defaults', () => {
  it('resets every setting, offers Undo, and Undo brings them back', async () => {
    type($('input[data-k="topN"]'), '33');
    tick($('[data-guard="!shiny"]'), false);
    $<HTMLButtonElement>('#add').click();
    await settle();
    const before = location.hash;
    $<HTMLButtonElement>('#reset').click();
    await settle();
    expect($$('.card')).toHaveLength(1);
    expect($<HTMLInputElement>('input[data-k="topN"]').value).toBe('100');
    expect($<HTMLInputElement>('[data-guard="!shiny"]').checked).toBe(true);
    expect($('#toast').hidden).toBe(false);
    expect($('#toast').textContent).toMatch(/This setup was reset to defaults/);
    expect(document.activeElement?.id).toBe('undo');
    $<HTMLButtonElement>('#undo').click();
    await settle();
    expect(location.hash).toBe(before);
    expect($$('.card')).toHaveLength(2);
    expect($<HTMLInputElement>('input[data-k="topN"]').value).toBe('33');
    expect($('#toast').hidden).toBe(true);
  });
  it('drops the Undo offer after the next change', async () => {
    $<HTMLButtonElement>('#reset').click();
    await settle();
    expect($('#toast').hidden).toBe(false);
    tick($('#o-nundo'), false);
    await settle();
    expect($('#toast').hidden).toBe(true);
  });
  it('offers Undo after removing a species or a spread', async () => {
    $<HTMLButtonElement>('#add').click();
    await settle();
    type($$<HTMLInputElement>('[data-k="speciesName"]')[1], 'Medicham');
    await settle();
    expect($('.card header [data-del]')).toBeNull(); // Remove is no longer next to the name
    $<HTMLButtonElement>('[data-del="1"]').click();
    await settle();
    expect($$('.card')).toHaveLength(1);
    expect($('#toast').textContent).toMatch(/Removed Medicham\./);
    expect(document.activeElement?.id).toBe('undo');
    $<HTMLButtonElement>('#undo').click();
    await settle();
    expect($$('.card h3').map((h) => h.textContent)).toEqual(['Azumarill', 'Medicham']);
    $<HTMLButtonElement>('[data-addrule="0"][data-league="ultra"]').click();
    await settle();
    $<HTMLButtonElement>('[data-delrule="0-1"]').click();
    await settle();
    expect($('#toast').textContent).toMatch(/Removed Ultra League\./);
    $<HTMLButtonElement>('#undo').click();
    await settle();
    expect($$('.rule')).toHaveLength(3);
  }, 90_000);
  it('lets the Undo note be dismissed, and closes it after 10 seconds', async () => {
    const toggle = document.querySelector<HTMLButtonElement>('[data-toggle="0"][aria-expanded="false"]');
    toggle?.click(); // a rule is removed on an open card
    const removeAndRestore = async (dismiss: () => void) => {
      $<HTMLButtonElement>('[data-duprule="0-0"]').click();
      await settle();
      const n = $$('.rule').length;
      const dels = $$<HTMLButtonElement>('[data-delrule^="0-"]');
      dels[dels.length - 1].focus();
      dels[dels.length - 1].click();
      await settle();
      expect($('#toast').hidden).toBe(false);
      expect(document.activeElement?.id).toBe('undo');
      dismiss();
      expect($('#toast').hidden).toBe(true);
      expect(document.activeElement?.closest('.card')).toBe($('.card')); // back where the player was, not at the top of the page
      expect($$('.rule')).toHaveLength(n - 1); // dismissing keeps the removal
    };
    await removeAndRestore(() => $<HTMLButtonElement>('#undo-close').click());
    await removeAndRestore(() => $('#undo').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['setTimeout', 'clearTimeout'] });
    try {
      await removeAndRestore(() => { vi.advanceTimersByTime(9_000); expect($('#toast').hidden).toBe(false); vi.advanceTimersByTime(1_001); });
    } finally { vi.useRealTimers(); }
    await settle();
  }, 120_000);
});
