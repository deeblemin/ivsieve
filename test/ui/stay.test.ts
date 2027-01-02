// @vitest-environment jsdom
/** What the player tapped stays where it is on the screen. There is no layout here, so the page is made up: a column of boxes, each with
 * a height, on a screen of 600 by 400 that scrolls. e2e/stay-put.spec.ts checks the real page. */
import { beforeEach, expect, it, vi } from 'vitest';
import { stayPut, stayWith } from '../../src/app/stay';

const $ = (s: string) => document.querySelector<HTMLElement>(s)!;
let top = 0, intoView: Element[] = [], moves = 0;
/** The boxes are those with data-h, one below the other; whatever holds some of them reaches from its first to its last. */
function place(el: Element): { top: number; height: number } {
  const all = [...document.querySelectorAll<HTMLElement>('[data-h]')], h = (x: HTMLElement) => Number(x.dataset.h);
  const inside = all.filter((x) => el === x || el.contains(x)), first = all.indexOf(inside[0]);
  return inside.length ? { top: all.slice(0, first).reduce((v, x) => v + h(x), 0) - top, height: inside.reduce((v, x) => v + h(x), 0) } : { top: 0, height: 0 };
}
const at = (s: string) => place($(s)).top;
const tap = (s: string) => $(s).dispatchEvent(new MouseEvent('click', { bubbles: true }));
/** What is in the middle of the screen moves another way than what was tapped: below it, something changes too. */
const add = (s: string, by: number) => { $(s).dataset.h = String(Number($(s).dataset.h) + by); };
const grow = (s: string, by: number) => () => { add(s, by); if (s === '#above') add('#under', 15); };

beforeEach(() => {
  top = 300; intoView = []; moves = 0;
  Element.prototype.getBoundingClientRect = function () { const { top: t, height } = place(this); return (this.isConnected ? { top: t, bottom: t + height, height } : { top: 0, bottom: 0, height: 0 }) as DOMRect; };
  Element.prototype.scrollIntoView = function () { intoView.push(this); };
  Object.defineProperty(window, 'scrollY', { configurable: true, get: () => top });
  Object.assign(window, { innerHeight: 400, innerWidth: 600, scrollBy: (_: number, y: number) => { top += y; moves++; } });
  document.elementFromPoint = (_x, y) => [...document.querySelectorAll('[data-h]')].find((x) => { const p = place(x); return p.top <= y && p.top + p.height > y; }) ?? null;
  document.body.innerHTML = `<div id="toast"><button id="undo" data-h="0"></button></div><main id="app">
    <p id="above" data-h="200"></p><section id="card"><p id="title" data-h="200"></p><button id="tapped" data-h="40"></button><p id="under" data-h="40"></p></section>
    <p id="middle" data-h="400"></p><p id="below" data-h="2000"></p></main>`;
  stayWith(null);
});

it('keeps what was tapped where it was, whatever comes or goes further up', () => {
  tap('#tapped');
  for (const by of [130, -200, 40]) {
    const was = at('#tapped');
    stayPut(grow('#above', by));
    expect(at('#tapped'), `${by}`).toBe(was);
  }
  expect(moves).toBe(3);
  stayPut(grow('#below', 500)); // further down: nothing to do
  expect(moves).toBe(3);
});

it('knows it from the press already, and for what is inside a button, as that is what the page draws anew', () => {
  $('#tapped').innerHTML = '<span id="word"></span>';
  $('#word').dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
  const was = at('#tapped');
  $('#title').dispatchEvent(new MouseEvent('pointerdown', { bubbles: true })); // no button: it changes nothing
  stayPut(() => { $('#tapped').innerHTML = ''; grow('#above', 90)(); });
  expect(at('#tapped')).toBe(was);
});

it('keeps what is in the middle of the screen where nothing in sight was tapped', () => {
  tap('#above');
  top = 400; // scrolled away from it since
  const was = at('#middle');
  stayPut(() => add('#above', 70));
  expect(at('#middle')).toBe(was);
});

