// @vitest-environment jsdom
/** A page left right after a change saves what it would have a moment later; and what the page has to say is always on screen,
 * true of the settings as they are now. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { $, openWords, pieces, reopen as open, settle, tick, type } from './setup';
import { decodeState, linksIn, encodeState, example, keepsStars, rule, type State } from '../../src/app/state';
import { longLink } from '../../src/app/zip';
import { MAX_SETUPS, addSetup, fresh, serialize, type Store } from '../../src/app/setups';

let loads = true;
type Names = typeof import('../../src/app/localNames');
vi.mock('../../src/app/localNames', () => ({
  // The real one of the page that is open now: each reopening has its own.
  loadNames: async (l: string) => (loads ? (await vi.importActual<Names>('../../src/app/localNames')).loadNames(l) : Promise.reject(new Error('offline'))),
}));

const saved = (): Store => JSON.parse(localStorage.getItem('ivsieve-setups')!);
const one = (species: string): State => ({ ...example(), targets: [{ species, family: true, rules: [rule('great')] }] });
const own = (st: State, name = 'Mine') => { const list = fresh(st, name); localStorage.setItem('ivsieve-setups', serialize(list)); return list; };
const elsewhere = async (key: string, value: string) => { localStorage.setItem(key, value); window.dispatchEvent(new StorageEvent('storage', { key })); await settle(); };
const click = async (s: string) => { $<HTMLButtonElement>(s).click(); await settle(); };
const result = () => $('#result').textContent!;
const note = () => $('.shared-note')?.textContent ?? '';
const speaking = (lang: string, words = {}) => JSON.stringify({ lang, words, chosen: true });
const refuseCopies = () => {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new Error('denied'); } } });
  (document as unknown as { execCommand: () => boolean }).execCommand = () => false;
};

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); loads = true; });

describe('leaving right after a change', () => {
  it('never carries "never powered up" on to more days', async () => {
    const list = own({ ...one('medicham'), catchDays: 1, fresh: true });
    localStorage.setItem('ivsieve-fresh-ok', JSON.stringify({ [list.current]: Date.now() }));
    await open();
    expect($<HTMLInputElement>('#o-fresh').checked).toBe(true);
    type($('#o-days'), '30');
    const was = location.hash;
    window.dispatchEvent(new Event('pagehide'));
    expect(saved().setups[0].state).toMatchObject({ catchDays: 30, fresh: false });
    await open(was);
    expect([$<HTMLInputElement>('#o-days').value, $<HTMLInputElement>('#o-fresh').checked]).toEqual(['30', false]);
  }, 60_000);
  it('keeps a change to a link, which stays someone else\'s link', async () => {
    own(one('medicham'));
    const link = `#s=${encodeState({ ...one('lanturn'), catchDays: 3 })}`;
    await open(link);
    type($('#o-days'), '9');
    window.dispatchEvent(new Event('pagehide'));
    expect(saved().setups.map((x) => x.state.catchDays)).toEqual([0, 9]);
    await open(link); // the reload: the setup it was saved as
    expect($<HTMLInputElement>('#o-days').value).toBe('9');
    expect(note()).not.toContain('from a link');
    await open(link); // the same link, opened again
    expect($<HTMLInputElement>('#o-days').value).toBe('3');
    expect(note()).toContain('You opened settings from a link.');
  }, 60_000);
});

describe('a word that can\'t be used', () => {
  const bad = async (word: string) => {
    await openWords();
    tick($<HTMLInputElement>('[data-wans="shiny"][value="wrong"]'), true);
    await settle();
    type($<HTMLInputElement>('[data-word="shiny"]'), word);
    await settle();
  };
  it('says why beside the strings too, and holds them only while it is there', async () => {
    own(one('medicham'));
    await open();
    await bad('lucky');
    expect(result()).toContain('the word for shiny: “lucky” is already the word for');
    await click('#words-done');
    expect(result()).not.toContain('the word for shiny: “lucky”');
    await openWords();
    tick($<HTMLInputElement>('[data-wans="shiny"][value="ok"]'), true);
    await settle();
    expect(pieces().length).toBeGreaterThan(0);
  }, 60_000);
  it('goes when the word in use is marked as working', async () => {
    own(one('medicham'));
    await open();
    await bad('shiny1');
    expect(result()).toContain('the word for shiny: letters only');
    tick($<HTMLInputElement>('[data-wans="shiny"][value="ok"]'), true);
    await settle();
    expect($<HTMLInputElement>('[data-word="shiny"]').value).toBe('');
    expect(pieces().length).toBeGreaterThan(0);
  }, 60_000);
});

describe('what couldn\'t be done', () => {
  it('"3 stars or better" always fits beside the player\'s own terms, and is still on after a reload', async () => {
    own({ ...one('medicham'), extraGuards: `!${'a'.repeat(499)}` });
    await open();
    tick($<HTMLInputElement>('[data-stars]'), true);
    await settle();
    expect($<HTMLInputElement>('[data-stars]').checked).toBe(true);
    expect($<HTMLInputElement>('#o-extra').value).toHaveLength(500);
    expect($('#o-extra').getAttribute('aria-invalid')).not.toBe('true');
    expect(pieces().every((p) => p.includes('!3*&!4*') && p.length <= 5000)).toBe(true);
    await open(location.hash);
    expect($<HTMLInputElement>('[data-stars]').checked).toBe(true);
    expect(keepsStars(decodeState(location.hash.slice(3)).extraGuards)).toBe(true);
  }, 60_000);
  it('Undo without room for the deleted setup says so on screen', async () => {
    const a = own(one('medicham'), 'Medicham');
    let list: Store = addSetup(a, one('lanturn'), 'Lanturn').store;
    list = { ...list, current: a.current, setups: [...list.setups, ...Array.from({ length: MAX_SETUPS - 2 }, (_, i) => ({ id: `x${i}`, name: `Extra ${i}`, state: example() }))] };
    localStorage.setItem('ivsieve-setups', serialize(list));
    await open();
    await click('#setup-delete');
    const now = saved();
    await elsewhere('ivsieve-setups', serialize({ ...now, setups: [...now.setups, { id: 'new', name: 'New', state: example() }] }));
    await click('#undo');
    expect([$('#toast').hidden, $('#undo').hidden]).toEqual([false, true]);
    expect($('#toast span').textContent).toBe("Can't undo: there's no room to bring back Medicham.");
    await click('#undo-close');
    expect($('#toast').hidden).toBe(true);
  }, 60_000);
  it('a link that can\'t be copied is shown, until the settings change', async () => {
    own(one('medicham'));
    await open();
    refuseCopies();
    await click('#share');
    const box = $<HTMLTextAreaElement>('#toast-text');
    expect([$('#toast').hidden, box.hidden, $('#undo').hidden]).toEqual([false, false, true]);
    const [link] = linksIn(box.value); // the short form, or the long one in the moment before that is ready
    expect(decodeState(link.kind === 'z' ? longLink(link.value) : link.value).targets[0].species).toBe('medicham');
    expect(document.activeElement).toBe(box);
    type($('#o-days'), '4');
    await settle();
    expect($('#toast').hidden).toBe(true);
    await click('[data-canary]');
    expect([$('#toast').hidden, box.value.length]).toEqual([false, 5000]);
  }, 60_000);
  it('a name typed offline, in a language whose names are missing, waits for them', async () => {
    own(one('medicham'));
    localStorage.setItem('ivsieve-lang', speaking('french'));
    loads = false;
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await open();
    if ($('[data-toggle="0"][aria-expanded="false"]')) await click('[data-toggle="0"]');
    const box = () => $<HTMLInputElement>('#sp-0');
    box().focus();
    type(box(), 'Dracolosse');
    await settle();
    expect($('#shint-0').textContent).toContain("The Français names couldn't load, so \"Dracolosse\" can't be looked up yet.");
    box().blur();
    await settle();
    expect($('#shint-0').textContent).toContain("can't be looked up yet");
    online.mockRestore(); loads = true;
    window.dispatchEvent(new Event('online'));
    // The names are a file of their own, which settle() doesn't wait for: on a busy machine it takes a while.
    await vi.waitFor(() => expect([box().value, saved().setups[0].state.targets[0].species, $('#shint-0').textContent]).toEqual(['Dracolosse', 'dragonite', '']), { timeout: 20_000 });
  }, 60_000);
});

describe('the note about a link\'s language', () => {
  const german = { ...one('lanturn'), lang: 'german' };
  const start = async (chosen: string, link: State = german) => { own(one('medicham')); localStorage.setItem('ivsieve-lang', speaking(chosen)); await open(`#s=${encodeState(link)}`); };
  it('follows a language chosen in another tab, or in the picker', async () => {
    await start('english');
    await click('#link-lang');
    expect(note()).toContain('Your game language is now Deutsch');
    await elsewhere('ivsieve-lang', speaking('english'));
    expect(note()).toContain("You're still using your game language, English");
    await click('#link-lang');
    expect($<HTMLSelectElement>('#o-lang').value).toBe('german');
    type($<HTMLSelectElement>('#o-lang'), 'french');
    await settle();
    expect(note()).toContain("You're still using your game language, Français");
    await click('#shared-back');
    expect($<HTMLSelectElement>('#o-lang').value).toBe('french');
  }, 60_000);
  it('has nothing to offer once the player chose the same one', async () => {
    await start('english');
    await elsewhere('ivsieve-lang', speaking('german'));
    expect(note()).toContain('You opened settings from a link.');
    expect($('#link-lang')).toBeNull();
  }, 60_000);
  it('gives the player\'s own word fixes back when another language is chosen', async () => {
    own(one('medicham'));
    localStorage.setItem('ivsieve-lang', JSON.stringify({ lang: 'english', words: {}, chosen: true, fixes: { german: { shiny: 'glitzer' } } }));
    await open(`#s=${encodeState(german)}`);
    await click('#link-lang');
    await click('#link-replace-yes');
    type($<HTMLSelectElement>('#o-lang'), 'english');
    await settle();
    expect(JSON.parse(localStorage.getItem('ivsieve-lang')!)).toMatchObject({ lang: 'english', fixes: { german: { shiny: 'glitzer' } } });
  }, 60_000);
  it('still switches back after a word is fixed in the link\'s language', async () => {
    await start('english');
    await click('#link-lang');
    await openWords();
    tick($<HTMLInputElement>('[data-wans="shiny"][value="wrong"]'), true);
    type($<HTMLInputElement>('[data-word="shiny"]'), 'glitzer');
    await settle();
    await click('#words-done');
    expect(note()).toContain('Switch back to English');
    await click('#shared-back');
    expect($<HTMLSelectElement>('#o-lang').value).toBe('english');
  }, 60_000);
});
