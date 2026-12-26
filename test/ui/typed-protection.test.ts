// @vitest-environment jsdom
/** A protection typed by hand counts as one in every game language: in English, in the game's own word, or in a corrected word. */
import { beforeEach, expect, it } from 'vitest';
import { $, pieces, reopen, settle } from './setup';
import { LANGUAGES } from '../../src/app/i18n';
import { encodeState, example } from '../../src/app/state';

beforeEach(() => localStorage.clear());

const open = async (extraGuards: string, fixes: Record<string, string> = {}) => {
  const words = { ...LANGUAGES.german.terms, ...fixes };
  localStorage.setItem('ivsieve-lang', JSON.stringify({ lang: 'german', words: fixes, chosen: true, fixes: {} }));
  localStorage.setItem('ivsieve-words', JSON.stringify({ german: Object.fromEntries(Object.entries(words).map(([w, as]) => [w, { as, s: 'ok' }])) }));
  await reopen(`#s=${encodeState({ ...example(), lang: 'german', words: fixes, guardsOff: ['!shiny', '!shadow'], extraGuards })}`);
  await settle();
  return $('#result').textContent!;
};

it.each([
  ['in English', '!traded&!shiny&!shadow', {}, ['!getauscht', '!schillernd', '!crypto']],
  ['in German', '!Getauscht&!schillernd&!crypto', {}, ['!getauscht', '!schillernd', '!crypto']],
  ['in English, with corrected words', '!traded&!shiny&!shadow', { traded: 'handel', shiny: 'glanz', shadow: 'dunkel' }, ['!handel', '!glanz', '!dunkel']],
  ['in corrected words', '!handel&!glanz&!dunkel', { traded: 'handel', shiny: 'glanz', shadow: 'dunkel' }, ['!handel', '!glanz', '!dunkel']],
])('typed %s', async (_, typed, fixes, written) => {
  const said = await open(typed, fixes as Record<string, string>);
  expect(pieces().length).toBeGreaterThan(0);
  for (const p of pieces()) expect(p.toLowerCase().split('&')).toEqual(expect.arrayContaining(written));
  expect(said).not.toContain('Not kept: traded');
  expect(said).not.toContain('Not protected in this setup');
  expect(said).not.toContain('Shadow Pokémon too');
}, 60_000);

it('does not count a word the player has corrected since', async () => {
  const said = await open('!getauscht&!schillernd&!crypto', { traded: 'handel', shiny: 'glanz', shadow: 'dunkel' });
  expect(said).toContain('Not kept: traded');
  expect(said).toContain('Not protected in this setup: Shiny');
  expect(said).toContain('Shadow Pokémon too');
}, 60_000);

it('counts "!background" for the background protection, whose other two terms are only a backup', async () => {
  await reopen(`#s=${encodeState({ ...example(), guardsOff: ['!background&!specialbackground&!locationbackground'], extraGuards: '!background' })}`);
  await settle();
  expect(pieces().every((p) => p.split('&').includes('!background'))).toBe(true);
  expect($('#result').textContent).not.toContain('Not protected in this setup');
}, 60_000);
