/**
 * Anonymous visit counts (Cloudflare Web Analytics): no cookies, no fingerprinting, and the part of the
 * address after "?" (your settings) is never recorded. Loaded only on the real site, after the page is
 * ready, so previews, local copies and tests aren't counted and the page never waits for it.
 */
export const BEACON = 'https://static.cloudflareinsights.com/beacon.min.js';
const TOKEN = '1e18fad5482d4c98ad8bde62e1c03fd3';
export const COUNTED_HOSTS = ['ivsieve.com', 'www.ivsieve.com', 'ivsieve.deeblemin.workers.dev'];

export function startAnalytics(doc: Document = document, host = location.hostname): boolean {
  if (!COUNTED_HOSTS.includes(host) || doc.querySelector(`script[src="${BEACON}"]`)) return false;
  const s = doc.createElement('script');
  s.defer = true;
  s.src = BEACON;
  s.dataset.cfBeacon = JSON.stringify({ token: TOKEN });
  doc.head.append(s);
  return true;
}
