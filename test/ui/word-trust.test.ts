// @vitest-environment jsdom
/** Spanish (checked word by word on a device by others) used without checking here; a changed word is still checked. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, $$, boot, pieces, settle, tick } from './setup';
import { example, type State } from '../../src/app/state';
import { fresh, serialize } from '../../src/app/setups';
import { wordsFor } from '../../src/app/i18n';

const mine: State = { ...example(), lang: 'spanish', words: { cp: 'pcx' } };

beforeAll(async () => {
  localStorage.setItem('ivsieve-setups', serialize(fresh(mine, 'Mine')));
  await boot();
}, 60_000);

describe('using a device-checked language without checking it here', () => {
  it('withholds strings at first and offers to use the words without checking', () => {
    expect(pieces()).toEqual([]);
    expect($('#result [data-trust="on"]')).not.toBeNull();
  });
  it('still asks about the changed word after trusting the defaults', async () => {
    $<HTMLButtonElement>('#result [data-trust="on"]').click();
    await settle();
    expect(JSON.parse(localStorage.getItem('ivsieve-trust')!)).toEqual(['spanish']);
    expect(pieces()).toEqual([]);
    expect($('#result').textContent).toContain('check a word');
    expect($('#result [data-trust="on"]')).toBeNull();
  });
  it('shows strings, with a standing note, once the changed word is checked', async () => {
    ($('#words-open') as HTMLButtonElement).click();
    expect($('#word-panel [data-trust="off"]')).not.toBeNull();
    expect($('#words-left').textContent).toContain('A changed word needs checking');
    tick($<HTMLInputElement>('[data-wans="cp"][value="ok"]'), true);
    await settle();
    expect(pieces().length).toBeGreaterThan(0);
    expect(pieces().join(' ')).toContain('pcx');
    expect(pieces().join(' ')).toContain(wordsFor('spanish').hp);
    expect($('#result').textContent).toMatch(/Not checked on this device: \d+ default words, used as checked on a device by others/);
    expect($('#words-left').textContent).toMatch(/Using the default words without checking \(1 of \d+ checked here\)/);
  });
  it('withholds strings again when checking on this device is turned back on', async () => {
    $<HTMLButtonElement>('#word-panel [data-trust="off"]').click();
    await settle();
    expect(JSON.parse(localStorage.getItem('ivsieve-trust')!)).toEqual([]);
    expect(pieces()).toEqual([]);
    expect($$('#word-panel [data-trust="on"]').length).toBe(1);
  });
});
