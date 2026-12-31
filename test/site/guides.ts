/** The guides, by address: every page in public/ but the one for an address that doesn't exist. */
import { readdirSync, readFileSync } from 'node:fs';

const ORDER = [...readFileSync('public/sitemap.xml', 'utf8').matchAll(/<loc>https:\/\/ivsieve\.com\/([^<]+)<\/loc>/g)].map((m) => m[1]);
export const GUIDES = readdirSync('public').filter((f) => f.endsWith('.html') && f !== '404.html').map((f) => f.slice(0, -5))
  .sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)); // one the sitemap leaves out comes first, and fails its test
