// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot, settle } from './setup';
import { encodeState, example, rule, type State } from '../../src/app/state';
import { addSetup, fresh, serialize, type Store } from '../../src/app/setups';

const withSpecies = (species: string): State => ({ ...example(), targets: [{ species, family: true, rules: [rule('great')] }] });
const saved = (): Store => JSON.parse(localStorage.getItem('ivsieve-setups')!);
let two: Store;

beforeAll(async () => {
  two = addSetup(fresh(withSpecies('medicham')), withSpecies('lanturn'), 'Lanturn').store;
  localStorage.setItem('ivsieve-setups', serialize(two));
  await boot(`?s=${encodeState(withSpecies('registeel'))}`);
}, 60_000);

describe('shared link, then back', () => {
  it('hides the picker while the shared settings are on screen', () => {
    expect($('.shared-note')).not.toBeNull();
    expect($('#setup-pick')).toBeNull();
  });
  it('Keep is explicit too', () => {
    expect($('#shared-keep').textContent).toBe('Keep as a new setup');
  });
  it('Back returns to the setup that was open, with nothing saved', async () => {
    ($('#shared-back') as HTMLButtonElement).click();
    await settle();
    expect($('.card h3').textContent).toBe('Lanturn');
    expect($('.shared-note')).toBeNull();
    expect(saved().setups.map((x) => x.name)).toEqual(['Medicham', 'Lanturn']); // the old "My setup" takes its species' name
    expect(saved().setups.map((x) => x.state.targets[0].species)).toEqual(['medicham', 'lanturn']);
    expect(decodeURIComponent(location.search)).not.toContain(encodeState(withSpecies('registeel')));
  });
});
