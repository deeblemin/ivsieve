/* The bar at the bottom of the screen, and the way from it to the strings. */
import { $ } from './dom';

/** Two columns: the strings beside the settings. */
const wide = () => window.innerWidth >= 960;
/** The bottom bar: what the strings section says, in a few words. Empty while there is nothing to say yet. */
export function bar(text: string) {
  const b = $('#bar'), out = $('#bar-text');
  b.hidden = !text;
  if (!text || out.textContent === text) return;
  if (out.dataset.last && out.dataset.last !== text) { b.classList.remove('flash'); void b.offsetWidth; b.classList.add('flash'); }
  out.dataset.last = text;
  out.textContent = text;
}

/** The bar goes away once it has nothing to point to: with the strings on screen, or beside the settings, the Copy button. */
export function barAway(strings?: boolean) {
  const r = $('#result').getBoundingClientRect(), copy = $('#result [data-copy]')?.getBoundingClientRect();
  $('#bar').classList.toggle('away', wide() ? !copy || (copy.bottom <= Math.min(innerHeight, r.bottom) && copy.top >= Math.max(0, r.top)) : strings ?? (r.bottom > 0 && r.top < innerHeight));
}

/** Brings the strings into view and marks them (scrollIntoView for embedded web views that ignore scrollTo). */
export function jumpToStrings() {
  const r = $('#result');
  const top = Math.max(0, r.getBoundingClientRect().top + window.scrollY - 8);
  const from = window.scrollY;
  window.scrollTo(0, top); // at once: a glide past thirty cards takes seconds, and a tap meanwhile lands elsewhere
  if (Math.abs(window.scrollY - from) < 2 && Math.abs(top - from) > 2) r.scrollIntoView();
  if (wide()) $('#result [data-copy]')?.scrollIntoView({ block: 'nearest' }); // the strings scroll in their own column there
  r.focus({ preventScroll: true });
  r.classList.remove('arrived'); void r.offsetWidth; r.classList.add('arrived');
}

/** Firefox leaves a control where it is if any of it is in view, so a tall row (What to keep, at 200% zoom) could stay behind the
 * bar when reached by keyboard. Not for a tap or a click: the row would move from under it. */
document.addEventListener('focusin', (e) => { const el = e.target as Element; if (el.matches('summary:focus-visible')) el.scrollIntoView({ block: 'nearest' }); });
