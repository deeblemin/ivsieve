// @vitest-environment jsdom
/** Setups of both kinds on one device: which one the switch at the top, a deleted setup, a link and Undo lead to, and what is said of it. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { $, $$, flush, pieces, reopen, settle, type, until } from './setup';
import { packSetups } from '../../src/app/bundle';
import { allPart, decodeState, encodeState, example, migrate, rule, SCHEMA, withStars, type State } from '../../src/app/state';
import { MAX_SETUPS, addSetups, serialize, type Incoming, type Store } from '../../src/app/setups';

// The strings don't matter here, and take a second each time.
vi.mock('../../src/app/all/solve', async (real) => ({ ...await real<typeof import('../../src/app/all/solve')>(),
  solveAll: vi.fn(async () => ({ pieces: [{ dexes: [184], core: '184&0*', text: '184&0*', note: '' }], out: [], wrong: [], needs: [{ dex: 184, keep: new Uint8Array(4096), weight: 1 }] })) }));

const of = (...ids: string[]): State => ({ ...example(), targets: ids.map((species) => ({ species, family: true, rules: [rule('great')] })) });
const forAll = (catchDays = 30): State => migrate({ ...example(), targets: [], catchDays, all: allPart() });
const saved = (): Store => JSON.parse(localStorage.getItem('ivsieve-setups')!);
const names = () => saved().setups.map((x) => x.name);
const have = (open: string, ...list: Incoming[]) => { const s = addSetups(null, list, (id) => id).store!; s.current = s.setups.find((x) => x.name === open)!.id; localStorage.setItem('ivsieve-setups', serialize(s)); };
const click = async (s: string) => { $(s).click(); await settle(); };
const isAll = () => !!document.querySelector('#pvp-h');
const openName = () => $<HTMLInputElement>('#setup-name').value;
const now = (): State => decodeState(location.hash.slice(3));
const press = (v: 'all' | 'picked') => { const r = $<HTMLInputElement>(`input[name=kind][value=${v}]`); r.checked = true; for (const e of ['input', 'change']) r.dispatchEvent(new Event(e, { bubbles: true })); };
const kind = async (v: 'all' | 'picked') => { press(v); await until(() => isAll() === (v === 'all')); await settle(); };
const pick = async (name: string) => { const box = $<HTMLSelectElement>('#setup-pick'); box.value = saved().setups.find((x) => x.name === name)!.id; box.dispatchEvent(new Event('input', { bubbles: true })); box.dispatchEvent(new Event('change', { bubbles: true })); await settle(); };
const heard = () => $('#announce').textContent!;
const toast = () => $('#toast').textContent!;

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });

describe('the switch between the two kinds', () => {
  it('opens the one of that kind that was open last, and says which', async () => {
    have('B', { name: 'A', state: of('medicham') }, { name: 'B', state: of('lanturn') }, { name: 'C', state: of('swampert') }, { name: 'All 1', state: forAll() }, { name: 'All 2', state: forAll(7) });
    await reopen();
    await kind('all');
    expect(openName()).toBe('All 2'); // none was open yet: the newest
    expect(heard()).toContain('All species: All 2 is open.');
    await pick('All 1');
    await kind('picked');
    expect(openName()).toBe('B');
    expect(heard()).toContain('Species you pick: B is open.');
    await kind('all');
    expect(openName()).toBe('All 1');
    expect(names()).toHaveLength(5);
  });
  it('stays with the last tap, whatever loads meanwhile', async () => {
    have('A', { name: 'A', state: of('medicham') }, { name: 'All', state: forAll() });
    await reopen();
    press('all');
    expect($('#kind-hint').textContent).toBe('Loading…');
    press('picked');
    await settle();
    await flush();
    expect(isAll()).toBe(false);
    expect(openName()).toBe('A');
    expect($<HTMLInputElement>('input[name=kind][value=picked]').checked).toBe(true);
    expect($('#kind-hint').textContent).not.toBe('Loading…');
  });
  it('saves a name typed a moment before, for the setup it was typed for', async () => {
    have('A', { name: 'A', state: of('medicham') }, { name: 'All', state: forAll() });
    await reopen();
    type($<HTMLInputElement>('#setup-name'), 'Sweep');
    await kind('all');
    expect(names()).toEqual(['Sweep', 'All']);
  });
  it("starts one with what the player keeps in new setups: “3 stars or better” as this kind's own choice for it", async () => {
    have('A', { name: 'A', state: of('medicham') });
    localStorage.setItem('ivsieve-starts', JSON.stringify({ schema: SCHEMA, guardsOff: example().guardsOff, guardsOn: ['!traded'], extraGuards: withStars('!hatched', true), keepHundo: true, keepFunctional: true, keepNundo: false }));
    await reopen();
    await kind('all');
    expect(names()).toEqual(['A', 'All species']);
    expect(heard()).toContain('All species: started a new setup.');
    const st = now();
    expect(st).toMatchObject({ catchDays: 30, targets: [], keepNundo: false, guardsOn: ['!traded'], extraGuards: '!hatched' });
    expect(st.all).toEqual({ ...allPart(), raid: 'all' });
  });
  it('the other way, starts blank and keeps those choices', async () => {
    have('All', { name: 'All', state: forAll() });
    await reopen();
    await until(isAll);
    await kind('picked');
    expect(names()).toEqual(['All', 'New setup']);
    expect($<HTMLInputElement>('#sp-0').value).toBe('');
    expect(now().all).toBeUndefined();
  });
  it('says so where there is no room for one, and stays', async () => {
    have('S0', ...Array.from({ length: MAX_SETUPS }, (_, i) => ({ name: `S${i}`, state: { ...of('swampert'), catchDays: i + 1 } })));
    await reopen();
    press('all');
    await until(() => toast().includes('the most this page keeps'));
    await settle();
    expect(isAll()).toBe(false);
    expect($<HTMLInputElement>('input[name=kind][value=picked]').checked).toBe(true);
    expect(names()).toHaveLength(MAX_SETUPS);
  });
  it('leaves a link that is on screen out of what was open last', async () => {
    have('A', { name: 'A', state: of('medicham') }, { name: 'B', state: of('lanturn') }, { name: 'All', state: forAll() });
    await reopen();
    await kind('all');
    await kind('picked');
    await reopen(`#s=${encodeState(of('umbreon'))}`);
    expect($('.shared-note')).not.toBeNull();
    await kind('all');
    await kind('picked');
    expect(openName()).toBe('A');
  });
});

describe('another new one', () => {
  it('is of the kind that is open', async () => {
    have('All', { name: 'All', state: forAll(7) });
    await reopen();
    await until(isAll);
    await settle();
    await click('#setup-new');
    expect(names()).toEqual(['All', 'All species']);
    expect(now()).toMatchObject({ catchDays: 30, targets: [] });
    expect(heard()).toContain('Started a new setup, All species.');
    expect(document.activeElement!.id).toBe('pvp-h');
  });
  it('asks for its species where species are picked', async () => {
    have('A', { name: 'A', state: of('medicham') });
    await reopen();
    await click('#setup-new');
    expect(heard()).toMatch(/Started a new setup, New setup\. Type the species you're sorting for\./);
    expect(document.activeElement!.id).toBe('sp-0');
  });
});

describe('deleting one', () => {
  it('opens another of its kind', async () => {
    have('A', { name: 'A', state: of('medicham') }, { name: 'All 1', state: forAll() }, { name: 'B', state: of('lanturn') }, { name: 'All 2', state: forAll(7) });
    await reopen();
    await click('#setup-delete');
    expect(names()).toEqual(['All 1', 'B', 'All 2']);
    expect(openName()).toBe('B');
    expect(toast()).toContain('Deleted A.');
    expect($('#setup-delete')).toBeNull(); // the last of its kind is cleared instead
  });
  it('opens one of the other kind when another tab just deleted the rest of this one', async () => {
    have('A', { name: 'A', state: of('medicham') }, { name: 'All 1', state: forAll() }, { name: 'B', state: of('lanturn') }, { name: 'All 2', state: forAll(7) });
    await reopen();
    const now = JSON.parse(localStorage.getItem('ivsieve-setups')!) as Store;
    localStorage.setItem('ivsieve-setups', serialize({ ...now, setups: now.setups.filter((x) => x.name !== 'B') }));
    await click('#setup-delete');
    await until(isAll);
    expect(openName()).toMatch(/^All/);
    expect(names()).toEqual(['All 1', 'All 2']);
    expect(toast()).toContain('Deleted A.'); // still there though the part for all species had to load first
    await click('#undo');
    await until(() => !isAll());
    expect(openName()).toBe('A');
    expect(names()).toEqual(['A', 'All 1', 'All 2']);
  });
});

describe('adding from a link', () => {
  const openLink = async (...list: Incoming[]) => { await reopen(`#b=${await packSetups(list, { lang: 'english', words: {} })}`); await until(() => $$('.bulk-list > li').length); };
  it('opens one for all species, its part loaded first', async () => {
    have('A', { name: 'A', state: of('medicham') });
    await openLink({ name: 'Clear out', state: forAll(7) }, { name: 'UL', state: of('registeel') });
    $('#bulk-add').click();
    await until(isAll);
    await settle();
    expect(names()).toEqual(['A', 'Clear out', 'UL']);
    expect(openName()).toBe('Clear out');
    expect(toast()).toContain('Added 2 setups. Switch between them in the Setup list at the top.');
    await click('#undo');
    await until(() => !isAll());
    expect(openName()).toBe('A');
  });
  it('says only its name for one', async () => {
    have('A', { name: 'A', state: of('medicham') });
    await openLink({ name: 'UL', state: of('registeel') });
    await click('#bulk-add');
    expect(toast()).toMatch(/Added “UL”\. *Undo/);
  });
  it('says so where this browser saves nothing', async () => {
    await openLink({ name: 'UL', state: of('registeel') }, { name: 'GL', state: of('swampert') });
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });
    try {
      await click('#bulk-add');
      expect(toast()).toContain("This browser isn't saving them.");
      expect($$<HTMLOptionElement>('#setup-pick option').map((o) => o.textContent)).toEqual(['UL', 'GL']);
    } finally { full.mockRestore(); }
  });
});

describe('a link added and taken out again', () => {
  it('keeps its marks for what was copied, and its own address', async () => {
    have('A', { name: 'A', state: of('medicham') });
    await reopen(`#s=${encodeState(of('umbreon'))}`);
    $('.piece .copy').click();
    await flush();
    const marks = () => $$('.piece').filter((x) => /Copied/.test(x.textContent!)).length, was = marks();
    expect(was).toBe(1);
    await click('#shared-keep');
    await until(() => document.querySelector('#bulk-panel[open]'));
    await click('#bulk-add');
    expect(marks()).toBe(was);
    const at = () => Object.keys(JSON.parse(localStorage.getItem('ivsieve-copied')!)), own = saved().setups[1].id;
    expect(at()).toEqual([own]);
    await click('#undo');
    expect(at()).not.toContain(own);
    expect(at()).toHaveLength(1);
    expect($('.shared-note').textContent).toContain('You opened settings from a link.');
    await reopen(location.hash); // the same tab, reloaded: still the link, not one of theirs
    await settle();
    expect($('.shared-note')).not.toBeNull();
    expect(names()).toEqual(['A']);
  });
});

it('a note that a link was saved never covers the field being typed in', async () => {
  have('A', { name: 'A', state: of('medicham') });
  await reopen(`#s=${encodeState(of('swampert'))}`);
  const by = vi.fn(), real = Element.prototype.getBoundingClientRect, scrollBy = window.scrollBy;
  window.scrollBy = by as typeof window.scrollBy;
  let field = [500, 540];
  Element.prototype.getBoundingClientRect = function () { const [top, bottom] = this.id === 'toast' ? [520, 600] : this === document.activeElement ? field : [0, 0]; return { top, bottom, height: bottom - top, left: 0, right: 0, width: 0, x: 0, y: top } as DOMRect; };
  try {
    const { tellSaved } = await import('../../src/app/undo'), box = $<HTMLInputElement>('[data-k="topN"]');
    box.focus();
    tellSaved('X');
    expect(by.mock.calls).toEqual([[0, 540 - 520 + 16]]);
    for (const clear of [[400, 440], [620, 660]]) { field = clear; tellSaved('X'); }
    expect(by).toHaveBeenCalledTimes(1);
    box.blur();
    field = [500, 540];
    tellSaved('X');
    expect(by).toHaveBeenCalledTimes(1);
  } finally { Element.prototype.getBoundingClientRect = real; window.scrollBy = scrollBy; }
  expect(pieces().length).toBeGreaterThan(0);
});
