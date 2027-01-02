// @vitest-environment jsdom
/** "Clear", where Delete is once there are two setups of a kind: a setup as a new one starts, and Undo. */
import { beforeEach, expect, it } from 'vitest';
import { $, $$, reopen, settle, type, until } from './setup';
import { allPart, example, rule, type State } from '../../src/app/state';
import { addSetup, fresh, serialize, type Store } from '../../src/app/setups';

const picked = (species: string[], more: Partial<State> = {}): State => ({ ...example(), targets: species.map((x) => ({ species: x, family: true, rules: [rule('great')] })), ...more });
const all = (more: Partial<State> = {}): State => ({ ...example(), targets: [], all: allPart(), ...more });
const saved = (): Store => JSON.parse(localStorage.getItem('ivsieve-setups')!);
const open = () => saved().setups.find((x) => x.id === saved().current)!;
const click = async (sel: string) => { $<HTMLButtonElement>(sel).click(); await settle(); };
/** Clears without waiting for the strings: on a slow machine those of all species take longer than Undo is offered. */
const clear = async () => { const was = JSON.stringify(open().state); $<HTMLButtonElement>('#setup-clear').click(); await until(() => JSON.stringify(open().state) !== was); };
const start = async (store: Store) => { localStorage.setItem('ivsieve-setups', serialize(store)); await reopen(); await settle(); };
const species = (st: State) => st.targets.map((t) => t.species);
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });

it('takes out every species and what was changed for them, and Undo brings it all back', async () => {
  await start(fresh(picked(['medicham', 'registeel'], { guardsOff: ['!shiny'], extraGuards: '!#raid', catchDays: 5 }), 'Medicham, Registeel'));
  expect($('#setup-delete')).toBeNull();
  await clear();
  expect($$('.card')).toHaveLength(1);
  expect($<HTMLInputElement>('#sp-0').value).toBe('');
  expect([species(open().state), open().state.guardsOff, open().state.extraGuards, open().state.catchDays, open().name]).toEqual([[''], [], '', 0, 'New setup']);
  expect($('#toast span').textContent).toBe('Setup cleared. Every default protection is on.');
  await click('#undo');
  expect([species(open().state), open().state.guardsOff, open().state.extraGuards, open().state.catchDays, open().name]).toEqual([['medicham', 'registeel'], ['!shiny'], '!#raid', 5, 'Medicham, Registeel']);
  expect(saved().setups).toHaveLength(1);
}, 60_000);

it("keeps a name the player typed, the game language, and the player's own defaults, which it names", async () => {
  localStorage.setItem('ivsieve-starts', JSON.stringify({ schema: 5, guardsOff: ['!xxs'] }));
  await start(fresh({ ...picked(['medicham']), lang: 'spanish' }, 'Medicham'));
  type($<HTMLInputElement>('#setup-name'), 'Community Day');
  await click('#setup-clear'); // at once, before the name was saved
  expect([open().name, open().state.guardsOff, $<HTMLSelectElement>('#o-lang').value]).toEqual(['Community Day', ['!xxs'], 'spanish']);
  expect($('#toast span').textContent).toBe('Setup cleared. It starts with your defaults for What to keep (not kept: XXS).');
  await click('#setup-clear');
  expect($('#toast span').textContent).toBe('This setup is already as a new one starts.');
  expect($('#undo').hidden).toBe(true);
}, 60_000);

it('for all species: the rules a new one starts with, and no exceptions', async () => {
  await start(fresh(all({ targets: [{ species: 'medicham', family: true, rules: [rule('great')] }], all: { ...allPart(), leagues: ['ultra'] } }), 'All species'));
  await until(() => document.querySelector('#pvp-h')); await settle();
  await clear();
  expect([species(open().state), open().state.all!.leagues, open().name]).toEqual([[], allPart().leagues, 'All species']);
  await click('#undo');
  expect([species(open().state), open().state.all!.leagues]).toEqual([['medicham'], ['ultra']]);
}, 60_000);

it('is there on a first visit, in place of the example', async () => {
  await reopen('', true); await until(() => document.querySelector('#pvp-h')); await settle();
  const kind = $<HTMLInputElement>('input[name=kind][value=picked]');
  kind.checked = true; kind.dispatchEvent(new Event('input', { bubbles: true })); await settle();
  expect($('.example-note')).not.toBeNull();
  await click('#setup-clear');
  expect([$<HTMLInputElement>('#sp-0').value, $('.example-note')]).toEqual(['', null]);
}, 60_000);

it('goes by the kind: with one of each there is Clear, and with two of one there is Delete for that one', async () => {
  const one = fresh(picked(['medicham']), 'Medicham'), both = addSetup(one, all(), 'All species').store;
  await start({ ...both, current: both.setups[0].id });
  expect([$('#setup-clear') !== null, $('#setup-delete')]).toEqual([true, null]);
  await start(addSetup(both, picked(['registeel']), 'Registeel').store);
  expect([$('#setup-clear'), $('#setup-delete') !== null]).toEqual([null, true]);
}, 60_000);
