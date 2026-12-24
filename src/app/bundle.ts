/**
 * Several setups in one link: `#b=<settings version>.<data>`, the data being compressed JSON as URL-safe base64. Each setup is
 * written like in a link of its own (compact), with its name if the player typed one. The game language and word fixes are
 * the device's, so they are there once. What describes the sender's catches or device is left out: "never powered up" and the
 * paste length. Compressed as zlib, whose checksum tells a link that was cut off or changed on the way from a whole one.
 */
import { SCHEMA, compact, decodeState, migrate, readCompact, type PastedLink, type State } from './state';
import { MAX_SETUPS, cleanName, type Incoming } from './setups';

export type GameLang = Pick<State, 'lang' | 'words'>;
/** notes: what didn't fit the page's limits and was left out of that setup. */
export interface Sent extends Incoming { notes: string[] }
/** more: setups past what one device holds, left out. */
export interface Bundle { setups: Sent[]; lang?: GameLang; more: number }

/** Why a link can't be read. */
export type Unread = 'damaged' | 'newer' | 'browser';
export class UnreadError extends Error { constructor(readonly why: Unread) { super(why); } }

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

function toText(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
const toBytes = (text: string) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** The `b` value of a link holding these setups. */
export async function packSetups(setups: Incoming[], { lang, words }: GameLang): Promise<string> {
  const data = {
    s: setups.map(({ name, state }) => ({ ...(name ? { n: name } : {}), ...compact({ ...state, fresh: false, lang: 'english', words: {} }) })),
    ...(lang !== 'english' || Object.keys(words).length ? { l: lang } : {}),
    ...(Object.keys(words).length ? { w: words } : {}),
  };
  if (typeof CompressionStream === 'undefined') throw new UnreadError('browser');
  return `${SCHEMA}.${toText(await through(new TextEncoder().encode(JSON.stringify(data)), new CompressionStream('deflate')))}`;
}

/** Characters that show nothing, or turn the text around them: a name from someone else must read as what it is. The two joiners
 * stay where they are part of the writing: inside an emoji (a family is three joined), and in Arabic and Indic scripts. */
const HIDDEN = /[\u00ad\u061c\u180e\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff]|(?<![\p{Emoji_Modifier}\p{Extended_Pictographic}\ufe0f\p{Script=Arabic}\p{M}])[\u200c\u200d]|[\u200c\u200d](?![\p{Extended_Pictographic}\p{Script=Arabic}\p{Script=Devanagari}])/gu;

/** Reads a `b` value. Throws UnreadError. Every setting passes the same checks as in any link. */
export async function unpackSetups(value: string): Promise<Bundle> {
  const [, version, text] = /^(\d{1,4})\.([A-Za-z0-9_-]+)$/.exec(value) ?? [];
  if (!text) throw new UnreadError('damaged');
  if (+version > SCHEMA) throw new UnreadError('newer');
  if (typeof DecompressionStream === 'undefined') throw new UnreadError('browser');
  try {
    const data = JSON.parse(new TextDecoder().decode(await through(toBytes(text), new DecompressionStream('deflate')))) as Record<string, unknown>;
    const all = (data.s as unknown[]).filter((x) => x && typeof x === 'object') as Record<string, unknown>[];
    if (!all.length) throw new Error('Nothing in it');
    const setups = all.slice(0, MAX_SETUPS).map((x): Sent => {
      const notes: string[] = [];
      const state = readCompact(+version, x, notes);
      return { name: cleanName(typeof x.n === 'string' ? x.n.replace(HIDDEN, '') : ''), state: { ...state, fresh: false }, notes };
    });
    const { lang, words } = migrate({ lang: data.l, words: data.w });
    return { setups, lang: { lang, words }, more: all.length - setups.length };
  } catch { throw new UnreadError('damaged'); }
}

/** All the setups of the links in a pasted text, in order. Links that can't be read are counted; with nothing readable, throws. */
export async function readLinks(links: PastedLink[]): Promise<Bundle & { unread: number }> {
  const out: Bundle & { unread: number } = { setups: [], more: 0, unread: 0 };
  let why: unknown = new UnreadError('damaged');
  const langs: GameLang[] = [];
  for (const { kind, value } of links) {
    try {
      if (kind === 'b') {
        const b = await unpackSetups(value);
        out.setups.push(...b.setups); out.more += b.more; langs.push(b.lang!);
      } else {
        const notes: string[] = [], state = decodeState(value, notes);
        out.setups.push({ name: '', state: { ...state, fresh: false }, notes });
        langs.push({ lang: state.lang, words: state.words });
      }
    } catch (e) { why = e; out.unread++; }
  }
  if (!out.setups.length) throw why instanceof UnreadError ? why : new UnreadError('damaged');
  out.more += Math.max(0, out.setups.length - MAX_SETUPS);
  out.setups.length = Math.min(out.setups.length, MAX_SETUPS);
  // Links that disagree on the game language say nothing about which one is meant.
  if (langs.every((l) => JSON.stringify(l) === JSON.stringify(langs[0]))) out.lang = langs[0];
  return out;
}
