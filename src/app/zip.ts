import { inflate } from './inflate';

/** The browser's own compression, for links. Written as zlib, whose checksum tells a link that was cut off or changed on the
 * way from a whole one. */

/** More than the largest list a browser can hold: a small link that unpacks to more than this wasn't made here. */
const MAX_BYTES = 10_000_000;

async function through(bytes: Uint8Array, by: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const writer = (by.writable as WritableStream<Uint8Array>).getWriter(), reader = (by.readable as ReadableStream<Uint8Array>).getReader();
  // What goes wrong with these also ends the reading below, which says so.
  writer.write(bytes).catch(() => {}); writer.close().catch(() => {});
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_BYTES) { void reader.cancel(); throw new Error('Too large'); }
    parts.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }
  return all;
}
/** Both throw in a browser without compression, and unzip on anything damaged. */
export const zip = async (bytes: Uint8Array) => through(bytes, new CompressionStream('deflate'));
export const unzip = async (bytes: Uint8Array) => through(bytes, new DecompressionStream('deflate'));

export function toText(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export const toBytes = (text: string) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/**
 * One setup's link in its short form: the `z` value holds exactly what the `s` value does (see encodeState), compressed. The
 * settings version stays in front, so both are read by the same steps once unpacked.
 */
export async function shortLink(s: string): Promise<string> {
  const [v, data] = s.split('.');
  return `${v}.${toText(await zip(toBytes(data)))}`;
}
/** The `s` value a `z` value stands for. Throws if it was cut off or changed; decodeState checks what is in it. */
export function longLink(z: string): string {
  const [v, data] = z.split('.');
  return `${v}.${toText(inflate(toBytes(data), MAX_BYTES))}`;
}
