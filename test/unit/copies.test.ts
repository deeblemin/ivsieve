// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MARK_MS, acceptChange, changedSinceCopy, copiedLately, digest, keptBy, knowGuards, lastCopied, moveCopies, newGuards, noteCopy } from '../../src/app/copies';
import { MAX_SETUPS } from '../../src/app/setups';
import { GUARD_LABELS, allPart, example, rule, type AllPart, type State } from '../../src/app/state';

beforeEach(() => localStorage.clear());

const st = (over: Partial<State> = {}): State => ({ ...example(), ...over });
const target = (species: string, topN = '100') => ({ species, family: true, rules: [{ ...rule('great'), topN }] });
const A = keptBy(st());

describe('what was copied', () => {
  it('marks a paste as copied through a reload, for one round of transfers', () => {
    noteCopy('a', 'one', ['one', 'two'], A, 1000);
    noteCopy('a', 'two', ['one', 'two'], A, 2000);
    expect(copiedLately(['one', 'two', 'three'], 3000)).toEqual([true, true, false]);
    expect(copiedLately(['one', 'two'], 2000 + MARK_MS)).toEqual([false, false]);
    noteCopy('a', 'one', ['one', 'two'], A, 5000 + MARK_MS); // the next round starts over
    expect(copiedLately(['one', 'two'], 5001 + MARK_MS)).toEqual([true, false]);
  });
  it('is out of date once the setup keeps something else, until every string that changed is copied', () => {
    const five = (first: string) => [first, '2', '3', '4', '5'], before = keptBy(st({ targets: [target('azumarill'), target('medicham')] }));
    const after = keptBy(st({ targets: [target('azumarill', '60'), target('medicham')] }));
    expect(changedSinceCopy('a', before)).toBeNull(); // never copied
    for (const x of five('1')) noteCopy('a', x, five('1'), before);
    expect(changedSinceCopy('a', before)).toBeNull();
    expect(changedSinceCopy('a', after)).toEqual({ added: [] });
    expect(changedSinceCopy('b', after)).toBeNull(); // another setup
    noteCopy('a', '3', five('one'), after); // this one didn't change
    expect(changedSinceCopy('a', after)).not.toBeNull();
    noteCopy('a', 'one', five('one'), after);
    expect(changedSinceCopy('a', after)).toBeNull();
  });
  it('is remembered for every setup there can be', () => {
    for (let i = 0; i < MAX_SETUPS; i++) noteCopy(`s${i}`, '1', ['1'], A, i);
    expect(changedSinceCopy('s0', keptBy(st({ keepNundo: false })))).toEqual({ added: [] });
  });
  it('names the protections turned on since, and is not said again once seen', () => {
    noteCopy('a', '1', ['1'], keptBy(st({ guardsOff: ['!shiny'] })));
    expect(changedSinceCopy('a', A)).toEqual({ added: ['!shiny'] });
    acceptChange('a', A);
    expect(changedSinceCopy('a', A)).toBeNull();
  });
  it('counts keeping traded ones or ones near a CP cap: a saved string knows nothing of it', () => {
    noteCopy('a', '1', ['1'], A);
    expect(changedSinceCopy('a', keptBy(st({ guardsOn: ['!traded'] })))).not.toBeNull();
  });
  it('is as good as before when only which catches to sort, or how strings are written, changed', () => {
    noteCopy('a', '1', ['1'], A);
    const same: Partial<State>[] = [{ catchDays: 3 }, { catchDays: 3, fresh: true }, { maxLen: 9000 }, { prefer: 'left' }, { lang: 'german' }, { guardsOff: ['!shadow'], guardsOn: ['shadow'] }];
    for (const over of same) expect(changedSinceCopy('a', keptBy(st(over))), JSON.stringify(over)).toBeNull();
  });
  it('is as good as before however the same choices were made, and whatever was typed in fields not in use', () => {
    const two = (over = {}): State => st({ targets: [{ ...target('medicham'), rules: [rule('great'), { ...rule('ultra'), ...over }] }] });
    noteCopy('a', '1', ['1'], keptBy({ ...two(), extraGuards: '!hatched&!kanto' }));
    const other = two({ atkMin: '120', defMin: '140', bulkMin: '3' }); // limits only "stats" spreads use
    other.targets[0].rules.reverse();
    other.targets.push({ species: '', family: true, rules: [rule('great')] }, two().targets[0]); // a card without a species, and one said twice
    expect(changedSinceCopy('a', keptBy({ ...other, extraGuards: '!kanto&!hatched' }))).toBeNull();
    expect(changedSinceCopy('a', keptBy({ ...two({ topAtkMin: '120' }), extraGuards: '!hatched&!kanto' }))).not.toBeNull(); // this one is in use
  });
  it('still knows what was copied before the page was updated', () => {
    const was: [State, string][] = [ // as written by the version of 23 Dec 2026
      [st(), '21md0981axv'],
      [st({ targets: [{ species: 'umbreon', family: true, rules: [rule('great'), { ...rule('ultra'), topN: '37' }] }, { species: 'medicham', family: true, rules: [{ ...rule('great'), mode: 'stats', cpMin: '1400', atkMin: '', defMin: '140' }] }] }), '2b0yy225mrj'],
      [st({ guardsOff: ['!shiny'], guardsOn: ['!traded'], extraGuards: '!hatched' }), '17dehvjngil'],
    ];
    const since = ['!adventureeffect']; // protections added after that date: with them off, the digest must be the same as then
    for (const [s, keeps] of was) expect(keptBy({ ...s, guardsOff: [...s.guardsOff, ...since] }).keeps).toBe(keeps);
  });
  it('goes along when the settings get another name', () => {
    noteCopy('link:x', '1', ['1'], A);
    moveCopies('link:x', 'b');
    const after = keptBy(st({ targets: [{ ...target('azumarill', '60') }] }));
    noteCopy('c', '1', ['1'], keptBy(st({ targets: [target('azumarill')] })));
    expect(changedSinceCopy('link:x', after)).toBeNull();
    expect(changedSinceCopy('c', after)).not.toBeNull();
    expect(copiedLately(['1'])).toEqual([true]);
    moveCopies('nothing', 'c'); // nothing to move: what is there stays
    expect(changedSinceCopy('c', after)).not.toBeNull();
  });
  it('is another job, not a change, when the species copied are no longer all sorted', () => {
    noteCopy('a', '1', ['1'], keptBy(st({ targets: [target('vaporeon')] })));
    expect(changedSinceCopy('a', keptBy(st({ targets: [target('lanturn')] })))).toBeNull();
    expect(changedSinceCopy('a', keptBy(st({ targets: [target('vaporeon'), target('jolteon')] })))).not.toBeNull(); // the old string would transfer Jolteon's
  });
  it('says when only the rankings are newer, for a setup for all species, and keeps that in mind through more copies', () => {
    const before = { ...A, ranks: '2026-11-01' }, after = { ...A, ranks: '2026-12-01' };
    noteCopy('a', '1', ['1', '2'], before);
    expect(changedSinceCopy('a', before)).toBeNull();
    expect(changedSinceCopy('a', after)).toEqual({ added: [], ranks: true });
    noteCopy('a', '3', ['3', '4'], after); // one of the two new ones: not done yet
    expect(changedSinceCopy('a', after)).toEqual({ added: [], ranks: true });
    expect(changedSinceCopy('a', before)).toBeNull(); // what the first copies were by
    noteCopy('a', '4', ['3', '4'], after);
    expect(changedSinceCopy('a', after)).toBeNull();
    const other = keptBy(st({ keepNundo: false }));
    expect(changedSinceCopy('a', { ...other, ranks: '2026-12-01' })).toEqual({ added: [] }); // the settings changed, so that is what is said
  });
  it('knows when the last copy was', () => {
    expect(lastCopied('a')).toBeNull();
    noteCopy('a', '1', ['1'], A, 5000);
    expect(lastCopied('a')).toBe(5000);
  });
  it('keeps digests only, and survives junk in storage', () => {
    noteCopy('a', '184&!shiny', ['184&!shiny'], A, 1000); // a fixed time: today's can have a 184 in it
    expect(localStorage.getItem('ivsieve-copied')).not.toContain('184');
    expect(localStorage.getItem('ivsieve-copied')).not.toContain('azumarill');
    expect(digest('ab')).not.toBe(digest('ba'));
    for (const junk of ['[]', '{"a":1}', 'x', '{"a":{"at":1,"texts":[5]}}', '{"a":{"at":1,"keeps":"x","texts":{"b":"c"}}}']) {
      localStorage.setItem('ivsieve-copied', junk);
      expect(() => { copiedLately(['x']); changedSinceCopy('a', A); }).not.toThrow();
    }
  });
});

