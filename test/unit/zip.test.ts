/** The short form of a link to one setup: the same settings, or refused. */
import { deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import short5 from '../fixtures/short-links-v5.json';
import short6 from '../fixtures/short-links-v6.json';
import { readLinks } from '../../src/app/bundle';
import { SCHEMA, decodeState, encodeState, example, linksIn, rule } from '../../src/app/state';
import { longLink, shortLink } from '../../src/app/zip';

/** Golden links of every version: written once when that version shipped, never edited. */
const SHORT: Record<number, { name: string; link: string; long: string }[]> = { 5: short5, 6: short6 };
const many = { ...example(), lang: 'japanese', words: { shiny: '色違い' }, targets: ['medicham', 'registeel', 'lanturn', 'swampert'].map((species) => ({ species, family: true, rules: [rule('great'), rule('ultra')] })) };

describe('a short link to one setup', () => {
  for (const [v, all] of Object.entries(SHORT)) for (const f of all) {
    it(`opens version ${v} short link "${f.name}" as its long form`, () => { expect(longLink(f.link)).toBe(f.long); expect(() => decodeState(longLink(f.link))).not.toThrow(); });
  }
  it('has golden links for this settings version', () => { expect(SHORT[SCHEMA], 'add test/fixtures/short-links-v<n>.json: see docs/compatibility.md').toBeDefined(); });
  it('holds exactly what the long one does', async () => {
    const s = encodeState(many), z = await shortLink(s);
    expect(longLink(z)).toBe(s);
    expect(z.length).toBeLessThan(s.length * 0.6);
  });
  it('is refused wherever it was cut or changed', async () => {
    const s = encodeState(many), z = await shortLink(s);
    for (let i = 0; i < z.length; i++) expect(() => decodeState(longLink(z.slice(0, i))), `cut at ${i}`).toThrow();
    for (let i = 2; i < z.length; i++) {
      let got = '';
      try { got = longLink(z.slice(0, i) + (z[i] === 'A' ? 'B' : 'A') + z.slice(i + 1)); } catch { continue; }
      // The last letter can hold spare bits that mean nothing; a change there reads the same.
      expect(i).toBe(z.length - 1); expect(got).toBe(s);
    }
  });
  it('is found in a message, whatever stands around it, and read beside other links', async () => {
    const z = await shortLink(encodeState(many)), other = encodeState(example());
    expect(linksIn(`(see https://ivsieve.com/#z=${z}).`)).toEqual([{ kind: 'z', value: z }]);
    const back = await readLinks(linksIn(`https://ivsieve.com/#z=${z}\nhttps://ivsieve.com/#s=${other} https://ivsieve.com/#z=${z.slice(0, -9)}`));
    expect(back.setups.map((x) => x.state.targets.length)).toEqual([4, 1]);
    expect(back.unread).toBe(1);
  });
  it('refuses one from a newer version, and settings that are none', () => {
    const craft = (v: number, x: string) => `${v}.${deflateSync(x).toString('base64url')}`;
    expect(() => decodeState(longLink(craft(SCHEMA + 1, '{"t":[]}')))).toThrow();
    expect(() => decodeState(longLink(craft(SCHEMA, 'hello')))).toThrow();
  });
});
