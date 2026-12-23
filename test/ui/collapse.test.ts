// @vitest-environment jsdom
/** With 2 or more species, cards can be closed to a one-line summary. Notes with protections stay visible. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, $$, boot, settle, type } from './setup';

const parts = (i: number) => $$(`[data-part="${i}"]`);
const closed = (i: number) => parts(i).every((p) => p.hidden) && !$(`[data-csum="${i}"]`).hidden;
beforeAll(async () => { await boot(); }, 60_000);

describe('closing species cards', () => {
  it('a lone card has no toggle and shows everything', async () => {
    type($<HTMLInputElement>('#sp-0'), 'Gardevoir');
    await settle();
    expect($('[data-toggle]')).toBeNull();
    expect(parts(0).every((p) => !p.hidden)).toBe(true);
  });
  it('cards added from a note start closed, with a summary; the card tapped stays open', async () => {
    $<HTMLButtonElement>('[data-evo-add="0|kirlia"]').click();
    await settle();
    expect(parts(0).every((p) => !p.hidden)).toBe(true);
    expect($('#card-h-0').getAttribute('aria-expanded')).toBe('true');
    expect(closed(1)).toBe(true);
    expect($('#card-h-1').getAttribute('aria-expanded')).toBe('false');
    expect($('[data-csum="1"]').textContent).toMatch(/^Great: top 100\n[\d,]+ matching IVs · \d+% left to check$/);
    // Notes with something to add stay in view; the others are left out while it's closed.
    expect($('[data-fam="1"]').classList.contains('bare')).toBe(false);
    expect($('[data-fam="1"] [data-evo-add="1|ralts"]')).not.toBeNull();
    // ...but only its buttons: the words sit in .ntext, which a closed card hides (style.css).
    expect($('[data-fam="1"] .ntext').textContent).toMatch(/Ralts/);
    expect($('[data-fam="1"] .ntext [data-evo-add]')).toBeNull();
    expect($('[data-evo="1"]').classList.contains('bare')).toBe(true);
    expect($('.card[data-i="1"]').classList.contains('closed')).toBe(true);
    expect($('#card-h-1').textContent).toBe('Kirlia');
    expect($('[data-del="1"]')).not.toBeNull(); // and so does Remove
  });
  it('opens and closes from its name, without a redraw', async () => {
    const toggle = $<HTMLButtonElement>('#card-h-1');
    toggle.click();
    expect(parts(1).every((p) => !p.hidden)).toBe(true);
    expect($('[data-csum="1"]').hidden).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect($('#card-h-1')).toBe(toggle);
    toggle.click();
    expect(closed(1)).toBe(true);
  });
  it('names settings that differ from a new spread in the summary', async () => {
    $<HTMLButtonElement>('#card-h-1').click();
    const sel = $<HTMLSelectElement>('[data-t="1"][data-r="0"][data-k="maxLevel"]');
    sel.value = '40';
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    sel.dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
    $<HTMLButtonElement>('#card-h-1').click();
    expect($('[data-csum="1"]').textContent).toMatch(/^Great: top 100, up to level 41 with best buddy\n/);
  });
  it('opens by itself when a field in it can not be read', async () => {
    expect(closed(1)).toBe(true);
    type($<HTMLInputElement>('[data-t="1"][data-r="0"][data-k="topN"]'), 'abc');
    await settle();
    expect(parts(1).every((p) => !p.hidden)).toBe(true);
    type($<HTMLInputElement>('[data-t="1"][data-r="0"][data-k="topN"]'), '100');
    await settle();
  });
  it('Undo puts cards back open or closed as they were', async () => {
    $<HTMLButtonElement>('#card-h-1').click();
    expect(closed(1)).toBe(true);
    $<HTMLButtonElement>('[data-del="0"]').click();
    await settle();
    expect($('[data-toggle]')).toBeNull(); // one card left: shown whole
    $<HTMLButtonElement>('#undo').click();
    await settle();
    expect(parts(0).every((p) => !p.hidden)).toBe(true);
    expect(closed(1)).toBe(true);
  });
  it('a new blank card is open, and stays open once a species is picked in it', async () => {
    $<HTMLButtonElement>('#add').click();
    await settle();
    expect(parts(2).every((p) => !p.hidden)).toBe(true);
    type($<HTMLInputElement>('#sp-2'), 'Ralts');
    await settle();
    expect(parts(2).every((p) => !p.hidden)).toBe(true);
  });
});

describe('closed-card styles', () => {
  it('hide note words and the evolution paragraph, not buttons or warnings', async () => {
    const css = (await import('node:fs')).readFileSync('src/style.css', 'utf8');
    expect(css).toMatch(/\.card\.closed \[data-evo\] p,\.card\.closed \.ntext\{display:none\}/);
    expect(css).not.toMatch(/\.card\.closed[^{]*(evo-adds|warn)[^{]*\{display:none/);
  });
});
