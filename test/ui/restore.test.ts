// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { $, boot, pieces } from './setup';
import { encodeState, example } from '../../src/app/state';

describe('opening a shared link', () => {
  it('restores the settings from the link', async () => {
    const st = example();
    st.targets = [{ species: 'medicham', family: false, rules: [{ ...st.targets[0].rules[0], league: 'great' }] }];
    st.maxLen = 10000;
    await boot(`#s=${encodeState(st)}`);
    expect($('.card h3').textContent).toBe('Medicham');
    // The paste limit is this device's own (5,000 on a new one): the link's doesn't change it, so the note has nothing to say.
    expect($<HTMLSelectElement>('#o-len').value).toBe('5000');
    expect($('.shared-note')?.textContent ?? '').not.toMatch(/Characters per paste|the link had/);
    expect(pieces()[0].startsWith('308&')).toBe(true);
    expect(document.querySelector('.example-note')).toBeNull(); // not a first visit: no example note
  }, 60_000);
});
