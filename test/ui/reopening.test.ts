// @vitest-environment jsdom
/** Opening the page again, on this device or in another tab: what was true of an earlier batch, or was changed since, isn't assumed. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { $, $$, pieces, reopen as open, settle, tick, type } from './setup';
import { encodeState, example, type State } from '../../src/app/state';
import { fresh, serialize, type Store } from '../../src/app/setups';

const saved = (): Store => JSON.parse(localStorage.getItem('ivsieve-setups')!);
const elsewhere = async (key: string, value: string) => { localStorage.setItem(key, value); window.dispatchEvent(new StorageEvent('storage', { key })); await settle(); };
const HOUR = 3600_000;

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });

describe('"never powered up"', () => {
  const batch: State = { ...example(), catchDays: 7, fresh: true };
  it('is asked again when a setup saved with it is opened for a later batch', async () => {
    localStorage.setItem('ivsieve-setups', serialize(fresh(batch, 'Event')));
    await open();
    expect($<HTMLInputElement>('#o-fresh').checked).toBe(false);
    expect($('#ask-fresh').textContent).toContain('tick it again');
    expect($('#result .ok').textContent).toContain('at any level from 1 to 51');
    tick($('#o-fresh'), true);
    await settle();
    expect($('#ask-fresh')).toBeNull();
    expect($('.piece').textContent).toContain('never powered up'); // said where the string is copied
  }, 30_000);
  it('holds for a while, so going to the game and back does not lose it, then is asked again', async () => {
    const list = fresh(batch, 'Event');
    localStorage.setItem('ivsieve-setups', serialize(list));
    localStorage.setItem('ivsieve-fresh-ok', JSON.stringify({ [list.current]: Date.now() - HOUR }));
    await open();
    expect($<HTMLInputElement>('#o-fresh').checked).toBe(true);
    localStorage.setItem('ivsieve-fresh-ok', JSON.stringify({ [list.current]: Date.now() - 13 * HOUR }));
    document.dispatchEvent(new Event('visibilitychange')); // back to the tab the next day
    await settle();
    expect($<HTMLInputElement>('#o-fresh').checked).toBe(false);
    expect($('#ask-fresh')).not.toBeNull();
  }, 30_000);
});

describe("the page's own address", () => {
  it('opens the setup as it is now after a reload, even if another tab changed it since', async () => {
    await open();
    type($<HTMLInputElement>('[data-k="topN"]'), '80');
    await settle();
    const address = location.hash;
    const s = saved();
    s.setups[0].state.targets[0].rules[0].topN = '50';
    localStorage.setItem('ivsieve-setups', JSON.stringify(s));
    await open(address);
    expect($('.shared-note')).toBeNull();
    expect($<HTMLInputElement>('[data-k="topN"]').value).toBe('50');
  }, 30_000);
  it('from an old bookmark, says it is an earlier version of that setup', async () => {
    await open();
    type($<HTMLInputElement>('[data-k="topN"]'), '80');
    await settle();
    const address = location.hash;
    type($<HTMLInputElement>('[data-k="topN"]'), '50');
    await settle();
    sessionStorage.clear(); // another visit
    await open(address);
    expect($('.shared-note').textContent).toContain('This address has earlier settings of your setup “Azumarill”.');
    expect(saved().setups).toHaveLength(1);
    sessionStorage.clear();
    await open(`#s=${encodeState({ ...example(), keepNundo: false })}`);
    expect($('.shared-note').textContent).toContain('You opened settings from a link.');
  }, 30_000);
});

describe('a tab left open', () => {
  const spanish = (words: object = {}) => JSON.stringify({ lang: 'spanish', words, chosen: true, fixes: { spanish: words } });
  it('follows a game language chosen in another tab, and an edit there never puts the old one back', async () => {
    await open();
    type($<HTMLInputElement>('[data-k="topN"]'), '80');
    await settle();
    await elsewhere('ivsieve-lang', spanish({ shiny: 'brillante' }));
    expect($<HTMLSelectElement>('#o-lang').value).toBe('spanish');
    type($<HTMLInputElement>('[data-k="topN"]'), '70');
    await settle();
    expect(JSON.parse(localStorage.getItem('ivsieve-lang')!)).toMatchObject({ lang: 'spanish', words: { shiny: 'brillante' } });
  }, 30_000);
  it('leaves the new language alone even when the news of it is late', async () => {
    await open();
    localStorage.setItem('ivsieve-lang', spanish());
    type($<HTMLInputElement>('[data-k="topN"]'), '70');
    await settle();
    expect(JSON.parse(localStorage.getItem('ivsieve-lang')!).lang).toBe('spanish');
  }, 30_000);
  it('has working strings after the word check changes in another tab', async () => {
    await open();
    expect(pieces().length).toBeGreaterThan(0);
    await elsewhere('ivsieve-words', JSON.stringify({ english: { shiny: { word: 'shiny', answer: 'ok' } } }));
    expect($$('[data-copy]').every((b) => b.getAttribute('aria-disabled') !== 'true')).toBe(true);
  }, 30_000);
});

describe('storage that fills up', () => {
  it('says that settings are not being saved', async () => {
    await open();
    const put = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('QuotaExceededError'); });
    type($<HTMLInputElement>('[data-k="topN"]'), '70');
    await settle();
    expect($('#opts').textContent).toContain("This browser isn't saving settings");
    put.mockRestore();
    type($<HTMLInputElement>('[data-k="topN"]'), '60');
    await settle();
    expect($('#opts').textContent).not.toContain("This browser isn't saving settings");
  }, 30_000);
});
