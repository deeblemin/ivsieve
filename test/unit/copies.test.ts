// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { MARK_MS, acceptChange, changedSinceCopy, copiedLately, digest, keptBy, knowGuards, newGuards, noteCopy } from '../../src/app/copies';
import { GUARD_LABELS, example, rule, type State } from '../../src/app/state';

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
  it('names the protections turned on since, and is not said again once seen', () => {
    noteCopy('a', '1', ['1'], keptBy(st({ guardsOff: ['!shiny'] })));
    expect(changedSinceCopy('a', A)).toEqual({ added: ['!shiny'] });
    acceptChange('a', A);
    expect(changedSinceCopy('a', A)).toBeNull();
  });
  it('counts keeping traded or league-built ones: a saved string knows nothing of it', () => {
    noteCopy('a', '1', ['1'], A);
    expect(changedSinceCopy('a', keptBy(st({ guardsOn: ['!traded'] })))).not.toBeNull();
  });
  it('is as good as before when only which catches to sort, or how strings are written, changed', () => {
    noteCopy('a', '1', ['1'], A);
    const same: Partial<State>[] = [{ catchDays: 3 }, { catchDays: 3, fresh: true }, { maxLen: 9000 }, { prefer: 'left' }, { lang: 'german' }, { guardsOff: ['!shadow'], guardsOn: ['shadow'] }];
    for (const over of same) expect(changedSinceCopy('a', keptBy(st(over))), JSON.stringify(over)).toBeNull();
  });
  it('is another job, not a change, when the species copied are no longer all sorted', () => {
    noteCopy('a', '1', ['1'], keptBy(st({ targets: [target('vaporeon')] })));
    expect(changedSinceCopy('a', keptBy(st({ targets: [target('lanturn')] })))).toBeNull();
    expect(changedSinceCopy('a', keptBy(st({ targets: [target('vaporeon'), target('jolteon')] })))).not.toBeNull(); // the old string would transfer Jolteon's
  });
  it('keeps digests only, and survives junk in storage', () => {
    noteCopy('a', '184&!shiny', ['184&!shiny'], A);
    expect(localStorage.getItem('ivsieve-copied')).not.toContain('184');
    expect(localStorage.getItem('ivsieve-copied')).not.toContain('azumarill');
    expect(digest('ab')).not.toBe(digest('ba'));
    for (const junk of ['[]', '{"a":1}', 'x', '{"a":{"at":1,"texts":[5]}}', '{"a":{"at":1,"keeps":"x","texts":{"b":"c"}}}']) {
      localStorage.setItem('ivsieve-copied', junk);
      expect(() => { copiedLately(['x']); changedSinceCopy('a', A); }).not.toThrow();
    }
  });
});

describe('protections added since the last visit', () => {
  it('tells a returning player about the later ones until they have been told, and a new one nothing', () => {
    expect(newGuards(true)).toEqual(['!candyxl', '@3move', 'mega0']);
    expect(newGuards(true)).toHaveLength(3); // until dismissed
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
