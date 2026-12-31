/** The guides, by the last part of their address: every page in public/guides/ but the one that lists them. */
import { readdirSync, readFileSync } from 'node:fs';

const ORDER = [...readFileSync('public/sitemap.xml', 'utf8').matchAll(/<loc>https:\/\/ivsieve\.com\/guides\/([^<]+)<\/loc>/g)].map((m) => m[1]);
export const GUIDES = readdirSync('public/guides').filter((f) => f.endsWith('.html') && f !== 'index.html').map((f) => f.slice(0, -5))
  .sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)); // one the sitemap leaves out comes first, and fails its test