describe('what is read back from the device', () => {
  const KEY = 'ivsieve-copied', whole = { at: 1, keeps: 'x', species: [], guards: [], texts: { [digest('one')]: 1000 } };
  const save = (v: unknown) => localStorage.setItem(KEY, JSON.stringify(v));
  it('leaves out a damaged record and keeps the others', () => {
    for (const bad of [null, 5, { ...whole, at: 'x' }, { ...whole, keeps: 5 }, { ...whole, texts: null }, { ...whole, texts: 'x' }, { ...whole, texts: [1] }]) {
      save({ bad, good: whole });
      expect(copiedLately(['one'], 2000), JSON.stringify(bad)).toEqual([true]);
      expect(changedSinceCopy('good', A), JSON.stringify(bad)).toEqual({ added: A.guards });
      expect(changedSinceCopy('bad', A), JSON.stringify(bad)).toBeNull();
    }
  });
  it('counts only what was copied at a known time, and only names as protections', () => {
    save({ a: { ...whole, guards: [5, null, ...A.guards.slice(1)], texts: { [digest('one')]: '1000', [digest('two')]: 1000 } } });
    expect(copiedLately(['one', 'two'], 2000)).toEqual([false, true]);
    expect(changedSinceCopy('a', A)).toEqual({ added: [A.guards[0]] });
  });
  it('is remembered for the visit where nothing can be saved', () => {
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full'); });
    try {
      noteCopy('a', 'one', ['one'], A, 1000);
      noteCopy('b', 'two', ['two'], A, 1000);
      expect(copiedLately(['one', 'two', 'three'], 2000)).toEqual([true, true, false]);
      expect(changedSinceCopy('a', keptBy(st({ keepNundo: false })))).toEqual({ added: [] });
    } finally { full.mockRestore(); }
    noteCopy('c', 'three', ['three'], A, 1000); // there is room again
    expect(Object.keys(JSON.parse(localStorage.getItem(KEY)!)).sort()).toEqual(['a', 'b', 'c']);
    localStorage.clear();
    expect(copiedLately(['one'], 2000)).toEqual([false]);
  });
  it('keeps every other setup\'s record when one is moved or accepted', () => {
    const after = keptBy(st({ keepNundo: false }));
    for (const x of ['a', 'b', 'c']) noteCopy(x, x, [x], A, 1000);
    moveCopies('a', 'a');
    expect(changedSinceCopy('a', after)).not.toBeNull(); // its own name again: nothing is lost
    moveCopies('a', 'd');
    acceptChange('b', after);
    expect(['a', 'b', 'c', 'd'].map((x) => changedSinceCopy(x, after) !== null)).toEqual([false, false, true, true]);
    expect(copiedLately(['a', 'b', 'c'], 2000)).toEqual([true, true, true]);
  });
  it('starts over when the setup is for another job', () => {
    noteCopy('a', 'one', ['one'], keptBy(st({ targets: [target('vaporeon')] })), 1000);
    const lanturn = st({ targets: [target('lanturn')] });
    noteCopy('a', 'two', ['two', 'three'], keptBy(lanturn), 1000); // one of two, and nothing older to be out of date
    expect(changedSinceCopy('a', keptBy(lanturn))).toBeNull();
    expect(changedSinceCopy('a', keptBy({ ...lanturn, keepNundo: false }))).toEqual({ added: [] });
  });
});

