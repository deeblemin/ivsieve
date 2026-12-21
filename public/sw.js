// Offline support, so the installed app opens without a connection.
// Pages: network first, so a new release shows on the next visit; the saved copy is used offline or when the network is slow.
// Built files under /assets/ have their content hash in the name and never change: saved copy first.
// A page is only saved together with the files it may load (listed in its "ivsieve-assets" meta tag, see
// scripts/asset-list.mjs): a saved page from an older release must never ask the site for files a newer release removed.
const CACHE = 'ivsieve-v2';
const SLOW_MS = 3000;
// Fetched when a page is saved: everything but the species names (only the game language's file is used, saved when
// first loaded) and the older font format (every supported browser uses woff2).
const LATER = /\/names-[^/]*\.js$|\.woff$/;

const scope = () => new URL('./', self.registration.scope).href;
const listOf = (html) => {
  const m = /<meta name="ivsieve-assets" content="([^"]*)"/.exec(html);
  return m ? m[1].split(' ').filter((f) => /^assets\/[\w.-]+$/.test(f)).map((f) => new URL(f, scope()).href) : [];
};

/** Save a page from the network with its files; the saved page is replaced only once all of them are saved. */
async function savePage(c, key, res) {
  if (!res.ok || !(res.headers.get('content-type') || '').includes('text/html')) return;
  const files = listOf(await res.clone().text());
  for (const f of files) {
    if (LATER.test(f) || await c.match(f)) continue;
    const r = await fetch(f);
    if (!r.ok) return; // keep the page saved before, whose files are all still here
    await c.put(f, r);
  }
  await c.put(key, res);
  await prune(c);
}

/** Drop built files that no saved page lists (they belong to releases no longer saved). */
async function prune(c) {
  const keys = await c.keys();
  const keep = new Set();
  for (const r of keys) {
    if (new URL(r.url).pathname.includes('/assets/')) continue;
    const hit = await c.match(r);
    if ((hit?.headers.get('content-type') || '').includes('text/html')) listOf(await hit.text()).forEach((f) => keep.add(f));
  }
  await Promise.all(keys.filter((r) => new URL(r.url).pathname.includes('/assets/') && !keep.has(r.url.split(/[?#]/)[0])).map((r) => c.delete(r)));
}

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    try { await savePage(c, scope(), await fetch(scope(), { cache: 'no-cache' })); } catch { /* saved on the next visit instead */ }
  })());
});
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
));

function page(e) {
  const url = new URL(e.request.url);
  const key = url.origin + url.pathname.replace(/index\.html$/, ''); // one saved copy per page, whatever the settings in ?s=
  const net = fetch(e.request);
  // Saving goes on after the page is shown (it fetches the page's files too), so the browser must let it finish.
  const copy = net.then((res) => res.clone()); // taken before the browser reads the page
  e.waitUntil(copy.then(async (res) => savePage(await caches.open(CACHE), key, res)).catch(() => {}));
  return (async () => {
    const c = await caches.open(CACHE);
    const saved = await c.match(key);
    if (!saved) return net.catch(async () => (await c.match(scope())) || Response.error());
    const slow = new Promise((r) => setTimeout(() => r(saved), SLOW_MS));
    return Promise.race([net.catch(() => saved), slow]);
  })();
}

async function asset(req) {
  const c = await caches.open(CACHE);
  const hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) await c.put(req, res.clone());
  return res;
}

async function other(req) { // icons, manifest: saved copy, refreshed in the background
  const c = await caches.open(CACHE);
  const hit = await c.match(req);
  const net = fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => hit);
  return hit || net;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (req.mode === 'navigate') e.respondWith(page(e));
  else if (url.pathname.includes('/assets/')) e.respondWith(asset(req));
  else e.respondWith(other(req));
});
