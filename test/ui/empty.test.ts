// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { $, boot } from './setup';

describe('broken or empty settings', () => {
  it('falls back to saved settings when the link is garbage, and asks for a species when there is none', async () => {
    localStorage.setItem('ivsieve2', JSON.stringify({ targets: [{ species: '', family: true, rules: [] }] }));
    await boot('?s=%%%not-base64');
    expect($('.card h3').textContent).toBe('Choose a species');
    expect($('#result').textContent).toMatch(/Choose a species to get started/);
    expect($('#bar').hidden).toBe(true);
  }, 60_000);
});
