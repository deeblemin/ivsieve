// @vitest-environment jsdom
/** What the options sum up: how much is kept, what new setups start with, and which setup actions there are, for both kinds of setup. */
import { beforeEach, describe, expect, it } from 'vitest';
import { $, $$, reopen, settle, tick, until } from './setup';
import { allPart, encodeState, example, migrate, rule, withStars, type State } from '../../src/app/state';
import { addSetups, MAX_SETUPS, serialize, type Incoming } from '../../src/app/setups';

const picked = (species = 'medicham', more: Partial<State> = {}): State => ({ ...example(), targets: [{ species, family: true, rules: [rule('great')] }], ...more });
const forAll = (more: Partial<State> = {}): State => migrate({ ...example(), targets: [], catchDays: 30, all: allPart(), ...more });
const open = async (st: State) => { await reopen(`#s=${encodeState(st)}`); if (st.all) await until(() => document.querySelector('#pvp-h')); await settle(); };
const have = (...list: Incoming[]) => { const s = addSetups(null, list, (id) => id).store!; s.current = s.setups[0].id; localStorage.setItem('ivsieve-setups', serialize(s)); };
const text = (s: string) => $(s).textContent!.replace(/\s+/g, ' ').trim();

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });

describe('What to keep', () => {
  it('counts what is on, and names what is off', async () => {
    await open(picked());
    const [, on] = /^(\d+) on, 3 off: traded, near the Great or Ultra League CP cap and 3 stars or better$/.exec(text('#g-count'))!;
    await open(picked('medicham', { extraGuards: withStars('', true) }));
    expect(text('#g-count')).toBe(`${+on + 1} on, 2 off: traded and near the Great or Ultra League CP cap`);
    await open(picked('medicham', { guardsOff: ['!shiny', '!lucky'], keepNundo: false }));
    expect(text('#g-count')).toBe(`${+on - 3} on, 6 off: shiny, lucky, nundos and 3 more`);
  });
  it('counts Legendary ones and the like for all species, which have a choice of their own for 3-star ones', async () => {
    await open(forAll());
    const [, on] = /^(\d+) on, 2 off: traded and near the Great or Ultra League CP cap$/.exec(text('#g-count'))!;
    await open(forAll({ all: { ...allPart(), sort: ['legendary'] } }));
    expect(text('#g-count')).toBe(`${+on - 1} on, 3 off: traded, near the Great or Ultra League CP cap and Legendary`);
    expect($('#keep [data-stars]')).toBeNull();
    expect(text('#keep')).toContain('For every species, beside its PvP keepers.');
    expect(text('#keep')).toContain('XXL also keeps every Super Size Pumpkaboo and Gourgeist');
    expect($('#o-prefer')).toBeNull();
    expect($('#o-fresh')).toBeNull();
  });
  it('lists protections for what the player did by themselves, every other under the rare ones', async () => {
    await open(picked());
    const [, rare, mine] = $$('#keep .guards').map((g) => [...g.querySelectorAll<HTMLElement>('[data-guard]')].map((x) => x.dataset.guard));
    expect(mine.sort()).toEqual(['!#', '!candyxl', '!favorite', '!hypertraining', '@3move', 'buddy0', 'mega0'].sort());
    expect(rare).toContain('!shiny');
    expect(new Set([...rare, ...mine]).size).toBe(rare.length + mine.length);
  });
  it('says about the sizes of picked ones only where that protection is on', async () => {
    const said = () => text('#keep').includes("XXL doesn't protect the Super Size ones you picked");
    await open(picked('medicham'));
    expect(said()).toBe(false);
  });
});

