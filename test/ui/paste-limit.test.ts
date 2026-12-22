// @vitest-environment jsdom
/** Characters per paste belongs to the device: new setups and links keep it, and only this device's choice sets it. */
import { beforeAll, describe, expect, it } from 'vitest';
import { $, boot, pieces, settle, type } from './setup';
import { encodeState, example } from '../../src/app/state';

const linked = { ...example(), maxLen: 5000 };

beforeAll(async () => {
  localStorage.setItem('ivsieve-max-len', '10000');
  await boot(`#s=${encodeState(linked)}`);
}, 60_000);

const click = (s: string) => ($(s) as HTMLButtonElement).click();

describe('a device-wide paste limit', () => {
  it("keeps this device's limit when a link has another", () => {
    expect($<HTMLSelectElement>('#o-len').value).toBe('10000');
    expect($('.canary summary').textContent).toMatch(/10,000 characters/);
  });
  it('says it applies to every setup here', () => {
    expect($('#options, body').textContent).toMatch(/applies to every setup in this browser on this device/);
  });
  it('is saved for the device when changed, and a new blank setup keeps it', async () => {
    type($('#o-len'), '20000');
    await settle();
    expect(localStorage.getItem('ivsieve-max-len')).toBe('20000');
    click('#setup-new');
    await settle();
    expect($<HTMLSelectElement>('#o-len').value).toBe('20000');
  });
  it('follows a change made in another tab', async () => {
    localStorage.setItem('ivsieve-max-len', '5000');
    window.dispatchEvent(new StorageEvent('storage', { key: 'ivsieve-max-len' }));
    await settle();
    expect($<HTMLSelectElement>('#o-len').value).toBe('5000');
    for (const p of pieces()) expect(p.length).toBeLessThanOrEqual(5000);
  });
});
