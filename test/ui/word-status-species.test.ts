// @vitest-environment jsdom
/** The word-check status under Options follows the species: gender words asked for Indeedee aren't counted after switching away. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot, pieces, settle, type } from './setup';
import { example, rule, type State } from '../../src/app/state';
import { fresh, serialize } from '../../src/app/setups';

const mine: State = { ...example(), lang: 'spanish', targets: [{ species: 'indeedee_female', family: true, rules: [rule('great')] }] };

beforeAll(async () => {
  localStorage.setItem('ivsieve-setups', serialize(fresh(mine, 'Mine')));
  localStorage.setItem('ivsieve-trust', JSON.stringify(['spanish']));
  await boot();
  await settle();
}, 60_000);

describe('the word-check status after changing species', () => {
  it('counts the gender words while a gendered species is picked', () => {
    expect($('#words-status').textContent).toMatch(/^2 new words need checking/);
    expect(pieces()).toEqual([]);
  });
  it('drops them once the species no longer needs them', async () => {
    type($<HTMLInputElement>('#sp-0'), 'Azumarill');
    await settle();
    expect(pieces().length).toBeGreaterThan(0);
    expect($('#words-status').textContent).toMatch(/^✓ Using the default words without checking/);
    expect($('#words-status').className).toBe('ok');
  });
});
