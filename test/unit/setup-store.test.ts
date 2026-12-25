// @vitest-environment jsdom
/** Where setups live on the device: what is read and written, what is kept aside, and what is known for this visit only. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addSetup, fresh, serialize, type Store } from '../../src/app/setups';
import { SCHEMA, example, rule, type State } from '../../src/app/state';

type Page = typeof import('../../src/app/setupStore');
/** The page as just opened: what it knew for the visit only is gone. */
const open = async (): Promise<Page> => { vi.resetModules(); return import('../../src/app/setupStore'); };
let page: Page;
beforeEach(async () => { localStorage.clear(); sessionStorage.clear(); page = await open(); });

const of = (species: string): State => ({ ...example(), targets: [{ species, family: true, rules: [rule('great')] }] });
const two = (): Store => addSetup(fresh(of('medicham'), 'A'), of('lanturn'), 'B').store;
const species = (s: Store | null) => s?.setups.map((x) => x.state.targets[0].species);
const local = () => Object.fromEntries(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)]));
/** Runs with a storage that refuses to save. */
async function whileFull(run: () => unknown) {
  const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });
  try { await run(); } finally { spy.mockRestore(); }
}
/** Runs where even asking for the storage throws, as with cookies blocked. */
async function whileBlocked(run: () => unknown) {
  const spies = (['localStorage', 'sessionStorage'] as const).map((k) => vi.spyOn(window, k, 'get').mockImplementation(() => { throw new DOMException('no', 'SecurityError'); }));
  try { await run(); } finally { for (const s of spies) s.mockRestore(); }
}

describe('the saved list', () => {
  it('is nothing on a new device, and comes back as it was written', () => {
    expect(page.readStore()).toBeNull();
    const s = two();
    expect(page.writeStore(s)).toBe(true);
    expect(page.readStore()).toEqual(s);
  });
  it('stays under the names earlier releases gave it: another name would lose every setup', () => {
    const s = two();
    page.writeStore(s);
    expect(local()).toEqual({ 'ivsieve-setups': serialize(s), ivsieve2: JSON.stringify(s.setups[1].state), 'ivsieve2-written': JSON.stringify(s.setups[1].state) });
    expect(Object.values(page.KEYS)).toEqual(['ivsieve-setups', 'ivsieve2', 'ivsieve-setups-bad', 'ivsieve-tab-setup', 'ivsieve-tip-setups', 'ivsieve2-written', 'ivsieve-tab-address', 'ivsieve-own-addresses', 'ivsieve-fresh-ok']);
  });
  it('takes the single slot only when an older page wrote it since', () => {
    const s = two();
    page.writeStore(s);
    // Another tab of this version saved the list, and not yet the slot: the slot is this version's own, and older.
    localStorage.setItem('ivsieve-setups', serialize({ ...s, setups: s.setups.map((x) => ({ ...x, state: of('registeel') })) }));
    expect(species(page.readStore())).toEqual(['registeel', 'registeel']);
    localStorage.setItem('ivsieve2', JSON.stringify(of('bastiodon')));
    expect(species(page.readStore())).toEqual(['registeel', 'bastiodon']);
  });
  it('is made from the single slot where there is no list', () => {
    localStorage.setItem('ivsieve2', JSON.stringify(of('bastiodon')));
    expect(species(page.readStore())).toEqual(['bastiodon']);
    localStorage.setItem('ivsieve2-written', JSON.stringify(of('bastiodon'))); // ours, and the list is gone: still worth having
    expect(species(page.readStore())).toEqual(['bastiodon']);
  });
  it('is kept aside when it is damaged, and only then', () => {
    page.writeStore(two());
    page.readStore();
    expect(localStorage.getItem('ivsieve-setups-bad')).toBeNull();
    localStorage.setItem('ivsieve-setups', '{"setups":[');
    page.readStore();
    expect(localStorage.getItem('ivsieve-setups-bad')).toBe('{"setups":[');
  });
  it('is kept as it was, once, before a page of another version rewrites it', () => {
    page.writeStore(two());
    page.readStore();
    expect(Object.keys(localStorage).filter((k) => /-v\d+$/.test(k))).toEqual([]);
    for (const v of [SCHEMA - 1, SCHEMA + 1]) {
      const older = JSON.stringify({ ...two(), schema: v });
      localStorage.setItem('ivsieve-setups', older);
      page.readStore();
      expect(localStorage.getItem(`ivsieve-setups-v${v}`)).toBe(older);
      localStorage.setItem('ivsieve-setups', JSON.stringify({ ...fresh(), schema: v }));
      page.readStore();
      expect(localStorage.getItem(`ivsieve-setups-v${v}`)).toBe(older); // the first one stays
    }
  });
  it('says when it couldn\'t be saved, and never throws', async () => {
    expect(page.storageWorks()).toBe(true);
    expect(localStorage).toHaveLength(0); // the try leaves nothing behind
    await whileFull(() => expect([page.storageWorks(), page.writeStore(two())]).toEqual([false, false]));
    // Only the list, or only the slot older pages read, didn't fit.
    const real = Storage.prototype.setItem;
    for (const no of ['ivsieve-setups', 'ivsieve2', 'ivsieve2-written']) {
      const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k, v) { if (k === no) throw new Error('full'); real.call(this, k, v); });
      try { expect(page.writeStore(two()), no).toBe(false); } finally { spy.mockRestore(); }
    }
    await whileBlocked(() => {
      expect([page.storageWorks(), page.writeStore(two()), page.readStore(), page.tabSetup(), page.get('x')]).toEqual([false, false, null, null, null]);
      expect(() => { page.setTabSetup('a'); page.rememberAddress('l', 'a'); page.forgetAddress(); }).not.toThrow();
    });
  });
  it('which setup is open is each tab\'s own', () => {
    page.setTabSetup('a');
    expect([page.tabSetup(), localStorage.length]).toEqual(['a', 0]);
  });
});

