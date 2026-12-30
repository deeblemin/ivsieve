/** The offline cache keeps each saved page together with every file it may load, so a page saved before a release
 * never asks the site for files that release removed (which showed the page without its styles). */
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS module without types
import { assetListPlugin } from '../../scripts/asset-list.mjs';

const ORIGIN = 'https://site.test/';
const html = (files: string[]) => `<!doctype html><html><head><meta name="ivsieve-assets" content="${files.join(' ')}">\n</head><body></body></html>`;
const page = (files: string[]) => new Response(html(files), { headers: { 'content-type': 'text/html; charset=utf-8' } });

const LOST = 'lost';
/** Headers arrive, then the connection drops partway through the body. */
const cut = (type = 'text/javascript') => { const make = () => new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('/* half')); c.error(new TypeError('network error')); } }), { headers: { 'content-type': type } }); return { clone: make } as unknown as Response; };

/** A minimal Cache Storage, keyed by URL. */
function fakeCaches(full: () => boolean) {
  const store = new Map<string, Response>();
  const k = (r: Request | string) => (typeof r === 'string' ? r : r.url);
  const cache = {
    match: async (r: Request | string) => store.get(k(r))?.clone(),
    put: async (r: Request | string, res: Response) => { if (full()) throw new Error('QuotaExceededError'); store.set(k(r), res); },
    delete: async (r: Request | string) => store.delete(k(r)),
    keys: async () => [...store.keys()].map((u) => new Request(u)),
  };
  return { store, caches: { open: async () => cache, keys: async () => ['ivsieve-v2'], delete: async () => true } };
}

/** Load public/sw.js with a fake network: `site` maps URL to body (missing → 404, "lost" → no answer); `delay` holds the page
 * back; `full` makes every save fail, as on a device with no storage left. */
function boot(site: Map<string, string | Response>, delay = 0, full = false) {
  const { store, caches } = fakeCaches(() => full);
  const handlers: Record<string, (e: unknown) => void> = {};
  const fetched: string[] = [];
  const fetch = async (r: { url: string } | string) => {
    const u = typeof r === 'string' ? r : r.url;
    fetched.push(u);
    if (delay && u.startsWith(ORIGIN) && !u.includes('/assets/')) await new Promise((ok) => setTimeout(ok, delay));
    const v = site.get(u.split('?')[0]);
    if (v === undefined) return new Response('not found', { status: 404 });
    if (v === LOST) throw new TypeError('Failed to fetch');
    return typeof v === 'string' ? new Response(v) : v.clone();
  };
  const self = { addEventListener: (t: string, f: (e: unknown) => void) => { handlers[t] = f; }, skipWaiting() {}, registration: { scope: ORIGIN }, clients: { claim: async () => {} } };
  runInNewContext(readFileSync('public/sw.js', 'utf8'), { self, caches, fetch, URL, Request, Response, Set, Promise, setTimeout, location: new URL(ORIGIN) });
  /** A navigation: what the page shows, and the saving that goes on after. */
  const visit = async () => {
    let shown: Promise<Response> | undefined; const later: Promise<unknown>[] = [];
    handlers.fetch({ request: { url: ORIGIN, method: 'GET', mode: 'navigate' }, respondWith: (p: Promise<Response>) => { shown = p; }, waitUntil: (p: Promise<unknown>) => later.push(p) });
    const res = await shown!;
    const text = await res.text();
    await Promise.all(later);
    return text;
  };
  const install = async () => { const w: Promise<unknown>[] = []; handlers.install({ waitUntil: (p: Promise<unknown>) => w.push(p) }); await Promise.all(w); };
  /** The page asking for one of its files. */
  const load = async (file: string) => {
    let got: Promise<Response> | undefined;
    handlers.fetch({ request: { url: ORIGIN + file, method: 'GET', mode: 'cors' }, respondWith: (p: Promise<Response>) => { got = p; } });
    return (await got!).text();
  };
  return { store, visit, install, load, fetched };
}

const v1 = ['assets/index-A.js', 'assets/index-A.css', 'assets/font-A.woff2', 'assets/font-A.woff', 'assets/names-french-A.js', 'assets/wordPanel-A.js'];
const v2 = ['assets/index-B.js', 'assets/index-B.css', 'assets/font-A.woff2', 'assets/font-A.woff', 'assets/names-french-A.js', 'assets/wordPanel-B.js', 'assets/view-B.js', 'assets/rankings-B.js'];
const siteOf = (files: string[]) => new Map<string, string | Response>([[ORIGIN, page(files)], ...files.map((f) => [ORIGIN + f, `/* ${f} */`] as [string, string])]);

