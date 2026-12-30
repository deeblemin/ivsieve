// @vitest-environment jsdom
/** Copying several setups in one link, and adding them from one: nothing already here is ever changed without a say-so. */
import axe from 'axe-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { $, $$, pieces, reopen as open, settle, tick, type, until } from './setup';
import { packSetups, unpackSetups } from '../../src/app/bundle';
import { encodeState, example, rule, type State } from '../../src/app/state';
import { MAX_SETUPS, addSetups, fresh, serialize, type Incoming, type Store } from '../../src/app/setups';

const ENGLISH = { lang: 'english', words: {} };
const of = (...ids: string[]): State => ({ ...example(), targets: ids.map((species) => ({ species, family: true, rules: [rule('great')] })) });
const saved = (): Store => JSON.parse(localStorage.getItem('ivsieve-setups')!);
const names = () => saved().setups.map((x) => x.name);
const have = (...list: Incoming[]) => localStorage.setItem('ivsieve-setups', serialize(addSetups(null, list, (id) => id[0].toUpperCase() + id.slice(1)).store!));
const speaking = (lang: string, words = {}, fixes = {}) => localStorage.setItem('ivsieve-lang', JSON.stringify({ lang, words, chosen: true, fixes }));
const device = () => JSON.parse(localStorage.getItem('ivsieve-lang') ?? 'null');
const click = async (s: string) => { $<HTMLButtonElement>(s).click(); await settle(); };
const text = () => $('#bulk-panel').textContent!;
const isOpen = () => !!document.querySelector('#bulk-panel[open]');
/** Each setup in the panel. One on its own has nothing to tick, only its name. */
const rows = () => $$('.bulk-list > li').map((li) => { const tick = li.querySelector<HTMLInputElement>('[data-bulk]'); return tick ? `${tick.checked ? '[x]' : '[ ]'} ${li.querySelector('b')!.textContent}` : nameBox().value; });
const nameBox = (i = 0) => $<HTMLInputElement>(`[data-bulk-name="${i}"]`);
const box = (i: number) => $$<HTMLInputElement>('[data-bulk]')[i];
const tickBox = (el: HTMLInputElement, on: boolean) => { el.checked = on; el.dispatchEvent(new Event('change', { bubbles: true })); };
const openLink = async (list: Incoming[], lang = ENGLISH) => { await open(`#b=${await packSetups(list, lang)}`); await until(() => $$('.bulk-list > li').length); };
const openCopy = async () => { $<HTMLButtonElement>('#bulk-copy').click(); await until(() => document.querySelector('#bulk-link:not([disabled])')); };
const clips = () => vi.mocked(navigator.clipboard.writeText).mock.calls.map(([t]) => t);

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); document.documentElement.className = ''; });

