// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { digit, stars, topKeepers, type BaseStats, type IV } from '../../src/engine';
import { compile } from '../../src/engine/simulate';
import { GUIDES } from './guides';

const parse = (f: string) => new DOMParser().parseFromString(readFileSync(f, 'utf8'), 'text/html');
const pages = GUIDES.map((name) => ({ name, doc: parse(`public/${name}.html`) }));
const meta = (d: Document, sel: string) => d.querySelector(sel)?.getAttribute('content') ?? '';
const links = (d: ParentNode, sel: string) => [...d.querySelectorAll(sel)].map((a) => a.getAttribute('href')!);

describe('the guides', () => {
  it('are all linked from the main page and from each other', () => {
    expect(GUIDES.length).toBeGreaterThanOrEqual(4);
    expect(links(parse('index.html'), '.guides a')).toEqual(GUIDES.map((g) => `/${g}`));
    for (const { name, doc } of pages) expect(links(doc, 'nav a'), name).toEqual(GUIDES.filter((g) => g !== name).map((g) => `/${g}`));
  });
  it('each have a title, description, address and heading of their own', () => {
    for (const { name, doc } of pages) {
      expect(doc.title.length, name).toBeLessThanOrEqual(60);
      const d = meta(doc, 'meta[name=description]');
      expect(d.length, name).toBeGreaterThan(70);
      expect(d.length, name).toBeLessThanOrEqual(160);
      expect(doc.querySelectorAll('h1'), name).toHaveLength(1);
      const url = `https://ivsieve.com/${name}`, h1 = doc.querySelector('h1')!.textContent;
      expect([links(doc, 'link[rel=canonical]')[0], meta(doc, 'meta[property="og:url"]')], name).toEqual([url, url]);
      const ld = JSON.parse(doc.querySelector('script[type="application/ld+json"]')!.textContent!);
      expect([ld.headline, ld.url, ld.description, meta(doc, 'meta[property="og:title"]')], name).toEqual([h1, url, d, h1]);
    }
    for (const of of [(d: Document) => d.title, (d: Document) => meta(d, 'meta[name=description]')]) expect(new Set(pages.map((p) => of(p.doc))).size).toBe(pages.length);
  });
  it('link only to pages and files that exist, and hold nothing the security headers would block', () => {
    for (const { name, doc } of pages) {
      const local = links(doc, 'a[href],link[href]').filter((h) => !/^https:/.test(h));
      expect(local.filter((h) => h !== '/' && !GUIDES.includes(h.slice(1)) && !existsSync(`public${h}`)), name).toEqual([]);
      expect(doc.querySelectorAll('style,[style],script:not([type="application/ld+json"])'), name).toHaveLength(0);
    }
  });
  it('end the same way', () => {
    expect(new Set(pages.map(({ doc }) => doc.querySelector('footer')!.innerHTML)).size).toBe(1);
  });
  it('show only searches the game understands', () => {
    const shown = pages.flatMap(({ doc }) => [...doc.querySelectorAll('code.s')].map((c) => c.textContent!));
    expect(shown.length).toBeGreaterThan(4);
    for (const s of shown) expect(() => compile(s), s).not.toThrow();
  });
});

// The guide's counts over 100 species are of 31 Dec 2026. These are the species it names, with their stats of that day.
describe('what the low Attack guide says', () => {
  const found = (iv: IV) => digit(iv[0]) <= 1 && digit(iv[1]) >= 3 && digit(iv[2]) >= 3 && stars(iv) < 4;
  const best = (base: BaseStats, cap: number, n: number) => topKeepers(base, cap, 50, false, n, 'product');
  const missed = (base: BaseStats, cap: number) => best(base, cap, 100).filter((iv) => !found(iv)).length;
  const MEDICHAM = { atk: 121, def: 152, hp: 155 }, UMBREON = { atk: 126, def: 240, hp: 216 }, TINKATON = { atk: 155, def: 196, hp: 198 };
  it('is what the engine works out', () => {
    expect(missed(MEDICHAM, 1500)).toBe(80);
    expect(best(MEDICHAM, 1500, 1)).toContainEqual([5, 15, 15]);
    expect(best(MEDICHAM, 1500, 10)).toContainEqual([6, 15, 15]);
    expect(best(UMBREON, 1500, 10)).toContainEqual([0, 6, 15]);
    expect(best(TINKATON, 2500, 100).filter(found)).toEqual([]);
  });
});
