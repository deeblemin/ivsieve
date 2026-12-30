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

// Parts the page works without until they are opened (the IV tables, the word check, copying and adding several setups, setups for all species): fetched with the rest, but one that
// doesn't arrive never holds a new release back.
const EXTRA = /\/(?:ivTables|wordPanel|bulkPanel|view|text|job|rankings)-[^/]*\.js$/;

const scope = () => new URL('./', self.registration.scope).href;
const listOf = (html) => {
  const m = /<meta name="ivsieve-assets" content="([^"]*)"/.exec(html);
  return m ? m[1].split(' ').filter((f) => /^assets\/[\w.-]+$/.test(f)).map((f) => new URL(f, scope()).href) : [];
};

/** Every read and write here can fail (storage full, blocked or cleared): a visit must then work as if nothing were saved. */
// A host that answers with "Vary: Origin" sends every page the same file: what was fetched here must be found when a page asks.
const look = async (key) => { try { return await (await caches.open(CACHE)).match(key, { ignoreVary: true }); } catch { return undefined; } };
const keep = async (key, res) => { try { await (await caches.open(CACHE)).put(key, res); return true; } catch { return false; } };
const isHtml = (res) => (res.headers.get('content-type') || '').includes('text/html');
/** A built file, not a sign-in or error page a network sent in its place. */
const isFile = (res) => res.ok && !isHtml(res);
const savedFile = async (key) => { const hit = await look(key); return hit && isFile(hit) ? hit : undefined; };

/** The response with its whole body read, or undefined if that broke off: headers arriving says nothing about the rest. */
const whole = async (r) => { try { return r && new Response(await r.arrayBuffer(), { status: r.status, statusText: r.statusText, headers: r.headers }); } catch { return undefined; } };

/**
 * Save a page from the network with its files; the saved page is replaced only once all of them are saved. Says how it went:
 * 'saved'; 'unsaved' (everything arrived, but this device can't store it); 'incomplete' (some file didn't arrive, so the
 * page wouldn't work); or 'other' (not this site's page, such as a sign-in page: show it, never save it).
 */
async function savePage(key, res) {
  if (!res.ok || !isHtml(res)) return 'other';
  const files = listOf(await res.clone().text()).filter((f) => !LATER.test(f));
  if (!files.length) return 'other';
  let stored = true;
  const arrived = await Promise.all(files.map(async (f) => {
    if (await savedFile(f)) return true;
    const r = await whole(await fetch(f).catch(() => undefined));
    if (!r || !isFile(r)) return EXTRA.test(f);
    if (!await keep(f, r)) stored = false;
    return true;
  }));
  if (arrived.includes(false)) return 'incomplete'; // keep the page saved before, whose files are all still here
  return stored && await keep(key, res) ? 'saved' : 'unsaved';
}

/** Drop built files that no saved page lists (they belong to releases no longer saved). */
async function prune() {
  const c = await caches.open(CACHE);
  const keys = await c.keys();
  const listed = new Set();
  for (const r of keys) {
    if (new URL(r.url).pathname.includes('/assets/')) continue;
    const hit = await c.match(r);
    if (hit && isHtml(hit)) listOf(await hit.text()).forEach((f) => listed.add(f));
  }
  await Promise.all(keys.filter((r) => new URL(r.url).pathname.includes('/assets/') && !listed.has(r.url.split(/[?#]/)[0])).map((r) => c.delete(r)));
}

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil((async () => {
    try { if (await savePage(scope(), await fetch(scope(), { cache: 'no-cache' })) === 'saved') await prune(); } catch { /* saved on the next visit instead */ }
  })());
});
// Taking over the open pages is not waited for: Firefox can't do it while one of them is being left and opened again, which
// itself waits for this to finish, so both hung until the browser gave up a minute later.
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => { self.clients.claim().catch(() => {}); }),
));

/**
 * The newest page, but only once every file it needs has arrived: one whose script got lost on a weak signal shows
 * nothing at all, while the saved page still works. The saved page is also shown when the network is slow or down.
 */
function page(e) {
  const url = new URL(e.request.url);
  const key = url.origin + url.pathname.replace(/index\.html$/, ''); // one saved copy per page, whatever the settings in ?s=
  const net = fetch(e.request);
  const copy = net.then((res) => res.clone()); // taken before the browser reads the page
  const saving = copy.then((res) => savePage(key, res));
  const shown = (async () => {
    const saved = await look(key);
    if (!saved) return { res: await net.catch(async () => (await look(scope())) || Response.error()) };
    const old = { res: saved, old: true };
    const fresh = Promise.all([net, saving]).then(([res, how]) => (how === 'incomplete' || res.status >= 500 ? old : { res }), () => old);
    return Promise.race([fresh, new Promise((r) => setTimeout(() => r(old), SLOW_MS))]);
  })();
  // Saving goes on after the page is shown, so the browser must let it finish. If the older page is the one on screen,
  // its files stay (it still loads some of them later); the next visit drops them.
  e.waitUntil(Promise.all([shown, saving]).then(([s, how]) => (how === 'saved' && !s.old ? prune() : undefined)).catch(() => {}));
  return shown.then((s) => s.res);
}

async function asset(req) {
  const hit = await savedFile(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (isFile(res)) await keep(req, res.clone());
  return res;
}

async function other(req) { // icons, manifest: saved copy, refreshed in the background
  const hit = await look(req);
  const net = fetch(req).then((res) => { if (isFile(res)) void keep(req, res.clone()); return res; });
  if (!hit) return net;
  net.catch(() => {}); // offline: the saved copy is enough
  return hit;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (req.mode === 'navigate') e.respondWith(page(e));
  else if (url.pathname.includes('/assets/')) e.respondWith(asset(req));
  else e.respondWith(other(req));
});
