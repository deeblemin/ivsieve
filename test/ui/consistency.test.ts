// @vitest-environment jsdom
/** What the page says and keeps must follow from the settings as they are now: not from the order they were made in, from what
 * was on screen before, or from which tab or link they came through. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { $, $$, openWords, pieces, reopen as open, settle, tick, type, pause } from './setup';
import { BUILT, MAX_RULES, TRADED, decodeState, encodeState, example, rule, type State } from '../../src/app/state';
import { MAX_SETUPS, addSetup, fresh, serialize, type Store } from '../../src/app/setups';
import { wordsToAsk } from '../../src/app/wordCheck';
import { LANGUAGES, TYPES_AT_ONCE, translate } from '../../src/app/i18n';
import { TYPES } from '../../src/app/translate';

const HOUR = 3600_000;
const saved = (): Store => JSON.parse(localStorage.getItem('ivsieve-setups')!);
const own = (st: State, name = 'Mine') => { const list = fresh(st, name); localStorage.setItem('ivsieve-setups', serialize(list)); return list; };
/** What another tab saved, and coming back to this one. */
const elsewhere = async (key: string, value: string) => { localStorage.setItem(key, value); window.dispatchEvent(new StorageEvent('storage', { key })); await settle(); };
const click = async (s: string) => { $<HTMLButtonElement>(s).click(); await settle(); };
const set = async (s: string, v: string) => { type($<HTMLInputElement>(s), v); await settle(); };
const card = (species: string, ...rules: State['targets'][0]['rules']) => ({ species, family: true, rules: rules.length ? rules : [rule('great')] });
const medicham: State = { ...example(), targets: [card('medicham')] };
const copy = async () => { $<HTMLButtonElement>('[data-copy="0"]').click(); await pause(50); };
const changed = () => !!$('#changed-copy')?.textContent.includes('You changed what these strings keep');
const note = () => $('.shared-note')?.textContent ?? '';
const openCard = async () => { const t = $('[data-toggle="0"][aria-expanded="false"]'); if (t) { t.click(); await settle(); } };

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear();
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => {} } });
});

describe('"never powered up"', () => {
  const batch: State = { ...medicham, catchDays: 3, fresh: true };
  it('lasts no longer in a copy of the setup', async () => {
    const list = own(batch), said = Date.now() - 11 * HOUR;
    localStorage.setItem('ivsieve-fresh-ok', JSON.stringify({ [list.current]: said }));
    await open();
    await click('#setup-save');
    const id = saved().setups.find((x) => x.id !== list.current)!.id;
    expect($<HTMLInputElement>('#o-fresh').checked).toBe(true);
    expect(JSON.parse(localStorage.getItem('ivsieve-fresh-ok')!)[id]).toBe(said);
  });
});

describe('"You changed what to keep since you copied"', () => {
  it('is not said after a reload, whatever the order things were switched on in', async () => {
    own(medicham);
    await open();
    await click(`#keep [data-guard-on="${BUILT}"]`);
    await click(`#keep [data-guard-on="${TRADED}"]`);
    await copy();
    const was = pieces();
    expect($('.copied')).not.toBeNull();
    await open();
    expect(pieces()).toEqual(was);
    expect(changed()).toBe(false);
    expect($('.copied')).not.toBeNull();
  });
  it('is said after a first visit\'s copy, and kept apart for a link and the setup it is shown over', async () => {
    await open();
    await copy();
    await set('[data-k="topN"]', '300'); // the first change makes the example a setup
    expect(changed()).toBe(true);
    await copy();
    expect(changed()).toBe(false);
    await open(`#s=${encodeState({ ...example(), targets: [{ ...example().targets[0], rules: [{ ...rule('great'), topN: '20' }] }] })}`);
    expect($('.shared-note')).not.toBeNull();
    expect(changed()).toBe(false);
    await copy();
    await click('#shared-back');
    expect($<HTMLInputElement>('[data-k="topN"]').value).toBe('300');
    expect(changed()).toBe(false);
  });
});

