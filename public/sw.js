// Offline support, so the installed app opens without a connection.
// Pages: network first, so a new release shows on the next visit; the saved copy is used offline or when the network is slow.
// Built files under /assets/ have their content hash in the name and never change: saved copy first.
const CACHE = 'ivsieve-v2';
const SLOW_MS = 3000;
const MAX_ASSETS = 60; // old releases' files are dropped, oldest first

self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.add('./'))); });
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
));

async function prune(c) {
  const assets = (await c.keys()).filter((r) => new URL(r.url).pathname.includes('/assets/'));
  await Promise.all(assets.slice(0, Math.max(0, assets.length - MAX_ASSETS)).map((r) => c.delete(r)));
}

async function page(req) {
  const url = new URL(req.url);
  const key = url.origin + url.pathname.replace(/index\.html$/, ''); // one saved copy per page, whatever the settings in ?s=
  const c = await caches.open(CACHE);
  const net = fetch(req).then((res) => { if (res.ok) c.put(key, res.clone()); return res; });
  const saved = await c.match(key);
  if (!saved) return net.catch(async () => (await c.match(new URL('./', self.registration.scope).href)) || Response.error());
  const slow = new Promise((r) => setTimeout(() => r(saved), SLOW_MS));
  return Promise.race([net.catch(() => saved), slow]);
}

async function asset(req) {
  const c = await caches.open(CACHE);
  const hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) { await c.put(req, res.clone()); prune(c); }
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
  if (req.mode === 'navigate') e.respondWith(page(req));
  else if (url.pathname.includes('/assets/')) e.respondWith(asset(req));
  else e.respondWith(other(req));
});
