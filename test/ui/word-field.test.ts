// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot, settle, type, openWords } from './setup';
import { decodeState } from '../../src/app/state';

beforeAll(async () => {
  await boot();
  type($<HTMLSelectElement>('#o-lang'), 'spanish');
  await settle();
  await openWords();
}, 60_000);

describe('correcting a game word', () => {
  it('refuses search symbols, says why, and holds the strings', async () => {
    const shiny = $<HTMLInputElement>('[data-word="shiny"]');
    type(shiny, 'variocolor,4*');
    await settle();
    expect(shiny.getAttribute('aria-invalid')).toBe('true');
    expect(shiny.closest('label')!.querySelector('.field-err')!.textContent).toMatch(/Letters only/);
    expect($('#result').textContent).toMatch(/the word for shiny: letters only/);
    expect(decodeState(new URLSearchParams(location.hash.slice(1)).get('s')!).words.shiny).toBeUndefined(); // never reaches the settings
  });
  it('accepts a real word', async () => {
    const shiny = $<HTMLInputElement>('[data-word="shiny"]');
    type(shiny, 'variocolor');
    await settle();
    expect(shiny.getAttribute('aria-invalid')).toBe('false');
    expect($('#result').textContent).not.toMatch(/letters only/);
  });
  it('an unreadable word goes with the words it was typed over', async () => {
    const bad = async () => { type($<HTMLInputElement>('[data-word="shiny"]'), 'variocolor,4*'); await settle(); expect($('#result').textContent).toMatch(/letters only/); };
    await bad();
    $<HTMLButtonElement>('#words-reset').click();
    await settle();
    expect($('#result').textContent).not.toMatch(/letters only/);
    await bad();
    type($<HTMLSelectElement>('#o-lang'), 'english');
    await settle();
    expect($('#result').textContent).not.toMatch(/letters only/);
  });
});
