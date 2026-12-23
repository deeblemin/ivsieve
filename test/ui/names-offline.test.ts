// @vitest-environment jsdom
/** A name typed before its language was chosen is never dropped without a word when that language's names can't load. */
import { beforeEach, expect, it, vi } from 'vitest';
import { $, reopen, settle, type } from './setup';

let loads = false;
type Names = typeof import('../../src/app/localNames');
vi.mock('../../src/app/localNames', () => ({
  // The real one of the page that is open now: each reopening has its own.
  loadNames: async (l: string) => (loads ? (await vi.importActual<Names>('../../src/app/localNames')).loadNames(l) : Promise.reject(new Error('gone'))),
}));

let online = true;
Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online });
Object.defineProperty(navigator, 'language', { configurable: true, value: 'de-DE' });
const box = () => $<HTMLInputElement>('#sp-0');
const typeThenChoose = async () => {
  await reopen();
  box().focus();
  type(box(), 'Glurak');
  await settle();
  const german = $<HTMLButtonElement>('[data-use-lang="german"]');
  german.focus(); // as a tap does, or Tab
  german.click();
  await settle();
};
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); loads = false; });

it('offline: keeps what was typed, says so, and looks it up once back online', async () => {
  online = false;
  await typeThenChoose();
  expect(box().value).toBe('Glurak');
  expect($('#shint-0').textContent).toContain('"Glurak" can\'t be looked up yet');
  online = loads = true;
  window.dispatchEvent(new Event('online'));
  await settle(); await settle();
  expect([box().value, $('.card h3').textContent]).toEqual(['Glurak', 'Glurak · Charizard']);
}, 30_000);

it('online: looks it up after the page reloads for the missing file, or says it still can\'t', async () => {
  online = true;
  await typeThenChoose(); // asks the browser to reload, which jsdom doesn't
  const stale = sessionStorage.getItem('ivsieve-stale-reload')!, hash = location.hash;
  await reopen(hash);
  await settle();
  expect(box().value).toBe('Glurak');
  expect($('#shint-0').textContent).toContain('"Glurak" can\'t be looked up yet');
  sessionStorage.setItem('ivsieve-stale-reload', stale);
  loads = true;
  await reopen(hash);
  await settle(); await settle();
  expect([box().value, $('.card h3').textContent]).toEqual(['Glurak', 'Glurak · Charizard']);
}, 30_000);
