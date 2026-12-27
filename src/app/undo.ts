/* The small note at the bottom: Undo for a change that's easy to regret, or something said there. */
import { cardOpen, isOpen } from './cardState';
import { snapshot } from './cards';
import { writeDeviceLang, type DeviceLang } from './device';
import { $, announce } from './dom';
import { leavingLang, myLang, setWords } from './gameLang';
import {
  askFresh, commit, deletedName, deviceLen, freshRunsOut, langKey, linkShown, noteSaid, openSetup, page, setAskFresh, setDrafts, setLangSeen, setState, sharedPending, state,
  store, unkeep, view,
} from './session';
import { readStore } from './setupStore';
import { byId as setupById, removeAdded, restoreSetup, type Setup, type Store } from './setups';
import type { State } from './state';

/** Make a change that's easy to regret ("Start fresh", removals), and offer Undo in a small note at the bottom for a few seconds. */
const UNDO_MS = 10_000;
/** Longer for a long message: a screen reader first reads all of it, at about 15 characters a second. */
const undoMs = (message: string) => Math.max(UNDO_MS, 5000 + Math.ceil(message.length / 15) * 1000);
export let undoTimer = 0;
/** Where the player was before the note took the focus: they go back there when it closes. */
let cameFrom: HTMLElement | null = null;
function noteFocus() {
  const at = document.activeElement as HTMLElement | null;
  if (!at?.closest('#toast')) cameFrom = at;
}
type Undo = { kind: 'state'; back: () => State; ask: boolean; view: object; open: boolean[] } | { kind: 'delete'; removed: Setup; index: number } | { kind: 'told' }
  | { kind: 'added'; setups: Setup[]; before: Store | null; open: string; lang: DeviceLang | null; link?: ReturnType<typeof linkShown> };

/** What Undo puts back: the open setup's settings, or a deleted setup; or only something said there. Cleared by the next change. */
export let undoState: Undo | null = null;
/** The settings Undo was offered on: other settings end it. */
export let undoKey = '';
/** What Undo was offered with. */
let undoSaid = '';
/** Shown in the same note, to copy by hand: made from the settings, so it goes when they change. Undo stays beside it. */
let toCopy = '';
/** message: made after the change, if it tells what came of it. */
export function withUndo(message: string | (() => string), change: () => void) {
  freshRunsOut(); // a change from a moment ago may have ended it: Undo must not bring it back
  const back = snapshot(state), ask = askFresh;
  const open = state.targets.map(isOpen);
  change();
  page.refresh(true);
  showUndo(typeof message === 'string' ? message : message(), { kind: 'state', back, ask, view, open });
}

export function showUndo(message: string, undo: Undo) {
  undoState = undo; undoKey = JSON.stringify(state); undoSaid = message; toCopy = '';
  const toast = document.getElementById('toast')!;
  toast.querySelector('span')!.textContent = message;
  $('#undo').hidden = false; $('#undo-rename').hidden = true; $('#toast-text').hidden = true;
  toast.hidden = false;
  noteFocus();
  (document.getElementById('undo') as HTMLButtonElement).focus();
  announce(`${message} Undo is available for ${undoMs(message) / 1000} seconds.`);
  startUndoTimer();
}

/** Says something in the same small note, for what has no place of its own on the page. text: something to copy by hand, which
 * stays until it is closed or no longer true. keep: an Undo offered a moment ago stays beside it. */
export function tell(message: string, text = '', keep = !!text) {
  const undo = keep && undoState && undoState.kind !== 'told' ? undoState : null;
  undoState = undo ?? { kind: 'told' }; undoKey = JSON.stringify(state); toCopy = text;
  if (undo) message = `${message.replace(/:$/, '.')} Undo still takes back your last change.`;
  const toast = $('#toast'), box = $<HTMLTextAreaElement>('#toast-text');
  toast.querySelector('span')!.textContent = message;
  $('#undo').hidden = !undo; $('#undo-rename').hidden = true;
  box.value = text; box.hidden = !text;
  toast.hidden = false;
  if (text) { noteFocus(); box.focus({ preventScroll: true }); box.select(); }
  announce(message);
  startUndoTimer();
}