describe('copying several setups', () => {
  it('is offered once there are several', async () => {
    have({ name: 'A', state: of('medicham') });
    await open();
    expect($('#bulk-copy')).toBeNull();
    await click('#setup-save');
    expect($('#bulk-copy').textContent).toBe('Copy link to several');
    expect($('.link-about .hint').textContent).toMatch(/^A link to one setup or several is a copy of them as they are now\. If you change one later, share a new link\./);
  }, 60_000);

  it('puts the ticked ones in one link, or in a message with their names', async () => {
    have({ name: 'GL sweep', state: of('medicham') }, { name: '', state: of('lanturn', 'registeel') }, { name: 'UL', state: { ...of('swampert'), catchDays: 1, fresh: true } });
    speaking('spanish', { shiny: 'brillante' });
    await open();
    await openCopy();
    expect(rows()).toHaveLength(3);
    expect(rows().every((x) => x.startsWith('[x]'))).toBe(true);
    expect(text()).toContain('Medicham · Great');
    tickBox(box(2), false);
    expect($<HTMLButtonElement>('#bulk-link').disabled).toBe(true); // never the link from before
    await until(() => !$<HTMLButtonElement>('#bulk-link').disabled);
    await click('#bulk-link');
    await click('#bulk-message');
    const [link, message] = clips();
    expect(link).toMatch(/^http:\/\/localhost(:\d+)?\/#b=6\.[\w-]+$/);
    expect(message.split('\n')).toEqual(['2 IV Sieve setups:', '- GL sweep', '- Lanturn, Registeel', link]);
    expect($('#bulk-size').textContent).toBe('Copied a link to 2 setups. If you change them later, share a new link.');
    const got = await unpackSetups(link.split('#b=')[1]);
    expect(got.setups.map((x) => [x.name, x.state.targets.map((t) => t.species)])).toEqual([['GL sweep', ['medicham']], ['', ['lanturn', 'registeel']]]);
    expect(got.lang).toEqual({ lang: 'spanish', words: { shiny: 'brillante' } });
    await click('[data-bulk-all=""]');
    expect($('#bulk-size').textContent).toBe('Tick at least one setup.');
    expect(document.activeElement).toBe($('[data-bulk-all="1"]'));
    await click('#bulk-close');
    expect(isOpen()).toBe(false);
    expect(document.activeElement?.id).toBe('bulk-copy');
  }, 60_000);

  it('has a change made a moment before, and one from another tab', async () => {
    have({ name: 'A', state: of('medicham') }, { name: 'B', state: of('lanturn') });
    await open();
    type($<HTMLInputElement>('[data-k="topN"]'), '33');
    await openCopy();
    const s = saved();
    s.setups.push({ id: 'c', name: 'C', typed: true, state: of('registeel') });
    localStorage.setItem('ivsieve-setups', JSON.stringify(s));
    window.dispatchEvent(new StorageEvent('storage', { key: 'ivsieve-setups' }));
    await settle();
    await until(() => !$<HTMLButtonElement>('#bulk-link').disabled);
    await click('#bulk-link');
    const got = await unpackSetups(clips()[0].split('#b=')[1]);
    expect(got.setups.map((x) => x.name)).toEqual(['A', 'B', 'C']);
    expect(got.setups[0].state.targets[0].rules[0].topN).toBe('33');
  }, 60_000);

  it('shows the text to select where copying is refused', async () => {
    have({ name: 'A', state: of('medicham') }, { name: 'B', state: of('lanturn') });
    await open();
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new Error('denied'); } } });
    (document as unknown as { execCommand: () => boolean }).execCommand = () => false;
    await openCopy();
    await click('#bulk-link');
    expect($<HTMLTextAreaElement>('#bulk-text').value).toMatch(/#b=6\./);
    expect(document.activeElement?.id).toBe('bulk-text');
    tickBox(box(0), false);
    expect($('#bulk-text')).toBeNull(); // no longer what is ticked
  }, 60_000);
});