describe('what another tab did', () => {
  it('shows at once in the warning about another setup, and goes when it no longer holds', async () => {
    const list = own(medicham), two = addSetup(list, { ...example(), targets: [card('azumarill')] }, 'Two').store;
    localStorage.setItem('ivsieve-setups', serialize({ ...two, current: list.current }));
    await open();
    expect($('#clash')).toBeNull();
    const change = (over: object) => serialize({ ...two, current: list.current, setups: two.setups.map((x) => (x.id === list.current ? x : { ...x, state: { ...medicham, targets: [card('medicham', { ...rule('great'), ...over })] } })) });
    await elsewhere('ivsieve-setups', change({ topN: '300' }));
    expect($('#clash')).not.toBeNull();
    await elsewhere('ivsieve-setups', change({ topN: '50' }));
    expect($('#clash')).toBeNull();
  });
  it.each([
    ['another evolution of the same Pokémon', 'flareon', card('jolteon'), 'add its rules for Jolteon (Great: top 100). These strings will then also select Jolteon, except those keepers.'],
    ['another evolution, for another league', 'flareon', card('jolteon', rule('ultra')), 'add its rules for Jolteon (Ultra: top 100). These strings will then also select Jolteon, except those keepers.'],
    ['another league', 'flareon', card('flareon', rule('ultra')), 'add its rules for Flareon (Ultra: top 100).'],
  ])('shows in a warning that says how to protect both: %s', async (_, here, there, how) => {
    const list = own({ ...example(), targets: [card(here)] }), two = addSetup(list, { ...example(), targets: [there] }, 'Two').store;
    localStorage.setItem('ivsieve-setups', serialize({ ...two, current: list.current }));
    await open();
    expect($('#clash').textContent).toMatch(/^Your setup “Two” \((Jolteon|Flareon)\) also keeps some of these Pokémon, and these strings don't protect its keepers\.$/);
    expect($('#clash-fix').textContent).toBe(`To protect them too, ${how}`);
    const other = [...document.querySelectorAll('#result .warn')].find((p) => p.textContent!.startsWith("Eevee's best"))!; // it doesn't name Jolteon a second time
    expect(other.textContent).toContain(there.species === 'jolteon' ? '6 of its other evolutions' : 'its 7 other evolutions');
    expect(other.querySelector('button')!.dataset.evoAdd!.includes('jolteon')).toBe(there.species !== 'jolteon');
  });
  it('turns on what to keep when that is all the setups differ in', async () => {
    const list = own({ ...medicham, keepHundo: false }), two = addSetup(list, medicham, 'Two').store;
    localStorage.setItem('ivsieve-setups', serialize({ ...two, current: list.current }));
    await open();
    expect($('#clash-fix').textContent).toBe('To protect them too, turn on Hundos for every species here.');
    await click('#protect-too');
    expect($('#clash')).toBeNull();
    expect(saved().setups.map((x) => x.state.keepHundo)).toEqual([true, true]);
  });
  it('protects both with one tap, says what is still open, and can be undone', async () => {
    const list = own({ ...example(), targets: [card('poliwrath')] }), two = addSetup(list, { ...example(), targets: [card('politoed'), card('poliwrath', rule('ultra'))] }, 'Two').store;
    localStorage.setItem('ivsieve-setups', serialize({ ...two, current: list.current }));
    await open();
    const was = pieces();
    await click('#protect-too');
    expect($('#clash')).toBeNull();
    expect(saved().setups[0].state.targets.map((t) => [t.species, t.rules.map((r) => r.league)])).toEqual([['poliwrath', ['great', 'ultra']], ['politoed', ['great']]]);
    expect(saved().setups[1].state).toEqual(two.setups[1].state);
    expect($('#toast span').textContent).toBe("This setup now protects them too. “Two” hasn't changed: its strings can still select keepers from this one.");
    await click('#undo');
    expect($('#clash')).not.toBeNull();
    expect(pieces()).toEqual(was);
  });
  it('has no button where the rules would not fit', async () => {
    const full = { ...card('medicham'), rules: Array.from({ length: MAX_RULES }, (_, i) => ({ ...rule('great'), topN: String(i + 1) })) };
    const list = own({ ...example(), targets: [full] }), two = addSetup(list, { ...example(), targets: [card('medicham', rule('ultra'))] }, 'Two').store;
    localStorage.setItem('ivsieve-setups', serialize({ ...two, current: list.current }));
    await open();
    expect($('#protect-too')).toBeNull();
    expect($('#clash').textContent).toMatch(/There's no room here for all its rules\. To protect them too, put everything you keep for Medicham in one setup\.$/);
  });
  it('gives the strings here once the words are checked there', async () => {
    own({ ...medicham, lang: 'french' });
    await open();
    expect(pieces()).toEqual([]);
    await elsewhere('ivsieve-words', JSON.stringify({ french: Object.fromEntries(Object.entries(LANGUAGES.french.terms).map(([w, as]) => [w, { as, s: 'ok' }])) }));
    expect(pieces().length).toBeGreaterThan(0);
    expect(pieces()[0]).toContain(translate('@3move', 'french'));
    expect(pieces()[0]).not.toContain('@3move');
  });
  it('leaves a second first visit with a setup named after its species', async () => {
    await open();
    await elsewhere('ivsieve-setups', serialize(fresh({ ...example(), targets: [card('umbreon')] }, 'Umbreon')));
    await set('[data-k="topN"]', '40');
    expect(saved().setups.map((x) => x.name)).not.toContain('My setup');
  });
});

describe('the IV checker', () => {
  it('counts the stars the strings keep', async () => {
    own(medicham);
    await open();
    const check = async () => { for (const [j, v] of ['15', '14', '13'].entries()) type($(`[data-iv="0-${j}"]`), v); await settle(); return $('[data-ivout="0"]').textContent; };
    expect(await check()).toMatch(/The strings select it for transfer\./);
    await click('#keep [data-stars]');
    expect(pieces()[0]).toContain('!3*');
    expect(await check()).toMatch(/The strings don't select it/);
  });
});

describe('the note under the species box', () => {
  it('goes with the species it names', async () => {
    own({ ...example(), targets: [card('ralts')] });
    await open();
    const box = $<HTMLInputElement>('#sp-0');
    box.focus();
    type(box, 'Foo');
    box.blur();
    await settle();
    expect($('#shint-0').textContent).toContain('still using Ralts');
    expect($('#shint-0').classList.contains('warn')).toBe(true);
    await click('[data-evo-to^="0|gardevoir"]');
    expect($('#shint-0').textContent).toBe('');
    expect($('#shint-0').classList.contains('warn')).toBe(false);
  });
  it('counts the other species as they are now', async () => {
    own({ ...example(), targets: [card('ralts')] });
    await open();
    await click('[data-evo-all="0"]');
    await openCard();
    type($<HTMLInputElement>('#sp-0'), 'Medicham');
    $('[data-pick]').click();
    await settle();
    for (let left = $$('.card').length - 1; left > 0; left--) {
      expect($('#shint-0').textContent).toContain(`still sorting ${left} other species`);
      await click('[data-del="1"]');
    }
    expect($('#shint-0').textContent).toBe('');
  });
});

describe('Undo', () => {
  it('leaves what a card remembers of its other species', async () => {
    own({ ...example(), targets: [card('medicham', rule('great'), { ...rule('ultra'), topAtkMin: '100' })] });
    await open();
    await set('#sp-0', 'Azumarill');
    await click('[data-addrule="0"][data-league="great"]');
    await click('#undo');
    await set('#sp-0', 'Medicham');
    expect($$<HTMLInputElement>('[data-k="topAtkMin"]').map((x) => x.value)).toContain('100');
  });
});

describe('what depends on the species', () => {
  it('is there from the first draw: the advice about Mega Evolved', async () => {
    own({ ...example(), targets: [card('swampert')] });
    await open();
    expect($('.guards-box').textContent).toContain('Turn off Mega Evolved only if');
    await set('#sp-0', 'Azumarill');
    expect($('.guards-box').textContent).not.toContain('Turn off Mega Evolved only if');
  });
  it('is said of a link with a species this page does not know, without repeating what the link says', async () => {
    await open(`#s=${encodeState({ ...example(), targets: [card('fakemon'), card('medicham')] })}`);
    expect($('.shared-note').textContent).toContain("One species in this link isn't in our data, so its card is blank.");
    expect($('.shared-note').textContent).not.toContain('fakemon');
  });
});

describe('the attack types', () => {
  it('say "no second charged attack" in English too, never the placeholder the game happens to match', async () => {
    own(medicham);
    await open();
    expect(pieces().length).toBeGreaterThan(0);
    for (const p of pieces()) {
      for (const t of TYPES) expect(p.split('&')).toContain(`!@3${t}`);
      expect(p).not.toContain('move');
    }
    expect($('#result').textContent).not.toContain('Written with your word fixes'); // plain English: nothing to say about words
    expect($('.lang-note')).toBeNull();
  });
  it('are checked with one search, and marked together after a yes', async () => {
    own({ ...medicham, lang: 'german' });
    await open();
    await openWords();
    const all = $('#word-panel .w-once');
    expect(all.querySelector('code')!.textContent).toBe(translate(TYPES_AT_ONCE, 'german'));
    let copied = '';
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => { copied = t; } } });
    all.querySelector('button')!.click();
    await pause(80);
    expect(copied).toBe(translate(TYPES_AT_ONCE, 'german'));
    $('[data-wall="Types"]').click();
    $('[data-wall-yes="Types"]').click();
    await settle();
    const words = JSON.parse(localStorage.getItem('ivsieve-words')!).german;
    for (const t of TYPES) expect(words[t]?.s, t).toBe('ok');
    expect(wordsToAsk({ ...medicham }).filter((w) => !words[w]).length).toBeGreaterThan(0); // the other words wait for their own check
    expect(pieces()).toEqual([]);
  });
});

