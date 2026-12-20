// @vitest-environment jsdom
import { beforeAll, expect, it } from 'vitest';
import { $, boot, settle } from './setup';
import { example, rule, type State } from '../../src/app/state';
import { fresh, serialize, type Store } from '../../src/app/setups';

const withSpecies = (species: string): State => ({ ...example(), targets: [{ species, family: true, rules: [rule('great')] }] });
const saved = (): Store => JSON.parse(localStorage.getItem('ivsieve-setups')!);

beforeAll(async () => {
  localStorage.setItem('ivsieve-setups', serialize(fresh(withSpecies('corsola_galarian'), 'Corsola (Galarian)')));
  await boot();
}, 60_000);

it('a name taken from the species follows a reset to defaults', async () => {
  expect($<HTMLInputElement>('#setup-name').value).toBe('Corsola (Galarian)');
  ($('#reset') as HTMLButtonElement).click();
  await settle();
  await new Promise((r) => setTimeout(r, 50));
  expect(saved().setups[0].name).toBe('Azumarill');
  expect($<HTMLInputElement>('#setup-name').value).toBe('Azumarill');
  expect($('#stays-name').textContent).toBe('Azumarill');
});

it('a reset keeps a typed name, says so and offers to rename it', async () => {
  const box = $<HTMLInputElement>('#setup-name');
  box.value = 'Great League';
  box.dispatchEvent(new Event('input', { bubbles: true }));
  box.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  expect(saved().setups[0].name).toBe('Great League');
  ($('#reset') as HTMLButtonElement).click();
  await settle();
  expect(saved().setups[0].name).toBe('Great League');
  expect($('#toast span').textContent).toBe('This setup was reset to defaults. It kept its name, “Great League”.');
  expect($('#undo-rename').hidden).toBe(false);
  ($('#undo-rename') as HTMLButtonElement).click();
  expect($('#toast').hidden).toBe(true);
  expect(document.activeElement?.id).toBe('setup-name');
});

it('a species-based name that follows the reset needs no rename offer', async () => {
  const box = $<HTMLInputElement>('#setup-name');
  box.value = 'Azumarill';
  box.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  ($('#reset') as HTMLButtonElement).click();
  await settle();
  expect($('#toast span').textContent).not.toContain('kept its name');
  expect($('#undo-rename').hidden).toBe(true);
});

it('clearing a typed name names the setup after its species again, and it follows from then on', async () => {
  const box = $<HTMLInputElement>('#setup-name');
  box.value = 'Great League';
  box.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  box.value = '';
  box.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  expect(saved().setups[0].name).toBe('Azumarill');
  expect(box.value).toBe('Azumarill');
  const species = $<HTMLInputElement>('[data-k="speciesName"]');
  species.value = 'Medicham';
  species.dispatchEvent(new Event('input', { bubbles: true }));
  species.dispatchEvent(new Event('change', { bubbles: true }));
  await settle();
  await new Promise((r) => setTimeout(r, 50));
  expect(saved().setups[0].name).toBe('Medicham');
});
