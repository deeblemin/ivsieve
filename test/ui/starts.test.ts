// @vitest-environment jsdom
/** The player's own choices for what new setups keep: offered, used, taken back, and never part of what a link or a saved setup means. */
import { beforeEach, expect, it } from 'vitest';
import { $, $$, pieces, reopen, settle, tick, type, until } from './setup';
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
  type($<HTMLSelectElement>('#o-shadows'), 'both'); await settle();
  expect($('#starts-save')).toBeNull(); // about these catches
  await guard('!xxs', false);
  expect($('#starts').textContent).toBe('Use these choices for new setups (not kept: XXS)');
  $('#starts-save').focus();
  await click('#starts-save');
  expect(document.activeElement?.id).toBe('starts'); // not a button, which a second press would use
  expect($('#toast span').textContent).toContain('not kept: XXS');
  expect($('#keep').textContent).toContain('New setups on this device start with these choices.');
  await click('#setup-new');
  expect(last().guardsOff).toEqual(['!xxs']);
  expect($<HTMLInputElement>('[data-guard="!xxs"]').checked).toBe(false);
  type($<HTMLInputElement>('[data-k="speciesName"]'), 'Registeel');
  await settle();
  expect(pieces().join()).not.toContain('xxs');
  expect($('#result').textContent).toContain('Not kept, as you chose for new setups: XXS.');
  await guard('!lucky', false);
  expect($('#result .warn').textContent).toBe('Not protected in this setup: Lucky. Change it under What to keep.');
  await guard('!lucky', true);
  await click('#starts-clear');
  expect(last().guardsOff).toEqual(['!xxs']); // this setup stays as it is
  await click('#setup-new');
  expect(last().guardsOff).toEqual([]);
  expect($('#starts')).toBeNull();
}, 60_000);

it('favorites and tags always warn, as this page tells players to protect keepers with them', async () => {
  await start(of('medicham', { guardsOff: ['!favorite', '!xxs'] }), JSON.stringify({ schema: 5, guardsOff: ['!favorite', '!xxs'] }));
  expect($('#result .warn').textContent).toContain('Not protected in this setup: Favorited.');
}, 60_000);

it('follows what another tab chose', async () => {
  await start();
  localStorage.setItem('ivsieve-starts', XXS_OFF);
  window.dispatchEvent(new StorageEvent('storage', { key: 'ivsieve-starts' }));
  expect($('#starts').textContent).toContain('start with other choices (not kept: XXS)');
  expect($('.setup-actions').textContent).toContain('A blank setup starts with your defaults for What to keep (not kept: XXS).');
}, 60_000);

it('a setup that differs from them can change them or go back to the site\'s, and says which they are', async () => {
  await start(of('medicham', { keepNundo: false }), XXS_OFF);
  expect($('#keep').textContent).toContain('start with other choices (not kept: XXS)');
  expect($('#result').textContent).toContain('Not protected in this setup: Nundos.');
  expect(saved().setups[0].state.guardsOff).toEqual([]);
  await click('#starts-save');
  await click('#setup-new');
  expect([last().guardsOff, last().keepNundo]).toEqual([[], false]);
}, 60_000);

it('starting fresh keeps no less than before, whatever new setups start with', async () => {
  await start(of('medicham', { guardsOff: ['!shiny'] }), XXS_OFF);
  await click('#start-fresh');
  expect(last().guardsOff).toEqual([]);
  expect($('#toast span').textContent).toBe('Species cleared, and every default protection is on.');
  await click('#setup-new');
  expect(last().guardsOff).toEqual(['!xxs']);
  await guard('!shiny', false);
  await click('#start-fresh');
  expect(last().guardsOff).toEqual(['!xxs']);
  expect($('#toast span').textContent).toBe('Species cleared. Still not kept, as you chose for new setups: XXS.');
}, 60_000);

it('a clean start with one setup or none: a blank one with these choices and no catch age, then the old one deleted', async () => {
  for (const kept of [of('medicham', { guardsOff: ['!shiny'], catchDays: 5 }), null]) {
    localStorage.clear(); sessionStorage.clear();
    localStorage.setItem('ivsieve-starts', XXS_OFF);
    if (kept) localStorage.setItem('ivsieve-setups', serialize(fresh(kept, 'Mine')));
    await reopen(); await settle();
    expect($('#setup-delete')).toBeNull();
    await click('#setup-new');
    const [old, blank] = saved().setups;
    expect([blank.state.targets.map((t) => t.species), blank.state.guardsOff, blank.state.catchDays]).toEqual([[''], ['!xxs'], 0]);
    type($<HTMLSelectElement>('#setup-pick'), old.id); await settle();
    await click('#setup-delete');
    expect(saved().setups.map((x) => x.id)).toEqual([blank.id]);
    expect($<HTMLInputElement>('[data-k="speciesName"]').value).toBe('');
  }
}, 60_000);

it('a link means the same on a device with its own choices, whichever way it goes', async () => {
  await start(of('medicham'), XXS_OFF);
  await reopen(`#s=${encodeState(of('registeel'))}`); await settle();
  expect($<HTMLInputElement>('[data-guard="!xxs"]').checked).toBe(true);
  expect(pieces()[0]).toContain('!xxs');
  expect($('#starts-save') ?? $('#starts-clear')).toBeNull(); // not over someone else's settings
  await click('#shared-keep');
  await until(() => $('#bulk-add'));
  await click('#bulk-add');
  expect(last().guardsOff).toEqual([]);
  // out: a setup started with them says so in its link, so it opens the same where nobody chose anything
  await click('#setup-new');
  expect(decodeState(location.hash.slice(3)).guardsOff).toEqual(['!xxs']);
}, 60_000);

it('setups added from one link keep what they were sent with', async () => {
  await start(of('medicham'), XXS_OFF);
  const b = await packSetups([{ name: '', state: of('registeel') }, { name: '', state: of('lanturn', { guardsOff: ['!shiny'] }) }], { lang: 'english', words: {} });
  await reopen(`#b=${b}`);
  const add = () => $$<HTMLButtonElement>('dialog[open] button').find((x) => /^Add/.test(x.textContent!) && !x.disabled);
  await until(add); // its code loads, then it reads the link
  add()!.click();
  await settle();
  expect(saved().setups.map((x) => x.state.guardsOff)).toEqual([[], [], ['!shiny']]);
}, 60_000);
