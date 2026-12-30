/**
 * What the player copied, remembered on this device per setup. A string pasted into the game, and often saved there, knows
 * nothing of later changes here: this tells whether the setup still keeps what it did when they were copied, and which protections
 * have been added since. Only short digests are kept. Pure apart from its two storage slots, so it is unit tested.
 */
import { inUse } from './fields';
import { MAX_SETUPS } from './setups';
import { GUARD_LABELS, ONLY_SHADOW, extraTerms, type State } from './state';

const COPIED_KEY = 'ivsieve-copied';
const KNOWN_KEY = 'ivsieve-guards-known';
/** How long a "copied" mark stays on a paste: long enough for one round of transfers, over a page the phone reloads. */
export const MARK_MS = 12 * 60 * 60 * 1000;
/** Setups remembered, the last copied from first: all there can be, with room for ones deleted since and for links. */
const MAX_KEPT = 2 * MAX_SETUPS;

/** What a setup's strings stand for: a string saved in the game is out of date only when this changes. How far back to look,
 * the paste length and other settings give other strings too, but leave the saved ones as good as they were. The same choices give
 * the same digest in whatever order they were made, and numbers typed in fields that aren't in use don't count. */
/** ranks: the date of the rankings, for a setup for all species: a newer one keeps others by the same settings. */
export interface Kept { species: string[]; keeps: string; guards: string[]; ranks?: string }
export function keptBy(st: State, ranks = ''): Kept {
  const guards = GUARD_LABELS.map(([g]) => g).filter((g) => !st.guardsOff.includes(g) && g !== '!shadow'); // which Shadow ones to sort is about the catches
  const on = st.guardsOn.filter((g) => g !== ONLY_SHADOW); // absent when none, as in digests from before they counted
  const picked = st.targets.filter((t) => t.species), once = (xs: string[]) => [...new Set(xs)].sort();
  const targets = once(picked.map((t) => `[${JSON.stringify(t.species)},${t.family},[${t.how ? t.how : once(t.rules.map((r) => JSON.stringify(inUse(r))))}]${t.stars === undefined ? '' : `,${t.stars}`}]`));
  // For all species, every setup sorts the same Pokémon: only what it keeps can change.
  const all = st.all && [{ ...st.all, own: st.all.amount === 'own' ? st.all.own : 0, pastes: 0 }];
  return { ...(all ? { ranks } : {}), species: all ? ['all'] : once(picked.map((t) => digest(t.species))), keeps: digest(JSON.stringify([...(all ? [all] : []), targets, st.keepHundo, st.keepFunctional, st.keepNundo, once(extraTerms(st.extraGuards)).join('&'), guards, ...(on.length ? [on] : [])])), guards };
}
/** texts: when each was copied. */
export interface CopyRecord extends Kept { at: number; texts: Record<string, number> }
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
      if (!r || typeof r.at !== 'number' || typeof r.keeps !== 'string' || !r.texts || typeof r.texts !== 'object' || Array.isArray(r.texts)) return [];
      return [[id, { at: r.at, keeps: r.keeps, species: strings(r.species), guards: strings(r.guards), ...(typeof r.ranks === 'string' ? { ranks: r.ranks } : {}), texts: Object.fromEntries(Object.entries(r.texts).filter(([, at]) => typeof at === 'number').slice(0, 200)) }]];
    }));
  } catch { return {}; }
}
function write(r: Records) {
  try { localStorage.setItem(COPIED_KEY, JSON.stringify(r)); session = null; } catch { session = r; }
}

/** Whether these settings still sort everything the copied strings did: other species are another job, not a change to it. */
const sameJob = (was: CopyRecord, now: Kept) => was.species.every((x) => now.species.includes(x));
const same = (a: Kept, b: Kept) => a.keeps === b.keeps && a.ranks === b.ranks;
/** Notes that this string was copied from a setup whose strings are now `all`. Those copied before count as out of date until
 * each of the present ones has been copied. */
export function noteCopy(setup: string, text: string, all: readonly string[], kept: Kept, now = Date.now()) {
  const { [setup]: old, ...rest } = read(), was = old && sameJob(old, kept) ? old : undefined, current = all.map(digest);
  const texts = { ...Object.fromEntries(Object.entries(was?.texts ?? {}).filter(([x]) => current.includes(x))), [digest(text)]: now };
  const done = !was || same(was, kept) || current.every((x) => x in texts);
  write(Object.fromEntries([[setup, { ...(done ? kept : { species: was.species, keeps: was.keeps, guards: was.guards, ...(was.ranks === undefined ? {} : { ranks: was.ranks }) }), at: now, texts }], ...Object.entries(rest).slice(0, MAX_KEPT - 1)]));
}
/** The settings copied from are kept under another name now (a link kept as a setup, the first change to the example). */
export function moveCopies(from: string, to: string) {
  const { [from]: r, ...rest } = read();
  if (r && from !== to) write({ [to]: r, ...rest });
}
/** Which of these strings were copied lately, whatever the setup: the same string is the same paste. */
export function copiedLately(texts: readonly string[], now = Date.now()): boolean[] {
  const done = new Set(Object.values(read()).flatMap((r) => Object.entries(r.texts).filter(([, at]) => now - at < MARK_MS).map(([x]) => x)));
  return texts.map((t) => done.has(digest(t)));
}
/** Whether what a setup keeps has changed since its strings were copied, and the protections (terms) added meanwhile. Null if not.
 * ranks: only the rankings are newer. */
export function changedSinceCopy(setup: string, kept: Kept): { added: string[]; ranks?: true } | null {
  const was = read()[setup];
  if (!was || same(was, kept) || !sameJob(was, kept)) return null;
  return { ...(was.keeps === kept.keeps ? { ranks: true } : {}), added: kept.guards.filter((g) => !was.guards.includes(g)) };
}
/** When strings were last copied from a setup, or null. */
export const lastCopied = (setup: string): number | null => read()[setup]?.at ?? null;
/** The player has been told, and has no need to be told again. */
export function acceptChange(setup: string, kept: Kept) {
  const all = read();
  if (all[setup]) write({ ...all, [setup]: { ...all[setup], ...kept } });
}

/** Protections added after the first releases, which strings saved before then lack. */
const LATE = ['!candyxl', 'mega0', '@3move', '!adventureeffect'];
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
