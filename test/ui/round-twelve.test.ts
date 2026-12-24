// @vitest-environment jsdom
/** Setups from a link where only the example is saved, one sent twice, Undo with another tab open, and the IV check where strings are split by gender. */
import { readFileSync } from 'node:fs';
import { beforeEach, expect, it } from 'vitest';
import { $, $$, pieces, reopen as open, settle, type } from './setup';
import { packSetups } from '../../src/app/bundle';
import { encodeState, example, rule, type State } from '../../src/app/state';
import { addSetups, cleanName, fresh, reconcile, removeAdded, renameSetup, serialize, uniqueName, type Incoming, type Store } from '../../src/app/setups';

const of = (...ids: string[]): State => ({ ...example(), targets: ids.map((species) => ({ species, family: true, rules: [rule('great')] })) });
const saved = (): Store => JSON.parse(localStorage.getItem('ivsieve-setups')!);
const names = () => saved().setups.map((x) => x.name);
const until = async (what: () => unknown) => { for (let i = 0; i < 400 && !what(); i++) await new Promise((r) => setTimeout(r, 10)); if (!what()) throw new Error(`never came: ${what}`); };
const rows = () => $$('.bulk-list li').map((li) => `${li.querySelector('input')!.checked ? '[x]' : '[ ]'} ${li.querySelector('b')!.textContent}`);
const bundle = (list: Incoming[]) => packSetups(list, { lang: 'english', words: {} });
const name = (id: string) => id[0].toUpperCase() + id.slice(1);

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });

it('adds a setup that equals the example here, as the example gives up its place', async () => {
  localStorage.setItem('ivsieve-setups', serialize(fresh(example(), 'Azumarill')));
  await open(`#b=${await bundle([{ name: 'Azu GL', state: example() }, { name: '', state: of('medicham') }])}`);
  await until(() => rows().length);
  expect(rows()).toEqual(['[x] Azu GL', '[x] Medicham']);
  expect($('#bulk-panel').textContent).not.toContain('You already have this one');
  $<HTMLButtonElement>('#bulk-add').click();
  await settle();
  expect(names()).toEqual(['Azu GL', 'Medicham']);
}, 60_000);

it('ticks a setup that a message holds twice once, the one with a name', async () => {
  localStorage.setItem('ivsieve-setups', serialize(fresh(of('swampert'), 'Mine')));
  await open();
  const b = await bundle([{ name: 'Med', state: of('medicham') }, { name: 'Med for the cup', state: of('medicham') }, { name: '', state: of('lanturn') }]);
  $<HTMLTextAreaElement>('#link-in').value = `https://ivsieve.com/#s=${encodeState(of('medicham'))} and https://ivsieve.com/#b=${b}`;
  $<HTMLButtonElement>('#link-open').click();
  await until(() => rows().length);
  expect(rows()).toEqual(['[ ] Medicham', '[x] Med', '[x] Med for the cup', '[x] Lanturn']);
  expect($$('.bulk-list li')[0].textContent).toContain('the same as “Med”');
}, 60_000);

it('Undo puts the example back as the newest version, so another tab follows it', () => {
  const before = fresh(example(), 'Azumarill'), { store, added } = addSetups(before, [{ name: 'A', state: of('medicham') }], name);
  const back = removeAdded(store!, added, before), rev = store!.setups[0].rev!;
  expect(back.setups.map((x) => x.name)).toEqual(['Azumarill']);
  expect(reconcile(back.setups[0], { key: 'what the other tab shows', rev, unsaved: false })).toBe('follow');
});

it('Undo leaves an added setup the player has named since', () => {
  const before = fresh(of('swampert'), 'Mine'), { store, added } = addSetups(before, [{ name: 'A', state: of('medicham') }, { name: 'B', state: of('lanturn') }], name);
  expect(removeAdded(renameSetup(store!, added[1].id, 'My own', true), added, before).setups.map((x) => x.name)).toEqual(['Mine', 'My own']);
});

it('never cuts a name in the middle of an emoji', () => {
  const face = '\u{1F600}', long = face.repeat(20);
  expect(cleanName(`a${long}`)).toBe(`a${face.repeat(19)}`);
  expect(uniqueName(long, [long])).toBe(`${face.repeat(17)}… (2)`);
});

it('says a Pokémon of both genders is selected where one string takes the females and another the males', async () => {
  const st: State = { ...example(), targets: [{ species: 'oinkologne_female', family: true, rules: [{ ...rule('great'), topN: '300' }] }, { species: 'lechonk', family: false, rules: [{ ...rule('great'), topN: '20' }] }] };
  localStorage.setItem('ivsieve-under-cap-ok', JSON.stringify(['lechonk|great']));
  localStorage.setItem('ivsieve-max-len', '1000');
  await open(`#s=${encodeState(st)}`);
  await settle();
  const split = (g: string) => pieces().some((x) => x.split('&').includes(g));
  expect(split('female') && split('male'), 'the strings are split by gender').toBe(true);
  [14, 3, 3].forEach((v, j) => type($(`[data-iv="1-${j}"]`), String(v)));
  await settle();
  expect($('[data-ivout="1"]').textContent).toContain('The strings select it for transfer');
}, 60_000);

it('the FAQ names the paste box as the page does', async () => {
  await open();
  const quoted = `“${$('.open-link > summary').textContent}”`;
  expect(readFileSync('index.html', 'utf8').split(quoted)).toHaveLength(5); // two answers, each shown and in the structured data
}, 60_000);