describe('protections added since the last visit', () => {
  it('tells a returning player about the later ones until they have been told, and a new one nothing', () => {
    expect(newGuards(true)).toEqual(['!adventureeffect', '!candyxl', '@3move', 'mega0']);
    expect(newGuards(true)).toHaveLength(4); // until dismissed
    knowGuards();
    expect(newGuards(true)).toEqual([]);
    localStorage.clear();
    expect(newGuards(false)).toEqual([]);
    expect(newGuards(true)).toEqual([]);
  });
  it('covers any protection added from now on', () => {
    localStorage.setItem('ivsieve-guards-known', JSON.stringify(GUARD_LABELS.map(([t]) => t).filter((t) => t !== '!lucky')));
    expect(newGuards(true)).toEqual(['!lucky']);
  });
});

describe('strings for all species', () => {
  const all = (more: Partial<AllPart> = {}, over: Partial<State> = {}): State => ({ ...example(), targets: [], all: { ...allPart(), ...more }, ...over });
  const changes = (a: State, b: State, ranks = ['2027-01-01', '2027-01-01']) => {
    localStorage.clear();
    noteCopy('a', '1', ['1'], keptBy(a, ranks[0]));
    return changedSinceCopy('a', keptBy(b, ranks[1]));
  };
  it('are out of date when what they keep changes, or the rankings do', () => {
    expect(changes(all(), all())).toBeNull();
    expect(changes(all(), all({ amount: 'fewer' }))).not.toBeNull();
    expect(changes(all(), all({ leagues: ['great'] }))).not.toBeNull();
    expect(changes(all(), all(), ['2027-01-01', '2027-02-01'])).toMatchObject({ ranks: true });
  });
  it('are as good as before with another number of pastes, or other numbers that are not in use', () => {
    const own = { ...allPart().own, top: '7' };
    expect(changes(all(), all({ pastes: 'fewer' }))).toBeNull();
    expect(changes(all(), all({ own }))).toBeNull();
    expect(changes(all({ amount: 'own' }), all({ amount: 'own', own }))).not.toBeNull();
  });
  it('count what an exception says: its own rules, none, left alone, and its 3-star ones', () => {
    const ex = (more: object) => all({}, { targets: [{ ...target('azumarill'), ...more }] }), kinds = [ex({}), ex({ how: 'none' }), ex({ how: 'leave' }), ex({ stars: true }), ex({ stars: false }), ex({ stars: 'attack' })];
    for (const a of kinds) for (const b of kinds) expect(!!changes(a, b)).toBe(a !== b);
    // Rules that aren't in use don't count.
    expect(changes(ex({ how: 'none' }), all({}, { targets: [{ ...target('azumarill', '50'), how: 'none' }] }))).toBeNull();
  });
  it('have nothing to do with the strings for picked species, where the rankings change nothing', () => {
    expect(keptBy(st(), '2027-01-01')).toEqual(keptBy(st(), '2027-02-01'));
    expect(keptBy(st())).not.toHaveProperty('ranks');
    expect(keptBy(all()).species).toEqual(['all']);
  });
  it('stay out of date until each changed one was copied, by the rankings as well', () => {
    const old = keptBy(all(), '2027-01-01'), now = keptBy(all(), '2027-02-01');
    for (const x of ['1', '2']) noteCopy('a', x, ['1', '2'], old);
    noteCopy('a', '3', ['3', '4'], now);
    expect(changedSinceCopy('a', now)).toMatchObject({ ranks: true });
    noteCopy('a', '4', ['3', '4'], now);
    expect(changedSinceCopy('a', now)).toBeNull();
  });
});
