// @vitest-environment jsdom
/** More of adding setups from a link: what is said of one for all species, of the same one twice, and which names and boxes are there. */
import { beforeEach, describe, expect, it } from 'vitest';
import { $, $$, reopen, settle, type, until } from './setup';
import { packSetups } from '../../src/app/bundle';
import { allPart, encodeState, example, migrate, rule, type State, type Target } from '../../src/app/state';
import { addSetups, serialize, type Incoming, type Store } from '../../src/app/setups';

const of = (...ids: string[]): State => ({ ...example(), targets: ids.map((species) => ({ species, family: true, rules: [rule('great')] })) });
const t = (species: string, more: Partial<Target> = {}): Target => ({ species, family: true, rules: [rule('great')], ...more });
const forAll = (all: Partial<State['all']> = {}, more: Partial<State> = {}): State => migrate({ ...example(), targets: [], catchDays: 30, all: { ...allPart(), ...all }, ...more });
const saved = (): Store => JSON.parse(localStorage.getItem('ivsieve-setups')!);
const names = () => saved().setups.map((x) => x.name);
const have = (...list: Incoming[]) => localStorage.setItem('ivsieve-setups', serialize(addSetups(null, list, (id) => id).store!));
const click = async (s: string) => { $(s).click(); await settle(); };
const isOpen = () => !!document.querySelector('#bulk-panel[open]');
const items = () => $$('.bulk-list > li').map((x) => x.textContent!.replace(/\s+/g, ' '));
const openLink = async (...list: Incoming[]) => { await reopen(`#b=${await packSetups(list, { lang: 'english', words: {} })}`); await until(() => $$('.bulk-list > li').length); };
const nameBox = (i = 0) => $<HTMLInputElement>(`[data-bulk-name="${i}"]`);
const press = (el: HTMLElement, key: string, more = {}) => { const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more }); el.dispatchEvent(e); return e; };
const tickBox = (i: number, on: boolean) => { const el = $$<HTMLInputElement>('[data-bulk]')[i]; el.checked = on; el.dispatchEvent(new Event('change', { bubbles: true })); };

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); have({ name: 'Mine', state: of('swampert') }); });

describe('a setup for all species in a link', () => {
  const see = (i: number) => { const el = $$('.bulk-see')[i]; return { head: el.querySelector('summary')!.textContent!, hints: [...el.querySelectorAll('.hint')].map((x) => x.textContent!), rows: [...el.querySelectorAll('li')].map((x) => x.textContent!) }; };
  it('says in a line what it is', async () => {
    await openLink({ name: 'A', state: forAll() }, { name: 'B', state: forAll({ leagues: [], cups: [] }) }, { name: 'C', state: forAll({ leagues: [], cups: ['x-1500'] }, { targets: [t('azumarill')] }) },
      { name: 'D', state: forAll({ leagues: ['great', 'ultra'] }, { targets: [t('azumarill'), t('medicham')] }) });
    expect([0, 1, 2, 3].map((i) => see(i).head)).toEqual(['Settings: All species · Great, Ultra and Master League', 'Settings: All species · none kept for PvP', 'Settings: All species · limited cups · 1 exception', 'Settings: All species · Great and Ultra League · 2 exceptions']);
  });
  it('opens to its rules, what it keeps for raids, what it sorts that is usually left alone, and its exceptions', async () => {
    await openLink({ name: 'A', state: forAll() }, { name: 'B', state: forAll({ raid: 'none', sort: ['legendary', 'mythical'] }, {
      targets: [t('azumarill', { how: 'leave', rules: [] }), t('medicham', { how: 'none', rules: [], stars: false }), t('lanturn', { stars: true, family: false }), t('umbreon')] }) }, { name: 'C', state: forAll({ raid: '5' }) });
    const [a, b, c] = [0, 1, 2].map(see);
    expect(a.hints[0]).toMatch(/^For the top 100 species of each league, keeps the best/);
    expect(a.hints[1]).toMatch(/^3-star ones kept for raids: the top \d+ attackers of each type\.$/);
    expect(a.hints.join()).not.toMatch(/Sorts these too|Exceptions:|Keeps these IVs/);
    expect(c.hints[1]).toBe('3-star ones kept for raids: the top 5 attackers of each type.');
    expect(b.hints.slice(0, 1)).toEqual(['Exceptions:']);
    expect(b.hints).toContain('Keeps no 3-star ones for raids.');
    expect(b.hints).toContain('Sorts these too: Legendary and Mythical.');
    expect(b.rows[0]).toMatch(/^AzumarillLeft alone: never selected/);
    expect(b.rows[1]).toMatch(/^MedichamKeeps none for PvP3-star ones not kept/);
    expect(b.rows[2]).toMatch(/^LanturnGreat: top 100 by stat product3-star ones keptEarlier evolutions not sorted: Chinchou$/);
    expect(b.rows[3]).not.toContain('3-star');
    expect(items()[1]).toContain("Doesn't protect Legendary and Mythical.");
  });
});

