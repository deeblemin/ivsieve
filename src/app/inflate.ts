/**
 * Unpacks zlib data (RFC 1950 and 1951) at once, where the browser's own DecompressionStream only answers later: the page reads its
 * address before anything else, and waiting there would make the bundler split the main script for every visitor.
 * Checked against zlib itself in test/unit/inflate.test.ts. Throws on anything cut off, changed or crafted.
 */
const bad = (): never => { throw new Error('Damaged'); };

/** A Huffman code: how many codes there are of each length, and the symbols in order. */
interface Code { count: number[]; symbol: number[] }
function code(lengths: number[]): Code {
  const count = Array<number>(16).fill(0), symbol: number[] = [];
  for (const l of lengths) count[l]++;
  let left = 1;
  for (let l = 1; l < 16; l++) {
    left = left * 2 - count[l];
    if (left < 0) bad(); // more codes than there is room for
    lengths.forEach((x, i) => { if (x === l) symbol.push(i); });
  }
  return { count, symbol };
}
const run = (k: number, v: number) => Array<number>(k).fill(v);
const FIXED = [...run(144, 8), ...run(112, 9), ...run(24, 7), ...run(8, 8)];
/** The order in which the lengths of the code for code lengths are written. */
const ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

export function inflate(from: Uint8Array, max: number): Uint8Array {
  let at = 2, held = 0, have = 0, size = 0, out = new Uint8Array(1024);
  const bits = (k: number): number => {
    while (have < k) { if (at >= from.length) bad(); held |= from[at++] << have; have += 8; }
    const v = held & ((1 << k) - 1);
    held >>>= k; have -= k;
    return v;
  };
  const put = (b: number) => {
    if (size >= max) bad();
    if (size === out.length) { const more = new Uint8Array(size * 2); more.set(out); out = more; }
    out[size++] = b;
  };
  const next = ({ count, symbol }: Code): number => {
    for (let l = 1, v = 0, first = 0, index = 0; l < 16; l++) {
      v |= bits(1);
      if (v - first < count[l]) return symbol[index + v - first];
      index += count[l]; first = (first + count[l]) << 1; v <<= 1;
    }
    return bad();
  };
  /** The value of a length (4 symbols to each number of extra bits) or a distance (2 of them). */
  const value = (s: number, per: number): number => {
    const extra = Math.max(0, Math.floor(s / per) - 1);
    return (extra ? (per + (s % per)) << extra : s) + bits(extra);
  };
  // The header: deflate, with no dictionary, and its own check.
  if (from.length < 6 || (from[0] & 15) !== 8 || from[1] & 32 || (from[0] * 256 + from[1]) % 31) bad();
  for (let last = 0; !last;) {
    last = bits(1);
    const type = bits(2);
    if (type === 0) {
      held = have = 0;
      const k = bits(16);
      if ((k ^ bits(16)) !== 0xffff) bad();
      for (let i = 0; i < k; i++) put(bits(8));
      continue;
    }
    if (type === 3) bad();
    let sizes = FIXED, far = run(30, 5);
    if (type === 2) {
      const a = bits(5) + 257, b = bits(5) + 1, c = bits(4) + 4, first = run(19, 0);
      for (let i = 0; i < c; i++) first[ORDER[i]] = bits(3);
      const lengths: number[] = [], how = code(first);
      while (lengths.length < a + b) {
        const s = next(how);
        if (s < 16) lengths.push(s);
        else if (s === 16) lengths.push(...run(3 + bits(2), lengths.at(-1) ?? bad()));
        else lengths.push(...run(s === 17 ? 3 + bits(3) : 11 + bits(7), 0));
      }
      if (lengths.length > a + b) bad();
      sizes = lengths.slice(0, a); far = lengths.slice(a);
    }
    const letters = code(sizes), distances = code(far);
    for (let s = next(letters); s !== 256; s = next(letters)) {
      if (s < 256) { put(s); continue; }
      if (s > 285) bad();
      const k = s === 285 ? 258 : 3 + value(s - 257, 4), d = next(distances);
      if (d > 29) bad();
      const back = 1 + value(d, 2);
      if (back > size) bad();
      for (let i = 0; i < k; i++) put(out[size - back]);
    }
  }
  // The checksum (Adler-32) of what came out.
  let a = 1, b = 0;
  for (let i = 0; i < size; i++) { a = (a + out[i]) % 65521; b = (b + a) % 65521; }
  if (at + 4 !== from.length || [b >> 8, b & 255, a >> 8, a & 255].some((x, i) => x !== from[at + i])) bad();
  return out.slice(0, size);
}
