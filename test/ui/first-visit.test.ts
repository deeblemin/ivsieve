// @vitest-environment jsdom
/** What a new visitor finds: all species, sorted by the usual rules, with an example one tap away for those who pick theirs. */
import { beforeAll, expect, it } from 'vitest';
import { $, $$, pieces, reopen, settle, tick, until } from './setup';
import { decodeState, encodeState, example, firstForAll } from '../../src/app/state';

const kind = async (v: 'all' | 'picked') => { tick($<HTMLInputElement>(`input[name=kind][value=${v}]`), true); await settle(); };
const saved = () => localStorage.getItem('ivsieve-setups');
const built = () => until(() => pieces().length && !$('#result').matches('.busy, .stale'));
const now = () => decodeState(new URLSearchParams(location.hash.slice(1)).get('s')!);
beforeAll(async () => { await reopen('', true); await built(); }, 120_000);

it('starts with all species, by the usual rules, and saves nothing yet', () => {
  expect($<HTMLInputElement>('input[name=kind][value=all]').checked).toBe(true);
  expect(encodeState(now())).toBe(encodeState(firstForAll()));
  expect(pieces()).toHaveLength(6);
  expect($<HTMLDetailsElement>('.how-steps').open).toBe(true);
  expect(saved()).toBeNull();
});
it('shows an example to those who pick species, and either again after a reload', async () => {
  await kind('picked');
  expect($('.card h3').textContent).toBe('Azumarill');
  expect($('.example-note').textContent).toMatch(/This is an example/);
  expect(encodeState(now())).toBe(encodeState(example()));
  expect(saved()).toBeNull();
  await reopen(location.hash);
  expect($('.card h3').textContent).toBe('Azumarill');
  expect($('.shared-note')).toBeNull();
  await kind('all');
  await built();
  expect($$('#sp-0')).toHaveLength(0);
  await reopen(location.hash);
  await built();
  expect($<HTMLInputElement>('input[name=kind][value=all]').checked).toBe(true);
  expect(saved()).toBeNull();
}, 120_000);
it('saves the kind that is changed, and no other', async () => {
  tick($<HTMLInputElement>('[data-guard="!xxl"]'), false);
  await settle();
  await until(saved);
  const { setups } = JSON.parse(saved()!);
  expect(setups).toHaveLength(1);
  expect(setups[0].state.all).toBeTruthy();
  await kind('picked');
  expect(JSON.parse(saved()!).setups).toHaveLength(2);
}, 120_000);
