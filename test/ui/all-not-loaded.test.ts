// @vitest-environment jsdom
/** The part of the page for all species doesn't arrive (a weak signal): it is said, nothing is lost, and another try works. */
import { beforeEach, expect, it, vi } from 'vitest';
import { $, pause, pieces, reopen, settle, until } from './setup';
import { allPart, decodeState, encodeState, example, migrate, rule } from '../../src/app/state';
import { addSetups, serialize } from '../../src/app/setups';

const net = vi.hoisted(() => ({ down: true }));
vi.mock('../../src/app/all/view', async (real) => { if (net.down) throw new Error('not loaded'); return await real(); });
const forAll = migrate({ ...example(), targets: [], catchDays: 30, all: allPart() });
const press = (v: 'all' | 'picked') => { const r = $<HTMLInputElement>(`input[name=kind][value=${v}]`); r.checked = true; r.dispatchEvent(new Event('input', { bubbles: true })); };
const toast = () => $('#toast span').textContent;
const have = () => { const s = addSetups(null, [{ name: 'A', state: { ...example(), targets: [{ species: 'medicham', family: true, rules: [rule('great')] }] } }, { name: 'All', state: forAll }], (id) => id).store!; s.current = s.setups[0].id; localStorage.setItem('ivsieve-setups', serialize(s)); return s; };

beforeEach(() => {
  net.down = true;
  localStorage.clear(); sessionStorage.clear();
  sessionStorage.setItem('ivsieve-stale-reload', JSON.stringify({ t: Date.now() })); // the page has tried a reload already
});

it('when its setup is what the page opens with', async () => {
  const link = encodeState(forAll);
  await reopen(`#s=${link}`);
  await until(() => $('#try-again'));
  expect($('#result').textContent).toContain("Couldn't load the part of IV Sieve for all species. Check your connection, then try again. Your settings are kept.");
  expect($('#bar-text').textContent).toBe("Couldn't load the page.");
  expect(decodeState(location.hash.slice(3)).all).toEqual(allPart());
});
it('when the switch at the top or the list of setups asks for it: what was open stays', async () => {
  const s = have();
  await reopen();
  await settle();
  const was = pieces();
  press('all');
  expect($('#kind-hint').textContent).toBe('Loading…');
  await until(() => !$('#toast').hidden);
  expect(toast()).toBe("Couldn't load “All species”. Check your connection, then try again.");
  expect($<HTMLInputElement>('input[name=kind][value=picked]').checked).toBe(true);
  expect($('#kind-hint').textContent).toBe('For a few species, each with its own rules.');
  expect(pieces()).toEqual(was);
  expect(JSON.parse(localStorage.getItem('ivsieve-setups')!).current).toBe(s.current);
  $('#undo-close').click();
  const list = (id: string) => { const el = $<HTMLSelectElement>('#setup-pick'); if (el) { el.value = id; el.dispatchEvent(new Event('input', { bubbles: true })); } };
  list(s.setups[1].id);
  await pause(100);
  expect(pieces()).toEqual(was);
});
it('and the next try asks for it again', async () => {
  have();
  await reopen();
  await settle();
  press('all');
  await until(() => !$('#toast').hidden);
  net.down = false;
  press('all');
  await until(() => document.querySelector('#pvp-h'));
  await settle();
  expect($<HTMLInputElement>('input[name=kind][value=all]').checked).toBe(true);
}, 60_000);
