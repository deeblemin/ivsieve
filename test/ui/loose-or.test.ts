// @vitest-environment jsdom
/** Own terms such as "!traded,!hatched", whose "or" most likely protects less than was meant: said beside the strings, which stay. */
import { beforeEach, expect, it } from 'vitest';
import { $, $$, reopen, settle, type } from './setup';

const box = () => $<HTMLInputElement>('#o-extra');
const strings = () => $$('#result .piece code[id]').map((x) => x.textContent!.split('&'));
const warned = () => $('#result').textContent!.includes('can still select Pokémon that match just one of traded and hatched.');
const typed = async (t: string) => { type(box(), t); await settle(); };
beforeEach(async () => { localStorage.clear(); sessionStorage.clear(); await reopen(); await settle(); });

it('warns, with the strings there as typed, and one tap leaves out every match', async () => {
  await typed('!traded,!hatched&!#pvp');
  expect(warned()).toBe(true);
  expect(strings().length).toBeGreaterThan(0);
  strings().forEach((s) => expect(s).toContain('!traded,!hatched'));
  $('[data-only-out="!traded,!hatched"]').click();
  await settle();
  expect(box().value).toBe('!traded&!hatched&!#pvp');
  expect(warned()).toBe(false);
  strings().forEach((s) => expect(s).toEqual(expect.arrayContaining(['!traded', '!hatched', '!#pvp'])));
}, 60_000);

it('kept as typed, it is not said again on this device', async () => {
  await typed('!traded,!hatched');
  $('[data-only-ok="!traded,!hatched"]').click();
  await settle();
  expect(warned()).toBe(false);
  strings().forEach((s) => expect(s).toContain('!traded,!hatched'));
  await reopen(location.hash);
  await settle();
  expect(box().value).toBe('!traded,!hatched');
  expect(warned()).toBe(false);
}, 60_000);

it('says nothing about terms that are likely meant', async () => {
  await typed('!shadow,4*&!hatched');
  expect(strings().length).toBeGreaterThan(0);
  expect(warned()).toBe(false);
}, 60_000);
