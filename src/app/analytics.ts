/**
 * Anonymous visit counts (Cloudflare Web Analytics): no cookies, no fingerprinting, and the part of the
 * address after "?" (your settings) is never recorded. Loaded only on the real site, after the page is
 * ready, so previews, local copies and tests aren't counted and the page never waits for it.
 */
export const BEACON = 'https://static.cloudflareinsights.com/beacon.min.js';
/** The Web Analytics site for ivsieve.com (a token only counts its own domain, so the workers.dev address isn't counted). */
const TOKEN = '32c4b51dc1c24c1ea38a37d7b68c043f';
export const COUNTED_HOSTS = ['ivsieve.com', 'www.ivsieve.com'];

export function startAnalytics(doc: Document = document, host = location.hostname): boolean {
  if (!COUNTED_HOSTS.includes(host) || doc.querySelector(`script[src="${BEACON}"]`)) return false;
  const s = doc.createElement('script');
  s.defer = true;
  s.src = BEACON;
  s.dataset.cfBeacon = JSON.stringify({ token: TOKEN });
  doc.head.append(s);
  return true;
}
