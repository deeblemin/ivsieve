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
    expect($('#result .checked').textContent).toContain('at any level from 1 to 51');
    tick($('#o-fresh'), true);
    await settle();
    expect($('#ask-fresh')).toBeNull();
    expect($('.piece').textContent).toContain('never powered up'); // said where the string is copied
    expect($('.piece').textContent).toMatch(/You can save it in the game to use again, but be careful: once you power one up, this can transfer it, even if it's a keeper\. Favorite it before/);
  });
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
  });
  it('stops a copy from a page left open, and says so where the player looks', async () => {
    const list = fresh(batch, 'Event');
    localStorage.setItem('ivsieve-setups', serialize(list));
    localStorage.setItem('ivsieve-fresh-ok', JSON.stringify({ [list.current]: Date.now() - HOUR }));
    await open();
    localStorage.setItem('ivsieve-fresh-ok', JSON.stringify({ [list.current]: Date.now() - 13 * HOUR }));
    const shown = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {});
    $('[data-copy]').click();
    await settle();
    expect($('#ask-fresh-here').textContent).toMatch(/^Not copied yet\. Last time, you said none of your catches had been powered up\./);
    expect(shown.mock.instances).toContain($('#ask-fresh-here'));
    shown.mockRestore();
    window.dispatchEvent(new StorageEvent('storage', { key: 'ivsieve-setups' })); // drawn again, as it is a moment later in a browser
    expect($('#ask-fresh-here').textContent).toMatch(/^Not copied yet\./);
    $('[data-copy]').click(); // "If not, just copy"
    await settle();
    expect($('#ask-fresh-here').textContent).toMatch(/^Last time, /);
    $('#fresh-yes').click();
    await settle();
    expect($('#ask-fresh-here')).toBeNull();
    expect($('.piece').textContent).toContain('never powered up');
  });
  it('is asked again, not carried on, when anything is changed after it ran out', async () => {
    const list = fresh(batch, 'Event');
    localStorage.setItem('ivsieve-setups', serialize(list));
    localStorage.setItem('ivsieve-fresh-ok', JSON.stringify({ [list.current]: Date.now() - HOUR }));
    await open();
    localStorage.setItem('ivsieve-fresh-ok', JSON.stringify({ [list.current]: Date.now() - 13 * HOUR }));
    type($<HTMLInputElement>('[data-k="topN"]'), '40');
    await settle();
    expect($<HTMLInputElement>('#o-fresh').checked).toBe(false);
    expect($('#ask-fresh')).not.toBeNull();
    expect($('.piece').textContent).not.toContain('never powered up');
    expect(saved().setups[0].state.targets[0].rules[0].topN).toBe('40'); // the change itself is kept
  });
  it('said about a link stays with the setup the link becomes, not the one it was opened over', async () => {
    const list = fresh(batch, 'Event');
    localStorage.setItem('ivsieve-setups', serialize(list));
    await open(`#s=${encodeState({ ...example(), catchDays: 3, keepNundo: false })}`);
    expect($('.shared-note')).not.toBeNull();
    tick($('#o-fresh'), true);
    await settle();
    const now = saved();
    expect(now.setups).toHaveLength(2);
    expect($<HTMLInputElement>('#o-fresh').checked).toBe(true);
    expect(Object.keys(JSON.parse(localStorage.getItem('ivsieve-fresh-ok')!))).toEqual([now.setups.find((x) => x.id !== list.current)!.id]);
  });
  it('holds for this visit where nothing can be saved', async () => {
    const put = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('QuotaExceededError'); });
    try {
      await open();
      tick($<HTMLInputElement>('input[name=kind][value=picked]'), true); // nothing can be kept, so it starts as for anyone new
      await settle();
      type($<HTMLInputElement>('#o-days'), '2');
      await settle();
      tick($('#o-fresh'), true);
      await settle();
      type($<HTMLInputElement>('[data-k="topN"]'), '40');
      await settle();
      expect($<HTMLInputElement>('#o-fresh').checked).toBe(true);
    } finally { put.mockRestore(); }
  });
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
  });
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
  });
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
  });
  it('leaves the new language alone even when the news of it is late', async () => {
    await open();
    localStorage.setItem('ivsieve-lang', spanish());
    type($<HTMLInputElement>('[data-k="topN"]'), '70');
    await settle();
    expect(JSON.parse(localStorage.getItem('ivsieve-lang')!).lang).toBe('spanish');
  });
  it('has working strings after the word check changes in another tab', async () => {
    await open();
    expect(pieces().length).toBeGreaterThan(0);
    await elsewhere('ivsieve-words', JSON.stringify({ english: { shiny: { word: 'shiny', answer: 'ok' } } }));
    expect($$('[data-copy]').every((b) => b.getAttribute('aria-disabled') !== 'true')).toBe(true);
  });
});

describe('storage that fills up', () => {
  it('a reload reads the changes that could not be saved from the address', async () => {
    await open();
    type($<HTMLInputElement>('[data-k="topN"]'), '80');
    await settle();
    // Only the setups no longer fit: the tab's own small notes still do.
    const real = Storage.prototype.setItem;
    const put = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k: string, v: string) { if (k === 'ivsieve-setups') throw new Error('QuotaExceededError'); real.call(this, k, v); });
    try {
      type($<HTMLInputElement>('[data-k="topN"]'), '70');
      await settle();
      expect(saved().setups[0].state.targets[0].rules[0].topN).toBe('80');
      await open(location.hash);
      expect($<HTMLInputElement>('[data-k="topN"]').value).toBe('70');
    } finally { put.mockRestore(); }
  });
  it('says that settings are not being saved', async () => {
    await open();
    const put = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('QuotaExceededError'); });
    type($<HTMLInputElement>('[data-k="topN"]'), '70');
    await settle();
    expect($('#setup-bar').textContent).toContain("This browser isn't saving settings");
    put.mockRestore();
    type($<HTMLInputElement>('[data-k="topN"]'), '60');
    await settle();
    expect($('#opts').textContent).not.toContain("This browser isn't saving settings");
  });
});
