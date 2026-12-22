import { describe, expect, it } from 'vitest';
import { BOUNDS, boundProblem, daysProblem, numberProblem, ruleProblems } from '../../src/app/fields';
import { example, rule } from '../../src/app/state';

describe('typed numbers', () => {
  it.each(['', ' ', '0', '7', '1490', ' 12 '])('accepts the whole number %j', (v) => { expect(numberProblem(v, true)).toBeNull(); });
  it.each(['0.5', '1,490', '1e3', '-1', 'abc', '12a', '1 000'])('rejects %j where a whole number is needed', (v) => {
    expect(numberProblem(v, true)).toMatch(/whole number/);
  });
  it.each(['', '103', '103.5', '0.25', '.5'])('accepts the number %j', (v) => { expect(numberProblem(v, false)).toBeNull(); });
  it.each(['103,5', '1.2.3', 'abc', '-3', '1e2', '103.'])('rejects %j where a number is needed', (v) => {
    expect(numberProblem(v, false)).toMatch(/point for decimals/);
  });
  it('wants whole days from 1 (the last 24 hours) to 3,650, or blank for any age', () => {
    expect([daysProblem(''), daysProblem('1'), daysProblem('7'), daysProblem('3650')]).toEqual([null, null, null, null]);
    for (const v of ['0.5', '0', '3651', '100000']) expect(daysProblem(v)).toBe('Use a whole number from 1 to 3,650. Leave it blank for any age.');
  });
});

describe('spread fields', () => {
  const name = (id: string) => (id === 'azumarill' ? 'Azumarill' : undefined);
  it('finds nothing wrong with the example', () => { expect(ruleProblems(example(), name)).toEqual([]); });
  it('names the species, spread and field', () => {
    const st = example();
    st.targets[0].rules = [{ ...rule('great'), topN: '1.5' }, { ...rule('great'), topAtkMin: '103,5' }];
    expect(ruleProblems(st, name).map((p) => [p.ri, p.key, p.where])).toEqual([
      [0, 'topN', 'Azumarill, Great #1 League: How many (N)'],
      [1, 'topAtkMin', 'Azumarill, Great #2 League: Min Attack'],
    ]);
  });
  it('checks only the fields the spread uses', () => {
    const st = example();
    st.targets[0].rules = [{ ...rule('great'), mode: 'stats', topN: 'junk', defMin: 'x' }, { ...rule('master'), cpMin: 'junk' }];
    expect(ruleProblems(st, name).map((p) => p.key)).toEqual(['defMin']);
  });
});

describe('fields with a range', () => {
  /** Every ranged field: out of range or unreadable is an error naming the range, never quietly moved into it. */
  describe.each(Object.entries(BOUNDS))('%s', (_, b) => {
    const range = new RegExp(`from ${b.min.toLocaleString('en-US')} to ${b.max.toLocaleString('en-US')}`);
    it('accepts its whole range, ends included', () => {
      for (const v of [b.min, b.max, Math.round((b.min + b.max) / 2)]) expect(boundProblem(String(v), b)).toBeNull();
      expect(boundProblem(` ${b.max} `, b)).toBeNull();
    });
    it('rejects anything outside it, saying what fits', () => {
      for (const v of [String(b.min - 1), String(b.max + 1), String(b.max * 10), '1e3', '1.5', '-1', '1,000', 'abc', '\uff11\uff12']) {
        expect(boundProblem(v, b)).toMatch(range);
      }
    });
    it(b.blank ? 'takes blank as its stated meaning' : 'must be filled in', () => {
      expect(boundProblem('', b)).toBe(b.blank ? null : boundProblem('x', b));
    });
  });
  it('How many (N) in a spread: blank, 0 and over 4,096 are errors, not "keep none" or "keep all"', () => {
    const name = () => 'Azumarill';
    for (const topN of ['', '0', '4097']) {
      const st = example(); st.targets[0].rules[0].topN = topN;
      expect(ruleProblems(st, name).map((p) => p.message)).toEqual(['Use a whole number from 1 to 4,096.']);
    }
    const st = example(); st.targets[0].rules[0].topN = '4096';
    expect(ruleProblems(st, name)).toEqual([]);
  });
});
