// Compares the published site with the files built from the commit that was just released (see check-live.mjs).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Every built file, by its address on the site. `_headers` is Cloudflare's settings file and is not published. */
export function builtFiles(dist) {
  return readdirSync(dist, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => join(f.parentPath, f.name).slice(join(dist, '/').length).replaceAll('\\', '/'))
    .filter((f) => f !== '_headers')
    .sort();
}

/** The headers that `_headers` sets on every address (its "/*" section). */
export function headersForAll(text) {
  const out = {};
  let inAll = false;
  for (const line of text.split('\n')) {
    if (/^\S/.test(line)) inAll = line.trim() === '/*';
    else if (inAll && line.includes(':')) out[line.slice(0, line.indexOf(':')).trim().toLowerCase()] = line.slice(line.indexOf(':') + 1).trim();
  }
  return out;
}

const get = (url) => fetch(url, { cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(20_000) });
const why = (e) => e?.cause?.code ?? e?.message ?? String(e);

/** What differs between the site and the build, in plain words; empty when the release is being served in full. */
export async function liveProblems(site, dist) {
  let page;
  try {
    page = await get(site);
    if (page.status !== 200) return [`${site} answered with status ${page.status}.`];
    if (!Buffer.from(await page.arrayBuffer()).equals(readFileSync(join(dist, 'index.html')))) return ['The page is not the one built from this release: the site still serves another version.'];
  } catch (e) { return [`${site} could not be opened (${why(e)}).`]; }
  const problems = Object.entries(headersForAll(readFileSync(join(dist, '_headers'), 'utf8')))
    .filter(([name, value]) => page.headers.get(name) !== value)
    .map(([name]) => `The page's ${name} header is missing or different.`);
  // A mistyped address gets 404.html. That file's own address leads elsewhere (Cloudflare drops ".html"), so it is looked for this way.
  try {
    const res = await get(new URL('no-such-page', site));
    if (res.status !== 404 || !Buffer.from(await res.arrayBuffer()).equals(readFileSync(join(dist, '404.html')))) problems.push('An address that doesn\'t exist doesn\'t show 404.html.');
  } catch (e) { problems.push(`An address that doesn't exist could not be fetched (${why(e)}).`); }
  await Promise.all(builtFiles(dist).filter((f) => f !== 'index.html' && f !== '404.html').map(async (f) => {
    try {
      const res = await get(new URL(f.replace(/(^|\/)index\.html$|\.html$/, '$1'), site)); // Cloudflare serves the guides without ".html" (and index.html as its folder), and sends the full name there
      const same = Buffer.from(await res.arrayBuffer()).equals(readFileSync(join(dist, f)));
      if (res.status !== 200) problems.push(`${f} answered with status ${res.status}.`);
      else if (!same) problems.push(`${f} is not the file built from this release.`);
    } catch (e) { problems.push(`${f} could not be fetched (${why(e)}).`); }
  }));
  return problems.sort();
}

/**
 * Asks again until the release is served in full, a newer release takes its place, or the time is up.
 * `isNewest` says whether this is still the newest release.
 */
export async function waitForRelease({ check, isNewest, minutes, everySeconds, log = () => {} }) {
  const end = Date.now() + minutes * 60_000;
  for (;;) {
    const problems = await check();
    if (!problems.length) return { state: 'served', problems };
    if (!await isNewest()) return { state: 'replaced', problems: [] };
    if (Date.now() + everySeconds * 1000 > end) return { state: 'failed', problems };
    log(`Not yet: ${problems[0]}`);
    await new Promise((r) => setTimeout(r, everySeconds * 1000));
  }
}
