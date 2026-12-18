/** Where setups live on the device. Every access is guarded: storage can be missing, blocked or full. */
import { parseStore, serialize, type Store } from './setups';
import { SCHEMA, type State } from './state';

/** Where the list as saved by settings version n is kept, the first time a different version reads it. */
export const backupKey = (schema: number) => `ivsieve-setups-v${schema}`;

export const KEYS = { setups: 'ivsieve-setups', legacy: 'ivsieve2', bad: 'ivsieve-setups-bad', tab: 'ivsieve-tab-setup', tip: 'ivsieve-tip-setups', mark: 'ivsieve2-written' } as const;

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

/** Saves the list, and the open setup's settings where older versions of the page look for them. */
export function writeStore(store: Store, open: State): boolean {
  const a = set(KEYS.setups, serialize(store));
  const old = JSON.stringify(open);
  const b = set(KEYS.legacy, old) && set(KEYS.mark, old);
  return a && b;
}

/** Which setup this tab has open, so a reload reopens it even if another tab opened a different one since. */
export const tabSetup = () => get(KEYS.tab, 'sessionStorage');
export const setTabSetup = (id: string) => { set(KEYS.tab, id, 'sessionStorage'); };
