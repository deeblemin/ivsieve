// @vitest-environment jsdom
/**
 * Settings opened from a link, on a device with setups of its own, and changes from other tabs. Everything acts on
 * what is on screen: Undo puts back exactly what it says (even on the first change, which saves the link as a new
 * setup), the name box never renames a setup that isn't on screen, and a setup deleted elsewhere doesn't vanish.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, $$, boot, settle, type } from './setup';
import { encodeState, example, rule, type State } from '../../src/app/state';
import { addSetup, fresh, serialize, type Store } from '../../src/app/setups';

const withSpecies = (...species: string[]): State => ({ ...example(), targets: species.map((s) => ({ species: s, family: true, rules: [rule('great'), rule('ultra')] })) });
const saved = (): Store => JSON.parse(localStorage.getItem('ivsieve-setups')!);
const onScreen = () => location.hash;
const names = () => saved().setups.map((x) => x.name);
const click = (sel: string) => $<HTMLButtonElement>(sel).click();

beforeAll(async () => {
  localStorage.setItem('ivsieve-setups', serialize(addSetup(fresh(withSpecies('medicham')), withSpecies('lanturn'), 'Lanturn').store));
  await boot(`#s=${encodeState(withSpecies('registeel', 'bastiodon'))}`);
}, 60_000);

describe('while a link waits to be kept', () => {
  it('offers no name box: there is no setup on screen to rename yet', () => {
    expect($('.shared-note')).not.toBeNull();
    expect($('#setup-name')).toBeNull();
    expect($('#setup-delete')).toBeNull(); // nor anything that acts on a setup that isn't on screen
  });
});

describe('Undo after each kind of change', () => {
  /** Every undoable change: Undo must bring back exactly what was on screen, and say so. */
  const CHANGES: [string, () => void][] = [
    ['removing a spread (the first change: it saves the link as a new setup)', () => click('[data-delrule="0-1"]')],
    ['removing a species', () => click('[data-del="1"]')],
    ['resetting the setup', () => click('#reset')],
  ];
  it.each(CHANGES)('%s', async (_, change) => {
    await settle();
    const before = onScreen();
    change();
    await settle();
    expect(onScreen()).not.toBe(before);
    click('#undo');
    await settle();
    expect(onScreen()).toBe(before);
    const open = saved().setups.find((x) => x.id === sessionStorage.getItem('ivsieve-tab-setup'))!;
    expect(encodeState(open.state)).toBe(before.replace('#s=', '')); // and saved as it is on screen
  });
  it('kept the link as one new setup, and left the others alone', () => {
    expect(names()).toEqual(['Medicham', 'Lanturn', expect.stringMatching(/^Shared: /)]);
  });
});

describe('another tab', () => {
  it('a deleted setup can still come back after another tab changes the list', async () => {
    const pick = $<HTMLSelectElement>('#setup-pick');
    type(pick, saved().setups[1].id); // Lanturn
    await settle();
    click('#setup-delete');
    await settle();
    expect(names()).not.toContain('Lanturn');
    const s = saved();
    s.setups[0].state = withSpecies('azumarill'); // another tab edits the setup now open here
    localStorage.setItem('ivsieve-setups', JSON.stringify(s));
    window.dispatchEvent(new StorageEvent('storage', { key: 'ivsieve-setups' }));
    await settle();
    expect($('#toast').hidden).toBe(false);
    click('#undo');
    await settle();
    expect(names()).toContain('Lanturn');
  });
  it('deleting the open setup elsewhere keeps it on screen with a note, and Keep saves it again', async () => {
    const id = sessionStorage.getItem('ivsieve-tab-setup');
    const shown = onScreen();
    const s = saved();
    const name = s.setups.find((x) => x.id === id)!.name;
    s.setups = s.setups.filter((x) => x.id !== id);
    s.current = s.setups[0].id;
    localStorage.setItem('ivsieve-setups', JSON.stringify(s));
    window.dispatchEvent(new StorageEvent('storage', { key: 'ivsieve-setups' }));
    await settle();
    expect(onScreen()).toBe(shown);
    expect($('.shared-note').textContent).toContain(`“${name}” was deleted in another tab.`);
    expect($('#setup-name')).toBeNull();
    click('#deleted-keep');
    await settle();
    expect(names()).toContain(name);
    expect($('.shared-note')).toBeNull();
  });
});
