// @vitest-environment jsdom
/** "Never powered up" when a species is changed to one whose strings take other regional forms, and star ranges typed to leave out. */
import { beforeEach, expect, it, vi } from 'vitest';
import { $, reopen as open, settle, tick, type } from './setup';
import { encodeState, example, rule, type State } from '../../src/app/state';
import { addSetup, fresh, serialize } from '../../src/app/setups';
import { byId } from '../../src/app/plan';
import { SPECIES, coveredCells } from '../../src/data';

const one = (species: string, more: Partial<State> = {}): State => ({ ...example(), targets: [{ species, family: true, rules: [rule('great')] }], ...more });
const own = (st: State) => localStorage.setItem('ivsieve-setups', serialize(fresh(st, 'Mine')));

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); vi.restoreAllMocks(); });

const pick = async (name: string) => {
  type($('#sp-0'), name);
  $('#sp-0').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  await settle();
};

it.each([['obstagoon', 'Linoone'], ['sirfetchd', "Farfetch'd"], ['cursola', 'Corsola']])('asks about "never powered up" again when %s becomes %s: the same numbers, but other forms', async (from, to) => {
  own(one(from, { catchDays: 3 }));
  await open();
  tick($('#o-fresh'), true);
  await settle();
  await pick(to);
  expect($<HTMLInputElement>('#sp-0').value).toBe(to);
  expect($<HTMLInputElement>('#o-fresh').checked).toBe(false);
}, 60_000);

it('an earlier evolution of the same form keeps it: the strings take nothing new', async () => {
  own(one('obstagoon', { catchDays: 3 }));
  await open();
  tick($('#o-fresh'), true);
  await settle();
  await pick('Linoone (Galarian)');
  expect($<HTMLInputElement>('#sp-0').value).toBe('Linoone (Galarian)');
  expect($<HTMLInputElement>('#o-fresh').checked).toBe(true);
}, 60_000);

it('names the size of Pumpkaboo a Gourgeist string covers', async () => {
  own(one('gourgeist_super'));
  await open();
  expect($('[data-fam="0"]').textContent).toContain('Also covers Pumpkaboo (Super): it keeps its IVs when it evolves.');
}, 60_000);

it('covers a species in its own form, and never the same form twice', () => {
  for (const s of SPECIES) {
    const cells = coveredCells(s, true);
    expect(cells.some((c) => c.startsWith(`${s.dex}:`)), s.id).toBe(true);
    expect(new Set(cells).size, s.id).toBe(cells.length);
  }
  expect(coveredCells(byId.get('obstagoon')!, true).every((c) => c.includes('galar'))).toBe(true);
  expect(coveredCells(byId.get('raichu_alolan')!, true).some((c) => c.startsWith('25:'))).toBe(false);
});

it.each([['!3-4*', "The game can't read a range of stars"], ['3*,4*', 'would then select only the Pokémon it finds']])('leaving out %s from its question keeps 3 stars or better in every string', async (typed, asks) => {
  own(one('medicham'));
  await open();
  type($('#o-extra'), typed);
  await settle();
  expect($('#result').textContent).toContain(asks);
  expect(document.querySelector('[data-copy]')).toBeNull();
  $('[data-only-out]').click();
  await settle();
  document.querySelectorAll('#result .piece code[id]').forEach((x) => expect(x.textContent!.split('&')).toEqual(expect.arrayContaining(['!3*', '!4*'])));
  expect($<HTMLInputElement>('[data-stars]').checked).toBe(true); // it stands for them, and the field stays free
  expect($<HTMLInputElement>('#o-extra').value).toBe('');
}, 60_000);

it('says whose settings an address has once its setup is deleted, not that a link was opened', async () => {
  const two = addSetup(fresh(one('medicham'), 'Medicham'), one('lanturn'), 'Lanturn').store;
  localStorage.setItem('ivsieve-setups', serialize(two));
  await open();
  const mine = location.hash; // Lanturn's, the one open
  expect(mine).toContain('#s=');
  $('#setup-delete').click();
  await settle();
  await open(mine);
  expect($('#setup-bar').textContent).toContain('This address has the settings of a setup you deleted. Your saved settings are unchanged.');
  await open(`#s=${encodeState(one('skarmory'))}`);
  expect($('#setup-bar').textContent).toContain('You opened settings from a link.');
}, 60_000);
