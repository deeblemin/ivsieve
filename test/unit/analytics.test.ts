// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { BEACON, startAnalytics } from '../../src/app/analytics';

describe('anonymous visit counter', () => {
  it('loads only on the real site, once, deferred, with the site token', () => {
    for (const host of ['localhost', '127.0.0.1', 'claude.ai', 'evil.example']) expect(startAnalytics(document, host)).toBe(false);
    expect(document.querySelectorAll('script')).toHaveLength(0);
    expect(startAnalytics(document, 'ivsieve.deeblemin.workers.dev')).toBe(true);
    expect(startAnalytics(document, 'ivsieve.com')).toBe(false); // already loaded
    const s = document.querySelector('script')!;
    expect(s.src).toBe(BEACON);
    expect(s.defer).toBe(true);
    expect(JSON.parse(s.dataset.cfBeacon!)).toEqual({ token: '1e18fad5482d4c98ad8bde62e1c03fd3' });
  });
});
