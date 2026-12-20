// @vitest-environment jsdom
/** Setups saved when each kept its own language: the one last open gives the device its language, and every setup follows. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot, settle, type } from './setup';
import { encodeState, example, type State } from '../../src/app/state';
import { addSetup, fresh, serialize } from '../../src/app/setups';

const spanish: State = { ...example(), catchDays: 3, lang: 'spanish', words: { hp: 'ps' } };
const english: State = { ...example(), catchDays: 9 };

beforeAll(async () => {
  const st = addSetup(fresh(english, 'English one'), spanish, 'Spanish one').store; // the Spanish one is current
  localStorage.setItem('ivsieve-setups', serialize(st));
  await boot();
  await settle();
}, 60_000);

describe('upgrading to one game language per device', () => {
  it('takes the language of the setup last open', () => {
    expect($<HTMLSelectElement>('#o-lang').value).toBe('spanish');
    expect(JSON.parse(localStorage.getItem('ivsieve-lang')!)).toMatchObject({ lang: 'spanish', words: { hp: 'ps' }, chosen: true });
  });
  it('uses it in every setup', async () => {
    type($<HTMLSelectElement>('#setup-pick'), [...document.querySelectorAll<HTMLOptionElement>('#setup-pick option')].find((o) => o.textContent === 'English one')!.value);
    await settle();
    expect($<HTMLInputElement>('#o-days').value).toBe('9');
    expect($<HTMLSelectElement>('#o-lang').value).toBe('spanish');
  });
  it("keeps each language's fixes when switching away and back, and links carry only the one in use", async () => {
    type($<HTMLSelectElement>('#o-lang'), 'german');
    await settle();
    const link = new URLSearchParams(location.hash.slice(1)).get('s')!;
    const { decodeState } = await import('../../src/app/state');
    expect(decodeState(link).words).toEqual({});
    type($<HTMLSelectElement>('#o-lang'), 'spanish');
    await settle();
    expect(decodeState(new URLSearchParams(location.hash.slice(1)).get('s')!).words).toEqual({ hp: 'ps' });
  });
  it("still recognises the player's own link to a setup, whatever language it was saved with", async () => {
    const { matchSetup, parseStore } = await import('../../src/app/setups');
    const store = parseStore(localStorage.getItem('ivsieve-setups'), null).store!;
    expect(matchSetup(store, { ...english, lang: 'german' })?.name).toBe('English one');
    expect(encodeState(english)).toBeTruthy();
  });
});
