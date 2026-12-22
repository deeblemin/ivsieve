// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot } from './setup';
import { SCHEMA, example } from '../../src/app/state';

/** A list a newer version of the page saved (another tab, or a rollback): this page must not destroy it. */
const st = { ...example(), maxLen: 10000, aNewerField: 'kept in the backup' };
const raw = JSON.stringify({ v: 1, schema: SCHEMA + 1, current: 'a', setups: [{ id: 'a', name: 'From the future', state: st }] });
/** A link in the format from before versioned links. */
const oldLink = btoa(JSON.stringify({ ...example(), maxLen: 20000 })).replace(/=+$/, '');

beforeAll(async () => {
  localStorage.setItem('ivsieve-setups', raw);
  await boot(`#s=${oldLink}`);
}, 60_000);

describe('settings from another version', () => {
  it('opens what it understands of a newer list', () => {
    expect($<HTMLSelectElement>('#o-len').value).toBe('10000');
  });
  it('keeps the exact newer list aside before anything rewrites it', () => {
    expect(localStorage.getItem(`ivsieve-setups-v${SCHEMA + 1}`)).toBe(raw);
  });
  it('does not open a link without a version (only links from before this format), and says it could not be read', () => {
    expect($('.shared-note')!.textContent).toMatch(/This link couldn't be read/);
    expect($<HTMLSelectElement>('#o-len').value).not.toBe('20000');
  });
});