describe('saving a page for offline use', () => {
  it('saves every file the page may load, except other languages\' names and the older font format', async () => {
    const sw = boot(siteOf(v1));
    await sw.install();
    expect([...sw.store.keys()].sort()).toEqual([ORIGIN, ...['assets/index-A.js', 'assets/index-A.css', 'assets/font-A.woff2', 'assets/wordPanel-A.js'].map((f) => ORIGIN + f)].sort());
  });
  it('keeps the page saved before when one of the new page\'s files fails', async () => {
    const sw = boot(siteOf(v1));
    await sw.install();
    const site = siteOf(v2); site.delete(ORIGIN + 'assets/index-B.js');
    const sw2 = boot(site); for (const [k, v] of sw.store) sw2.store.set(k, v);
    await sw2.visit();
    expect(await sw2.store.get(ORIGIN)!.clone().text()).toContain('index-A.css');
    expect(sw2.store.has(ORIGIN + 'assets/index-A.css')).toBe(true);
  });
  it('on a slow visit after a release, the saved page still has its styles, and the new page is saved with its own', async () => {
    const old = boot(siteOf(v1));
    await old.install();
    // A release: the site has only the new files now, and the network is slow, so the saved page is shown.
    const sw = boot(siteOf(v2), 3500); for (const [k, v] of old.store) sw.store.set(k, v);
    expect(await sw.visit()).toContain('index-A.css');
    // The new page was saved with its files. The old page is still on screen, so its files stay until the next visit.
    expect(await sw.store.get(ORIGIN)!.clone().text()).toContain('index-B.css');
    for (const f of ['assets/index-B.js', 'assets/index-B.css', 'assets/wordPanel-B.js', 'assets/font-A.woff2']) expect(sw.store.has(ORIGIN + f)).toBe(true);
    const gone = ['assets/index-A.js', 'assets/index-A.css', 'assets/wordPanel-A.js'];
    for (const f of gone) expect(sw.store.has(ORIGIN + f)).toBe(true);
    const next = boot(siteOf(v2)); for (const [k, v] of sw.store) next.store.set(k, v);
    expect(await next.visit()).toContain('index-B.css');
    for (const f of gone) expect(next.store.has(ORIGIN + f)).toBe(false);
  }, 10_000);
  it('keeps the game language\'s names once loaded, as long as the saved page lists them', async () => {
    const sw = boot(siteOf(v1));
    await sw.install();
    sw.store.set(ORIGIN + 'assets/names-french-A.js', new Response('names'));
    await sw.visit();
    expect(sw.store.has(ORIGIN + 'assets/names-french-A.js')).toBe(true);
  });
  it('never saves something other than a page as the page', async () => {
    const site = siteOf(v1); site.set(ORIGIN, new Response('oops', { status: 500, headers: { 'content-type': 'text/html' } }));
    const sw = boot(site);
    await sw.install();
    expect(sw.store.size).toBe(0);
  });
});

describe('a visit always shows a page that works', () => {
  /** A device that saved release 1, visiting a site that now has release 2. */
  const returning = async (site: Map<string, string | Response>, full = false) => {
    const old = boot(siteOf(v1));
    await old.install();
    const sw = boot(site, 0, full); for (const [k, v] of old.store) sw.store.set(k, v);
    return sw;
  };
  const without = (f: string, v?: string | Response) => { const site = siteOf(v2); if (v === undefined) site.delete(ORIGIN + f); else site.set(ORIGIN + f, v); return site; };
  const signIn = () => new Response('<html>Sign in to this Wi-Fi</html>', { headers: { 'content-type': 'text/html' } });

  it('shows a new release at once when all its files arrive', async () => {
    const sw = await returning(siteOf(v2));
    expect(await sw.visit()).toContain('index-B.js');
  });
  it.each([['is lost', LOST], ['is missing', undefined], ['is a sign-in page', signIn()], ['is cut off partway', cut()]] as const)('shows the saved page when any file the new one needs %s', async (_, v) => {
    for (const f of ['assets/index-B.js', 'assets/index-B.css']) {
      const sw = await returning(without(f, v as string | Response | undefined));
      expect(await sw.visit()).toContain('index-A.js');
      expect(await sw.load('assets/index-A.js')).toContain('index-A.js');
      expect(sw.store.has(ORIGIN + 'assets/wordPanel-A.js')).toBe(true);
    }
  });
  it('never holds a release back for a part that is only loaded when opened', async () => {
    for (const f of ['assets/wordPanel-B.js', 'assets/view-B.js', 'assets/rankings-B.js']) for (const v of [LOST, undefined, cut()]) {
      const sw = await returning(without(f, v));
      expect(await sw.visit()).toContain('index-B.js');
      expect(sw.store.has(ORIGIN + f)).toBe(false); // never half of it
      expect(sw.store.has(ORIGIN + 'assets/index-B.js')).toBe(true);
    }
  });
  it('shows the saved page when the site answers with an error', async () => {
    const site = siteOf(v2); site.set(ORIGIN, new Response('down', { status: 503 }));
    expect(await (await returning(site)).visit()).toContain('index-A.js');
  });
  it('shows a network\'s sign-in page, but never saves it', async () => {
    const site = siteOf(v2); site.set(ORIGIN, signIn());
    const sw = await returning(site);
    expect(await sw.visit()).toContain('Sign in');
    expect(await sw.store.get(ORIGIN)!.clone().text()).toContain('index-A.js');
  });
  it('replaces a sign-in page an earlier release saved as a script', async () => {
    const sw = await returning(siteOf(v1));
    sw.store.set(ORIGIN + 'assets/index-A.js', signIn());
    expect(await sw.load('assets/index-A.js')).toContain('index-A.js');
    expect(await sw.store.get(ORIGIN + 'assets/index-A.js')!.clone().text()).toContain('index-A.js');
  });
  it('with no storage left, shows the new release from the network', async () => {
    const sw = await returning(siteOf(v2), true);
    expect(await sw.visit()).toContain('index-B.js');
    expect(await sw.load('assets/index-B.js')).toContain('index-B.js');
  });
});

describe('the list of files in the page', () => {
  it('names every built file under assets/, and nothing in the dev server', () => {
    const { handler } = assetListPlugin().transformIndexHtml;
    const bundle = { 'assets/b.js': {}, 'assets/a.css': {}, 'index.html': {} };
    expect(handler('<head></head>', { bundle })).toBe('<head><meta name="ivsieve-assets" content="assets/a.css assets/b.js">\n</head>');
    expect(handler('<head></head>', {})).toBe('<head></head>');
  });
});
