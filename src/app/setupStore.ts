/** Where setups live on the device. Every access is guarded: storage can be missing, blocked or full. */
import { byId, parseStore, serialize, type Store } from './setups';
import { SCHEMA } from './state';

/** Where the list as saved by settings version n is kept, the first time a different version reads it. */
export const backupKey = (schema: number) => `ivsieve-setups-v${schema}`;

export const KEYS = { setups: 'ivsieve-setups', legacy: 'ivsieve2', bad: 'ivsieve-setups-bad', tab: 'ivsieve-tab-setup', tip: 'ivsieve-tip-setups', mark: 'ivsieve2-written', address: 'ivsieve-tab-address', own: 'ivsieve-own-addresses', fresh: 'ivsieve-fresh-ok' } as const;

function area(kind: 'localStorage' | 'sessionStorage'): Storage | null {
  try { return window[kind]; } catch { return null; } // the property itself throws when cookies are blocked
}
export function get(key: string, kind: 'localStorage' | 'sessionStorage' = 'localStorage'): string | null {
  try { return area(kind)?.getItem(key) ?? null; } catch { return null; }
}
export function set(key: string, value: string, kind: 'localStorage' | 'sessionStorage' = 'localStorage'): boolean {
  try { const a = area(kind); if (!a) return false; a.setItem(key, value); return true; } catch { return false; }
}

/** Can this browser keep settings at all? (Private modes and blocked cookies can say no.) */
export function storageWorks(): boolean {
  const probe = 'ivsieve-probe';
  try { const a = area('localStorage'); if (!a) return false; a.setItem(probe, '1'); a.removeItem(probe); return true; } catch { return false; }
}

/** The saved setups, or null when nothing is saved yet. A damaged list is kept aside (for support) and repaired. */
export function readStore(): Store | null {
  const raw = get(KEYS.setups);
  // The single settings slot counts only if an older version of the page wrote it (it differs from what this version last wrote).
  const legacy = get(KEYS.legacy);
  const { store, corrupt, schema } = parseStore(raw, raw && legacy === get(KEYS.mark) ? null : legacy);
  if (corrupt && raw) set(KEYS.bad, raw.slice(0, 200_000));
  // Saved by another settings version (older, or a newer page in another tab): keep that exact list before it's rewritten.
  if (raw && store && schema !== SCHEMA && get(backupKey(schema)) === null) set(backupKey(schema), raw);
  return store;
}

/** Saves the list, and its current setup's settings where older versions of the page look for them. */
export function writeStore(store: Store): boolean {
  const a = set(KEYS.setups, serialize(store));
  const old = JSON.stringify(byId(store, store.current)!.state);
  const b = set(KEYS.legacy, old) && set(KEYS.mark, old);
  return a && b;
}

/** Which setup this tab has open, so a reload reopens it even if another tab opened a different one since. */
export const tabSetup = () => get(KEYS.tab, 'sessionStorage');
export const setTabSetup = (id: string) => { set(KEYS.tab, id, 'sessionStorage'); };

/* ---------- the page's own addresses ---------- */
/** A short stand-in for a link, enough to recognize it by (nothing depends on it but the words of a note). */
const digest = (link: string) => { let h = 5381; for (let i = 0; i < link.length; i++) h = (Math.imul(h, 33) ^ link.charCodeAt(i)) >>> 0; return h.toString(36); };
const OWN_MAX = 300;
type OwnAddresses = [digest: string, setup: string][];
const ownAddresses = (): OwnAddresses => { try { const v = JSON.parse(get(KEYS.own) ?? '[]'); return Array.isArray(v) ? v.filter((x) => Array.isArray(x) && x.length === 2) : []; } catch { return []; } };

/** The address this tab gave the open setup: a reload or a restored tab with it is that setup, not someone's link. */
export function rememberAddress(link: string, setup: string) {
  if (isTabAddress(link) && (!setup || addressOf(link))) return;
  set(KEYS.address, link, 'sessionStorage');
  if (!setup) return; // the example, never changed: this tab's own address, but no setup's
  const d = digest(link), rest = ownAddresses().filter(([x]) => x !== d);
  set(KEYS.own, JSON.stringify([...rest, [d, setup]].slice(-OWN_MAX)));
}
export const forgetAddress = () => { set(KEYS.address, '', 'sessionStorage'); };
export const isTabAddress = (link: string) => get(KEYS.address, 'sessionStorage') === link;
/** The setup on this device that had this address at some time (an old bookmark), if any. */
export const addressOf = (link: string): string | undefined => { const d = digest(link); return ownAddresses().find(([x]) => x === d)?.[1]; };

/* ---------- "never powered up" ---------- */
/** How long the player's word that none of a setup's catches were powered up holds: it is about one batch, not the setup. */
export const FRESH_FOR_MS = 12 * 3600_000;
/** For this visit, where the device can't keep it. */
let unsaved: Record<string, number> | null = null;
const freshTimes = (): Record<string, number> => { if (unsaved) return unsaved; try { const v = JSON.parse(get(KEYS.fresh) ?? '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; } };
export const freshHolds = (setup: string, now = Date.now()) => { const t = freshTimes()[setup]; return typeof t === 'number' && t <= now && now - t < FRESH_FOR_MS; };
/** The player just said so (or took it back). */
export function sayFresh(setup: string, on: boolean, now = Date.now()) {
  const live = Object.entries(freshTimes()).filter(([k, t]) => k !== setup && now - t < FRESH_FOR_MS);
  const times = Object.fromEntries(on ? [...live, [setup, now]] : live);
  unsaved = set(KEYS.fresh, JSON.stringify(times)) ? null : times;
}
/** The same catches are sorted under another setup now, or under a copy of it: what was said about them holds as long as it
 * would have, never longer. `move`: nothing is sorted under the old name anymore. */
export function carryFresh(from: string, to: string, move = false) {
  const times = freshTimes(), said = times[from];
  if (from === to || typeof said !== 'number') return;
  const next = { ...times, [to]: said };
  if (move) delete next[from];
  unsaved = set(KEYS.fresh, JSON.stringify(next)) ? null : next;
}