describe('a page that was never changed', () => {
  it('is not taken for a link after another tab saved a setup', async () => {
    await open();
    own(medicham);
    await open(location.hash);
    expect($('.shared-note')).toBeNull();
    expect($<HTMLInputElement>('#sp-0').value).toBe('Medicham');
  });
  it('while the same settings from someone else still are a link', async () => {
    own(medicham);
    await open(`#s=${encodeState(example())}`);
    expect($('.shared-note')).not.toBeNull();
  });
});

describe('Undo', () => {
  const two: State = { ...example(), targets: [card('umbreon'), card('medicham')] };
  it('stays while what is typed changes nothing yet, and ends with the first change', async () => {
    own(two);
    await open();
    await click('[data-del="1"]');
    const box = $<HTMLInputElement>('#sp-0');
    type(box, 'L');
    await settle();
    expect($('#toast').hidden).toBe(false);
    type(box, 'Lanturn');
    await settle();
    expect($('#toast').hidden).toBe(true);
  });
});

describe('a species box just picked in', () => {
  it('never selects what was typed right after a tap', async () => {
    own(medicham);
    await open(); await openCard();
    const box = $<HTMLInputElement>('#sp-0');
    box.focus();
    type(box, 'Umbreon');
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await settle();
    box.click();
    type(box, 'L'); box.setSelectionRange(1, 1);
    await pause(20);
    expect([box.selectionStart, box.selectionEnd]).toEqual([1, 1]);
  });
});

