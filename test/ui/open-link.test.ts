// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { $, boot } from './setup';
import { encodeState, example } from '../../src/app/state';

beforeAll(async () => {
  // Opened from a home screen icon.
  window.matchMedia = ((q: string) => ({ matches: q.includes('standalone'), media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  await boot();
}, 60_000);

describe('opening a pasted link in the installed app', () => {
  it('is tucked away under Options', () => {
    const box = $<HTMLDetailsElement>('.open-link');
    expect(box.open).toBe(false);
    expect(box.textContent).toMatch(/can't open links itself/);
  });
  it('explains when the text is not a link to a setup', () => {
    $<HTMLInputElement>('#link-in').value = 'https://example.com/';
    $<HTMLButtonElement>('#link-open').click();
    expect($('#link-err').hidden).toBe(false);
  });
  it('opens a real link', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {}); // jsdom can't navigate, and says so
    const v = encodeState({ ...example(), maxLen: 3000 });
    $<HTMLInputElement>('#link-in').value = `https://ivsieve.com/#s=${v}`;
    $<HTMLInputElement>('#link-in').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect($('#link-err').hidden).toBe(true);
    errors.mockRestore();
  });
});
