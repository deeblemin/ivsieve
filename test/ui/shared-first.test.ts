// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot, settle, type } from './setup';
import { encodeState, example, rule, type State } from '../../src/app/state';
import type { Store } from '../../src/app/setups';

const withSpecies = (species: string): State => ({ ...example(), targets: [{ species, family: true, rules: [rule('great')] }] });

beforeAll(async () => { await boot(`#s=${encodeState(withSpecies('registeel'))}`); }, 60_000);

describe('first visit through a shared link', () => {
  it('shows the settings, says where they came from, and saves them at once so a reload keeps them', () => {
    expect($('.card h3').textContent).toBe('Registeel');
    expect($('.shared-note').textContent).toContain('Opened from a shared link, and saved on this device.');
    expect($('.example-note')).toBeNull();
    const s: Store = JSON.parse(localStorage.getItem('ivsieve-setups')!);
    expect(s.setups.map((x) => x.name)).toEqual(['Registeel']);
    expect(s.setups[0].state.targets[0].species).toBe('registeel');
  });
  it('a change makes it the visitor\'s own setup', async () => {
    type($<HTMLInputElement>('[data-k="topN"]'), '40');
    await settle();
    const s: Store = JSON.parse(localStorage.getItem('ivsieve-setups')!);
    expect(s.setups.map((x) => x.name)).toEqual(['Registeel']);
    expect(s.setups[0].state.targets[0].species).toBe('registeel');
    expect(JSON.parse(localStorage.getItem('ivsieve2')!).targets[0].rules[0].topN).toBe('40');
  });
});

describe('the setups tip', () => {
  it('shows once, after a reset, while there is only one setup', async () => {
    ($('#reset') as HTMLButtonElement).click();
    await settle();
    expect($('#toast').textContent).toMatch(/Tip: “Duplicate”, under “Save or share this setup” at the top of the page, keeps more than one\./);
    ($('#undo') as HTMLButtonElement).click();
    await settle();
    ($('#reset') as HTMLButtonElement).click();
    await settle();
    expect($('#toast').textContent).not.toMatch(/Tip/);
  });
});