describe('what new setups start with', () => {
  const starts = () => document.querySelector('#starts')?.textContent ?? '';
  it('is offered once it differs, said once taken, and can be taken back', async () => {
    have({ name: 'A', state: picked() });
    await reopen(); await settle();
    expect(starts()).toBe('');
    tick($<HTMLInputElement>('#o-nundo'), false); await settle();
    expect(starts()).toBe('Use these choices for new setups (not kept: nundos)');
    $('#starts-save').click(); await settle();
    expect(starts()).toBe("New setups on this device start with these choices. Use the site's defaults for new setups");
    tick($<HTMLInputElement>('#o-nundo'), true); await settle(); // the site's own again: nothing to save
    expect(starts()).toBe("New setups on this device start with other choices (not kept: nundos). Use the site's defaults for new setups");
    tick($<HTMLInputElement>('#o-hundo'), false); await settle();
    expect(starts()).toBe("New setups on this device start with other choices (not kept: nundos). Use these choices for new setups (not kept: hundos) · Use the site's defaults for new setups");
    $('#starts-clear').click(); await settle();
    expect(starts()).toBe('Use these choices for new setups (not kept: hundos)');
  });
});

describe('the setups line', () => {
  it('for one: how to keep several, and what a link to it holds', async () => {
    have({ name: 'A', state: picked() });
    await reopen(); await settle();
    expect(text('#setup-manage > summary')).toBe('Save or share this setup');
    expect($('#setup-delete')).toBeNull();
    expect($('#bulk-copy')).toBeNull();
    expect(text('#setup-manage')).toContain('belong in one setup: its strings would transfer the keepers');
    expect(text('.link-about')).toContain('A link holds the species, options and game language');
    expect(text('.link-about')).toContain("The setup's name stays out of it too.");
  });
  it('for several, of the kind for all species: names, and no advice about picked ones', async () => {
    have({ name: 'A', state: forAll() }, { name: 'B', state: forAll({ catchDays: 7 }) });
    await reopen(); await until(() => document.querySelector('#pvp-h')); await settle();
    expect(text('#setup-manage > summary')).toBe('Manage or share setups');
    expect($('#setup-delete')).not.toBeNull();
    expect($('#bulk-copy')).not.toBeNull();
    expect(text('#setup-manage')).toContain('Named “All species” until you type a name');
    expect(text('#setup-manage')).not.toContain('belong in one setup');
    expect(text('.link-about')).toContain('A link holds the settings, exceptions and game language');
    expect(text('.link-about')).toContain('A link to several has their names too');
  });
  it('when the list is full: none to add, and a link on screen can only be copied', async () => {
    have(...Array.from({ length: MAX_SETUPS }, (_, i) => ({ name: `S${i}`, state: picked('medicham', { catchDays: i + 1 }) })));
    await reopen(); await settle();
    expect([$<HTMLButtonElement>('#setup-save').disabled, $<HTMLButtonElement>('#setup-new').disabled]).toEqual([true, true]);
    expect(text('#setup-manage')).toContain(`You have ${MAX_SETUPS} setups. Delete one to add another.`);
    await reopen(`#s=${encodeState(picked('swampert'))}`); await settle();
    expect(text('.shared-note')).toContain(`You have ${MAX_SETUPS} setups, the most this page keeps.`);
    expect($('#shared-keep')).toBeNull();
    expect($('#share-full')).not.toBeNull();
  });
});

describe('a first visit', () => {
  const kind = (v: string) => { const r = $<HTMLInputElement>(`input[name=kind][value=${v}]`); r.checked = true; r.dispatchEvent(new Event('input', { bubbles: true })); };
  it('can look at both kinds without saving anything, and a reload shows the last one', async () => {
    await reopen('', true);
    await until(() => document.querySelector('#pvp-h')); await settle();
    kind('picked'); await settle();
    expect(text('#announce')).toContain('Species you pick, with an example to start from.');
    expect($<HTMLInputElement>('#sp-0').value).not.toBe('');
    expect(localStorage.getItem('ivsieve-setups')).toBeNull();
    await reopen(location.hash); await settle();
    expect($('.shared-note')).toBeNull(); // its own address, not someone's link
    expect($<HTMLInputElement>('input[name=kind][value=picked]').checked).toBe(true);
    kind('all'); await until(() => document.querySelector('#pvp-h')); await settle();
    expect(localStorage.getItem('ivsieve-setups')).toBeNull();
  });
});
