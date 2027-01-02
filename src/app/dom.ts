/* What every part of the page uses to find, write and mark its elements. Nothing here knows the settings. */
import { stayPut } from './stay';

export const $ = <T extends HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
export const opt = (v: string, label: string, cur: string) => `<option value="${v}"${v === cur ? ' selected' : ''}>${label}</option>`;
export const check = (attrs: string, on: boolean, label: string, extra = '') => `<label class="check${extra.includes('disabled') ? ' off' : ''}"><input type="checkbox" ${attrs}${on ? ' checked' : ''}${extra}> <span>${label}</span></label>`;
/** Move focus without scrolling the page or opening a keyboard. */
export const focusQuietly = (el: HTMLElement | null) => el?.focus({ preventScroll: true });
/** Selects a box's text once the tap has placed the caret, unless something was typed meanwhile: that would be replaced by the next letter. */
export function selectSoon(el: HTMLInputElement, then?: () => void) {
  const v = el.value;
  setTimeout(() => { if (el.value === v) el.select(); then?.(); });
}

/** A key that the keyboard takes for the word being typed, such as the Enter that picks a Japanese one. isComposing doesn't tell: in Safari the word is
 * already done by then, and on Android every English word counts as being composed, Enter after it included. */
export const forKeyboard = (e: KeyboardEvent) => e.keyCode === 229;

/** How long a pause in typing is taken for the end of it, where what is typed so far can't be read: "1" on the way to "10000". */
export const UNFINISHED_MS = 1200;
/** Drops a note that is waiting to be shown. */
let dropNote = () => {};
/** Marks a field as unreadable (with a short note under it, where there's room) or clears it. Returns whether it's marked.
 * typing: the note, which moves what is below it, waits until the player pauses or leaves the field. */
export function markField(el: HTMLInputElement, problem: string | null, typing = false): boolean {
  dropNote();
  el.setAttribute('aria-invalid', problem ? 'true' : 'false');
  if (typing && problem && el === document.activeElement && !el.closest('label')?.querySelector('.field-err:not([hidden])')) {
    const say = () => { dropNote(); if (el.isConnected) stayPut(() => markField(el, problem)); }, timer = setTimeout(say, UNFINISHED_MS);
    el.addEventListener('blur', say);
    dropNote = () => { clearTimeout(timer); el.removeEventListener('blur', say); dropNote = () => {}; };
    return true;
  }
  const label = el.closest('label');
  let note = label?.querySelector<HTMLElement>('.field-err') ?? null;
  if (problem && label && !note) { note = document.createElement('span'); note.className = 'field-err'; label.append(note); }
  if (note) { note.textContent = problem ?? ''; note.hidden = !problem; }
  const grid = el.closest('.grid');
  grid?.classList.toggle('noted', !!grid.querySelector('.field-err:not([hidden])')); // the row's boxes line up from the top while a message is under one
  return !!problem;
}

/** How long an announcement stays on the page: screen readers fetch it a moment after it appears. */
const SAID_MS = 10_000;
/**
 * Tell screen readers about something that happened elsewhere on the page. Each message is added beside the last, not put in its
 * place: strings often arrive within a moment of what a tap did, and the later message would keep the earlier from being read.
 * With a panel open, it is said in the panel: screen readers skip everything behind it.
 */
export function announce(msg: string) {
  const dlg = document.querySelector('dialog[open]');
  let box = dlg ? dlg.querySelector<HTMLElement>(':scope > .said') : document.getElementById('announce');
  if (dlg && !box) {
    box = document.createElement('div');
    box.className = 'sr said';
    for (const [k, v] of [['role', 'status'], ['aria-live', 'polite'], ['aria-atomic', 'false']]) box.setAttribute(k, v);
    dlg.append(box);
  }
  if (!box || !msg) return;
  const line = document.createElement('div');
  line.textContent = msg;
  setTimeout(() => { box.append(line); setTimeout(() => line.remove(), SAID_MS); }, 50); // a box made just now has to be known before it speaks
}

/** A word to type or find in the game, as it is: a browser that translates the page must leave it alone. */
export const asIs = (x: string) => `<span translate="no">${esc(x)}</span>`;
