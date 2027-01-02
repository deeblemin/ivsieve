// @vitest-environment jsdom
/** Typing a species with keyboards that compose words. Many Android ones (Samsung's, SwiftKey) do so for every English word, until the space
 * after it: its letters must be read as they come. Japanese, Chinese and Korean are read once the word is done. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { allPart, encodeState, example, migrate } from '../../src/app/state';
import { $, flush, reopen, settle, type } from './setup';

const list = (el: HTMLInputElement) => $(`#${el.getAttribute('aria-controls')}`);
const offered = (el: HTMLInputElement) => (list(el).hidden ? [] : [...list(el).querySelectorAll('li')].map((x) => x.firstElementChild!.textContent));
const compose = async (el: HTMLInputElement, value: string) => { el.value = value; el.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true })); await flush(); };
const done = async (el: HTMLInputElement) => { el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true })); await flush(); };
const key = (el: HTMLInputElement, k: string, more = {}) => { const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...more }); el.dispatchEvent(e); return e; };

describe.each([['a card for picked species', '#sp-0', false], ["what's kept for a species", '#rule-sp', true], ['the IV check', '#look-sp', true]])('%s', (_, box, all) => {
  const el = () => $<HTMLInputElement>(box);
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await reopen(`#s=${encodeState(all ? migrate({ ...example(), targets: [], catchDays: 30, all: allPart() }) : example())}`);
    if (all) await vi.waitFor(() => { if (!document.querySelector(box)) throw new Error('not yet'); }, 20_000);
    await settle();
    el().focus();
    type(el(), 'azu');
    await flush();
  }, 60_000);
  afterEach(settle);
  it('offers species for an English word that the keyboard is still composing, and the tapped one stays chosen', async () => {
    await compose(el(), 'tre');
    expect(offered(el())[0]).toBe('Treecko');
    (list(el()).firstElementChild as HTMLElement).click();
    await flush();
    await done(el()); // the keyboard lets go of the word only now
    expect([el().value, offered(el())]).toEqual(['Treecko', []]);
  }, 60_000);
  it('waits for the end of a Japanese word, without offering what was typed before it', async () => {
    await compose(el(), 'ｔ');
    expect(offered(el())).toEqual([]);
    await compose(el(), 'キモ');
    expect(offered(el())).toEqual([]);
    await compose(el(), 'tre');
    await compose(el(), 'キモリ');
    expect(offered(el())).toEqual([]);
    el().value = 'treec';
    await done(el());
    expect(offered(el())[0]).toBe('Treecko');
  }, 60_000);
  it('leaves the keyboard the Enter and arrows that choose a word, and takes an Enter after an English one', async () => {
    await compose(el(), 'tre');
    for (const k of ['ArrowDown', 'Enter', 'Escape']) expect(key(el(), k, { keyCode: 229 }).defaultPrevented).toBe(false);
    expect([el().value, offered(el())[0]]).toEqual(['tre', 'Treecko']);
    expect(key(el(), 'Enter', { keyCode: 13, isComposing: true }).defaultPrevented).toBe(true);
    await flush();
    expect(el().value).toBe('Treecko');
  }, 60_000);
});
