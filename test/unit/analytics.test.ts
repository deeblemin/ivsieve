// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { BEACON, startAnalytics } from '../../src/app/analytics';

describe('anonymous visit counter', () => {
  it('loads only on the real site, once, deferred, with the site token', () => {
    for (const host of ['localhost', '127.0.0.1', 'claude.ai', 'evil.example', 'ivsieve.deeblemin.workers.dev']) expect(startAnalytics(document, host)).toBe(false);
    expect(document.querySelectorAll('script')).toHaveLength(0);
    expect(startAnalytics(document, 'ivsieve.com')).toBe(true);
    expect(startAnalytics(document, 'www.ivsieve.com')).toBe(false); // already loaded
    const s = document.querySelector('script')!;
    expect(s.src).toBe(BEACON);
    expect(s.defer).toBe(true);
    expect(JSON.parse(s.dataset.cfBeacon!)).toEqual({ token: '32c4b51dc1c24c1ea38a37d7b68c043f' });
  });
});
