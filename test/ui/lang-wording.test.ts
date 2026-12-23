// @vitest-environment jsdom
/**
 * The Game language box, the picker and the result note tell one story about a language (langStatus), and every search
 * term the page shows in its prose is written as the strings write it.
 */
import { beforeAll, describe, expect, it, vi } from 'vitest';
// Spanish as it is once a device check covers every word, whichever were added since the last one.
vi.mock('../../src/app/i18n', async (orig) => ({ ...(await orig<typeof import('../../src/app/i18n')>()), ADDED_SINCE: {} }));
import { $, $$, boot, pieces, settle, type } from './setup';
import { LANGUAGES, WORD_LIST } from '../../src/app/i18n';
import { keywordOf } from '../../src/app/translate';
import { answer, type WordStore } from '../../src/app/wordCheck';

const label = (c: string) => $$<HTMLOptionElement>('#o-lang option').find((o) => o.value === c)!.textContent;

beforeAll(async () => {
  // German checked word by word on this device, by this player.
  let st: WordStore = {};
  for (const [w] of WORD_LIST) st = answer(st, 'german', w, 'ok', {});
  localStorage.setItem('ivsieve-words', JSON.stringify(st));
  Object.defineProperty(navigator, 'language', { configurable: true, value: 'es-MX' });
  await boot();
}, 60_000);

describe('the language picker', () => {
  it('marks each language by what the player has to do', () => {
    expect(label('english')).toBe('English');
    expect(label('spanish')).toBe('Español (España) ✓');
    expect(label('german')).toBe('Deutsch ✓ (checked here)');
    expect(label('french')).toBe('Français (check words first)');
  });
  it("offers the phone's language in one tap, changing nothing until tapped", async () => {
    expect($<HTMLSelectElement>('#o-lang').value).toBe('english');
    expect($('#lang-suggest').textContent).toMatch(/^Your phone is set to Español \(Latinoamérica\)\. Is your game too\?/);
    $<HTMLButtonElement>('[data-lang-pick]').click();
    await settle();
    expect($<HTMLSelectElement>('#o-lang').value).toBe('latinamericanspanish');
    expect($('#lang-suggest')).toBeNull();
  });
});

describe('regional twins', () => {
  it('says which game each is for, and the word that tells them apart', async () => {
    expect($('#lang-region').textContent).toBe(`For games set to Español (Latinoamérica). If your game calls shiny Pokémon “${LANGUAGES.spanish.terms.shiny}”, choose Español (España).`);
    type($<HTMLSelectElement>('#o-lang'), 'spanish');
    await settle();
    expect($('#lang-region').textContent).toBe(`For games set to Español (España). If your game calls shiny Pokémon “${LANGUAGES.latinamericanspanish.terms.shiny}”, choose Español (Latinoamérica).`);
  });
  it('has no such note for a language without a twin', async () => {
    type($<HTMLSelectElement>('#o-lang'), 'german');
    await settle();
    expect($('#lang-region')).toBeNull();
  });
});

describe('one story per language', () => {
  it('a language checked on a device: optional everywhere, never "checked once"', async () => {
    Object.defineProperty(navigator, 'language', { configurable: true, value: 'es-ES' }); // so nothing to tell apart: twin-language.test.ts has the rest
    type($<HTMLSelectElement>('#o-lang'), 'spanish');
    await settle();
    const box = $('.lang-box').textContent!;
    expect(box).toMatch(/checked word by word on a device \(December 2026\), so checking them in your game is optional/);
    expect(box).not.toMatch(/each word is checked once/);
    expect(box.match(/December 2026/g)).toHaveLength(1); // said once, not in two status lines
    expect($('#words-status').textContent).toBe('No words checked on this device yet (optional)');
  });
  it('a language nobody has checked: the player checks each word once', async () => {
    type($<HTMLSelectElement>('#o-lang'), 'french');
    await settle();
    expect($('.lang-box').textContent).toMatch(/each word is checked once in your game/);
    expect($('.lang-box').textContent).not.toMatch(/optional/);
  });
});

describe('terms shown in the page', () => {
  it('are written as the strings write them, whatever the language', async () => {
    type($<HTMLSelectElement>('#o-lang'), 'spanish');
    await settle();
    type($<HTMLInputElement>('#o-days'), '3');
    await settle();
    expect(pieces().length).toBeGreaterThan(0);
    const es = LANGUAGES.spanish.terms;
    expect($('#o-days-hint').textContent).toContain(`${es.age}0-2`);
    expect(pieces().join(',')).toContain(`${es.age}0-2`);
    // The class: no code shown outside the word check (whose English column is meant to be English) uses an English
    // site word that Spanish writes differently.
    const english = (t: string) => { const w = keywordOf(t.replace(/^!/, '')); return w !== null && es[w] !== undefined && es[w] !== w; };
    for (const c of $$('code').filter((x) => !x.closest('#word-panel'))) {
      for (const tok of c.textContent!.split(/[&|,:;]/)) expect(english(tok), `${tok} in ${c.parentElement?.id || c.parentElement?.className}`).toBe(false);
    }
  });
});
