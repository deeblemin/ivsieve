// @vitest-environment jsdom
/** The word-check status under Options follows the species: gender words asked for Indeedee aren't counted after switching away. */
import { vi } from 'vitest';
// As it was before the gender and size words were checked on a device in Spanish: they're asked even when trusted.
vi.mock('../../src/app/i18n', async (orig) => ({ ...(await orig<typeof import('../../src/app/i18n')>()), ADDED_SINCE: { spanish: ['male', 'female', 'xs', 'xl'] } }));
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot, pieces, settle, type } from './setup';
import { example, rule, type State } from '../../src/app/state';
import { fresh, serialize } from '../../src/app/setups';

const mine: State = { ...example(), lang: 'spanish', targets: [{ species: 'indeedee_female', family: true, rules: [rule('great')] }] };

beforeAll(async () => {
  Object.defineProperty(navigator, 'language', { configurable: true, value: 'es-ES' }); // so nothing to tell apart: twin-language.test.ts has the rest
  localStorage.setItem('ivsieve-setups', serialize(fresh(mine, 'Mine')));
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
    expect($('#words-status').textContent).toBe('No words checked on this device yet (optional)'); // the box's intro says where they were checked
    expect($('#words-status').className).toBe('hint'); // as in English
  });
});
