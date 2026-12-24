// @vitest-environment jsdom
/** A Min CP left on a Master League rule, terms where the game ignores "!", numbers too long to save, and what the IV checker says of "never powered up" strings. */
import { beforeEach, expect, it, vi } from 'vitest';
import { $, reopen as open, settle, tick, type } from './setup';
import { example, rule, type Rule, type State } from '../../src/app/state';
import { fresh, serialize } from '../../src/app/setups';
import { byId, plan, ruleKeepers } from '../../src/app/plan';
import { spreadTables } from '../../src/app/ivTables';

const one = (species: string, more: Partial<State> = {}, r: Partial<Rule> = {}): State => ({ ...example(), targets: [{ species, family: true, rules: [{ ...rule('great'), ...r }] }], ...more });
const own = (st: State) => localStorage.setItem('ivsieve-setups', serialize(fresh(st, 'Mine')));
const checker = async (iv: number[]) => { iv.forEach((v, j) => type($(`[data-iv="0-${j}"]`), String(v))); await settle(); return $('[data-ivout="0"]').textContent!; };

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); vi.restoreAllMocks(); });

it.each(['top', 'stats'] as const)('a Min CP left on a Master League rule changes nothing (%s)', (mode) => {
  // The page shows no Min CP for Master League; a setup saved for another league can still carry one.
  const s = byId.get('medicham')!, limits = { ...rule('master'), mode, hpMin: '100' }, old = { ...limits, cpMin: '2490' };
  expect(ruleKeepers(s, old).length).toBeGreaterThan(50); // asked first: the answer is remembered for both
  expect(ruleKeepers(s, old)).toEqual(ruleKeepers(s, limits));
  expect(spreadTables(s, [old])).toEqual(spreadTables(s, [limits]));
  expect([...plan(one('medicham', {}, old)).targets[0]!.why]).toEqual([...plan(one('medicham', {}, limits)).targets[0]!.why]);
});

it('asks about a term where the game ignores the "!", before any string is written with it', async () => {
  own(one('medicham'));
  await open();
  type($('#o-extra'), '!4attack');
  await settle();
  expect($('#result').textContent).toContain('The game ignores “!” on this kind of term');
  expect(document.querySelector('[data-copy]')).toBeNull();
  $('[data-only-ok]').click();
  await settle();
  expect(document.querySelector('[data-copy]')).not.toBeNull();
}, 60_000);

it('says a number is too long, rather than cut it when saved', async () => {
  own(one('medicham', {}, { mode: 'stats', atkMax: '105' }));
  await open();
  type($('[data-k="atkMax"]'), '105.1234567890123');
  await settle();
  expect($('#result').textContent).toContain('at most 12 characters');
}, 60_000);

it('the IV checker says when "never powered up" strings may select a keeper above its cap', async () => {
  own(one('registeel', { catchDays: 3 }));
  await open();
  tick($('#o-fresh'), true);
  await settle();
  expect(await checker([5, 15, 13])).toMatch(/^Keeper.*never select it at a level it can be caught at, up to level 23\. Above that it is over the league's CP cap/);
}, 60_000);
