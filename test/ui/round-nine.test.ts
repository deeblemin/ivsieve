// @vitest-environment jsdom
/** Limits typed with decimals, "never powered up" after changes in quick succession, and settings whose strings find nothing. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { $, reopen as open, settle, tick, type } from './setup';
import { encodeState, example, rule, type Rule, type State } from '../../src/app/state';
import { addSetup, fresh, serialize } from '../../src/app/setups';

const one = (species: string, more: Partial<State> = {}, r: Partial<Rule> = {}): State => ({ ...example(), targets: [{ species, family: true, rules: [{ ...rule('great'), ...r }] }], ...more });
const own = (st: State, name = 'Mine') => { const list = fresh(st, name); localStorage.setItem('ivsieve-setups', serialize(list)); return list; };
const box = () => $<HTMLInputElement>('#o-fresh');
const checker = async (iv: number[]) => { iv.forEach((v, j) => type($(`[data-iv="0-${j}"]`), String(v))); await settle(); return $('[data-ivout="0"]').textContent!; };

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); vi.restoreAllMocks(); });

describe('an IV that really meets a limit is kept', () => {
  it.each([
    ['clodsire', { topAtkMin: '94.82' }, [1, 7, 12]],
    ['clodsire', { mode: 'stats', atkMin: '94.82', bestBuddy: false }, [1, 7, 12]],
    ['medicham', { topAtkMin: '110.1' }, [11, 4, 13]],
    ['charizard_mega_y', { mode: 'stats', productMin: '1470145', maxLevel: 40, bestBuddy: false }, [0, 15, 7]],
  ] as [string, Partial<Rule>, number[]][])('%s %o', async (species, r, iv) => {
    own(one(species, {}, r));
    await open();
    expect(await checker(iv)).toMatch(/^Keeper/);
  }, 60_000);
  it('and the list says why it is longer than the number asked for', async () => {
    own(one('medicham', {}, { topAtkMin: '110.1', bestBuddy: false }));
    await open();
    expect($('#result').textContent).toMatch(/more tied for 100th place or, once rounded, reaching the Min Attack/);
  }, 60_000);
});

describe('"never powered up" is asked again however quickly the changes follow each other', () => {
  it('Undo right after more days does not bring it back', async () => {
    const st = one('medicham', { catchDays: 1 });
    st.targets.push(one('lanturn').targets[0]);
    own(st);
    await open();
    tick(box(), true);
    await settle();
    type($('#o-days'), '30');
    $('[data-del="1"]').click(); // before the days are saved
    await settle();
    $('#undo').click();
    await settle();
    expect(document.querySelectorAll('#targets .card')).toHaveLength(2);
    expect($<HTMLInputElement>('#o-days').value).toBe('30');
    expect(box().checked).toBe(false);
  }, 60_000);
  it('nor is it carried on by a change right after opening another setup', async () => {
    const a = own(one('medicham', { catchDays: 1 }), 'Medicham');
    localStorage.setItem('ivsieve-setups', serialize({ ...addSetup(a, one('lanturn'), 'Lanturn').store, current: a.current }));
    await open();
    tick(box(), true);
    await settle();
    const pick = $<HTMLSelectElement>('#setup-pick'), here = pick.value;
    type(pick, [...pick.options].find((o) => o.value !== here && o.textContent!.includes('Lanturn'))!.value);
    await settle();
    expect(box()?.checked ?? false).toBe(false);
    type($('#setup-pick'), here);
    expect(box().checked).toBe(true);
    tick($('[data-guard="!favorite"]'), false); // before anything is saved
    await settle();
    expect(box().checked).toBe(false);
  }, 60_000);
});

it('strings that can\'t select anything are not offered', async () => {
  own(one('mewtwo_armored'));
  await open();
  expect($('#result').textContent).toContain('Nothing to transfer.');
  expect($('#result').textContent).toMatch(/costume/); // and why
  expect(document.querySelector('[data-copy]')).toBeNull();
}, 60_000);

it('a species missing from the data is still explained after a reload', async () => {
  const st = one('lanturn');
  st.targets.push(one('nosuchmon').targets[0]);
  await open(`#s=${encodeState(st)}`);
  await open(location.hash);
  const cards = document.querySelectorAll('#targets .card');
  expect(cards[1].textContent).toContain('species isn\'t in our data');
  expect(cards[0].textContent).not.toContain('in our data');
}, 60_000);
