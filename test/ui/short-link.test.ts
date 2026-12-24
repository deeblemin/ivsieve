// @vitest-environment jsdom
/** "Copy a link to this setup" gives the short form; opening or pasting one works like the long form, which the address keeps. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { $, $$, reopen, settle, type } from './setup';
import { decodeState, encodeState, example, rule, type State } from '../../src/app/state';
import { longLink, shortLink } from '../../src/app/zip';

const of = (...ids: string[]): State => ({ ...example(), targets: ids.map((species) => ({ species, family: true, rules: [rule('great')] })) });
const open = async (hash = '') => { await reopen(hash); await settle(); };
const tap = () => { $<HTMLButtonElement>('#share').click(); return vi.mocked(navigator.clipboard.writeText).mock.calls.at(-1)![0]; };
/** The link once its short form is ready, a few milliseconds after a change is saved. */
const copied = async () => { for (let i = 0; i < 200 && !tap().includes('#z='); i++) await new Promise((r) => setTimeout(r, 5)); return tap(); };
const paste = (text: string) => { $<HTMLTextAreaElement>('#link-in').value = text; $<HTMLButtonElement>('#link-open').click(); };
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
afterEach(() => { vi.unstubAllGlobals(); });

it('copies the settings on screen, and leaves the address as it was', async () => {
  await open(`#s=${encodeState(of('medicham', 'registeel'))}`);
  const link = await copied();
  expect(link).toMatch(/^http:\/\/localhost(:\d+)?\/#z=5\.[\w-]+$/);
  expect(longLink(link.split('#z=')[1])).toBe(location.hash.slice(3));
  type($<HTMLInputElement>('[data-k="topN"]'), '37');
  await settle();
  expect(decodeState(longLink((await copied()).split('#z=')[1])).targets[0].rules[0].topN).toBe('37');
  expect(location.hash).toMatch(/^#s=/);
}, 60_000);

it('never copies earlier settings: right after a change, or in a browser that can\'t compress, the long link', async () => {
  vi.stubGlobal('CompressionStream', undefined);
  await open(`#s=${encodeState(of('medicham'))}`);
  type($<HTMLInputElement>('[data-k="topN"]'), '41');
  expect(decodeState(tap().split('#s=')[1]).targets[0].rules[0].topN).toBe('41'); // before the change is saved
  await settle();
}, 60_000);

it('opens as the setup it holds: kept by someone new, shown unsaved to anyone else, and known as their own if it is', async () => {
  const z = await shortLink(encodeState(of('registeel')));
  await open(`#z=${z}`);
  expect($('.card h3').textContent).toBe('Registeel');
  expect(location.hash).toBe(`#s=${encodeState(of('registeel'))}`);
  await open(`#z=${await shortLink(encodeState(of('lanturn')))}`);
  expect($('.card h3').textContent).toBe('Lanturn');
  expect($('.shared-note').textContent).toContain('Your saved settings are unchanged');
  await open(`#z=${z}`);
  expect($('.card h3').textContent).toBe('Registeel');
  expect($('.shared-note')?.textContent ?? '').not.toContain('Your saved settings are unchanged');
}, 60_000);

it('says so when it was cut off, and shows the player\'s own settings', async () => {
  await open(`#z=${await shortLink(encodeState(of('registeel')))}`);
  await open(`#z=${(await shortLink(encodeState(of('lanturn')))).slice(0, -5)}`);
  expect($('.shared-note').textContent).toContain("This link couldn't be read");
  expect($('.card h3').textContent).toBe('Registeel');
  expect(location.hash).toMatch(/^#s=/);
}, 60_000);

it.each(['#z=5', '#z=5.', '#z=', '#z=hello', '#z=6.eJw', '#s=', '#s=5', '#s=hello'])('says so for %s too, however little of the link is left', async (hash) => {
  await open(hash);
  expect($('.shared-note').textContent).toContain("This link couldn't be read");
  expect(location.hash).not.toBe(hash);
}, 60_000);

it('opens with its "." written as %2E, or with more after it, as some apps pass links on', async () => {
  const z = await shortLink(encodeState(of('registeel')));
  for (const hash of [`#z=${z.replaceAll('.', '%2E')}`, `#z=${z}&utm_source=x`, `#utm_source=x&z=${z}`, `#z=${z})`]) {
    localStorage.clear(); sessionStorage.clear();
    await open(hash);
    expect($('.card h3').textContent, hash).toBe('Registeel');
    expect(document.querySelector('.shared-note')?.textContent ?? '').not.toContain("couldn't be read");
  }
}, 60_000);

it('can be pasted, alone or with others, and is refused when cut', async () => {
  await open();
  const z = await shortLink(encodeState(of('registeel')));
  paste(`https://ivsieve.com/#z=${z.slice(0, -5)}`);
  expect($('#link-err').hidden).toBe(false);
  const errors = vi.spyOn(console, 'error').mockImplementation(() => {}); // jsdom can't reload, and says so
  paste(`Try this: https://ivsieve.com/#z=${z}.`);
  expect($('#link-err').hidden).toBe(true);
  expect(location.hash).toBe(`#s=${encodeState(of('registeel'))}`);
  errors.mockRestore();
  paste(`https://ivsieve.com/#z=${z} https://ivsieve.com/#s=${encodeState(of('lanturn'))}`);
  for (let i = 0; i < 400 && !$$('.bulk-list li').length; i++) await new Promise((r) => setTimeout(r, 10));
  expect($$('.bulk-list b').map((x) => x.textContent)).toEqual(['Registeel', 'Lanturn']);
}, 60_000);
