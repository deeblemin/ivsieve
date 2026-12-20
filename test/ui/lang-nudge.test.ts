// @vitest-environment jsdom
/** A browser set to another language gets a visible warning before copying English strings, and a way straight to the setting. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot, pieces } from './setup';

beforeAll(async () => {
  Object.defineProperty(navigator, 'language', { configurable: true, get: () => 'es-ES' });
  await boot();
}, 60_000);

describe('a non-English browser with the game language on English', () => {
  it('warns above the strings, as a warning, not fine print', () => {
    expect(pieces().length).toBeGreaterThan(0);
    const note = $('#result .lang-note .warn');
    expect(note.textContent).toMatch(/Is your game in another language\?/);
    expect(note.compareDocumentPosition($('#result .piece')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it('opens the game language setting from the button', () => {
    const box = $<HTMLDetailsElement>('.lang-box');
    expect(box.open).toBe(false);
    ($('#go-lang-box') as HTMLButtonElement).click();
    expect(box.open).toBe(true);
    expect(document.activeElement?.id).toBe('o-lang');
  });
});