describe('opening a link to several setups', () => {
  const sent = [{ name: 'GL sweep', state: of('medicham') }, { name: '', state: of('lanturn') }, { name: 'UL', state: of('registeel') }];

  it('saves nothing until the player adds them, and keeps the address for a reload', async () => {
    have({ name: 'Mine', state: of('swampert') });
    await open();
    const before = saved();
    await openLink(sent);
    expect(rows()).toEqual(['[x] GL sweep', '[x] Lanturn', '[x] UL']);
    expect(location.hash).toMatch(/^#b=/);
    expect($('.card h3').textContent).toBe('Swampert');
    await click('#bulk-close');
    expect(saved().setups).toEqual(before.setups);
    expect(location.hash).toMatch(/^#s=/);
    expect($('.card h3').textContent).toBe('Swampert');
  }, 60_000);

  it('adds the ticked ones beside the player\'s own, opens the first, and Undo takes them out', async () => {
    have({ name: 'Mine', state: of('swampert') });
    await openLink(sent);
    tickBox(box(1), false);
    expect($('#bulk-add').textContent).toBe('Add 2 setups');
    await click('#bulk-add');
    expect(isOpen()).toBe(false);
    expect(names()).toEqual(['Mine', 'GL sweep', 'UL']);
    expect($('.card h3').textContent).toBe('Medicham');
    expect(pieces().length).toBeGreaterThan(0);
    expect(location.hash).toMatch(/^#s=/);
    expect($('#toast').textContent).toContain('Added 2 setups.');
    expect(document.activeElement?.id).toBe('undo');
    await click('#undo');
    expect(names()).toEqual(['Mine']);
    expect($('.card h3').textContent).toBe('Swampert');
  }, 60_000);

  it('leaves out what is here already, and never replaces a setup of the same name', async () => {
    have({ name: 'GL sweep', state: of('swampert') }, { name: 'Lanterns', state: { ...of('lanturn'), catchDays: 0 } });
    await openLink(sent);
    expect(rows()).toEqual(['[x] GL sweep (2)', '[ ] Lanturn', '[x] UL']);
    expect(text()).toContain('Another setup has that name, so this one will be “GL sweep (2)”.');
    expect(text()).toContain('You already have this one, as “Lanterns”.');
    await click('#bulk-add');
    expect(names()).toEqual(['GL sweep', 'Lanterns', 'GL sweep (2)', 'UL']);
    expect(saved().setups[0].state.targets[0].species).toBe('swampert');
  }, 60_000);

  it('is the whole list on a new device, with its game language', async () => {
    await openLink(sent, { lang: 'spanish', words: {} });
    expect($<HTMLInputElement>('#bulk-lang').checked).toBe(true);
    await click('#bulk-add');
    expect(names()).toHaveLength(3); // the example isn't kept
    expect(device()).toMatchObject({ lang: 'spanish', chosen: true });
    await until(() => names()[1] === 'Lanturn');
    await click('#undo');
    expect(device().lang).toBe('english');
    expect($('.card h3').textContent).toBe('Azumarill');
  }, 60_000);

  it('never changes the game language of a player who chose one, unless ticked; and says when that costs word fixes', async () => {
    have({ name: 'Mine', state: of('swampert') });
    speaking('german', { shiny: 'glitzernd' }, { spanish: { shiny: 'mio' } });
    await openLink([{ name: 'A', state: { ...of('medicham'), extraGuards: '!traded' } }], { lang: 'spanish', words: { shiny: 'brillante' } });
    expect($<HTMLInputElement>('#bulk-lang').checked).toBe(false);
    expect(text()).toContain('custom exclusions that may need translating');
    expect(text()).toContain('It replaces your own word fixes for that language.');
    tickBox($('#bulk-lang'), true);
    expect(text()).not.toContain('custom exclusions');
    expect(text()).toContain('shiny as "brillante"');
    await click('#bulk-add');
    expect(device()).toMatchObject({ lang: 'spanish', words: { shiny: 'brillante' } });
    expect(pieces()).toEqual([]); // not before this device checks the words
    await click('#undo');
    expect(device()).toMatchObject({ lang: 'german', words: { shiny: 'glitzernd' }, fixes: { spanish: { shiny: 'mio' } } });
    await openLink([{ name: 'A', state: of('medicham') }], { lang: 'spanish', words: {} });
    await click('#bulk-add');
    expect(device().lang).toBe('german');
  }, 90_000);

  it('names species in the player\'s game language, also when those names come after the panel opened', async () => {
    have({ name: 'Mine', state: of('swampert') });
    speaking('german');
    await openLink([{ name: '', state: of('skarmory') }], { lang: 'german', words: {} });
    await until(() => rows()[0] === 'Panzaeron');
    expect(text()).toContain('Panzaeron · Great');
    await click('#bulk-add');
    expect(names()).toEqual(['Mine', 'Panzaeron']);
  }, 60_000);

  it('says what each setup leaves unprotected, and what is unknown here', async () => {
    await openLink([{ name: '<img src=x>', state: { ...of('medicham', 'notamon'), guardsOff: ['!shiny'], keepNundo: false } }]);
    expect(text()).toContain('Doesn\'t protect Shiny and Nundos.');
    expect(text()).toContain("One species isn't in our data");
    expect($('#bulk-panel img')).toBeNull();
    expect(rows()).toEqual(['<img src=x>']);
  }, 60_000);

  it('unticks what another tab adds meanwhile, but not what the player ticked to have twice', async () => {
    have({ name: 'Mine', state: of('swampert') }, { name: 'Lanterns', state: of('lanturn') });
    await openLink(sent);
    tickBox(box(1), true);
    const s = saved();
    s.setups.push({ id: 'c', name: 'GL sweep', typed: true, state: of('medicham') });
    localStorage.setItem('ivsieve-setups', JSON.stringify(s));
    window.dispatchEvent(new StorageEvent('storage', { key: 'ivsieve-setups' }));
    await settle();
    expect(rows()).toEqual(['[ ] GL sweep', '[x] Lanturn', '[x] UL']);
  }, 60_000);

  it('asks to tick fewer when they don\'t all fit', async () => {
    have(...Array.from({ length: MAX_SETUPS - 2 }, (_, i) => ({ name: `S${i}`, state: { ...of('swampert'), catchDays: i + 1 } })));
    await openLink(sent);
    expect(rows()).toEqual(['[x] GL sweep', '[x] Lanturn', '[ ] UL']);
    tickBox(box(2), true);
    expect($<HTMLButtonElement>('#bulk-add').disabled).toBe(true);
    expect($('#bulk-size').textContent).toContain('You have room for 2 more');
    tickBox(box(0), false);
    await click('#bulk-add');
    expect(saved().setups).toHaveLength(MAX_SETUPS);
  }, 60_000);

  it('says so when the link was cut off, and changes nothing', async () => {
    have({ name: 'Mine', state: of('swampert') });
    await open(`#b=${(await packSetups(sent, ENGLISH)).slice(0, -20)}`);
    await until(() => isOpen() && text().includes("couldn't be read"));
    expect(text()).toContain('cut off or changed');
    await click('#bulk-close');
    expect(names()).toEqual(['Mine']);
    expect(location.hash).toMatch(/^#s=/);
  }, 60_000);

  it('takes a pasted message with several links, over a link that is not kept yet, which stays', async () => {
    have({ name: 'Mine', state: of('swampert') });
    await open(`#s=${encodeState(of('umbreon'))}`);
    expect($('.shared-note')).not.toBeNull();
    $<HTMLTextAreaElement>('#link-in').value = `Two: https://ivsieve.com/#s=${encodeState(of('medicham'))}\nhttps://ivsieve.com/#b=${await packSetups([sent[2]], ENGLISH)}`;
    $<HTMLButtonElement>('#link-open').click();
    await until(() => $$('.bulk-list > li').length);
    expect(rows()).toEqual(['[x] Medicham', '[x] UL']);
    await click('#bulk-add');
    expect(names()).toEqual(['Mine', 'Medicham', 'UL']);
    expect($('.card h3').textContent).toBe('Umbreon');
    expect($('.shared-note')).not.toBeNull();
    expect($('#toast').textContent).toContain('Added 2 setups. Add or leave the settings on screen to get to your setups.');
    await click('#undo');
    expect(names()).toEqual(['Mine']);
    expect($('.card h3').textContent).toBe('Umbreon');
  }, 60_000);
});

describe('looking at a setup before adding it', () => {
  it('says whose keepers here it would take, and only then', async () => {
    have({ name: 'Mine', state: { ...of('umbreon'), targets: [{ species: 'umbreon', family: true, rules: [rule('ultra')] }] } }, { name: 'Other', state: of('swampert') });
    await openLink([
      { name: 'GL only', state: of('umbreon') }, // the same species, but not its Ultra League keepers
      { name: 'Both', state: { ...of('umbreon'), targets: [{ species: 'umbreon', family: true, rules: [rule('great'), rule('ultra')] }] } },
      { name: 'Apart', state: of('registeel') },
      { name: 'Here', state: of('swampert') },
      { name: 'Two', state: { ...of('umbreon', 'swampert'), targets: ['umbreon', 'swampert'].map((species) => ({ species, family: true, rules: [{ ...rule('great'), topN: '5' }] })), guardsOff: ['!shiny'] } },
    ]);
    const warns = $$('.bulk-list > li').map((li) => [...li.querySelectorAll('.warn')].map((x) => x.textContent));
    expect(warns).toEqual([["Doesn't protect some Umbreon that your setup “Mine” keeps."], [], [], [],
      ["Doesn't protect Shiny.", "Doesn't protect some Umbreon and Swampert that your setups “Mine” and “Other” keep."]]);
    tickBox(box(0), false); // still said: it is why
    expect($$('.bulk-list > li')[0].textContent).toContain('your setup “Mine” keeps');
  }, 60_000);

  it('says so while it is still comparing them with those here', async () => {
    have({ name: 'Mine', state: { ...of('umbreon'), targets: [{ species: 'umbreon', family: true, rules: [rule('ultra')] }] } });
    let now = Date.now();
    const slow = vi.spyOn(Date, 'now').mockImplementation(() => (now += 60)); // every look at the clock finds it later, as on a slow phone
    const said: string[] = [], before = document.querySelector('#bulk-panel'); // the last test's page is still there, and may yet draw
    const watch = new MutationObserver(() => { const el = document.querySelector('#bulk-size'); if (el && el.closest('#bulk-panel') !== before) said.push(`${el.textContent} ${$$('.bulk-list .warn').length}`); });
    watch.observe(document, { childList: true, subtree: true, characterData: true });
    try {
      await openLink(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map((name, i) => ({ name, state: { ...of('umbreon'), catchDays: i } })));
      await until(() => $$('.bulk-list .warn').length);
      await settle();
    } finally { watch.disconnect(); slow.mockRestore(); }
    expect([...new Set(said)]).toEqual(['Checking against your setups… 0', ' 8']);
  }, 60_000);

  it('says nothing about the example a new visitor starts with, which gives up its place', async () => {
    await openLink([{ name: 'A', state: { ...of('azumarill'), targets: [{ species: 'azumarill', family: true, rules: [rule('ultra')] }] } }, { name: 'B', state: of('lanturn') }]);
    expect($$('.bulk-list .warn')).toHaveLength(0);
  }, 60_000);

  it('its line opens to all it asks for, and nothing is saved', async () => {
    have({ name: 'Mine', state: of('swampert') });
    const limited = { ...rule('ultra'), mode: 'stats' as const, atkMax: '126', hpMin: '150', hpMax: '160' };
    await openLink([
      { name: 'A', state: { ...of('medicham'), targets: [{ species: 'medicham', family: false, rules: [{ ...rule('great'), topN: '25', cpMin: '1490' }, limited] }], catchDays: 3, extraGuards: '!4*&!3*&!legendary', prefer: 'left', guardsOn: ['!traded'] } },
      { name: 'B', state: of('lanturn', 'registeel') },
    ]);
    const [a, b] = $$<HTMLDetailsElement>('.bulk-see');
    expect(a.open).toBe(false);
    expect(a.querySelector('summary')!.textContent).toBe('Settings: Medicham · Great, Ultra');
    const spreads = (el: Element) => [...el.querySelectorAll('li .meta')].map((x) => x.textContent), also = (el: Element) => [...el.querySelectorAll('.hint')].map((x) => x.textContent);
    expect(spreads(a)).toEqual(['Great: top 25 by stat product, min CP 1490', 'Ultra: Attack at most 126, HP 150 to 160', 'Earlier evolutions not sorted: Meditite']);
    expect(also(a)).toEqual(['Keeps these IVs:', 'Sorts Pokémon caught in the last 3 days, but no Shadow Pokémon.', "Protects the site's defaults: favorited, tagged, shiny, hundos and 18 more.",
      'Also protects: traded and 3 stars or better.', 'Custom exclusions: !legendary', 'Prefers fewest left to check.']);
    expect([...b.querySelectorAll('.bulk-see li b')].map((x) => x.textContent)).toEqual(['Lanturn, Registeel']); // asked the same: said once
    expect(spreads(b)).toEqual(['Great: top 100 by stat product', 'Earlier evolutions sorted too: Chinchou']);
    a.open = true;
    tickBox(box(0), false); // drawn again: still open, and only the tick changed
    expect($$<HTMLDetailsElement>('.bulk-see')[0].open).toBe(true);
    expect(names()).toEqual(['Mine']);
    await openLink([{ name: 'A', state: of('medicham') }]); // one in a link to several: nothing on the page shows it
    expect($$<HTMLDetailsElement>('.bulk-see').map((x) => x.open)).toEqual([true]); // there is only one to look at
    await click('#bulk-close');
    await openLink([{ name: 'A', state: { ...of('medicham'), guardsOff: ['!shiny', '!shadow'], guardsOn: ['shadow'], catchDays: 1 } }, { name: 'B', state: { ...of('medicham'), guardsOff: ['!shadow'], targets: [{ species: 'medicham', family: true, rules: [{ ...rule('great'), mode: 'stats' }, { ...rule('ultra'), rankBy: 'bulk', bestBuddy: false }] }] } }]);
    const [c, d] = $$('.bulk-see');
    expect(also(c)).toEqual(['Keeps these IVs:', 'Sorts only Shadow Pokémon caught in the last 24 hours.',
      "Protects the rest of the site's defaults: favorited, tagged, hundos, lucky and 16 more."]); // the warning above says which not
    expect(spreads(d)).toEqual(['Great: any IVs', 'Ultra: top 100 by bulk product, up to level 50, no best buddy', 'Earlier evolutions sorted too: Meditite']);
    expect(also(d)).toContain('Sorts Pokémon caught at any time, Shadow Pokémon included.');
    await click('#bulk-close');
    expect(names()).toEqual(['Mine']);
  }, 60_000);

  it('shows text from the link as text', async () => {
    await openLink([{ name: 'A', state: { ...of('medicham'), targets: [{ species: 'medicham', family: true, rules: [{ ...rule('great'), mode: 'stats', atkMin: '<img src=x>' }] }], extraGuards: '!<img>' } }, { name: 'B', state: of('lanturn') }]);
    expect($('#bulk-panel img')).toBeNull();
  }, 60_000);
});

describe('names, before anything is saved', () => {
  const press = (el: HTMLElement, key: string) => el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  const shown = async (st: State) => { await open(`#s=${encodeState(st)}`); await click('#shared-keep'); await until(isOpen); };

  it('a link to several: each can be renamed, and shows the name it will get', async () => {
    have({ name: 'Mine', state: of('swampert') });
    await openLink([{ name: 'GL sweep', state: of('medicham') }, { name: '', state: of('lanturn') }, { name: 'UL', state: of('registeel') }]);
    await click('[data-bulk-rename="0"]');
    expect(document.activeElement).toBe(nameBox(0));
    type(nameBox(0), 'mine');
    expect(rows()[0]).toBe('[x] mine (2)');
    expect(text()).toContain('Another setup has that name, so this one will be “mine (2)”.');
    type(nameBox(0), 'GL sweep, from Reddit');
    press(nameBox(0), 'Enter');
    expect(nameBox(0)).toBeNull();
    expect(document.activeElement).toBe($('[data-bulk-rename="0"]'));
    await click('[data-bulk-rename="2"]');
    type(nameBox(2), ' '); // no name: after its species
    tickBox(box(1), false);
    expect($('[data-bulk-rename="1"]')).toBeNull();
    expect(names()).toEqual(['Mine']);
    await click('#bulk-add');
    expect(names()).toEqual(['Mine', 'GL sweep, from Reddit', 'Registeel']);
    expect(saved().setups.map((x) => !!x.typed)).toEqual([true, true, false]);
  }, 60_000);

  it('a link to one: never with the warning of a link to several that was opened before it', async () => {
    have({ name: 'Mine', state: { ...of('umbreon'), targets: [{ species: 'umbreon', family: true, rules: [rule('ultra')] }] } });
    await open(`#s=${encodeState(of('skarmory'))}`);
    $<HTMLTextAreaElement>('#link-in').value = `https://ivsieve.com/#b=${await packSetups([{ name: '', state: of('umbreon') }, { name: '', state: of('lanturn') }], ENGLISH)}`;
    $<HTMLButtonElement>('#link-open').click();
    await until(() => document.querySelector('#bulk-panel')?.textContent?.includes("Doesn't protect some Umbreon"));
    await click('#bulk-close');
    await click('#shared-keep');
    await until(isOpen);
    expect(rows()).toEqual(['Skarmory']);
    expect(text()).not.toContain("Doesn't protect");
  }, 60_000);

  it('a link to one: seen first, then added in the same panel, and Undo brings the link back', async () => {
    have({ name: 'Mine', state: of('swampert') });
    const link = encodeState(of('medicham'));
    await shown(of('medicham'));
    expect($('.card h3').textContent).toBe('Medicham');
    expect(rows()).toEqual(['Medicham']); // no "Shared: ": the player says where it is from, if they like
    expect($('#bulk-add').textContent).toBe('Add setup');
    type(nameBox(), 'From Kim');
    await click('#bulk-close');
    expect(names()).toEqual(['Mine']);
    expect(document.activeElement?.id).toBe('shared-keep');
    await click('#shared-keep');
    type(nameBox(), 'From Kim');
    press(nameBox(), 'Enter');
    await settle();
    expect(isOpen()).toBe(false);
    expect(names()).toEqual(['Mine', 'From Kim']);
    expect($<HTMLInputElement>('#setup-name').value).toBe('From Kim');
    expect($('.shared-note')).toBeNull();
    expect($('#toast').textContent).toContain('Added “From Kim”.');
    await click('#undo');
    expect(names()).toEqual(['Mine']);
    expect($('.card h3').textContent).toBe('Medicham');
    expect($('.shared-note').textContent).toContain('You opened settings from a link.');
    expect(location.hash).toBe(`#s=${link}`);
    await click('#shared-back');
    expect($('.card h3').textContent).toBe('Swampert');
    expect(saved().setups[0].state.targets[0].species).toBe('swampert');
  }, 60_000);

  it('a link to one, its name left alone, follows its species like any other', async () => {
    have({ name: 'Mine', state: of('swampert') }, { name: '', state: { ...of('medicham'), catchDays: 7 } });
    await shown(of('medicham'));
    expect(text()).toContain('Another setup has that name, so this one will be “Medicham (2)”.');
    await click('#bulk-add');
    expect(names()).toEqual(['Mine', 'Medicham', 'Medicham (2)']);
    expect(saved().setups[2].typed).toBeUndefined();
  }, 60_000);

  it('an edit made just before is saved by itself, once', async () => {
    have({ name: 'Mine', state: of('swampert') });
    await open(`#s=${encodeState(of('medicham'))}`);
    type($<HTMLInputElement>('[data-k="topN"]'), '33');
    await click('#shared-keep');
    expect(isOpen()).toBe(false);
    expect(names()).toEqual(['Mine', 'Medicham']);
    expect($('.shared-note').textContent).toContain('Saved as a new setup, Medicham.');
  }, 60_000);

  it('an edit that saves a link says so at the bottom, with a way to rename it, through more typing', async () => {
    have({ name: 'Mine', state: of('swampert') });
    await open(`#s=${encodeState(of('medicham'))}`);
    const box = $<HTMLInputElement>('[data-k="topN"]');
    box.focus();
    type(box, '3');
    await settle();
    type(box, '33');
    await settle();
    expect($('#toast').hidden).toBe(false);
    expect($('#toast span').textContent).toBe('Saved as a new setup, “Medicham”.');
    expect($('#undo').hidden).toBe(true);
    expect(document.activeElement).toBe(box); // typing goes on
    await click('#undo-rename');
    expect($('#toast').hidden).toBe(true);
    expect(document.activeElement?.id).toBe('setup-name');
    type($<HTMLInputElement>('#setup-name'), 'From Kim');
    await until(() => names()[1] === 'From Kim'); // saved a moment after the typing
    expect(document.body.textContent).not.toContain('Saved as a new setup, Medicham');
  }, 60_000);

  it('a change that can be undone keeps its Undo when it saves the link', async () => {
    have({ name: 'Mine', state: of('swampert') });
    await open(`#s=${encodeState(of('medicham', 'registeel'))}`);
    await click('[data-del="1"]');
    expect($('#toast span').textContent).toBe('Removed Registeel. Saved as a new setup, “Medicham”.');
    expect($('#undo').hidden).toBe(false);
    await click('#undo');
    expect(saved().setups[1].state.targets.map((t) => t.species)).toEqual(['medicham', 'registeel']);
  }, 60_000);

  it('an edit that saves a link leaves its warnings up, and Close takes the whole note away', async () => {
    have({ name: 'Mine', state: of('swampert') });
    await open(`#s=${encodeState({ ...of('medicham'), guardsOff: ['!shiny'] })}`);
    type($<HTMLInputElement>('[data-k="topN"]'), '33');
    await settle();
    expect($('.shared-note').textContent).toMatch(/Saved as a new setup, Medicham.*turns off protection for Shiny/s);
    await click('#shared-close');
    expect($('.shared-note')).toBeNull();
  }, 60_000);

  it('on a new device, a link to one can be renamed whether or not it has a warning', async () => {
    for (const guardsOff of [[], ['!shiny']]) {
      localStorage.clear(); sessionStorage.clear();
      await open(`#s=${encodeState({ ...of('medicham'), guardsOff })}`);
      expect(names()).toEqual(['Medicham']);
      await click('#shared-rename');
      expect(document.activeElement?.id).toBe('setup-name');
    }
  }, 60_000);

  it('says what a link to one leaves unprotected, and that it is here already', async () => {
    have({ name: 'Mine', state: of('swampert') }, { name: 'Old', state: { ...of('medicham'), guardsOff: ['!shiny'] } });
    await openLink([{ name: 'Psychic', state: { ...of('medicham'), guardsOff: ['!shiny'] } }]);
    expect(rows()).toEqual(['Psychic']);
    expect(text()).toContain("Doesn't protect Shiny.");
    expect(text()).toContain('You already have this one, as “Old”.');
    expect($<HTMLButtonElement>('#bulk-add').disabled).toBe(false);
  }, 60_000);
});

describe('accessibility (axe)', () => {
  const audit = async () => (await axe.run($('#bulk-panel'), { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'], rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } })).violations.map((v) => `${v.id}: ${v.nodes.map((x) => x.target.join(' ')).join(', ')}`);
  it('every panel', async () => {
    have({ name: 'A', state: of('medicham') }, { name: 'B', state: of('lanturn') }, { name: 'C', state: of('registeel') });
    speaking('german');
    await openLink([{ name: 'A', state: of('umbreon') }], { lang: 'spanish', words: {} });
    expect(await audit()).toEqual([]);
    await click('#bulk-close');
    await openLink([{ name: 'A', state: of('umbreon') }, { name: 'D', state: of('swampert') }]);
    await click('[data-bulk-rename="0"]');
    expect(await audit()).toEqual([]);
    await click('#bulk-close');
    await openCopy();
    expect(await audit()).toEqual([]);
  }, 60_000);
});