describe('own search terms', () => {
  it('that turn a protection around are asked about, and used as typed once the player says so', async () => {
    own(medicham);
    await open();
    await set('#o-extra', '!@3move');
    expect(pieces()).toEqual([]);
    expect($('#result').textContent).toContain('would select only those');
    await click('[data-only-out="!@3move"]');
    expect($<HTMLInputElement>('#o-extra').value).toBe('@3move');
    expect(pieces().length).toBeGreaterThan(0);
    await set('#o-extra', '!buddy0');
    await click('[data-only-ok="!buddy0"]');
    expect(pieces().every((x) => x.endsWith('&!buddy0'))).toBe(true);
  });
  it('are said to be as typed only when they are', async () => {
    own(medicham);
    await open();
    await set('#o-extra', '!hatched&@3move');
    const said = () => $$('#result .hint').map((x) => x.textContent!).find((x) => x.includes('Your own search terms'))!;
    expect(said()).not.toContain('as you typed them');
    expect(said()).toContain('“@3move” is written as “!@3normal&');
    expect(said()).not.toContain('“!hatched” is written');
    await set('#o-extra', '!hatched');
    expect(said()).toContain('(!hatched) are added as you typed them');
  });
});

describe('another tab', () => {
  const two = () => {
    const a = own(medicham, 'Medicham'), b = addSetup(a, { ...example(), targets: [card('lanturn')] }, 'Lanturn');
    const list = { ...b.store, current: a.current };
    localStorage.setItem('ivsieve-setups', serialize(list));
    return { list, id: a.current, other: b.id };
  };
  const full = (list: Store): Store => ({ ...list, setups: [...list.setups, ...Array.from({ length: MAX_SETUPS - list.setups.length }, (_, i) => ({ id: `x${i}`, name: `Extra ${i}`, state: example() }))] });
  it('chose a game language: Undo here leaves it', async () => {
    own({ ...example(), targets: [card('medicham'), card('lanturn')] });
    await open();
    await click('[data-del="1"]');
    await elsewhere('ivsieve-lang', JSON.stringify({ lang: 'german', words: {}, chosen: true }));
    expect($<HTMLSelectElement>('#o-lang').value).toBe('german');
    await click('#undo');
    expect(saved().setups[0].state.targets).toHaveLength(2);
    expect($<HTMLSelectElement>('#o-lang').value).toBe('german');
    expect(JSON.parse(localStorage.getItem('ivsieve-lang')!).lang).toBe('german');
  });
  it('deleted the open setup, then brought it back: the note goes', async () => {
    const { list, id, other } = two();
    await open();
    await openCard();
    await elsewhere('ivsieve-setups', serialize({ ...list, current: other, setups: list.setups.filter((x) => x.id !== id) }));
    expect(note()).toContain('was deleted in another tab');
    await elsewhere('ivsieve-setups', serialize(list));
    expect(note()).toBe('');
    await set('[data-k="topN"]', '55');
    expect(saved().setups.map((x) => x.name)).toEqual(['Medicham', 'Lanturn']);
    expect(saved().setups[0].state.targets[0].rules[0].topN).toBe('55');
  });
  it('deleted it and filled the list: never says it is saved, offers a link, and saves it once there is room', async () => {
    const { list, id, other } = two();
    await open();
    await openCard();
    const gone = full({ ...list, current: other, setups: list.setups.filter((x) => x.id !== id) });
    await elsewhere('ivsieve-setups', serialize(gone));
    expect(note()).toContain('but not saved. You have 100 setups');
    expect($('#deleted-keep')).toBeNull();
    expect($('#share-full')).not.toBeNull();
    await set('[data-k="topN"]', '55');
    expect(note()).toContain('but not saved');
    expect(localStorage.getItem('ivsieve-setups')).not.toContain('"topN":"55"');
    await elsewhere('ivsieve-setups', serialize({ ...gone, setups: gone.setups.slice(0, -1) }));
    await click('#deleted-keep');
    expect(note()).toBe('');
    expect(saved().setups.at(-1)!.state.targets[0].rules[0].topN).toBe('55');
  });
  it('chose a theme, or answered a question: this one follows', async () => {
    own({ ...example(), targets: [card('ralts')] });
    await open();
    expect(pieces()).toHaveLength(0);
    await elsewhere('ivsieve-theme', 'dark');
    expect([document.documentElement.dataset.theme, $<HTMLSelectElement>('#theme').value]).toEqual(['dark', 'dark']);
    await elsewhere('ivsieve-under-cap-ok', JSON.stringify(['ralts|great']));
    expect(pieces().length).toBeGreaterThan(0);
  });
  it('has nothing to do with a link opened when the list is full: a link keeps it, with the changes made to it', async () => {
    localStorage.setItem('ivsieve-setups', serialize(full(two().list)));
    await open(`#s=${encodeState({ ...example(), targets: [card('skarmory')] })}`);
    await openCard();
    expect(note()).toContain('copy a link to it, delete a setup');
    expect($('#shared-keep')).toBeNull();
    await set('[data-k="topN"]', '44');
    expect($('#share-full')).not.toBeNull();
    expect(decodeState(location.hash.slice(3)).targets[0].rules[0].topN).toBe('44');
    expect(saved().setups).toHaveLength(MAX_SETUPS);
  });
});

