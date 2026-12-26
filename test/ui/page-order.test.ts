// @vitest-environment jsdom
/** Where things are on the page, and what is said once: settings before the strings, and one place for each choice and explanation. */
import { beforeEach, expect, it } from 'vitest';
import { $, $$, pieces, reopen, settle } from './setup';
import { encodeState, example, GUARD_LABELS, OPTIONAL_GUARDS, rule, type Rule, type State } from '../../src/app/state';

const open = async (st: Partial<State> = {}, starts = '') => {
  if (starts) localStorage.setItem('ivsieve-starts', starts);
  await reopen(`#s=${encodeState({ ...example(), ...st })}`);
  await settle();
};
const one = (species: string, rules: Rule[], family = true) => ({ targets: [{ species, family, rules }] });
const takes = () => $('#before-h').nextElementSibling!.textContent;
const box = () => $<HTMLDetailsElement>('.guards-box');
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });

it('puts everything that shapes the strings before them, and This device after', async () => {
  await open();
  const order = ['#targets', '#session', '#keep', '#result', '#opts'].map((s) => $(s));
  for (let i = 1; i < order.length; i++) expect(order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect($('#opts h2').textContent).toBe('This device');
});

it('lists every protection once, whichever group it is in', async () => {
  await open();
  expect($$('#keep [data-guard]').map((x) => x.dataset.guard).sort()).toEqual(GUARD_LABELS.map(([t]) => t).sort());
  expect($$('#keep [data-guard-on]').map((x) => x.dataset.guardOn).sort()).toEqual(OPTIONAL_GUARDS.map(([t]) => t).sort());
  expect($$('#keep h3').map((x) => x.textContent)).toEqual(['By IVs', 'Rare or special', 'Ones you marked or put work into']);
});

it('What to keep is closed, and names what is off, unless something the player may not expect is off', async () => {
  await open();
  expect(box().open).toBe(false);
  await open({ guardsOff: ['!shadow'] }); // chosen with the catches
  expect(box().open).toBe(false);
  await open({ keepHundo: false });
  expect(box().open).toBe(true);
  expect($('#g-count').textContent).toMatch(/off: hundos, traded/);
  await open({ guardsOff: ['!lucky'] });
  expect(box().open).toBe(true);
  await open({ guardsOff: ['!xxs'] }, JSON.stringify({ schema: 5, guardsOff: ['!xxs'] })); // the player's own choice for every setup
  expect(box().open).toBe(false);
  expect($('#g-count').textContent).toContain('XXS');
});

it('names every Pokémon the strings select, and the rule that keeps some', async () => {
  await open();
  expect(takes()).toBe('Azumarill, Marill and Azurill, except your keepers: the top 100 for Great League.');
  await open(one('azumarill', [rule('great')], false));
  expect(takes()).toBe('Azumarill, except your keepers: the top 100 for Great League.');
  await open(one('azumarill', [{ ...rule('great'), mode: 'stats', defMin: '120' }, rule('ultra')]));
  expect(takes()).toBe('Azumarill, Marill and Azurill, except your keepers: IVs within your stat limits for Great League and the top 100 for Ultra League.');
  await open(one('medicham', [{ ...rule('little'), topN: '20', rankBy: 'bulk' }]));
  expect(takes()).toBe('Medicham and Meditite, except your keepers: the top 20 by bulk for Little Cup.');
});

it('with one paste, says its species and age once, above it', async () => {
  await open({ catchDays: 3 });
  expect(pieces()).toHaveLength(1);
  expect($('#before .age p').textContent).toBe('Only Pokémon caught in the last 3 days.');
  expect($$('.piece > .meta, .piece > .only-for')).toHaveLength(0);
});

it('has the steps right under the strings, and one closed place each for what was checked and for the tag names only the player can check', async () => {
  await open();
  const folds = $$('#result > details').map((d) => d.querySelector('summary')!.textContent);
  expect(folds).toEqual(['Step by step in the game', 'Want to look before you transfer? Tag, review, then transfer', 'What stays, and what was checked', 'Tag names to avoid']);
  for (const closed of ['.stays', '.tags-avoid']) expect($<HTMLDetailsElement>(closed).open).toBe(false);
  expect($('.stays').textContent).not.toMatch(/tag names/i);
  for (const part of ['.keeps', '.why-count', '.checked']) expect($(`.stays ${part}`)).not.toBeNull();
});