it('leaves the page at its top where it is', () => {
  top = 0;
  stayPut(grow('#above', 70));
  expect(moves).toBe(0);
});

it("goes by the page where the button tapped is in the small note, or nowhere on the page", () => {
  $('#undo').dataset.h = '10';
  top = 0;
  tap('#undo');
  stayPut(grow('#above', 70));
  expect(moves).toBe(0);
  document.body.append(Object.assign(document.createElement('button'), { id: 'outside' }));
  $('#outside').dataset.h = '10';
  stayWith($('#outside'));
  top += place($('#outside')).top - 100; // it is in sight
  stayPut(grow('#above', 70));
  expect(moves).toBe(0);
});

it('puts what takes its place where it was, and holds on to that from then on', () => {
  tap('#tapped');
  const was = at('#tapped');
  const swap = () => { $('#tapped').remove(); $('#title').insertAdjacentHTML('beforebegin', '<p id="other" data-h="30"></p><button id="new" data-h="50"></button>'); grow('#above', 60)(); };
  stayPut(swap, () => $('#new'));
  expect(at('#new')).toBe(was);
  top += 25; // what the player scrolled by
  const then = at('#new');
  stayPut(() => { add('#above', -80); add('#new', 20); }); // what follows it moves down
  expect(at('#new')).toBe(then);
  expect(intoView).toEqual([]);
});

it('keeps the card it was in where nothing takes its place, or that is not there', () => {
  for (const instead of [undefined, () => null]) {
    if (!$('#tapped')) $('#under').insertAdjacentHTML('beforebegin', '<button id="tapped" data-h="40"></button>');
    tap('#tapped');
    const was = at('#card');
    stayPut(() => { $('#tapped').remove(); grow('#above', 60)(); }, instead);
    expect(at('#card')).toBe(was);
  }
  expect(intoView).toEqual([]);
});

it('comes back to a card that got so much shorter that all of it is above the screen', () => {
  top = 610;
  $('#under').dataset.h = '400'; // tapped far down in it
  tap('#under');
  stayPut(() => { $('#under').remove(); });
  expect(intoView).toEqual([$('#card')]);
});

it('moves nothing behind an open panel, and only once for a change within a change', () => {
  tap('#tapped');
  document.body.insertAdjacentHTML('beforeend', '<dialog open></dialog>');
  stayPut(grow('#above', 70));
  expect(moves).toBe(0);
  $('dialog').remove();
  const was = at('#tapped');
  stayPut(() => { grow('#above', 30)(); stayPut(grow('#above', 30)); });
  expect(at('#tapped')).toBe(was);
  expect(moves).toBe(1);
  stayPut(() => { $('#app').innerHTML = '<p data-h="100"></p>'; }); // all of it is gone: nothing to hold on to
  expect(moves).toBe(1);
});

it('works again after a change that failed', () => {
  tap('#tapped');
  const was = at('#tapped');
  expect(() => stayPut(() => { throw new Error('no'); })).toThrow('no');
  stayPut(grow('#above', 30));
  expect(at('#tapped')).toBe(was);
});

it('scrolls the column of the strings where that is what scrolls', () => {
  $('#card').id = 'result';
  const column = $('#result'), by = vi.fn();
  column.style.overflowY = 'auto';
  Object.defineProperties(column, { scrollHeight: { value: 900 }, clientHeight: { value: 300, configurable: true } });
  column.scrollBy = by as typeof column.scrollBy;
  tap('#tapped');
  stayPut(grow('#title', 35));
  expect(by).toHaveBeenCalledWith(0, 35);
  expect(moves).toBe(0);
  Object.defineProperty(column, 'clientHeight', { value: 900, configurable: true }); // all of it fits: the page scrolls
  stayPut(grow('#title', 35));
  expect(moves).toBe(1);
  column.style.overflowY = 'visible';
  Object.defineProperty(column, 'clientHeight', { value: 300, configurable: true });
  stayPut(grow('#title', 35));
  expect(moves).toBe(2);
});