/** An edit saved a link as a setup: said in the same note, as the one at the top may be out of sight, with a way to rename it.
 * It joins what is there, whose Undo stays. On its own it has none, and more typing doesn't close it. */
export function tellSaved(name: string) {
  const span = $('#toast span'), said = `Saved as a new setup, “${name}”.`;
  span.textContent = undoState ? `${span.textContent} ${said}` : said;
  if (!undoState) { $('#undo').hidden = true; $('#toast-text').hidden = true; noteFocus(); }
  $('#undo-rename').hidden = false;
  $('#toast').hidden = false;
  // It comes while the player types: the field must not end up under it.
  const field = document.activeElement?.closest('#app') && document.activeElement!.getBoundingClientRect(), note = $('#toast').getBoundingClientRect();
  if (field && field.bottom > note.top && field.top < note.bottom) scrollBy(0, field.bottom - note.top + 16);
  announce(said);
  startUndoTimer();
}

/** The settings changed under a text to copy, in another tab for example: it goes. A setup deleted here can still come back. */
export function dropStaleText() {
  if (!toCopy || undoKey === JSON.stringify(state)) return;
  if (undoState?.kind !== 'delete') return clearUndo();
  toCopy = ''; $('#toast-text').hidden = true;
  $('#toast span').textContent = undoSaid;
  startUndoTimer();
}

export function startUndoTimer() {
  clearTimeout(undoTimer);
  if (toCopy) return;
  undoTimer = window.setTimeout(clearUndo, undoMs($('#toast span').textContent ?? ''));
}

export function applyUndo() {
  const u = undoState;
  clearUndo();
  if (!u || u.kind === 'told') return;
  // The game language and paste limit are the device's, and may have been changed in another tab since: those stay.
  // Say so when there's nothing to put back, rather than "Undone." over a change that stayed.
  if (u.kind === 'state') {
    if (u.view !== view) return tell("Can't undo: other settings are open now.");
    setState({ ...u.back(), ...myLang(), maxLen: deviceLen() }); noteSaid(); setAskFresh(u.ask); state.targets.forEach((t, i) => cardOpen.set(t, u.open[i] ?? false)); setDrafts({}); page.refresh(true);
  } else if (u.kind === 'added') {
    if (u.lang) { if (u.lang.lang !== state.lang) leavingLang(); writeDeviceLang(u.lang, true); setWords(u.lang.lang, u.lang.words); setLangSeen(langKey(u.lang)); }
    commit((now) => removeAdded(now, u.setups, u.before));
    if (u.link && !setupById(store!, u.setups[0].id)) unkeep(u.link);
    if (sharedPending || deletedName) { page.renderSetups(); page.refresh(true); } else openSetup(setupById(store!, u.open) ? u.open : store!.current, true);
  } else {
    const back = store && restoreSetup(readStore() ?? store, u.removed, u.index);
    if (!back || !setupById(back, u.removed.id)) return tell(`Can't undo: there's no room to bring back ${u.removed.name}.`);
    commit(() => back); openSetup(u.removed.id, true);
  }
  announce('Undone.');
}

export function clearUndo() {
  clearTimeout(undoTimer);
  undoState = null; toCopy = '';
  const toast = document.getElementById('toast');
  if (!toast || toast.hidden) return;
  const hadFocus = toast.contains(document.activeElement);
  toast.hidden = true;
  // Not to a box for typing: a phone could open its keyboard, unasked.
  const back = cameFrom?.isConnected && !cameFrom.closest('[hidden]') && !cameFrom.matches('body,textarea,input:not([type=checkbox])') ? cameFrom : null;
  cameFrom = null;
  if (!hadFocus) return;
  back?.focus({ preventScroll: true });
  if (!back || document.activeElement !== back) $('#app').focus({ preventScroll: true });
}