describe('a change made just before', () => {
  it('leaving the page, hiding it or opening another setup is saved', async () => {
    const a = own(medicham, 'Medicham'), b = addSetup(a, { ...example(), targets: [card('lanturn')] }, 'Lanturn');
    localStorage.setItem('ivsieve-setups', serialize({ ...b.store, current: a.current }));
    await open();
    await openCard();
    const topN = () => saved().setups[0].state.targets[0].rules[0].topN;
    type($('[data-k="topN"]'), '61');
    const was = location.hash;
    window.dispatchEvent(new Event('pagehide'));
    expect([topN(), location.hash]).toEqual(['61', was]);
    await open(was); // a reload brings back the address from before the change: it is still this setup
    expect(note()).toBe('');
    await openCard();
    expect($<HTMLInputElement>('[data-k="topN"]').value).toBe('61');
    type($('[data-k="topN"]'), '62');
    const see = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    see.mockRestore();
    expect(topN()).toBe('62');
    type($('[data-k="topN"]'), '63');
    type($<HTMLSelectElement>('#setup-pick'), b.id);
    await settle();
    expect(topN()).toBe('63');
  });
  it('opening a link over it is saved, and the link still opens', async () => {
    own(medicham);
    await open();
    await openCard();
    type($('[data-k="topN"]'), '64');
    const link = `#s=${encodeState({ ...example(), targets: [card('skarmory')] })}`;
    history.replaceState(null, '', `/${link}`);
    window.dispatchEvent(new Event('pagehide'));
    await settle();
    expect(location.hash).toBe(link);
    expect(saved().setups[0].state.targets[0].rules[0].topN).toBe('64');
  });
});

