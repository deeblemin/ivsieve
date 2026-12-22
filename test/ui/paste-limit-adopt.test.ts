// @vitest-environment jsdom
/** Before the paste limit was per device, setups kept their own: on first run, the one open here becomes the device's. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot } from './setup';
import { example } from '../../src/app/state';
import { fresh, serialize } from '../../src/app/setups';

beforeAll(async () => {
  localStorage.setItem('ivsieve-setups', serialize(fresh({ ...example(), maxLen: 20000 }, 'Mine')));
  await boot();
}, 60_000);

describe('the first run with a device-wide paste limit', () => {
  it('adopts the limit of the setup open on this device', () => {
    expect($<HTMLSelectElement>('#o-len').value).toBe('20000');
    expect(localStorage.getItem('ivsieve-max-len')).toBe('20000');
  });
});
