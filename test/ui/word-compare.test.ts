// @vitest-environment jsdom
/** A word that seems off can be compared with English right in its row: the same search must find the same number. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot, settle, tick, type, openWords } from './setup';

let clip: string[];
const flush = () => new Promise((r) => setTimeout(r, 80));
beforeAll(async () => {
  ({ clip } = await boot());
  type($<HTMLSelectElement>('#o-lang'), 'spanish');
  await settle();
  await openWords();
}, 60_000);

describe('comparing a word with English', () => {
  it('is tucked away until a word is marked wrong, then opens by itself', () => {
    const cmp = $<HTMLDetailsElement>('[data-wrow="shiny"] .w-compare');
    expect(cmp.open).toBe(false);
    tick($<HTMLInputElement>('[data-wans="shiny"][value="wrong"]'), true);
    expect(cmp.open).toBe(true);
  });
  it('copies the English search', async () => {
    ($('[data-ccopy="shiny|0"]') as HTMLButtonElement).click();
    await flush();
    expect(clip.at(-1)).toBe('shiny');
  });
  it('marks different counts, and treats two zeros as proving nothing', () => {
    type($<HTMLInputElement>('[data-ccount="en|shiny|0"]'), '12');
    type($<HTMLInputElement>('[data-ccount="spanish|shiny|0"]'), '0');
    expect($('[data-cmark="shiny|0"]').textContent).toMatch(/different: this word is wrong/);
    type($<HTMLInputElement>('[data-ccount="en|lucky|0"]'), '0');
    type($<HTMLInputElement>('[data-ccount="spanish|lucky|0"]'), '0');
    expect($('[data-cmark="lucky|0"]').textContent).toMatch(/none to compare/);
  });
  it('starts a fresh count for a new word, keeping the English one', async () => {
    type($<HTMLInputElement>('[data-word="shiny"]'), 'brillante');
    await settle();
    expect($<HTMLInputElement>('[data-ccount="spanish|shiny|0"]').value).toBe('');
    expect($<HTMLInputElement>('[data-ccount="en|shiny|0"]').value).toBe('12');
    expect($('[data-wrow="shiny"] .w-compare').textContent).toContain('brillante');
    type($<HTMLInputElement>('[data-ccount="spanish|shiny|0"]'), '12');
    expect($('[data-cmark="shiny|0"]').textContent).toMatch(/^✓ Same count\. Mark as working$/);
    // Same counts don't decide by themselves: the player's tap does, and it is the same answer as the radio.
    expect($<HTMLInputElement>('[data-wans="shiny"][value="ok"]').checked).toBe(false);
    $<HTMLButtonElement>('[data-cmark-ok="shiny"]').click();
    await settle();
    expect($<HTMLInputElement>('[data-wans="shiny"][value="ok"]').checked).toBe(true);
    expect($('[data-cmark="shiny|0"]').textContent).toBe('✓ Same count. Marked as working.');
    expect(JSON.parse(localStorage.getItem('ivsieve-words')!).spanish.shiny).toMatchObject({ as: 'brillante', s: 'ok' });
  });
  it('keeps the counts for the session, for a reload while in the game', () => {
    const saved = JSON.parse(sessionStorage.getItem('ivsieve-compare')!);
    expect(saved['en|shiny|0']).toBe('12');
    expect(saved['spanish|shiny|0|brillante']).toBe('12');
  });
});
