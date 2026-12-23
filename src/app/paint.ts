/**
 * Draws a part of the page from its HTML, changing only what differs from the last time it was drawn. Every change to the
 * settings can then redraw everything that depends on them (so no label, checkbox or count is ever left over from before),
 * while the player keeps their place: the field being typed in, its caret, a value that can't be read yet, open
 * sections, and a button in the middle of being pressed.
 *
 * It compares the new HTML with the HTML drawn before, not with the page: what other code put there since (suggestions,
 * an error under a field, a table) stays until the HTML around it changes.
 */
interface Drawn { html: string; parts: Map<string, Node[]>; nodes: Node[] }
const drawn = new WeakMap<Element, Drawn>();
/** Where each node of a drawn tree is on the page. */
const onPage = new WeakMap<Node, ChildNode>();

const isElement = (v: Node): v is Element => v.nodeType === 1;
/** Siblings are the same thing from one drawing to the next by data-key, or else by kind (tag and class) and order. */
const kindOf = (v: Node) => (isElement(v) ? `${v.nodeName}|${v.getAttribute('data-key') ?? ''}|${v.getAttribute('data-key') ? '' : v.getAttribute('class') ?? ''}` : v.nodeName);

function make(v: Node): ChildNode {
  const node = v.cloneNode(false) as ChildNode;
  onPage.set(v, node);
  v.childNodes.forEach((c) => node.appendChild(make(c)));
  return node;
}

function patch(old: Node, now: Node) {
  if (old === now) return;
  const node = onPage.get(old)!;
  onPage.set(now, node);
  if (!isElement(now) || !isElement(old)) { if (old.nodeValue !== now.nodeValue) node.nodeValue = now.nodeValue; return; }
  const el = node as unknown as HTMLElement;
  for (const { name } of [...old.attributes]) if (!now.hasAttribute(name) && name !== 'open') el.removeAttribute(name); // never close a section the player may be reading
  for (const { name, value } of [...now.attributes]) {
    if (old.getAttribute(name) === value) continue;
    el.setAttribute(name, value);
    // A field being typed in keeps its text: what was typed is what the settings came from.
    if (name === 'value' && el instanceof HTMLInputElement && el !== document.activeElement) el.value = value;
  }
  patchChildren(el, [...old.childNodes], [...now.childNodes]);
  // Choices always show the settings.
  if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) el.checked = now.hasAttribute('checked');
  if (el instanceof HTMLSelectElement) {
    const chosen = now.querySelector('option[selected]')?.getAttribute('value');
    if (chosen != null && el.value !== chosen) el.value = chosen;
  }
}

/** An equal part of the new tree stands for the same nodes as the old one did. */
function follow(old: Node, now: Node) {
  if (old === now) return;
  onPage.set(now, onPage.get(old)!);
  old.childNodes.forEach((c, i) => follow(c, now.childNodes[i]));
}

function patchChildren(parent: Element, before: Node[], after: Node[]) {
  // Other code rewrote this element's contents: leave them until the HTML here changes, then draw it anew.
  if (before.some((v) => onPage.get(v)?.parentNode !== parent)) {
    if (before.length === after.length && before.every((v, i) => v.isEqualNode(after[i]))) before.forEach((v, i) => follow(v, after[i]));
    else parent.replaceChildren(...after.map(make));
    return;
  }
  const free = new Map<string, Node[]>();
  for (const v of before) { const k = kindOf(v); free.set(k, [...(free.get(k) ?? []), v]); }
  const nodes = after.map((v) => {
    const same = free.get(kindOf(v))?.shift();
    if (!same) return make(v);
    patch(same, v);
    return onPage.get(v)!;
  });
  for (const left of free.values()) for (const v of left) onPage.get(v)!.remove();
  const ours = new Set<ChildNode>(nodes);
  let at = parent.firstChild;
  for (const node of nodes) {
    while (at && !ours.has(at)) at = at.nextSibling; // put there by other code: leave it where it is
    if (node === at) at = at.nextSibling; else parent.insertBefore(node, at);
  }
}

/** A selector that finds the same control after it is drawn anew, so keyboard and screen reader users keep their place. */
function focusKey(el: HTMLElement): string | null {
  if (el.id) return `#${CSS.escape(el.id)}`;
  const attrs = Object.keys(el.dataset).map((k) => `[data-${k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}="${CSS.escape(el.dataset[k]!)}"]`).join('');
  return attrs ? el.tagName.toLowerCase() + attrs : null;
}
const canFocus = (el: HTMLElement | null) => !!el && el.isConnected && !el.closest('[hidden]') && !(el as HTMLButtonElement).disabled;

/**
 * Runs a change to the page without dropping the player's place in it: if the focused control is gone or disabled
 * afterwards, focus goes to the one drawn in its place, or else to the closest part of the page around it.
 */
export function keepingFocus(change: () => void) {
  const had = document.activeElement as HTMLElement | null;
  const around: HTMLElement[] = [];
  if (had && had !== document.body) for (let p = had.parentElement; p && p !== document.body; p = p.parentElement) around.push(p);
  const key = had && around.length ? focusKey(had) : null;
  change();
  if (!around.length || canFocus(had)) return;
  const again = key ? document.querySelector<HTMLElement>(key) : null;
  const el = canFocus(again) ? again! : around.find(canFocus);
  if (!el) return;
  if (el !== again && !el.hasAttribute('tabindex')) el.tabIndex = -1;
  el.focus({ preventScroll: el !== again });
}

/**
 * html: in parts if it is long (one per card), so only the parts that changed cost anything.
 * fresh: draw it all anew, dropping whatever was typed or opened there (other settings are on screen now).
 */
export function paint(box: Element, html: string | string[], fresh = false) {
  const last = fresh ? undefined : drawn.get(box);
  const list = Array.isArray(html) ? html : [html], whole = list.join('');
  if (last?.html === whole) return;
  const parts = new Map<string, Node[]>();
  const nodes = list.flatMap((part) => {
    let made = parts.has(part) ? undefined : last?.parts.get(part);
    if (!made) {
      const template = document.createElement('template');
      template.innerHTML = part;
      made = [...template.content.childNodes];
    }
    parts.set(part, made);
    return made;
  });
  keepingFocus(() => { if (last) patchChildren(box, last.nodes, nodes); else box.replaceChildren(...nodes.map(make)); });
  drawn.set(box, { html: whole, parts, nodes });
}
