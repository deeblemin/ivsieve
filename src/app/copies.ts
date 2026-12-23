/**
 * What the player copied, remembered on this device per setup. A string pasted into the game, and often saved there, knows
 * nothing of later changes here: this tells whether the strings on screen are still the ones copied, and which protections
 * have been added since. Only short digests are kept. Pure apart from its two storage slots, so it is unit tested.
 */
import { GUARD_LABELS } from './state';

const COPIED_KEY = 'ivsieve-copied';
const KNOWN_KEY = 'ivsieve-guards-known';
/** How long a "copied" mark stays on a paste: long enough for one round of transfers, over a page the phone reloads. */
export const MARK_MS = 12 * 60 * 60 * 1000;
/** Setups remembered, the last copied from first. */
const MAX_KEPT = 60;

export interface CopyRecord { at: number; texts: string[]; guards: string[] }
type Records = Record<string, CopyRecord>;

/** A short digest of a string (53 bits; cyrb53). */
export function digest(text: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

const strings = (x: unknown): string[] => (Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string' && v.length < 100).slice(0, 200) : []);
let session: Records | null = null; // in case storage is unavailable
function read(): Records {
  if (session) return session;
  try {
    const v: unknown = JSON.parse(localStorage.getItem(COPIED_KEY) ?? '{}');
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    return Object.fromEntries(Object.entries(v).slice(0, MAX_KEPT).flatMap(([id, x]) => {
      const r = x as Partial<CopyRecord> | null;
      return r && typeof r.at === 'number' ? [[id, { at: r.at, texts: strings(r.texts), guards: strings(r.guards) }]] : [];
    }));
  } catch { return {}; }
}
function write(r: Records) {
  try { localStorage.setItem(COPIED_KEY, JSON.stringify(r)); session = null; } catch { session = r; }
}

/** Notes that this string was copied from a setup whose strings are now `all`, with these protections on. */
export function noteCopy(setup: string, text: string, all: readonly string[], guards: readonly string[], now = Date.now()) {
  const { [setup]: was, ...rest } = read(), current = new Set(all.map(digest)), d = digest(text);
  const recent = was && now - was.at < MARK_MS ? was.texts.filter((x) => x !== d && current.has(x)) : [];
  write(Object.fromEntries([[setup, { at: now, texts: [...recent, d], guards: [...guards] }], ...Object.entries(rest).slice(0, MAX_KEPT - 1)]));
}
/** Which of these strings were copied lately, whatever the setup: the same string is the same paste. */
export function copiedLately(texts: readonly string[], now = Date.now()): boolean[] {
  const done = new Set(Object.values(read()).filter((r) => now - r.at < MARK_MS).flatMap((r) => r.texts));
  return texts.map((t) => done.has(digest(t)));
}
/** Whether a setup's strings have changed since they were copied, and the protections (terms) added meanwhile. Null if not. */
export function changedSinceCopy(setup: string, texts: readonly string[], guards: readonly string[]): { added: string[] } | null {
  const was = read()[setup], now = new Set(texts.map(digest));
  if (!was || was.texts.every((x) => now.has(x))) return null;
  return { added: guards.filter((g) => !was.guards.includes(g)) };
}

/** Protections added after the first releases, which strings saved before then lack. */
const LATE = ['!candyxl', 'mega0', '@3move'];
/** Default protections this player hasn't been told about: for someone who was here before this was kept, the later ones. */
export function newGuards(returning: boolean): string[] {
  const all = GUARD_LABELS.map(([t]) => t);
  let known: string[] | null = null;
  try { const v = localStorage.getItem(KNOWN_KEY); known = v === null ? null : strings(JSON.parse(v)); } catch { return []; } // can't be remembered: better not said than said at every visit
  if (!known) { if (returning) return all.filter((t) => LATE.includes(t)); knowGuards(); return []; }
  return all.filter((t) => !known!.includes(t));
}
export function knowGuards() {
  try { localStorage.setItem(KNOWN_KEY, JSON.stringify(GUARD_LABELS.map(([t]) => t))); } catch { /* said again next time */ }
}
