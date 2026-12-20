// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot } from './setup';
import { encodeState, example, rule, type State } from '../../src/app/state';
import { addSetup, fresh, serialize } from '../../src/app/setups';

const withSpecies = (species: string): State => ({ ...example(), targets: [{ species, family: true, rules: [rule('great')] }] });
let before: string;

beforeAll(async () => {
  let s = addSetup(fresh(withSpecies('medicham'), 'Medicham'), withSpecies('lanturn'), 'Lanturn').store;
  s = { ...s, current: s.setups[0].id };
  localStorage.setItem('ivsieve-setups', serialize(s));
  before = serialize(s);
  // a reload or bookmark of the Lanturn setup, with protections toggled in a different order
  const linked = { ...withSpecies('lanturn') };
  await boot(`#s=${encodeState(linked)}`);
}, 60_000);

describe('a link to settings already saved (reload, bookmark, home screen)', () => {
  it('opens that setup with no note and no new setup', () => {
    expect($('.card h3').textContent).toBe('Lanturn');
    expect($('.shared-note')).toBeNull();
    expect(($('#setup-pick') as HTMLSelectElement).selectedOptions[0].textContent).toBe('Lanturn');
    expect(JSON.parse(localStorage.getItem('ivsieve-setups')!).setups).toEqual(JSON.parse(before).setups);
  });
});
