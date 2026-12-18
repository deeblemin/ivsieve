// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot, settle, tick, type } from './setup';

beforeAll(async () => { await boot(); }, 60_000);

/** Time the synchronous part of an input handler: what runs before the browser can paint. */
function timed(fn: () => void): number {
  const t = performance.now();
  fn();
  return performance.now() - t;
}

describe('input responsiveness (INP)', () => {
  it('a checkbox responds without waiting for the strings', async () => {
    const ms = timed(() => tick($('input[data-k="bestBuddy"]'), false));
    expect($('#result').classList.contains('busy')).toBe(false); // heavy work has not started yet
    expect(ms).toBeLessThan(100);
    await settle();
    tick($('input[data-k="bestBuddy"]'), true);
    await settle();
  });
  it('typing a number responds immediately', async () => {
    const ms = timed(() => type($('input[data-k="topN"]'), '99'));
    expect(ms).toBeLessThan(50);
    await settle();
    type($('input[data-k="topN"]'), '100');
    await settle();
  });
  it('adding a league re-renders quickly and defers the strings', async () => {
    const ms = timed(() => $<HTMLButtonElement>('[data-addrule="0"][data-league="little"]').click());
    expect(ms).toBeLessThan(150);
    await settle();
    $<HTMLButtonElement>('[data-delrule="0-1"]').click();
    await settle();
  });
  it('saving and switching setups re-render quickly and defer the strings', async () => {
    const save = timed(() => $<HTMLButtonElement>('#setup-save').click());
    expect(save).toBeLessThan(150);
    await settle();
    const pick = $<HTMLSelectElement>('#setup-pick');
    const ms = timed(() => type(pick, pick.options[0].value));
    expect(ms).toBeLessThan(150);
    expect($('#result').classList.contains('busy')).toBe(false);
    await settle();
  });
  it('the IV checker defers its work past the keystroke', async () => {
    const ms = timed(() => type($('[data-iv="0-0"]'), '15'));
    expect(ms).toBeLessThan(20);
    await settle();
  });
  it('merges several quick changes into one computation', async () => {
    let runs = 0;
    const r = $('#result');
    const obs = new MutationObserver(() => { if (r.classList.contains('busy')) runs++; });
    obs.observe(r, { attributes: true, attributeFilter: ['class'] });
    tick($('[data-guard="!shiny"]'), false);
    tick($('[data-guard="!lucky"]'), false);
    tick($('[data-guard="!shadow"]'), false);
    await settle();
    obs.disconnect();
    expect(runs).toBe(1);
    for (const g of ['!shiny', '!lucky', '!shadow']) tick($(`[data-guard="${g}"]`), true);
    await settle();
  });
  it('keeps the species list small: suggestions only, no 1,000-option list in the page', () => {
    expect(document.querySelector('datalist')).toBeNull();
    expect(document.querySelectorAll('[role=option]').length).toBeLessThanOrEqual(8);
  });
});