describe('setup names after a link in another language', () => {
  it('come back in the language of the player, with the settings', async () => {
    const a = own({ ...example(), targets: [card('dragonite')] }, 'Dragonite'), b = addSetup(a, medicham, 'Medicham');
    localStorage.setItem('ivsieve-setups', serialize(b.store));
    localStorage.setItem('ivsieve-lang', JSON.stringify({ lang: 'english', words: {}, chosen: true }));
    await open(`#s=${encodeState({ ...example(), targets: [card('lanturn')], lang: 'german' })}`);
    const names = () => saved().setups.map((x) => x.name);
    await click('#link-lang');
    await vi.waitFor(() => expect(names()).toEqual(['Dragoran', 'Meditalis']), { timeout: 5000 });
    await click('#shared-back');
    expect(names()).toEqual(['Dragonite', 'Medicham']);
  });
});

describe('the breakdown of the keeper IVs', () => {
  it('counts ties apart from the top list, also with several species', async () => {
    own({ ...example(), targets: [card('registeel'), card('medicham')] });
    await open();
    const rows = $$('.why-count li').map((x) => x.textContent);
    const at = rows.indexOf('100 more for Medicham: Great top 100');
    expect(at).toBeGreaterThan(0);
    expect(rows[at + 1]).toBe('1 more tied for 100th place');
  });
});
