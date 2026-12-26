// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vitest';
import { $, $$, boot, pieces, settle, type, flush, pause } from './setup';
import { example, rule, type State } from '../../src/app/state';
import { fresh, serialize, type Store } from '../../src/app/setups';

const withSpecies = (species: string): State => ({ ...example(), targets: [{ species, family: true, rules: [rule('great')] }] });
const saved = (): Store => JSON.parse(localStorage.getItem('ivsieve-setups')!);
const click = (sel: string) => ($(sel) as HTMLButtonElement).click();
let first: Store;

beforeAll(async () => {
  first = fresh(withSpecies('medicham'));
  localStorage.setItem('ivsieve-setups', serialize(first));
  await boot();
}, 60_000);

describe('named setups', () => {
  it('stays out of the way with one setup', () => {
    expect($('.card h3').textContent).toBe('Medicham');
    expect($<HTMLDetailsElement>('#setup-manage').open).toBe(false); // one folded line
    expect($('#setup-manage summary').textContent).toBe('Save or share this setup');
    expect($('#setup-pick')).toBeNull();
    expect($('.example-note')).toBeNull();
    expect($<HTMLInputElement>('#setup-bar #setup-name').value).toBe('Medicham'); // its name, editable here; the old "My setup" took its species' name
    expect(saved().setups[0].name).toBe('Medicham');
    expect($('#setup-bar').textContent).toContain('Duplicate makes a copy and opens it; this one stays as it is.');
    expect($('#setup-save').textContent).toBe('Duplicate');
    expect($('#share').textContent).toBe('Copy link to this setup');
    expect($('#reset').textContent).toBe('Reset to defaults');
  });

  it('saves a copy as a new setup named after its species, opens it and offers to rename it', async () => {
    click('#setup-save');
    await settle();
    const s = saved();
    expect(s.setups.map((x) => x.name)).toEqual(['Medicham', 'Medicham (2)']);
    expect(s.current).toBe(s.setups[1].id);
    expect($('#setup-bar').hidden).toBe(false);
    expect($<HTMLSelectElement>('#setup-pick').value).toBe(s.setups[1].id);
    expect($<HTMLDetailsElement>('#setup-manage').open).toBe(true);
    expect(document.activeElement?.id).toBe('setup-name');
    // with several setups, everything about them sits together at the top, once
    for (const id of ['setup-save', 'setup-new', 'share', 'reset', 'setup-delete']) { expect($$(`#${id}`)).toHaveLength(1); expect($(`#setup-bar #${id}`)).not.toBeNull(); }
    expect($('#setup-manage').textContent).toContain('A copy of “Medicham”: change anything here, and that one stays as it was.');
    expect($('#announce').textContent + '').toBeDefined();
  });

  it('renames as you type (blank keeps the old name)', async () => {
    const box = $<HTMLInputElement>('#setup-name');
    type(box, 'GL sweep');
    await pause(500);
    expect(saved().setups[1].name).toBe('GL sweep');
    expect($$<HTMLOptionElement>('#setup-pick option').map((o) => o.textContent)).toEqual(['Medicham', 'GL sweep']);
    type(box, '   ');
    await pause(500);
    expect(saved().setups[1].name).toBe('GL sweep');    type(box, 'medicham');
    await pause(500);
    expect(saved().setups[1].name).toBe('medicham (2)');
    expect($('#name-taken').textContent).toBe('Another setup has that name, so this one is “medicham (2)”.');
    box.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    expect(box.value).toBe('medicham (2)');
    type(box, 'GL sweep');
    await pause(500);
    expect($('#name-taken').hidden).toBe(true);
    expect(saved().setups[1].name).toBe('GL sweep');
    type(box, '');
    box.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    expect(saved().setups[1].name).toBe('Medicham (2)'); // cleared: named after its species again
    expect(box.value).toBe('Medicham (2)');
    type(box, 'GL sweep');
    await pause(500);
  });

  it('keeps edits to each setup separate', async () => {
    const name = $<HTMLInputElement>('[data-k="speciesName"]');
    type(name, 'Registeel');
    await settle();
    expect(saved().setups.map((x) => x.state.targets[0].species)).toEqual(['medicham', 'registeel']);
    type($<HTMLSelectElement>('#setup-pick'), saved().setups[0].id);
    expect($('.card h3').textContent).toBe('Medicham');
    await settle();
    expect(pieces().length).toBeGreaterThan(0);
    expect(saved().current).toBe(saved().setups[0].id);
    expect(sessionStorage.getItem('ivsieve-tab-setup')).toBe(saved().setups[0].id);
    expect(decodeURIComponent(location.hash)).toMatch(/^#s=/);
  });

  it('starts a blank setup, ready for its species', async () => {
    $<HTMLDetailsElement>('#setup-manage').open = true;
    click('#setup-new');
    expect(document.activeElement).toBe($('[data-k="speciesName"]')); // in the same tap, or an iPhone opens no keyboard
    expect($<HTMLDetailsElement>('#setup-manage').open).toBe(false); // out of the way of the species
    await settle();
    expect(document.activeElement).toBe($('[data-k="speciesName"]'));
    expect(saved().setups.map((x) => x.name)).toEqual(['Medicham', 'GL sweep', 'New setup']);
    expect($('.card h3').textContent).toBe('Choose a species');
  });

  it('never gives the next setup the name still in the name box', async () => {
    const names = () => saved().setups.map((x) => x.name);
    const before = names();
    type($<HTMLSelectElement>('#setup-pick'), saved().setups[1].id);
    await settle();
    $('#setup-name').focus(); // and it keeps the focus, as on an iPhone, where tapping a button doesn't take it
    click('#setup-new');
    await settle();
    expect(names()).toEqual([...before, 'New setup (2)']);
    click('#setup-delete');
    await settle();
    expect(names()).toEqual(before);
    type($<HTMLSelectElement>('#setup-pick'), saved().setups[2].id);
    await settle();
  });

  it('deletes with Undo, which puts it back where it was', async () => {
    click('#setup-delete');
    await settle();
    expect(saved().setups.map((x) => x.name)).toEqual(['Medicham', 'GL sweep']);
    expect($('#toast').textContent).toMatch(/Deleted New setup/);
    expect($<HTMLSelectElement>('#setup-pick').selectedOptions[0].textContent).toBe('GL sweep');
    click('#undo');
    await settle();
    expect(saved().setups.map((x) => x.name)).toEqual(['Medicham', 'GL sweep', 'New setup']);
    expect($<HTMLSelectElement>('#setup-pick').selectedOptions[0].textContent).toBe('New setup');
  });

  it('Undo after a reset restores only the open setup', async () => {
    type($<HTMLSelectElement>('#setup-pick'), saved().setups[1].id);
    await settle();
    click('#reset');
    await settle();
    expect($('#toast').textContent).toMatch(/This setup was reset to defaults\./);
    expect($('#toast').textContent).not.toMatch(/Tip/); // already has several setups
    expect(saved().setups[1].state.targets[0].species).toBe('azumarill');
    click('#undo');
    await settle();
    expect(saved().setups[1].state.targets[0].species).toBe('registeel');
    expect(saved().setups[0].state.targets[0].species).toBe('medicham');
  });

  it('follows changes made in another tab', async () => {
    const s = saved();
    s.setups[1].state = withSpecies('lanturn');
    s.setups.push({ id: 'other-tab', name: 'From another tab', state: withSpecies('bastiodon') });
    localStorage.setItem('ivsieve-setups', JSON.stringify(s));
    window.dispatchEvent(new StorageEvent('storage', { key: 'ivsieve-setups' }));
    await settle();
    expect($('.card h3').textContent).toBe('Lanturn');
    expect($$<HTMLOptionElement>('#setup-pick option').map((o) => o.textContent)).toContain('From another tab');
    // and saving here doesn't drop the other tab's setup
    type($<HTMLInputElement>('[data-k="speciesName"]'), 'Medicham');
    await settle();
    expect(saved().setups.map((x) => x.name)).toContain('From another tab');
  });

  it('never replaces an edit typed here that is not saved yet', async () => {
    const box = $<HTMLInputElement>('[data-k="topN"]');
    type(box, '33'); // saved after a short pause
    const s = saved();
    s.setups.push({ id: 'another', name: 'Another', state: example() });
    localStorage.setItem('ivsieve-setups', JSON.stringify(s));
    window.dispatchEvent(new StorageEvent('storage', { key: 'ivsieve-setups' }));
    await settle();
    expect($<HTMLInputElement>('[data-k="topN"]').value).toBe('33');
    const open = saved().setups.find((x) => x.id === sessionStorage.getItem('ivsieve-tab-setup'))!;
    expect(open.state.targets[0].rules[0].topN).toBe('33');
    expect(saved().setups.map((x) => x.name)).toContain('Another');
  });

  it('limits the list to 100', async () => {
    const s = saved();
    while (s.setups.length < 100) s.setups.push({ id: `x${s.setups.length}`, name: `Extra ${s.setups.length}`, state: example() });
    localStorage.setItem('ivsieve-setups', JSON.stringify(s));
    window.dispatchEvent(new StorageEvent('storage', { key: 'ivsieve-setups' }));
    await flush();
    expect($<HTMLButtonElement>('#setup-new').disabled).toBe(true);
    expect($('#setup-manage').textContent).toMatch(/You have 100 setups/);
  });

  it('escapes names', async () => {
    const s = saved();
    s.setups[0].name = '<img src=x onerror=alert(1)>';
    localStorage.setItem('ivsieve-setups', JSON.stringify(s));
    window.dispatchEvent(new StorageEvent('storage', { key: 'ivsieve-setups' }));
    await flush();
    expect($('#setup-bar img')).toBeNull();
    expect($$<HTMLOptionElement>('#setup-pick option')[0].textContent).toBe('<img src=x onerror=alert(1)>');
  });
});