describe('what a link holds', () => {
  it('twice is added once, unless it has a name of its own', async () => {
    await reopen();
    const link = (st: State) => `https://ivsieve.com/#s=${encodeState(st)}`;
    $<HTMLTextAreaElement>('#link-in').value = `${link(of('medicham'))} https://ivsieve.com/#b=${await packSetups([{ name: 'GL', state: of('medicham') }, { name: 'Mine too', state: of('medicham') }, { name: '', state: of('lanturn') }], { lang: 'english', words: {} })}`;
    $('#link-open').click();
    await until(() => $$('.bulk-list > li').length);
    expect($$<HTMLInputElement>('[data-bulk]').map((x) => x.checked)).toEqual([false, true, true, true]);
    expect(items()[0]).toContain('Twice in what you opened: the same as “GL”.');
    expect(items().slice(1).join()).not.toContain('Twice');
    expect($('#bulk-panel').textContent).toContain('This link holds 4 setups.');
    await click('#bulk-add');
    expect(names()).toEqual(['Mine', 'GL', 'Mine too', 'Lanturn']);
  });
  it('names several species that are not in the data', async () => {
    await openLink({ name: 'A', state: of('medicham', 'nobody', 'nothing') }, { name: 'B', state: of('medicham', 'nobody') });
    expect(items()[0]).toContain("2 species aren't in our data, so their cards are blank.");
    expect(items()[1]).toContain("One species isn't in our data, so its card is blank.");
  });
  it('cannot be added with none ticked', async () => {
    await openLink({ name: 'A', state: of('medicham') }, { name: 'B', state: of('lanturn') });
    tickBox(0, false);
    tickBox(1, false);
    expect($<HTMLButtonElement>('#bulk-add').disabled).toBe(true);
    expect($('#bulk-size').textContent).toBe('Tick at least one setup.');
    expect($('#bulk-add').textContent).toBe('Add setups');
  });
});

describe('the name boxes', () => {
  it('are named after their setup, and only Enter at the end of a word closes one', async () => {
    await openLink({ name: 'GL', state: of('medicham') }, { name: '', state: of('lanturn') });
    await click('[data-bulk-rename="0"]');
    await click('[data-bulk-rename="1"]');
    expect([0, 1].map((i) => [nameBox(i).getAttribute('aria-label'), nameBox(i).value, nameBox(i).placeholder])).toEqual([['Name of GL', 'GL', 'Medicham'], ['Name of Lanturn', 'Lanturn', 'Lanturn']]);
    expect(press(nameBox(1), 'a').defaultPrevented).toBe(false);
    press(nameBox(1), 'Enter', { isComposing: true, keyCode: 229 }); // takes a word from a Japanese keyboard's list
    expect(nameBox(1)).not.toBeNull();
    expect(press(nameBox(1), 'Enter').defaultPrevented).toBe(true);
    expect(nameBox(1)).toBeNull();
    expect(nameBox(0)).not.toBeNull();
    expect(isOpen()).toBe(true);
    press($('#bulk-close'), 'Enter'); // not in a box: whatever the button does
    expect(nameBox(0)).not.toBeNull();
  });
  it('are closed, and empty again, the next time', async () => {
    await openLink({ name: 'GL', state: of('medicham') }, { name: '', state: of('lanturn') });
    await click('[data-bulk-rename="0"]');
    type(nameBox(0), 'Other');
    await click('#bulk-close');
    $<HTMLTextAreaElement>('#link-in').value = `https://ivsieve.com/#b=${await packSetups([{ name: 'X', state: of('umbreon') }, { name: 'Y', state: of('registeel') }], { lang: 'english', words: {} })}`;
    $('#link-open').click();
    await until(() => items()[0]?.startsWith(' X') || items()[0]?.includes('X'));
    expect(nameBox(0)).toBeNull();
    expect(items()[0]).not.toContain('Other');
    await click('#bulk-add');
    expect(names()).toEqual(['Mine', 'X', 'Y']);
  });
  it('of a single setup on screen says what it is for, with nothing to tick and no settings to unfold', async () => {
    await reopen(`#s=${encodeState(of('medicham'))}`);
    await click('#shared-keep');
    await until(isOpen);
    expect($('#bulk-panel h2').textContent).toBe('Add setup');
    expect($('#bulk-panel').textContent).toContain('Nothing is saved until you add it, and');
    expect(items()[0]).toContain('Medicham · Great');
    expect($$('[data-bulk], .bulk-see, [data-bulk-rename], #bulk-lang')).toHaveLength(0);
    expect(nameBox().hasAttribute('aria-label')).toBe(false); // its label says it
  });
  it('of a single setup after a link that failed or had a language to offer, has none of that left', async () => {
    await reopen(`#s=${encodeState(of('medicham'))}`);
    const read = async (text: string, until_: () => unknown) => { $<HTMLTextAreaElement>('#link-in').value = text; $('#link-open').click(); await until(until_); await click('#bulk-close'); };
    const b = await packSetups([{ name: 'X', state: of('umbreon') }, { name: 'X', state: of('umbreon') }], { lang: 'spanish', words: {} });
    await read(`https://ivsieve.com/#b=${b}`, () => document.querySelector('#bulk-lang'));
    await read(`https://ivsieve.com/#b=${b.slice(0, -15)}`, () => $('#bulk-panel').textContent!.includes("couldn't be read"));
    await click('#shared-keep');
    await until(isOpen);
    expect($('#bulk-panel').textContent).not.toMatch(/couldn't be read|Reading|Twice|Also switch|already have/);
    await click('#bulk-add');
    expect(names()).toEqual(['Mine', 'Medicham']);
  });
});
