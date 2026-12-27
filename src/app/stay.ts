/* Keeps what the player is looking at where it is on the screen while the page around it is drawn anew. */

/** What was tapped or typed in last. */
let last: Element | null = null;
/** Pressing a button leaves the field that was typed in, which can draw the page before the button is let go: if it moved meanwhile, the
 * browser wouldn't count that as a click. */
document.addEventListener('pointerdown', (e) => { last = (e.target as Element).closest?.('button,summary,label,a,input,select') ?? last; }, true);
for (const what of ['click', 'input']) document.addEventListener(what, (e) => { last = e.target as Element; }, true);
/** Something else to keep in place than what was tapped: the new thing belongs where the tapped one was. */
export function stayWith(el: Element | null) { last = el; }

const onScreen = (r: DOMRect) => r.height > 0 && r.bottom > 0 && r.top < innerHeight;
let busy = false;
/**
 * Runs a change to the page, then scrolls by as much as it moved what was tapped or typed in last, or else what is in the middle
 * of the screen. So a card, a warning or a note that comes or goes further up moves nothing under the player's finger. Some browsers
 * do this by themselves (scroll anchoring), Safari doesn't. If it is gone after the change, what
 * takes its place (`instead`) comes where it was, or else what it was in stays put.
 */
export function stayPut(change: () => void, instead?: () => Element | null) {
  let at = last?.isConnected && !last.closest('#toast,#bar,dialog') && onScreen(last.getBoundingClientRect()) ? last : null;
  if (!at && scrollY > 0) at = document.elementFromPoint?.(innerWidth / 2, innerHeight / 2) ?? null;
  if (busy || !at?.closest('main') || document.querySelector('dialog[open]')) return change();
  const around: [Element, number][] = [];
  for (let el: Element | null = at; el && el.id !== 'app'; el = el.parentElement) around.push([el, el.getBoundingClientRect().top]);
  busy = true;
  try { change(); } finally { busy = false; }
  const next = at.isConnected ? null : instead?.(), here = around.length ? around[0][1] : 0;
  const kept = next ? [next, here] as const : around.find(([el]) => el.isConnected && el.getBoundingClientRect().height > 0);
  if (!kept) return;
  // Drawn again a moment later (the strings, once they are ready), the page would find what was tapped gone, and hold on to whatever is in the middle.
  const gone = !at.isConnected;
  if (gone && at === last) last = kept[0];
  const moved = Math.round(kept[0].getBoundingClientRect().top - kept[1]); // Safari scrolls by whole pixels, and cuts off the rest
  if (moved) scrollerOf(kept[0]).scrollBy(0, moved);
  if (gone && kept[0].getBoundingClientRect().bottom <= 0) kept[0].scrollIntoView({ block: 'start' }); // much shorter now: all of it is above the screen
}
/** What scrolls it: on a wide screen the strings scroll in a column of their own. */
function scrollerOf(el: Element): Element | Window {
  const column = el.closest('#result');
  return column && column !== el && column.scrollHeight > column.clientHeight + 1 && getComputedStyle(column).overflowY === 'auto' ? column : window;
}
