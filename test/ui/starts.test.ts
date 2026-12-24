// @vitest-environment jsdom
/** The player's own choices for what new setups keep: offered, used, taken back, and never part of what a link or a saved setup means. */
import { beforeEach, expect, it } from 'vitest';
import { $, $$, pieces, reopen, settle, tick, type } from './setup';
import { decodeState, encodeState, example, rule, type State } from '../../src/app/state';
import { packSetups } from '../../src/app/bundle';
import { fresh, serialize, type Store } from '../../src/app/setups';

const of = (species: string, more: Partial<State> = {}): State => ({ ...example(), targets: [{ species, family: true, rules: [rule('great')] }], ...more });
const saved = (): Store => JSON.parse(localStorage.getItem('ivsieve-setups')!);
const last = () => saved().setups.at(-1)!.state;
const click = async (sel: string) => { $<HTMLButtonElement>(sel).click(); await settle(); };
const guard = async (g: string, on: boolean) => { tick($<HTMLInputElement>(`[data-guard="${g}"]`), on); await settle(); };
const XXS_OFF = JSON.stringify({ schema: 5, guardsOff: ['!xxs'] });
const start = async (st = of('medicham'), starts = '') => { localStorage.setItem('ivsieve-setups', serialize(fresh(st, 'Mine'))); if (starts) localStorage.setItem('ivsieve-starts', starts); await reopen(); await settle(); };
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });

it('is offered only once a choice differs, and then every new setup starts that way', async () => {
  await start();
  expect($('#starts-save')).toBeNull();
  await guard('!xxs', false);
  $('#starts-save').focus();
  await click('#starts-save');
  expect(document.activeElement?.id).toBe('starts-clear');
  expect($('#toast span').textContent).toContain('not kept: XXS');
  expect($('#opts').textContent).toContain('New setups on this device start with these choices.');
  await click('#setup-new');
  expect(last().guardsOff).toEqual(['!xxs']);
  expect($<HTMLInputElement>('[data-guard="!xxs"]').checked).toBe(false);
  type($<HTMLInputElement>('[data-k="speciesName"]'), 'Registeel');
  await settle();
  expect(pieces().join()).not.toContain('xxs');
  expect($('#result').textContent).toContain('Not protected in this setup: XXS.');
  await click('#starts-clear');
  expect(last().guardsOff).toEqual(['!xxs']); // this setup stays as it is
  await click('#setup-new');
  expect(last().guardsOff).toEqual([]);
  expect($('#starts-save')).toBeNull();
}, 60_000);

it('a setup that differs from them can change them or go back to the site\'s, and says which they are', async () => {
  await start(of('medicham', { keepNundo: false }), XXS_OFF);
  expect($('#opts').textContent).toContain('start with other choices (not kept: XXS)');
  expect($('#result').textContent).toContain('Not protected in this setup: Nundos.');
  expect(saved().setups[0].state.guardsOff).toEqual([]);
  await click('#starts-save');
  await click('#setup-new');
  expect([last().guardsOff, last().keepNundo]).toEqual([[], false]);
}, 60_000);

it('a reset starts with them, and so does starting fresh, without keeping less than before', async () => {
  await start(of('medicham', { guardsOff: ['!shiny'] }), XXS_OFF);
  await click('#start-fresh');
  expect(last().guardsOff).toEqual([]);
  expect($('#toast span').textContent).toBe('Species cleared, and every usual protection is on.');
  await click('#reset');
  expect(last().guardsOff).toEqual(['!xxs']);
  expect($('#toast span').textContent).toContain('This setup was reset, with your own choices for new setups (not kept: XXS).');
  await guard('!shiny', false);
  await click('#start-fresh');
  expect(last().guardsOff).toEqual(['!xxs']);
  expect($('#toast span').textContent).toBe('Species cleared. Still not kept, as you chose for new setups: XXS.');
}, 60_000);

it('a link means the same on a device with its own choices, whichever way it goes', async () => {
  await start(of('medicham'), XXS_OFF);
  await reopen(`#s=${encodeState(of('registeel'))}`); await settle();
  expect($<HTMLInputElement>('[data-guard="!xxs"]').checked).toBe(true);
  expect(pieces()[0]).toContain('!xxs');
  expect($('#starts-save') ?? $('#starts-clear')).toBeNull(); // not over someone else's settings
  await click('#shared-keep');
  expect(last().guardsOff).toEqual([]);
  // out: a setup started with them says so in its link, so it opens the same where nobody chose anything
  await click('#setup-new');
  expect(decodeState(location.hash.slice(3)).guardsOff).toEqual(['!xxs']);
}, 60_000);

it('setups added from one link keep what they were sent with', async () => {
  await start(of('medicham'), XXS_OFF);
  const b = await packSetups([{ name: '', state: of('registeel') }, { name: '', state: of('lanturn', { guardsOff: ['!shiny'] }) }], { lang: 'english', words: {} });
  await reopen(`#b=${b}`);
  for (let i = 0; i < 200 && !$('dialog[open]'); i++) await new Promise((r) => setTimeout(r, 10));
  $$<HTMLButtonElement>('dialog[open] button').find((x) => /^Add/.test(x.textContent!))!.click();
  await settle();
  expect(saved().setups.map((x) => x.state.guardsOff)).toEqual([[], [], ['!shiny']]);
}, 60_000);
