/* When a file of this page is gone from the site: the page is a saved copy from before a release. */
import { state } from './session';
import { typedFor } from './speciesBox';

export const STALE_KEY = 'ivsieve-stale-reload';
export type StaleWhere = 'lang' | 'words' | 'page';
/** This page's release, by its main script's name. */
export const buildId = () => document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.getAttribute('src') ?? '';
/** One of this page's own files failed to load: most likely the page is a saved copy from before a release, whose files
 * the site no longer has. Reload once onto the current release (not again within a minute, so it can never loop), and
 * remember what the player was doing there (`where`), to take them back to it. Returns false when it didn't reload. */
export function reloadIfStale(where: StaleWhere): boolean {
  if (!navigator.onLine) return false;
  try {
    const last = JSON.parse(sessionStorage.getItem(STALE_KEY) ?? 'null') as { t?: number } | null;
    if (Date.now() - +(last?.t ?? 0) < 60_000) return false;
    sessionStorage.setItem(STALE_KEY, JSON.stringify({ t: Date.now(), where, y: Math.round(scrollY), build: buildId(), typed: typedFor && [state.targets.indexOf(typedFor.t), typedFor.typed] }));
  } catch { return false; }
  location.reload();
  return true;
}
