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
