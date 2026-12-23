// @vitest-environment jsdom
/** Redrawing from the settings must never leave anything old on the page, nor take the player's place away. */
import { beforeEach, describe, expect, it } from 'vitest';
import { paint } from '../../src/app/paint';

let box: HTMLElement;
beforeEach(() => { document.body.innerHTML = '<main id="app" tabindex="-1"><section id="box"></section></main>'; box = document.getElementById('box')!; });
const q = <T extends Element = HTMLElement>(s: string) => box.querySelector(s) as T;

describe('paint', () => {
  it('ends up with the new HTML whatever was there before', () => {
    // Random pages of nested, keyed and unkeyed elements, each drawn over the last.
    let seed = 7;
    const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
    const page = (depth: number): string => Array.from({ length: rnd(5) }, () => {
      const tag = ['p', 'div', 'span', 'details'][rnd(depth ? 4 : 3)], key = rnd(3) ? '' : ` data-key="${rnd(4)}"`;
      return `${rnd(3) ? '' : `text ${rnd(9)}`}<${tag}${key} class="c${rnd(3)}"${rnd(2) ? ` title="${rnd(5)}"` : ''}>${depth ? page(depth - 1) : rnd(9)}</${tag}>`;
    }).join('');
    for (let i = 0; i < 400; i++) {
      const html = page(3), want = document.createElement('div');
      want.innerHTML = html;
      paint(box, html);
      expect(box.innerHTML).toBe(want.innerHTML);
    }
  });
  it('keeps the field being typed in, with its text and caret, while everything around it changes', () => {
    const html = (n: number, v: string) => `<p>${n} on</p>${n > 1 ? '<p class="warn">careful</p>' : ''}<label>Terms<input id="a" value="${v}"></label>`;
    paint(box, html(1, ''));
    const el = q<HTMLInputElement>('#a');
    el.focus(); el.value = '!tra'; el.setSelectionRange(2, 2);
    paint(box, html(2, '!tra'));
    expect(document.activeElement).toBe(el);
    expect([el.value, el.selectionStart]).toEqual(['!tra', 2]);
    expect(q('.warn').textContent).toBe('careful');
  });
  it('keeps a value the settings could not take, until other settings are shown', () => {
    paint(box, '<input value="7"><p>a</p>');
    q<HTMLInputElement>('input').value = '7x';
    paint(box, '<input value="7"><p>b</p>');
    expect(q<HTMLInputElement>('input').value).toBe('7x');
    paint(box, '<input value="7"><p>b</p>', true);
    expect(q<HTMLInputElement>('input').value).toBe('7');
  });
  it('shows a setting changed elsewhere in fields, checkboxes and lists', () => {
    const html = (v: string, on: boolean, pick: string) => `<input id="t" value="${v}"><input id="c" type="checkbox"${on ? ' checked' : ''}><select>${['x', 'y'].map((o) => `<option value="${o}"${o === pick ? ' selected' : ''}>${o}</option>`).join('')}</select>`;
    paint(box, html('1', true, 'x'));
    q<HTMLInputElement>('#c').checked = false; q<HTMLSelectElement>('select').value = 'y';
    paint(box, html('2', true, 'x'));
    expect([q<HTMLInputElement>('#t').value, q<HTMLInputElement>('#c').checked, q<HTMLSelectElement>('select').value]).toEqual(['2', true, 'x']);
  });
  it('keeps opened sections open, and gives each to the right item when one is removed', () => {
    const html = (keys: string[]) => keys.map((k) => `<div class="card" data-key="${k}"><details><summary>${k}</summary></details></div>`).join('');
    paint(box, html(['a', 'b', 'c']));
    const c = q('[data-key="c"] details') as HTMLDetailsElement;
    c.open = true;
    paint(box, html(['b', 'c']));
    expect(q('[data-key="c"] details')).toBe(c);
    expect([...box.querySelectorAll('details')].map((d) => d.open)).toEqual([false, true]);
  });
  it("reuses the parts that did not change", () => {
    const card = (k: string, n: number) => `<div data-key="${k}"><b>${n}</b><input value="${n}"></div>`;
    paint(box, [card("a", 1), card("b", 1), card("c", 1)]);
    const b = q("[data-key=b]"), c = q("[data-key=c]");
    paint(box, [card("a", 2), card("c", 1), card("d", 1), card("d", 1)]);
    expect(box.textContent).toBe("2111");
    expect(q("[data-key=c]")).toBe(c);
    expect(b.isConnected).toBe(false);
    paint(box, [card("c", 3), card("a", 2)]);
    expect([box.textContent, q<HTMLInputElement>("[data-key=c] input").value]).toEqual(["32", "3"]);
  });
  it('leaves what other code added, and replaces it once the HTML there changes', () => {
    paint(box, '<label>N<input value="1"></label><p>one</p><div class="t"></div>');
    q('label').append(Object.assign(document.createElement('span'), { className: 'err', textContent: 'bad' }));
    q('.t').innerHTML = '<table></table>';
    q('p').textContent = 'one of 4,096';
    paint(box, '<label>N<input value="1"></label><p>one</p><div class="t"></div><i>new</i>');
    expect(q('.err')).not.toBeNull();
    expect(q('table')).not.toBeNull();
    expect(q('p').textContent).toBe('one of 4,096');
    paint(box, '<label>N<input value="1"></label><p>two</p><div class="t"></div>');
    expect(q('p').textContent).toBe('two');
  });
  it('changes a button\'s words without replacing it, so a press under way still counts', () => {
    paint(box, '<button id="d">Delete "a"</button>');
    const words = q('#d').firstChild;
    paint(box, '<button id="d">Delete "b"</button>');
    expect(q('#d').firstChild).toBe(words);
    expect(words!.nodeValue).toBe('Delete "b"');
  });
  it('never drops focus: to the control drawn in its place, else to what is around it', () => {
    paint(box, '<div class="a"><button id="x" class="ghost">x</button></div>');
    q('#x').focus();
    paint(box, '<div class="a"><button id="x">x</button></div>'); // another kind of button, same name
    expect(document.activeElement?.id).toBe('x');
    paint(box, '<div class="a"><p>gone</p></div>');
    expect(document.activeElement).toBe(q('.a'));
    paint(box, '');
    expect(document.activeElement).toBe(box);
  });
});
