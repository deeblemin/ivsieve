// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { MARK_MS, changedSinceCopy, copiedLately, digest, knowGuards, newGuards, noteCopy } from '../../src/app/copies';
import { GUARD_LABELS } from '../../src/app/state';

beforeEach(() => localStorage.clear());

describe('what was copied', () => {
  it('marks a paste as copied through a reload, for one round of transfers', () => {
    noteCopy('a', 'one', ['one', 'two'], [], 1000);
    noteCopy('a', 'two', ['one', 'two'], [], 2000);
    expect(copiedLately(['one', 'two', 'three'], 3000)).toEqual([true, true, false]);
    expect(copiedLately(['one', 'two'], 2000 + MARK_MS)).toEqual([false, false]);
    noteCopy('a', 'one', ['one', 'two'], [], 5000 + MARK_MS); // the next round starts over
    expect(copiedLately(['one', 'two'], 5001 + MARK_MS)).toEqual([true, false]);
  });
  it("says when a setup's strings are no longer the ones copied, however long ago, and what they protect since", () => {
    expect(changedSinceCopy('a', ['one'], ['!shiny'])).toBeNull(); // never copied
    noteCopy('a', 'one', ['one', 'two'], ['!shiny'], 0);
    expect(changedSinceCopy('a', ['one', 'two'], ['!shiny'])).toBeNull();
    expect(changedSinceCopy('a', ['uno', 'two'], ['!shiny', '@3move'])).toEqual({ added: ['@3move'] });
    expect(changedSinceCopy('b', ['uno'], ['!shiny'])).toBeNull(); // another setup
    noteCopy('a', 'uno', ['uno', 'two'], ['!shiny', '@3move']);
    expect(changedSinceCopy('a', ['uno', 'two'], ['!shiny', '@3move'])).toBeNull();
  });
  it('keeps digests only, and survives junk in storage', () => {
    noteCopy('a', '184&!shiny', ['184&!shiny'], []);
    expect(localStorage.getItem('ivsieve-copied')).not.toContain('184');
    expect(digest('ab')).not.toBe(digest('ba'));
    for (const junk of ['[]', '{"a":1}', 'x', '{"a":{"at":1,"texts":[5]}}']) { localStorage.setItem('ivsieve-copied', junk); expect(() => copiedLately(['x'])).not.toThrow(); }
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
