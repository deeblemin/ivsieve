// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { $, boot, pieces } from './setup';
import { encodeState, example } from '../../src/app/state';

describe('opening a shared link', () => {
  it('restores the settings from the link', async () => {
    const st = example();
    st.targets = [{ species: 'medicham', family: false, rules: [{ ...st.targets[0].rules[0], league: 'great' }] }];
    st.maxLen = 10000;
    await boot(`?s=${encodeState(st)}`);
    expect($('.card h3').textContent).toBe('Medicham');
    // A longer paste limit is the sharer's device, not this one: it opens at the safe limit, and the note says so.
    expect($<HTMLSelectElement>('#o-len').value).toBe('5000');
    expect($('.shared-note').textContent).toMatch(/Characters per paste is 5,000 \(the link had 10,000\)/);
    expect(pieces()[0].startsWith('308&')).toBe(true);
    expect(document.querySelector('.example-note')).toBeNull(); // not a first visit: no example note
  }, 60_000);
});
