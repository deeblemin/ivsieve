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

it('says nothing where every part is kept anyway, by a protection or another term', async () => {
  for (const t of ['!shiny,!lucky', '!shiny !lucky', '!traded,!hatched&!traded&!hatched']) {
    await typed(t);
    expect(strings().length, t).toBeGreaterThan(0);
    expect($('[data-only-out]'), t).toBeNull();
  }
  $<HTMLInputElement>('[data-guard="!lucky"]').click(); // no longer kept: now it matters
  await typed('!shiny,!lucky');
  expect($('[data-only-out="!shiny,!lucky"]')).not.toBeNull();
}, 60_000);

it('warns where "&" was left out, with the strings there as typed, and one tap puts it in', async () => {
  await typed('!traded !hatched');
  strings().forEach((s) => expect(s).toContain('!traded !hatched'));
  $('[data-only-out="!traded !hatched"]').click();
  await settle();
  expect(box().value).toBe('!traded&!hatched');
  expect($('[data-only-out]')).toBeNull();
  strings().forEach((s) => expect(s).toEqual(expect.arrayContaining(['!traded', '!hatched'])));
}, 60_000);

it('puts stars written without "&" on the "3 stars or better" box', async () => {
  await typed('!3*!4*');
  $('[data-only-out="!3*!4*"]').click();
  await settle();
  expect([box().value, $<HTMLInputElement>('[data-stars]').checked]).toEqual(['', true]);
}, 60_000);

it('with three terms or more, says the strings can select those matching only some', async () => {
  await typed('!traded,!hatched,!legendary');
  expect($('#result').textContent).toContain('match only some of traded, hatched and legendary.');
}, 60_000);
