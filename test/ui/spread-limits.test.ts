// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vitest';
import { $, $$, boot, pieces, settle, type, flush, until } from './setup';
import { decodeState } from '../../src/app/state';

const linked = () => decodeState(new URLSearchParams(location.hash.slice(1)).get('s')!);
const pick = (sel: string, value: string) => { $<HTMLSelectElement>(sel).value = value; $(sel).dispatchEvent(new Event('input', { bubbles: true })); };

beforeAll(async () => { await boot(); }, 60_000);

describe('top N with a minimum Attack (a breakpoint)', () => {
  it('offers the field, explained, on a Top N spread', () => {
    const f = $<HTMLInputElement>('[data-k="topAtkMin"]');
    expect(f.closest('label')!.textContent).toMatch(/Min Attack/);
    expect($(`#${f.getAttribute('aria-describedby')}`).textContent).toMatch(/breakpoint/);
  });
  it('keeps the bulkiest IVs that reach the Attack, and says so', async () => {
    pick('[data-k="rankBy"]', 'bulk');
    type($<HTMLInputElement>('[data-k="topAtkMin"]'), '96');
    await settle();
    expect(linked().targets[0].rules[0]).toMatchObject({ rankBy: 'bulk', topAtkMin: '96' });
    expect(pieces().length).toBeGreaterThan(0);
    const d = $('[data-klist="0"]').closest('details') as HTMLDetailsElement;
    d.open = true; d.dispatchEvent(new Event('toggle'));
    await until(() => $('[data-klist="0"]').textContent!.includes('top 100')); // its code loads the first time
    expect($('[data-klist="0"]').textContent).toMatch(/top 100 by bulk, Attack 96\+, up to level 50/);
  });
  it('the IV check ranks among those IVs, or says the Attack falls short', async () => {
    const box = (j: number) => $<HTMLInputElement>(`[data-iv="0-${j}"]`);
    ['15', '0', '0'].forEach((v, j) => type(box(j), v)); await flush(); await flush();
    expect($('[data-ivout="0"]').textContent).toMatch(/rank [\d,]+ of [\d,]+ with Attack 96\+/);
    ['0', '15', '15'].forEach((v, j) => type(box(j), v)); await flush(); await flush();
    expect($('[data-ivout="0"]').textContent).toMatch(/Attack [\d.]+ at level [\d.]+, under the 96 minimum/);
  });
});

describe('bulk minimum in custom limits', () => {
  it('appears with the other limits and reaches the link', async () => {
    pick('[data-k="mode"]', 'stats');
    await settle();
    const bulk = $<HTMLInputElement>('[data-k="bulkMin"]');
    expect(bulk.getAttribute('aria-label')).toBe('Bulk product at least');
    type(bulk, '20000');
    await settle();
    expect(linked().targets[0].rules[0]).toMatchObject({ mode: 'stats', bulkMin: '20000' });
    expect($$('[data-k="topAtkMin"]')).toHaveLength(0);
  });
});
