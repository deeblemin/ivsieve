// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { GUIDES } from './guides';

const root = pathToFileURL(process.cwd() + '/');
const read = (p: string) => readFileSync(new URL(p, root), 'utf8');
const doc = new DOMParser().parseFromString(read('index.html'), 'text/html');
const meta = (sel: string) => doc.querySelector(sel)?.getAttribute('content') ?? '';

describe('search engine basics', () => {
  it('has a language, a descriptive title and description', () => {
    expect(doc.documentElement.lang).toBe('en');
    expect(doc.title.length).toBeGreaterThan(20);
    expect(doc.title.length).toBeLessThanOrEqual(60);
    expect(doc.title).toMatch(/Pokémon GO/);
    expect(doc.title).toMatch(/IV/);
    const d = meta('meta[name=description]');
    expect(d.length).toBeGreaterThan(70);
    expect(d.length).toBeLessThanOrEqual(160);
  });
  it('declares a canonical URL, viewport and robots', () => {
    expect(doc.querySelector('link[rel=canonical]')?.getAttribute('href')).toBe('https://ivsieve.com/');
    expect(meta('meta[name=viewport]')).toMatch(/width=device-width/);
    expect(meta('meta[name=robots]')).toMatch(/index/);
  });
  it('has exactly one h1 and headings that do not skip levels', () => {
    expect(doc.querySelectorAll('h1')).toHaveLength(1);
    const levels = [...doc.querySelectorAll('h1,h2,h3,h4')].map((h) => +h.tagName[1]);
    for (let i = 1; i < levels.length; i++) expect(levels[i] - levels[i - 1]).toBeLessThanOrEqual(1);
  });
  it('has Open Graph and Twitter cards with an image that exists', () => {
    for (const p of ['og:title', 'og:description', 'og:url', 'og:image', 'og:type', 'og:image:alt']) expect(meta(`meta[property="${p}"]`), p).not.toBe('');
    expect(meta('meta[name="twitter:card"]')).toBe('summary_large_image');
    expect(existsSync(new URL('public/og-image.png', root))).toBe(true);
  });
  it('links icons and a manifest whose files exist', () => {
    for (const l of doc.querySelectorAll('link[rel~=icon],link[rel=apple-touch-icon],link[rel=manifest]')) {
      expect(existsSync(new URL('public/' + l.getAttribute('href')!.replace('./', ''), root)), l.getAttribute('href')!).toBe(true);
    }
    const m = JSON.parse(read('public/manifest.webmanifest'));
    expect(m.name).toBeTruthy();
    for (const i of m.icons) expect(existsSync(new URL('public/' + i.src, root))).toBe(true);
  });
  it('has valid structured data whose FAQ matches the visible FAQ', () => {
    const ld = JSON.parse(doc.querySelector('script[type="application/ld+json"]')!.textContent!);
    const types = ld['@graph'].map((x: { '@type': string }) => x['@type']);
    expect(types).toEqual(['WebApplication', 'FAQPage']);
    const faq = ld['@graph'][1].mainEntity.map((q: { name: string }) => q.name);
    const visible = [...doc.querySelectorAll('.faq summary')].map((s) => s.textContent!.trim());
    for (const q of faq) expect(visible).toContain(q);
    expect(faq).toEqual(visible);
    const answers = [...doc.querySelectorAll('.faq details > p')].map((p) => p.textContent!.trim());
    expect(ld['@graph'][1].mainEntity.map((q: { acceptedAnswer: { text: string } }) => q.acceptedAnswer.text)).toEqual(answers);
  });
  it('has crawlable text content without JavaScript', () => {
    const text = doc.body.textContent!.replace(/\s+/g, ' ');
    expect(text.length).toBeGreaterThan(2500);
    expect(text).toMatch(/search string/i);
    expect(doc.querySelector('noscript')).not.toBeNull();
  });
  it('ships robots.txt and a sitemap that point at the canonical site', () => {
    expect(read('public/robots.txt')).toMatch(/Sitemap: https:\/\/ivsieve\.com\/sitemap\.xml/);
    const sm = new DOMParser().parseFromString(read('public/sitemap.xml'), 'application/xml');
    expect(sm.querySelector('parsererror')).toBeNull();
    expect([...sm.getElementsByTagName('loc')].map((l) => l.textContent)).toEqual(['https://ivsieve.com/', 'https://ivsieve.com/guides/', ...GUIDES.map((g) => `https://ivsieve.com/guides/${g}`)]);
  });
  it('answers an address that does not exist with a page that leads back', () => {
    expect(read('wrangler.jsonc')).toContain('"not_found_handling": "404-page"');
    const page = new DOMParser().parseFromString(read('public/404.html'), 'text/html');
    expect([...page.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(['/']);
    expect(page.querySelector('meta[name=robots]')!.getAttribute('content')).toBe('noindex');
    expect(page.querySelectorAll('style,script,[style]')).toHaveLength(0); // the security headers would block them
    for (const l of page.querySelectorAll('link')) expect(existsSync(new URL(`public${l.getAttribute('href')}`, root)), l.getAttribute('href')!).toBe(true); // from "/", as the address can have folders
  });
  it('loads no third-party fonts or scripts', () => {
    for (const el of doc.querySelectorAll('link[href],script[src]')) {
      const u = el.getAttribute('href') ?? el.getAttribute('src')!;
      if (/^https?:/.test(u)) expect(u.startsWith('https://ivsieve.com/') || el.getAttribute('rel') === 'canonical').toBe(true);
    }
  });
});
