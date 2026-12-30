/* The two kinds of setup: for the species the player picks, and for all species. What only the second needs is loaded the first time one
   is opened; the page reaches it through `forAll`. */
import type * as AllView from './all/view';

type View = typeof AllView;
/** The part for all species, once it is here. */
export let forAll: View | null = null;
let coming: Promise<View> | null = null;
export function loadAll(): Promise<View> {
  coming ??= import('./all/view').then((m) => (forAll = m), (e) => { coming = null; throw e; });
  return coming;
}

/** The setup of each kind that was open last on this device: where the switch goes. */
const KINDS_KEY = 'ivsieve-last-of-kind';
type Last = { picked?: string; all?: string };
let session: Last = {}; // in case storage is unavailable
export function lastOfKind(): Last {
  try { const v: unknown = JSON.parse(localStorage.getItem(KINDS_KEY) ?? '{}'); return v && typeof v === 'object' ? { ...session, ...v } : session; } catch { return session; }
}
export function noteKind(all: boolean, id: string) {
  if (!id) return;
  session = { ...lastOfKind(), [all ? 'all' : 'picked']: id };
  try { localStorage.setItem(KINDS_KEY, JSON.stringify(session)); } catch { /* for this visit */ }
}
