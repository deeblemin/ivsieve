// @vitest-environment jsdom
/** What the page says and assumes must follow the settings: "never powered up", the note about a link, the text to copy by hand,
 * a refused word, and settings that leave nothing to transfer. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { $, openWords, reopen as open, settle, tick, type } from './setup';
import { decodeState, encodeState, example, rule, type State } from '../../src/app/state';
import { addSetup, fresh, serialize, type Store } from '../../src/app/setups';

const one = (species: string, more: Partial<State> = {}): State => ({ ...example(), targets: [{ species, family: true, rules: [rule('great')] }], ...more });
const own = (st: State, name = 'Mine') => { const list = fresh(st, name); localStorage.setItem('ivsieve-setups', serialize(list)); return list; };
const click = async (s: string) => { $(s).click(); await settle(); };
const saved = (): Store => JSON.parse(localStorage.getItem('ivsieve-setups')!);
const elsewhere = async (key: string, value: string) => { localStorage.setItem(key, value); window.dispatchEvent(new StorageEvent('storage', { key })); await settle(); };
const refuseCopies = () => {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn(async () => { throw new Error('refused'); }) } });
  document.execCommand = vi.fn(() => false);
};
const phone = (lang: string) => vi.spyOn(navigator, 'language', 'get').mockReturnValue(lang);
const box = () => $<HTMLInputElement>('#o-fresh');

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); vi.restoreAllMocks(); });

describe('"never powered up" is asked again once the strings can select more', () => {
  const start = async (st: State) => { own({ ...st, catchDays: 3 }); await open(); tick(box(), true); await settle(); expect(box().checked).toBe(true); };
  const asked = () => { expect(box().checked).toBe(false); expect($('#ask-fresh').textContent).toContain('before you let these strings select more Pokémon'); expect($('#result').textContent).not.toContain('and never powered up'); };
  it.each([
    ['Favorited is turned off', {}, () => tick($('[data-guard="!favorite"]'), false)],
    ['a tag protection is turned off', {}, () => tick($('[data-guard="!#"]'), false)],
    ['Shadow Pokémon are included', {}, () => type($('#o-shadows'), 'both')],
    ['only Shadow Pokémon are sorted', {}, () => type($('#o-shadows'), 'only')],
    ['normal ones come back beside Shadow Pokémon', { guardsOff: ['!shadow'], guardsOn: ['shadow'] }, () => type($('#o-shadows'), 'both')],
    ['Traded is turned off', { guardsOn: ['!traded'] }, () => tick($('[data-guard-on="!traded"]'), false)],
    ['3 stars or better is turned off', { extraGuards: '!3*&!4*' }, () => tick($('[data-stars]'), false)],
    ['a typed term is removed', { extraGuards: '!hatched' }, () => type($('#o-extra'), '')],
  ] as [string, Partial<State>, () => void][])('when %s', async (_, more, change) => {
    await start(one('medicham', more));
    change();
    await settle();
    asked();
  }, 60_000);
  it('when another form of the same species is picked', async () => {
    await start(one('stunfisk'));
    type($('#sp-0'), 'Stunfisk (Galarian)');
    await settle();
    expect(decodeState(location.hash.slice(3)).targets[0].species).toBe('stunfisk_galarian');
    asked();
  }, 60_000);
  it('but not when they select fewer', async () => {
    await start(one('medicham'));
    tick($('[data-guard-on="!traded"]'), true);
    await settle();
    type($('#o-extra'), '!hatched');
    await settle();
    type($<HTMLInputElement>('[data-k="topN"]'), '40');
    await settle();
    expect(box().checked).toBe(true);
    expect($('#ask-fresh')).toBeNull();
  }, 60_000);
});

describe('the note about a link', () => {
  const note = () => $('.shared-note')?.textContent ?? '';
  it('stops naming a game language once another is chosen', async () => {
    phone('de-DE');
    await open(`#s=${encodeState(one('medicham', { lang: 'german' }))}`);
    expect(note()).toMatch(/Strings are in Deutsch.*This is now your game language/);
    type($('#o-lang'), 'english');
    await settle();
    expect(note()).not.toMatch(/Deutsch|This is now your game language/);
  }, 60_000);
  it('stops saying "never powered up" is off once it is ticked', async () => {
    await open(`#s=${encodeState(one('medicham', { catchDays: 3, fresh: true }))}`);
    expect(note()).toContain('"Never powered up" is off');
    tick(box(), true);
    await settle();
    expect(note()).not.toContain('is off');
  }, 60_000);
  it('counts the unknown species still on the list', async () => {
    const st = one('medicham');
    st.targets.push({ ...one('nosuchmon').targets[0] }, { ...one('norsuchmon').targets[0] });
    await open(`#s=${encodeState(st)}`);
    expect(note()).toContain('2 species in this link aren\'t in our data');
    await click('[data-del="2"]');
    expect(note()).toContain('One species in this link isn\'t in our data');
    await click('[data-del="1"]');
    expect(note()).not.toContain('in our data');
  }, 60_000);
});

describe('settings that keep everything', () => {
  it.each([
    ['the best 4,096', { ...rule('great'), topN: '4096' }, 'every IV combination qualifies, so'],
    ['stat limits that all meet', { ...rule('great'), mode: 'stats' as const, atkMin: '90', bulkMin: '20000' }, 'they all meet the stat limits'],
    ['no stat limits', { ...rule('great'), mode: 'stats' as const }, 'no stat limits are set yet'],
  ])('say there is nothing to transfer: %s', async (_, r, why) => {
    const st = one('azumarill');
    st.targets[0].rules = [r];
    own(st);
    await open();
    const text = $('#result').textContent!;
    expect(text).toContain('Nothing to transfer.');
    expect(text).toContain(why);
    expect(text).not.toMatch(/left to check|tap Select All/);
    expect($('#bar-text').textContent).toBe('Nothing to transfer with these settings.');
    type($<HTMLInputElement>(r.mode === 'top' ? '[data-k="topN"]' : '[data-k="atkMin"]'), r.mode === 'top' ? '100' : '95');
    await settle();
    expect($('[data-copy]')).not.toBeNull();
  }, 60_000);
});

describe('the note after copying a link', () => {
  const NOTE = 'Link copied. If you change this setup later, share a new link.';
  it('says the link stays as it is, with nothing to undo or copy, and goes with the next change', async () => {
    own(one('medicham'));
    await open();
    await click('#share');
    expect([$('#toast').hidden, $('#toast span').textContent, $('#undo').hidden, $('#toast-text').hidden]).toEqual([false, NOTE, true, true]);
    expect($('#announce').textContent!.split('Link copied').length).toBe(2); // read out once
    type($<HTMLInputElement>('[data-k="topN"]'), '50');
    await settle();
    expect($('#toast').hidden).toBe(true);
  }, 60_000);
  it('leaves the Undo of a change just before it', async () => {
    const st = one('medicham');
    st.targets.push(one('lanturn').targets[0]);
    own(st);
    await open();
    await click('[data-del="1"]');
    await click('#share');
    expect([$('#toast span').textContent, $('#undo').hidden]).toEqual([`${NOTE} Undo still takes back your last change.`, false]);
    await click('#undo');
    expect(document.querySelectorAll('#targets .card')).toHaveLength(2);
  }, 60_000);
});

describe('a text to copy by hand', () => {
  it('goes when another tab changes the settings it was made from', async () => {
    own(one('medicham'));
    await open();
    refuseCopies();
    await click('#share');
    expect($('#toast').hidden).toBe(false);
    const now = saved();
    await elsewhere('ivsieve-setups', serialize({ ...now, setups: [{ ...now.setups[0], state: one('lanturn'), rev: (now.setups[0].rev ?? 0) + 1 }] }));
    expect($<HTMLInputElement>('#sp-0').value).toBe('Lanturn');
    expect($('#toast').hidden).toBe(true);
  }, 60_000);
  it('leaves Undo beside it', async () => {
    const st = one('medicham');
    st.targets.push(one('lanturn').targets[0]);
    own(st);
    await open();
    refuseCopies();
    await click('[data-del="1"]');
    await click('#share');
    expect([$('#toast-text').hidden, $('#undo').hidden]).toEqual([false, false]);
    expect($('#toast span').textContent).toContain('Undo still takes back your last change');
    await click('#undo');
    expect(document.querySelectorAll('#targets .card')).toHaveLength(2);
    expect($('#toast').hidden).toBe(true);
  }, 60_000);
  it('goes without taking along the Undo of a deleted setup', async () => {
    const a = own(one('medicham'), 'Medicham');
    localStorage.setItem('ivsieve-setups', serialize({ ...addSetup(a, one('lanturn'), 'Lanturn').store, current: a.current }));
    await open();
    refuseCopies();
    await click('#setup-delete');
    await click('#share');
    const now = saved();
    await elsewhere('ivsieve-setups', serialize({ ...now, setups: now.setups.map((x) => ({ ...x, state: one('azumarill'), rev: (x.rev ?? 0) + 1 })) }));
    expect([$('#toast').hidden, $('#toast-text').hidden, $('#toast span').textContent]).toEqual([false, true, 'Deleted Medicham.']);
    await click('#undo');
    expect(saved().setups).toHaveLength(2);
  }, 60_000);
});

describe('a word refused for a clash', () => {
  it('is taken once the clash is gone, and the default can\'t bring the clash back', async () => {
    own(one('medicham'));
    await open();
    await openWords();
    const word = (w: string) => $<HTMLInputElement>(`[data-word="${w}"]`);
    type(word('shiny'), 'lucky');
    await settle();
    expect(word('shiny').getAttribute('aria-invalid')).toBe('true');
    type(word('lucky'), 'fortune');
    await settle();
    expect(word('shiny').getAttribute('aria-invalid')).toBe('false');
    expect(decodeState(location.hash.slice(3)).words).toMatchObject({ shiny: 'lucky', lucky: 'fortune' });
    expect($('#result').textContent).not.toContain('already the word');
    type(word('lucky'), '');
    await settle();
    expect(word('lucky').getAttribute('aria-invalid')).toBe('true');
    expect(decodeState(location.hash.slice(3)).words.lucky).toBe('fortune');
  }, 60_000);
});
