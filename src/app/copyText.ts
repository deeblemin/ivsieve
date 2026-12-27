/* Copying text, and what the button says meanwhile. */
import { announce } from './dom';
import { tell } from './undo';

const LABEL_MS = 1600;
/** Call it straight from the tap, before anything on the page changes: on an Android phone, a copy made after the tapped button was
 * replaced and another one clicked by the page left the clipboard as it was (Dec 2026), with no error in any desktop browser.
 * What a copy changes on the page goes in copied(), which returns the button to say so on if the tapped one is gone.
 * said: read out once it is copied; '' if copied() says it.
 * unseen: the text isn't on the page, so if it can't be copied it is shown, to select by hand (by the caller, if it says how). */
export function copyText(text: string, b: HTMLButtonElement, done: string, copied?: () => HTMLButtonElement | null | void, said = done.replace(' ✓', ''), unseen: boolean | (() => void) = false) {
  const fail = () => {
    if (typeof unseen === 'function') return unseen();
    if (unseen) { tempLabel(b, 'Copy failed', 4000); return tell("Copying didn't work here. Select this and copy it yourself:", text); }
    tempLabel(b, 'Copy failed: select the text instead', 4000); announce('Copy failed. Select the text instead.'); };
  const ok = () => { const on = copied?.() || b; tempLabel(on, done, LABEL_MS); on.classList.add('done'); if (said) announce(said); };
  // Older browsers, and pages inside some frames, have no async clipboard: fall back to a selection copy.
  const legacy = () => {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    (b.closest('dialog') ?? document.body).append(ta); ta.select(); // nothing outside an open panel can be selected
    let done = false;
    try { done = document.execCommand('copy'); } catch { done = false; }
    ta.remove();
    b.focus({ preventScroll: true }); // selecting the hidden text took focus: give it back to the button
    (done ? ok : fail)();
  };
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(ok, legacy);
  else legacy();
}

/**
 * A button's words for a moment ("Copied ✓", "Updating…"). Its own words are remembered once, when it first changes, so
 * however often and in whatever order it changes, it always gets them back. Shorter words don't make it smaller, so
 * nothing around it moves.
 */
const ownLabel = new Map<HTMLButtonElement, { words: Node[]; timer: number }>();
export function tempLabel(b: HTMLButtonElement, words: string, ms = 0) {
  const own = ownLabel.get(b);
  clearTimeout(own?.timer);
  if (!own) { const { width, height } = b.getBoundingClientRect(); b.style.minWidth = `${width}px`; if (height) b.style.minHeight = `${height}px`; } // its words can be on two lines
  ownLabel.set(b, { words: own?.words ?? [...b.childNodes], timer: ms ? window.setTimeout(() => restoreLabel(b), ms) : 0 });
  b.textContent = words;
}

export function restoreLabel(b: HTMLButtonElement) {
  const own = ownLabel.get(b);
  if (!own) return;
  clearTimeout(own.timer);
  ownLabel.delete(b);
  b.replaceChildren(...own.words); // as they were, with what a translator must leave alone still marked
  b.style.minWidth = b.style.minHeight = '';
  b.classList.remove('done');
}