describe('the page\'s own addresses', () => {
  it('knows this tab\'s address, and which setup had an earlier one', () => {
    page.rememberAddress('one', 'a');
    page.rememberAddress('two', 'b');
    expect(['one', 'two'].map(page.isTabAddress)).toEqual([false, true]);
    expect(['one', 'two', 'three'].map(page.addressOf)).toEqual(['a', 'b', undefined]);
    page.forgetAddress();
    expect(page.isTabAddress('two')).toBe(false);
    expect(page.addressOf('two')).toBe('b');
    expect(sessionStorage.getItem('ivsieve-tab-address')).toBe('');
  });
  it('gives an address to the last setup that had it, once', () => {
    page.rememberAddress('one', 'a');
    page.rememberAddress('two', 'b');
    page.rememberAddress('one', 'c');
    expect(page.addressOf('one')).toBe('c');
    expect(JSON.parse(localStorage.getItem('ivsieve-own-addresses')!)).toHaveLength(2);
  });
  it('the example\'s address is the tab\'s, but no setup\'s until it is one', () => {
    page.rememberAddress('one', '');
    expect([page.isTabAddress('one'), page.addressOf('one')]).toEqual([true, undefined]);
    page.rememberAddress('one', 'a');
    expect(page.addressOf('one')).toBe('a');
  });
  it('remembers the last 300, and no link itself', () => {
    for (let i = 0; i < 305; i++) page.rememberAddress(`link ${i}`, `s${i}`);
    expect([4, 5, 304].map((i) => page.addressOf(`link ${i}`))).toEqual([undefined, 's5', 's304']);
    expect(localStorage.getItem('ivsieve-own-addresses')).not.toContain('link');
  });
  it('gets over damaged ones', () => {
    for (const bad of ['{', '5', 'null', '{"a":1}', '[5,null,["x"],["x","y","z"]]']) {
      localStorage.setItem('ivsieve-own-addresses', bad);
      expect(page.addressOf('one'), bad).toBeUndefined();
      page.forgetAddress();
      page.rememberAddress('one', 'a');
      expect(page.addressOf('one'), bad).toBe('a');
      expect(JSON.parse(localStorage.getItem('ivsieve-own-addresses')!), bad).toHaveLength(1);
    }
  });
});

describe('"never powered up"', () => {
  const T = 1_000_000_000_000, HALF_DAY = 12 * 3600_000;
  it('holds 12 hours for the setup it was said of, and until it is taken back', () => {
    page.sayFresh('a', true, T);
    expect([T - 1, T, T + HALF_DAY - 1, T + HALF_DAY].map((now) => page.freshHolds('a', now))).toEqual([false, true, true, false]);
    expect(page.freshHolds('b', T)).toBe(false);
    page.sayFresh('b', true, T + 5);
    page.sayFresh('a', false, T + 10);
    expect(['a', 'b'].map((x) => page.freshHolds(x, T + 10))).toEqual([false, true]);
  });
  it('is said again from the start, and forgets what no longer holds', () => {
    page.sayFresh('a', true, T);
    page.sayFresh('b', true, T + HALF_DAY);
    expect(JSON.parse(localStorage.getItem('ivsieve-fresh-ok')!)).toEqual({ b: T + HALF_DAY });
    page.sayFresh('b', true, T + HALF_DAY + 9);
    expect(page.freshHolds('b', T + 2 * HALF_DAY + 8)).toBe(true);
  });
  it('goes along to a copy or another name, never for longer than it would have held', () => {
    page.sayFresh('a', true, T);
    page.carryFresh('a', 'copy');
    page.carryFresh('nothing', 'other');
    expect(['a', 'copy', 'other'].map((x) => page.freshHolds(x, T + HALF_DAY - 1))).toEqual([true, true, false]);
    expect(page.freshHolds('copy', T + HALF_DAY)).toBe(false);
    page.carryFresh('a', 'moved', true);
    page.carryFresh('copy', 'copy', true); // the same name: nothing is lost
    expect(['a', 'moved', 'copy'].map((x) => page.freshHolds(x, T))).toEqual([false, true, true]);
  });
  it('is never read out of damaged storage', () => {
    for (const bad of ['{', 'null', '5', `[${T}]`, `{"a":"${T}"}`, '{"a":true}', '{"a":null}']) {
      localStorage.setItem('ivsieve-fresh-ok', bad);
      expect(['a', '0'].map((x) => page.freshHolds(x, T)), bad).toEqual([false, false]);
      page.carryFresh('a', 'b');
      expect(page.freshHolds('b', T), bad).toBe(false);
      page.sayFresh('a', true, T);
      expect(page.freshHolds('a', T), bad).toBe(true);
    }
  });
  it('holds for the visit only where it can\'t be saved, and no longer once taken back', async () => {
    await whileFull(() => {
      page.sayFresh('a', true, T);
      page.carryFresh('a', 'b');
      expect(['a', 'b'].map((x) => page.freshHolds(x, T))).toEqual([true, true]);
    });
    expect((await open()).freshHolds('a', T)).toBe(false); // the page opened again
    page.sayFresh('c', true, T); // room again: all of it is saved
    expect(Object.keys(JSON.parse(localStorage.getItem('ivsieve-fresh-ok')!)).sort()).toEqual(['a', 'b', 'c']);
    localStorage.clear();
    expect(page.freshHolds('a', T)).toBe(false);
  });
});
