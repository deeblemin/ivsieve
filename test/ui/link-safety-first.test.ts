// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot } from './setup';
import { encodeState, example, type State } from '../../src/app/state';

const risky: State = { ...example(), catchDays: 3, fresh: true, maxLen: 20000, guardsOff: ['!shiny'], keepNundo: false };

beforeAll(async () => { await boot(`#s=${encodeState(risky)}`); }, 60_000);

describe('a first visit through a link with settings that describe the sharer', () => {
  it('opens them made safe', () => {
    expect($<HTMLSelectElement>('#o-len').value).toBe('5000');
    expect($<HTMLInputElement>('#o-fresh')?.checked ?? false).toBe(false);
    // Protections the sharer switched off carry over (a deliberate share), and the note names them.
    expect($<HTMLInputElement>('[data-guard="!shiny"]').checked).toBe(false);
    expect($<HTMLInputElement>('#o-nundo').checked).toBe(false);
  });
  it('says what changed, once, until closed', () => {
    const note = $('.shared-note');
    expect(note.textContent).toMatch(/settings from a link/);
    expect(note.textContent).toMatch(/Never powered up/);
    expect(note.textContent).not.toMatch(/the link had|Characters per paste/);
    expect(note.textContent).toMatch(/turns off protection for Shiny and Nundos/);
    expect($('#shared-keep')).toBeNull(); // nothing saved to protect, so no Keep or Back
    ($('#link-close') as HTMLButtonElement).click();
    expect($('.shared-note')).toBeNull();
  });
});
