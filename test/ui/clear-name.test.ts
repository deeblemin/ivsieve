// @vitest-environment jsdom
import { beforeAll, expect, it } from 'vitest';
import { $, boot, settle, pause } from './setup';
import { example, rule, type State } from '../../src/app/state';
import { fresh, serialize, type Store } from '../../src/app/setups';

const withSpecies = (species: string): State => ({ ...example(), targets: [{ species, family: true, rules: [rule('great')] }] });
const saved = (): Store => JSON.parse(localStorage.getItem('ivsieve-setups')!);

beforeAll(async () => {
  localStorage.setItem('ivsieve-setups', serialize(fresh(withSpecies('corsola_galarian'), 'Corsola (Galarian)')));
  await boot();
}, 60_000);

it('clearing a typed name names the setup after its species again, and it follows from then on', async () => {
  const box = $<HTMLInputElement>('#setup-name');
  box.value = 'Great League';
  box.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  box.value = '';
  box.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  expect(saved().setups[0].name).toBe('Corsola (Galarian)');
  expect(box.value).toBe('Corsola (Galarian)');
  const species = $<HTMLInputElement>('[data-k="speciesName"]');
  species.value = 'Medicham';
  species.dispatchEvent(new Event('input', { bubbles: true }));
  species.dispatchEvent(new Event('change', { bubbles: true }));
  await settle();
  await pause(50);
  expect(saved().setups[0].name).toBe('Medicham');
});
