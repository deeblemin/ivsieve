// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { digit, keepers, stars, topKeepers, type BaseStats, type IV } from '../../src/engine';
import { compile } from '../../src/engine/simulate';
import { plan } from '../../src/app/plan';
import { decodeState } from '../../src/app/state';
import { GUIDES } from './guides';

const parse = (f: string) => new DOMParser().parseFromString(readFileSync(f, 'utf8'), 'text/html');
const pages = GUIDES.map((name) => ({ name, doc: parse(`public/guides/${name}.html`) }));
/** The guides, and the page that lists them. */
const all = [...pages, { name: 'index', doc: parse('public/guides/index.html') }];
const meta = (d: Document, sel: string) => d.querySelector(sel)?.getAttribute('content') ?? '';
const links = (d: ParentNode, sel: string) => [...d.querySelectorAll(sel)].map((a) => a.getAttribute('href')!);

/** What 0-1attack&3-4defense&3-4hp&!4* finds. */
const lowAttack = (iv: IV) => digit(iv[0]) <= 1 && digit(iv[1]) >= 3 && digit(iv[2]) >= 3 && stars(iv) < 4;

describe('the guides', () => {
  it('are all linked from the main page, the list and each other', () => {
    expect(GUIDES.length).toBeGreaterThanOrEqual(4);
    expect(links(parse('index.html'), '.guides a')).toEqual(GUIDES.map((g) => `/guides/${g}`));
    expect(links(all.at(-1)!.doc, '.all a')).toEqual(GUIDES.map((g) => `/guides/${g}`));
    for (const { doc, name } of pages) expect(links(doc, 'header a'), name).toEqual(['/', '/guides/']);
    for (const { name, doc } of pages) expect(links(doc, 'nav a'), name).toEqual(GUIDES.filter((g) => g !== name).map((g) => `/guides/${g}`));
  });
  it('each have a title, description, address and heading of their own', () => {
    for (const { name, doc } of all) {
      expect(doc.title.length, name).toBeLessThanOrEqual(60);
      const d = meta(doc, 'meta[name=description]');
      expect(d.length, name).toBeGreaterThan(70);
      expect(d.length, name).toBeLessThanOrEqual(160);
      expect(doc.querySelectorAll('h1'), name).toHaveLength(1);
      const url = `https://ivsieve.com/guides/${name === 'index' ? '' : name}`, h1 = doc.querySelector('h1')!.textContent;
      expect([links(doc, 'link[rel=canonical]')[0], meta(doc, 'meta[property="og:url"]')], name).toEqual([url, url]);
      const ld = JSON.parse(doc.querySelector('script[type="application/ld+json"]')!.textContent!);
      expect([ld.headline ?? ld.name, ld.url, ld.description, meta(doc, 'meta[property="og:title"]')], name).toEqual([h1, url, d, h1]);
    }
    for (const of of [(d: Document) => d.title, (d: Document) => meta(d, 'meta[name=description]')]) expect(new Set(all.map((p) => of(p.doc))).size).toBe(all.length);
  });
  it('link only to pages and files that exist, and hold nothing the security headers would block', () => {
    for (const { name, doc } of all) {
      const local = links(doc, 'a[href],link[href]').filter((h) => !/^https:/.test(h)).map((h) => h.replace(/#.*$/, ''));
      expect(local.filter((h) => !['/', '/guides/', ...GUIDES.map((g) => `/guides/${g}`)].includes(h) && !existsSync(`public${h}`)), name).toEqual([]);
      expect(doc.querySelectorAll('style,[style],script:not([type="application/ld+json"])'), name).toHaveLength(0);
    }
  });
  it('end the same way', () => {
    expect(new Set(all.map(({ doc }) => doc.querySelector('footer')!.innerHTML)).size).toBe(1);
  });
  it('show only searches the game understands', () => {
    const shown = pages.flatMap(({ doc }) => [...doc.querySelectorAll('code.s')].map((c) => c.textContent!));
    expect(shown.length).toBeGreaterThan(4);
    for (const s of shown) expect(() => compile(s), s).not.toThrow();
  });
});

describe('the example in the guide to deep dives', () => {
  const ALTARIA = { atk: 141, def: 201, hp: 181 }, top = (n: number) => topKeepers(ALTARIA, 1500, 50, false, n, 'product').map(String);
  const spread = keepers(ALTARIA, { cap: 1500, maxLevel: 50, bestBuddy: false, atk: { min: 102.97 }, def: { min: 149.02 }, hp: { min: 139 } });
  it('has the counts it gives', () => {
    expect(spread).toHaveLength(40);
    expect(spread.filter((iv) => !top(100).includes(String(iv)))).toHaveLength(32);
    expect(spread.filter((iv) => stars(iv) > 2)).toEqual([]);
    expect(spread.filter(lowAttack)).toHaveLength(1);
    expect(top(1)).toEqual(['0,14,15']);
    expect(spread.map(String)).toContain('0,4,10');
    expect(top(310)).toContain('0,4,10');
    expect(top(309)).not.toContain('0,4,10');
  });
  it('opens as setups that keep them, and the top 100: one for picked species, one for all', () => {
    const link = links(parse('public/guides/pvp-iv-deep-dive.html'), 'a[href*="#"]');
    expect(link).toHaveLength(2);
    const [one, all] = link.map((l) => decodeState(l.replace('/#s=', '')));
    expect([!!one.all, !!all.all]).toEqual([false, true]);
    expect(all.targets).toEqual(one.targets);
    const kept = new Set(plan(one).entries.flatMap((e) => e.keepers.map(String)));
    for (const iv of [...spread.map(String), ...top(100)]) expect(kept, iv).toContain(iv);
  });
});

// The guide's counts over 100 species are of 31 Dec 2026. These are the species it names, with their stats of that day.
describe('what the low Attack guide says', () => {
  const best = (base: BaseStats, cap: number, n: number) => topKeepers(base, cap, 50, false, n, 'product');
  const missed = (base: BaseStats, cap: number) => best(base, cap, 100).filter((iv) => !lowAttack(iv)).length;
  const MEDICHAM = { atk: 121, def: 152, hp: 155 }, UMBREON = { atk: 126, def: 240, hp: 216 }, TINKATON = { atk: 155, def: 196, hp: 198 };
  it('is what the engine works out', () => {
    expect(missed(MEDICHAM, 1500)).toBe(80);
    expect(best(MEDICHAM, 1500, 1)).toContainEqual([5, 15, 15]);
    expect(best(MEDICHAM, 1500, 10)).toContainEqual([6, 15, 15]);
    expect(best(UMBREON, 1500, 10)).toContainEqual([0, 6, 15]);
    expect(best(TINKATON, 2500, 100).filter(lowAttack)).toEqual([]);
  });
});
