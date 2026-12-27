/* Keeps what the player is looking at where it is on the screen while the page around it is drawn anew. */

/** What was tapped or typed in last. */
let last: Element | null = null;
for (const what of ['click', 'input']) document.addEventListener(what, (e) => { last = e.target as Element; }, true);
/** Something else to keep in place than what was tapped: the new thing belongs where the tapped one was. */
export function stayWith(el: Element | null) { last = el; }

const onScreen = (r: DOMRect) => r.height > 0 && r.bottom > 0 && r.top < innerHeight;
let busy = false;
/**
 * Runs a change to the page, then scrolls by as much as it moved what was tapped or typed in last, or else what is in the middle
 * of the screen. So a card, a warning or a note that comes or goes further up moves nothing under the player's finger. Some browsers
 * do this by themselves (scroll anchoring), Safari doesn't. If it is gone after the change, what it was in stays put.
 */
export function stayPut(change: () => void) {
  let at = last?.isConnected && !last.closest('#toast,#bar,dialog') && onScreen(last.getBoundingClientRect()) ? last : null;
  if (!at && scrollY > 0) at = document.elementFromPoint?.(innerWidth / 2, innerHeight / 2) ?? null;
  if (busy || !at?.closest('main') || document.querySelector('dialog[open]')) return change();
  const around: [Element, number][] = [];
  for (let el: Element | null = at; el && el.id !== 'app'; el = el.parentElement) around.push([el, el.getBoundingClientRect().top]);
  busy = true;
  try { change(); } finally { busy = false; }
  const kept = around.find(([el]) => el.isConnected && el.getBoundingClientRect().height > 0);
  if (!kept) return;
  const moved = Math.round(kept[0].getBoundingClientRect().top - kept[1]); // Safari scrolls by whole pixels, and cuts off the rest
  if (!moved) return;
  const column = kept[0].closest('#result'); // on a wide screen the strings scroll in a column of their own
  (column && column !== kept[0] && column.scrollHeight > column.clientHeight + 1 && getComputedStyle(column).overflowY === 'auto' ? column : window).scrollBy(0, moved);
}
