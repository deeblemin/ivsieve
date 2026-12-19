import { describe, expect, it } from 'vitest';
import { daysProblem, numberProblem, ruleProblems } from '../../src/app/fields';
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
  it('wants whole days', () => {
    expect([daysProblem(''), daysProblem('7')]).toEqual([null, null]);
    expect(daysProblem('0.5')).toMatch(/whole days/);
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
