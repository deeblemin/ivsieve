// @vitest-environment node
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error plain JS module without types
import { builtFiles, headersForAll, liveProblems, waitForRelease } from '../../scripts/live-lib.mjs';

type Reply = { status?: number; body?: string; headers?: Record<string, string> };
let dist: string, site: string, server: Server, replies: Record<string, Reply>;
const HEADERS = '/assets/*\n  Cache-Control: public\n/*\n  X-Content-Type-Options: nosniff\n';
beforeEach(async () => {
  dist = mkdtempSync(join(tmpdir(), 'ivsieve-live-'));
  for (const d of ['assets', 'guides']) mkdirSync(join(dist, d));
  for (const [f, text] of Object.entries({ 'index.html': '<p>new</p>', '404.html': '<p>nothing here</p>', 'sw.js': 'sw', 'guides/index.html': '<p>list</p>', 'guides/a.html': '<p>guide</p>', 'assets/a.js': 'a', _headers: HEADERS })) writeFileSync(join(dist, f), text);
  const all = { 'x-content-type-options': 'nosniff' };
  replies = { '/': { body: '<p>new</p>', headers: all }, '/sw.js': { body: 'sw' }, '/assets/a.js': { body: 'a' }, '/404.html': { status: 307 }, '/guides/index.html': { status: 307 }, '/guides': { status: 307 }, '/guides/': { body: '<p>list</p>' }, '/guides/a.html': { status: 307 }, '/guides/a': { body: '<p>guide</p>' }, '/no-such-page': { status: 404, body: '<p>nothing here</p>' } };
  server = createServer((req, res) => { const r = replies[req.url!] ?? { status: 404 }; res.writeHead(r.status ?? 200, r.headers).end(r.body); });
  await new Promise<void>((done) => { server.listen(0, '127.0.0.1', done); });
  site = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
});
afterEach(() => { server.closeAllConnections(); server.close(); });

describe('comparing the published site with the build', () => {
  it('finds nothing wrong when every file is served', async () => {
    expect(builtFiles(dist)).toEqual(['404.html', 'assets/a.js', 'guides/a.html', 'guides/index.html', 'index.html', 'sw.js']);
    expect(await liveProblems(site, dist)).toEqual([]);
  });
  it('says when the site still serves another version', async () => {
    replies['/'].body = '<p>old</p>';
    expect(await liveProblems(site, dist)).toEqual([expect.stringContaining('still serves another version')]);
  });
  it('lists files that are missing or different, and headers that are gone', async () => {
    replies['/'].headers = {};
    delete replies['/assets/a.js'];
    replies['/sw.js'].body = 'old';
    expect(await liveProblems(site, dist)).toEqual(["The page's x-content-type-options header is missing or different.", 'assets/a.js answered with status 404.', 'sw.js is not the file built from this release.']);
  });
  it('says when an address that does not exist shows nothing, or the main page', async () => {
    const said = ["An address that doesn't exist doesn't show 404.html."];
    replies['/no-such-page'] = { status: 404 };
    expect(await liveProblems(site, dist)).toEqual(said);
    replies['/no-such-page'] = { body: '<p>new</p>' };
    expect(await liveProblems(site, dist)).toEqual(said);
    replies['/no-such-page'] = { body: readFileSync(join(dist, '404.html'), 'utf8') }; // search engines would list it, with status 200
    expect(await liveProblems(site, dist)).toEqual(said);
  });
  it('says when the site answers with an error or not at all', async () => {
    replies['/'].status = 503;
    expect(await liveProblems(site, dist)).toEqual([`${site} answered with status 503.`]);
    server.closeAllConnections();
    await new Promise((done) => { server.close(done); });
    expect(await liveProblems(site, dist)).toEqual([expect.stringContaining('could not be opened')]);
  });
  it("reads the site's own header rules", () => {
    const rules = headersForAll(readFileSync('public/_headers', 'utf8'));
    expect(Object.keys(rules)).toEqual(expect.arrayContaining(['content-security-policy', 'x-content-type-options', 'strict-transport-security']));
    expect(rules).not.toHaveProperty('cache-control');
  });
});

describe('what the check reads and says', () => {
  it('reads only the section for every address, and a value with a colon in full', () => {
    expect(headersForAll('  X-Loose: no\n/assets/*\n  Cache-Control: public\n/* \n  X-Link: https://a.test/ \n  not a header\n/b\n  X-B: no\n')).toEqual({ 'x-link': 'https://a.test/' });
  });
  it('gives the reason a page or file could not be had', async () => {
    const said = async (e: unknown) => { vi.stubGlobal('fetch', async () => { throw e; }); try { return await liveProblems(site, dist); } finally { vi.unstubAllGlobals(); } };
    expect(await said(new TypeError('fetch failed', { cause: { code: 'ECONNREFUSED' } }))).toEqual([`${site} could not be opened (ECONNREFUSED).`]);
    expect(await said(new Error('took too long'))).toEqual([`${site} could not be opened (took too long).`]);
    expect(await said('odd')).toEqual([`${site} could not be opened (odd).`]);
  });
});

describe('waiting for a release', () => {
  const run = (answers: string[][], isNewest = () => true, minutes = 1) => waitForRelease({ check: async () => (answers.length > 1 ? answers.shift() : answers[0]), isNewest, minutes, everySeconds: 0.01 });
  it('waits until the release is served', async () => {
    expect(await run([['old'], ['old'], []])).toEqual({ state: 'served', problems: [] });
  });
  it('gives up when the time is over, with the last problems', async () => {
    expect(await run([['old'], ['a file is missing']], undefined, 0.001)).toEqual({ state: 'failed', problems: ['a file is missing'] });
  });
  it('leaves the check to a newer release', async () => {
    expect(await run([['old']], () => false)).toEqual({ state: 'replaced', problems: [] });
  });
  it('asks every 15 seconds for as many minutes as it is given, and says what is missing meanwhile', async () => {
    vi.useFakeTimers();
    try {
      const start = Date.now(), asked: number[] = [], log = vi.fn();
      const done = waitForRelease({ check: async () => { asked.push((Date.now() - start) / 1000); return ['old page', 'old file']; }, isNewest: () => true, minutes: 1, everySeconds: 15, log });
      await vi.advanceTimersByTimeAsync(600_000);
      expect(await done).toEqual({ state: 'failed', problems: ['old page', 'old file'] });
      expect(asked).toEqual([0, 15, 30, 45, 60]);
      expect(log.mock.calls).toEqual(Array(4).fill(['Not yet: old page']));
    } finally { vi.useRealTimers(); }
  });
});
