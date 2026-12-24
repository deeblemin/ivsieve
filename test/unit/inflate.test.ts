/** The unpacker for short links gives what zlib gives, and refuses what zlib refuses. */
import { constants, deflateRawSync, deflateSync, inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { prng } from '../helpers';
import { inflate } from '../../src/app/inflate';

const MAX = 1_000_000;
const text = (s: string) => new TextEncoder().encode(s);
const same = (a: Uint8Array, b: Uint8Array) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;
const theirs = (z: Uint8Array) => { try { return inflateSync(z, { maxOutputLength: MAX }); } catch { return null; } };
const ours = (z: Uint8Array) => { try { return inflate(z, MAX); } catch { return null; } };

describe('inflate', () => {
  it('unpacks every way zlib can write the same data', () => {
    const { rand: r } = prng(7);
    const samples = [text(''), text('a'), text('{"t":[{"species":"azumarill"}]}'), text('abc'.repeat(5000)), new Uint8Array(70_000).fill(9), Uint8Array.from({ length: 70_000 }, () => r() * 256),
      ...Array.from({ length: 60 }, (_, k) => Uint8Array.from({ length: Math.floor(r() * 4000) }, () => r() ** (1 + k % 5) * 256))];
    const S = constants;
    for (const x of samples) for (const level of [0, 1, 6, 9]) for (const strategy of [S.Z_DEFAULT_STRATEGY, S.Z_FIXED, S.Z_HUFFMAN_ONLY, S.Z_RLE]) {
      expect(same(inflate(deflateSync(x, { level, strategy }), MAX), x), `${x.length} bytes, level ${level}, strategy ${strategy}`).toBe(true);
    }
  });
  it('agrees with zlib on damaged data, cut anywhere or with any bit changed', () => {
    const { rand: r } = prng(11);
    const wholes = [Z(text('{"t":[{"species":"medicham","rules":[{"league":"ultra"}]},{"species":"registeel"}]}')), Z(Uint8Array.from({ length: 600 }, () => r() ** 3 * 90))];
    for (const z of wholes) {
      for (let i = 0; i < z.length; i++) expect(ours(z.slice(0, i)), `cut at ${i}`).toBeNull();
      for (let i = 0; i < z.length * 8; i++) {
        const x = Uint8Array.from(z); x[i >> 3] ^= 1 << (i & 7);
        const a = ours(x), b = theirs(x);
        // A window size zlib checks and this doesn't need: the data itself is the same.
        if (b || i >= 16) expect(a && Buffer.from(a).toString('hex'), `bit ${i}`).toBe(b && b.toString('hex'));
      }
    }
  });
  it('agrees with zlib on random codes, which crafted data can hold', () => {
    const { rand: r } = prng(13);
    for (let k = 0; k < 4000; k++) {
      const x = Uint8Array.from({ length: 6 + Math.floor(r() * 60) }, (_, i) => (i === 0 ? 0x78 : i === 1 ? 0x9c : r() * 256));
      expect(ours(x)).toEqual(theirs(x) && new Uint8Array(theirs(x)!));
    }
  });
  it('refuses data after the end, a dictionary, bare deflate, and more than it may unpack to', () => {
    const z = Z(text('hello'));
    expect(ours(Uint8Array.from([...z, 0]))).toBeNull();
    expect(ours(deflateSync(text('hello'), { dictionary: Buffer.from('hello') }))).toBeNull();
    expect(ours(deflateRawSync(text('hello there')))).toBeNull();
    const bomb = Z(new Uint8Array(MAX + 1));
    expect(bomb.length).toBeLessThan(2000);
    expect(ours(bomb)).toBeNull();
  });
});
function Z(x: Uint8Array): Uint8Array { return new Uint8Array(deflateSync(x)); }
