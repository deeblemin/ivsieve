// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { $, boot } from './setup';
import type { Job } from '../../src/app/worker';

// A builder whose safety check fails (as a bug would make it): the page must show no string and offer a report.
vi.mock('../../src/app/worker', async (orig) => ({
  ...(await orig<typeof import('../../src/app/worker')>()),
  run: (job: Job) => ({
    id: job.id,
    outcome: { result: { pieces: [{ text: '184&0attack', note: '' }], warnings: [], refined: false }, check: { ok: false, failures: ['Azumarill: piece 1 would transfer #184 (johto) 15/15/15 at level 20'], leftoverShare: 0 }, config: { useStars: true, perDex: false }, tried: 1 },
  }),
}));

beforeAll(async () => { vi.spyOn(console, 'error').mockImplementation(() => {}); await boot(); }, 60_000);

describe('when the safety check fails', () => {
  it('shows no string', () => {
    expect($('#result').textContent).toMatch(/couldn't build strings for these settings that pass its safety check, so none are shown\. This is a bug in IV Sieve/);
    expect($('#result .piece')).toBeNull();
  });
  it('offers a pre-filled GitHub issue with what it takes to reproduce it', () => {
    const a = $<HTMLAnchorElement>('#result a[href*="/issues/new"]');
    expect(a.textContent).toBe('Report it on GitHub');
    const url = new URL(a.href);
    expect(url.searchParams.get('title')).toBe('Safety check failed');
    const body = url.searchParams.get('body')!;
    expect(body).toMatch(/Settings: \S+#s=\d+\./);
    expect(body).toContain('- Azumarill: piece 1 would transfer #184 (johto) 15/15/15 at level 20');
    expect(body).toMatch(/Build: /);
  });
});
