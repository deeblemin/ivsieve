// @vitest-environment jsdom
/** Picking a suggestion with a finger on an iPhone or iPad. Safari sends the mousedown there only once the finger is up, and the box can lose
 * the focus before the tap arrives. The list must still be there for it, in every box a species is typed in. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { allPart, encodeState, example, migrate } from '../../src/app/state';
import { $, $$, flush, reopen, settle, type } from './setup';

const press = (el: Element, what: string) => el.dispatchEvent(new MouseEvent(what, { bubbles: true, cancelable: true }));
const typed = async (box: string) => { const el = $<HTMLInputElement>(box); el.focus(); type(el, 'tre'); await flush(); return el; };
const list = (el: HTMLInputElement) => $(`#${el.getAttribute('aria-controls')}`);
const treecko = (el: HTMLInputElement) => [...list(el).querySelectorAll('li')].find((x) => x.textContent!.startsWith('Treecko'))!;

describe.each([['a card for picked species', '#sp-0', false], ["what's kept for a species", '#rule-sp', true], ['an exception', '#sp-0', true], ['the IV check', '#look-sp', true]])('%s', (name, box, all) => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await reopen(`#s=${encodeState(all ? migrate({ ...example(), targets: [], catchDays: 30, all: allPart() }) : example())}`);
    if (all) { await vi.waitFor(() => { if (!document.querySelector('#rule-sp')) throw new Error('not yet'); }, 5000); await settle(); }
    if (name === 'an exception') { $('#add').click(); await flush(); }
  }, 60_000);
  afterEach(settle); // or strings still on their way would be drawn over the next page
  it('takes the suggestion tapped, though the box loses the focus first', async () => {
    const el = await typed(box), li = treecko(el);
    press(li, 'pointerdown');
    expect(press(li, 'mousedown')).toBe(false); // or Safari takes the focus away
    el.blur();
    expect(list(el).hidden).toBe(false);
    press(li, 'click');
    await flush();
    expect($<HTMLInputElement>(box).value).toBe('Treecko');
    expect(list($(box)).hidden).toBe(true);
  }, 60_000);
  it('closes the list when the finger went on to scroll, or presses elsewhere', async () => {
    for (const end of ['pointercancel', 'pointerdown']) {
      const el = await typed(box);
      press(treecko(el), 'pointerdown');
      el.blur();
      expect(list(el).hidden).toBe(false);
      press(document.body, end);
      expect(list(el).hidden).toBe(true);
    }
    expect($$('.suggest:not([hidden])')).toEqual([]);
  }, 60_000);
});
