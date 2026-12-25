/* The game language in use now, and what changes with it. What the device keeps of it is in device.ts. */
import { translateOwn, translateWith, usableLang, WORD_LIST, wordsFor } from './i18n';
import { commit, englishName, onScreen, openId, speciesName, state, store } from './session';
import { relabelName, renameSetup, type Store } from './setups';
import type { State } from './state';

export const langNow = () => usableLang(state.lang);
/** The open setup's game language and word fixes, for a new or reset setup. */
export const myLang = (): Pick<State, 'lang' | 'words'> => ({ lang: state.lang, words: { ...state.words } });
/** What is wrong with a word typed in the word check, by the word it is for. */
export const badWords = new Map<string, string>();
/** Another game language, or other words for it. What couldn't be read in a word's field goes with the words it was typed over. */
export function setWords(lang: string, words: State['words']) { state.lang = lang; state.words = { ...words }; badWords.clear(); }
export const meaningOf = (w: string) => WORD_LIST.find(([k]) => k === w)?.[1] ?? w;
/** A note under the game language picker: why the page just reloaded, or that names wait for a connection. */
export let langNote = '';
/** The game language's names couldn't load (offline): tried again once the device is back online. */
export let namesWait = false;
/** Every setup still named after its species by the page (in the "from" names) is named again in the "to" names. */
export function relabelSetups(from: (id: string) => string | undefined, to: (id: string) => string | undefined) {
  if (!store) return;
  const relabel = (list: Store) => list.setups.reduce((now, x) => {
    const nm = relabelName(x, x.id === openId && onScreen() ? state : x.state, from, to, now.setups.map((y) => y.name).filter((y) => y !== x.name));
    return nm === x.name ? now : renameSetup(now, x.id, nm);
  }, list);
  if (relabel(store) !== store) commit(relabel); // the caller draws the page
}

/** Before the game language changes: names the page gave in the old language go back to English, then follow the new one. */
export const leavingLang = () => relabelSetups(speciesName, englishName);

export function setLangNote(v: typeof langNote) { langNote = v; }
export function setNamesWait(v: typeof namesWait) { namesWait = v; }

/** A search term as the strings write it: in the game language, with the player's word fixes. Any term shown in the page's
 * prose goes through this, so what the page says matches what is pasted. */
export function shownTerm(t: string): string {
  try { return translateWith(t, wordsFor(langNow(), state.words)); } catch { return t; }
}

/** The player's own terms as the strings write them. */
export const shownOwn = (t: string) => translateOwn(t, wordsFor(langNow(), state.words));
