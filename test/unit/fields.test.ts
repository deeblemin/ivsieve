import { describe, expect, it } from 'vitest';
import { BOUNDS, boundProblem, daysProblem, extraProblem, halfWidth, numberProblem, ruleProblems } from '../../src/app/fields';
import { MAX_EXTRA, decodeState, encodeState, example, leftOut, looseOr, extraTerms, migrate, onlyTerms, rule, tidied, withStars } from '../../src/app/state';
import { LANGUAGES } from '../../src/app/i18n';
import { settingProblems } from '../../src/app/plan';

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
      [0, 'topN', 'Azumarill, Great League #1: How many'],
      [1, 'topAtkMin', 'Azumarill, Great League #2: Min Attack'],
    ]);
  });
  it('checks only the fields the spread uses', () => {
    const st = example();
    st.targets[0].rules = [{ ...rule('great'), mode: 'stats', topN: 'junk', defMin: 'x' }, { ...rule('master'), cpMin: 'junk' }];
    expect(ruleProblems(st, name).map((p) => p.key)).toEqual(['defMin']);
  });
});

describe('a spread that keeps nothing', () => {
  const st = (over: Partial<ReturnType<typeof rule>>) => { const x = example(); x.targets[0].rules = [{ ...rule('great'), ...over }]; return x; };
  const says = (over: Partial<ReturnType<typeof rule>>, none: Parameters<typeof ruleProblems>[2]) => ruleProblems(st(over), () => undefined, none).map((p) => [p.key, p.message]);
  it('blames the limit that alone rules everything out, or else the first one set', () => {
    const two = { mode: 'stats' as const, atkMin: '100', hpMin: '900' };
    expect(says(two, (_, __, blank) => blank !== 'hpMin')).toEqual([['hpMin', 'No Pokémon can meet this together with the other limits, so nothing would be kept.']]);
    expect(says(two, () => true)).toEqual([['atkMin', expect.stringContaining('together')]]);
    expect(says({ ...two, atkMin: ' ' }, () => true)).toEqual([['hpMin', 'No Pokémon can meet this, so nothing would be kept.']]);
    expect(says(two, () => false)).toEqual([]);
  });
  it('is said once: not beside a number that can\'t be read, nor of a field not in use', () => {
    expect(says({ mode: 'stats', atkMin: '1x', hpMin: '900' }, () => true)).toEqual([['atkMin', expect.stringContaining('point for decimals')]]);
    expect(says({ league: 'master', mode: 'stats', cpMin: '9', hpMin: '900' }, () => true).map(([k]) => k)).toEqual(['hpMin']);
    expect(says({}, () => true)).toEqual([]); // only "How many": nothing to take back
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
  it('How many in a spread: blank, 0 and over 4,096 are errors, not "keep none" or "keep all"', () => {
    const name = () => 'Azumarill';
    for (const topN of ['', '0', '4097']) {
      const st = example(); st.targets[0].rules[0].topN = topN;
      expect(ruleProblems(st, name).map((p) => p.message)).toEqual(['Use a whole number from 1 to 4,096.']);
    }
    const st = example(); st.targets[0].rules[0].topN = '4096';
    expect(ruleProblems(st, name)).toEqual([]);
  });
});

describe('limits that leave nothing to keep', () => {
  const marked = (change: Partial<ReturnType<typeof rule>>) => {
    const st = example();
    st.targets[0].rules = [{ ...rule('great'), ...change }];
    return settingProblems(st).map((p) => p.key);
  };
  it('marks the one field to blame', () => {
    expect(marked({ cpMin: '14900' })).toEqual(['cpMin']); // a slip for 1490
    expect(marked({ topAtkMin: '1035' })).toEqual(['topAtkMin']);
    expect(marked({ topAtkMin: '95', cpMin: '14900' })).toEqual(['cpMin']);
    expect(marked({ mode: 'stats', atkMin: '80', defMin: '9999', hpMin: '10' })).toEqual(['defMin']);
  });
  it('marks one when only several together rule everything out', () => {
    expect(marked({ mode: 'stats', atkMin: '95', atkMax: '90' })).toHaveLength(1);
  });
  it('leaves every spread that keeps something alone', () => {
    for (const league of ['little', 'great', 'ultra', 'master'] as const) expect(marked({ ...rule(league) })).toEqual([]);
    expect(marked({ cpMin: '1490' })).toEqual([]);
    expect(marked({ mode: 'stats' })).toEqual([]);
  });
});

describe('extra search terms', () => {
  it('accepts exactly what a reload keeps', () => {
    const at = (n: number) => '!' + 'a'.repeat(n - 1);
    for (const v of ['', '!#pvp&!traded', at(MAX_EXTRA), at(MAX_EXTRA + 1), '!a&https://x']) {
      const kept = migrate({ ...example(), extraGuards: v }).extraGuards === v;
      expect(extraProblem(v) === null, v.slice(0, 20)).toBe(kept);
    }
  });
  it('never counts the two that stand for "3 stars or better", typed or loaded', () => {
    const full = `!${'a'.repeat(MAX_EXTRA - 1)}`, all = withStars(full, true);
    expect(extraProblem(all)).toBeNull();
    const report: string[] = [];
    expect(migrate({ ...example(), extraGuards: all }, report).extraGuards).toBe(all);
    expect(decodeState(encodeState({ ...example(), extraGuards: all })).extraGuards).toBe(all);
    const more = withStars(`!tag&${full}`, true);
    expect(extraProblem(more)).toBe('At most 500 characters: this is 505.');
    expect(report).toEqual([]);
    expect(migrate({ ...example(), extraGuards: more }, report).extraGuards).toBe('!tag&!3*&!4*'); // cut between terms, the two still there
    expect(report).toHaveLength(1);
    expect(migrate({ ...example(), extraGuards: '!3*&!4*&'.repeat(5000) }).extraGuards).toBe('!3*&!4*'); // no way around the limit
  });
  it('finds terms that would select only what they name', () => {
    expect(onlyTerms('!traded & #pvp|hatched,shiny')).toEqual(['#pvp', 'hatched,shiny']);
    expect(onlyTerms('buddy0&MEGA0&!traded&traded,!shiny')).toEqual([]);
  });
  it('turns them around, or says it can not', () => {
    // The page's own two "never" terms, turned around: asked about. Nothing else with a "!" is second-guessed, in any language.
    // The game ignores "!" on these, in every language, so they select what they were meant to leave out.
    for (const t of ['!4attack', '!0-2defense', '!mega1', '!4ataque', '!3-4puntos de salud', '!4angriffs-wert', '!4こうげき', '!メガ1', '4ataque']) expect([onlyTerms(t), leftOut(t)]).toEqual([[t], null]);
    for (const [lang, l] of Object.entries(LANGUAGES)) for (const t of [`!${l.terms.mega}1`, `!4${l.terms.attack}`, `!4${l.terms.hp}`]) expect(leftOut(t), `${lang} ${t}`).toBeNull();
    expect(onlyTerms('!mega0&!3*&!cp1500-&!age0-3&!25&!distance100-&!hp100')).toEqual([]);
    for (const t of ['!buddy0', '!@3move', '!@move']) expect([onlyTerms(t), onlyTerms(leftOut(t)!)]).toEqual([[t], []]);
    expect(onlyTerms('!mega0&!buddy1-&!@3fire&!kumpel0&!buddy0,shiny&!#x')).toEqual([]);
    // Nor can it read a range of stars: written out, one by one, it can.
    for (const [t, out] of [['!3-4*', '!3*&!4*'], ['!0-2*', '!0*&!1*&!2*'], ['0-2*', '!0*&!1*&!2*'], ['!4-3*', '!3*&!4*']]) expect([onlyTerms(t), leftOut(t), onlyTerms(out)]).toEqual([[t], out, []]);
    expect(leftOut('#pvp')).toBe('!#pvp');
    expect(leftOut('hatched,shiny')).toBe('!hatched&!shiny');
    expect(leftOut('4attack')).toBeNull();
    expect(onlyTerms(leftOut('hatched,shiny')!)).toEqual([]);
  });
  it('warns about an "or" that most likely protects less than was meant, and no other', () => {
    for (const [t, out] of [['!traded,!hatched', '!traded&!hatched'], ['!3*;!4*', '!3*&!4*'], ['!3*,4*', '!3*&!4*'], ['!3-4* : !0*', '!3*&!4*&!0*'], ['!intercambiado,!#pvp,!cp1500-', '!intercambiado&!#pvp&!cp1500-'], ['!buddy0,!shiny', 'buddy0&!shiny']]) {
      expect([looseOr(t), leftOut(t), onlyTerms(t)], t).toEqual([true, out, []]);
      expect(extraTerms(out).some(looseOr)).toBe(false);
    }
    for (const t of ['!traded', '!traded,', '!3*', '!shadow,4*', '!traded,hatched', 'buddy0,!shiny', 'traded,hatched', '!shiny,!shiny', '!4attack,!4defense']) expect(looseOr(t), t).toBe(false);
  });
  it('writes a term with a slip in its signs as most likely meant, and leaves any other alone', () => {
    for (const [t, out] of [['!traded !hatched', '!traded&!hatched'], ['!3*!4*', '!3*&!4*'], ['!traded,', '!traded'], [',!traded', '!traded'], ['!traded,,!hatched', '!traded,!hatched'], ['! traded', '!traded'], ['!!traded', '!traded'],
      ['!shadow,4* !traded', '!shadow,4*&!traded'], ['traded !hatched', 'traded&!hatched'], ['!traded, !hatched !#pvp', '!traded, !hatched&!#pvp'], ['!!buddy0', '!buddy0']]) {
      expect([tidied(t), leftOut(t), looseOr(t)], t).toEqual([out, out, false]);
      expect(extraTerms(out).map(tidied).filter(Boolean), t).toEqual([]);
    }
    for (const t of ['!traded', '!traded, !hatched', '!shadow,4*', "!farfetch'd", '!mr. mime', '!#raid night', '!puntos de salud100-', 'traded', 'traded,', 'buddy0', '!3-4*', '!cp-1500', '!', '!4attack,!4defense,']) expect(tidied(t), t).toBeNull();
  });
  it('reads full-width digits and signs', () => { expect(halfWidth('１４９０！')).toBe('1490!'); });
  it('leaves Thai and Hindi words as typed, letter for letter', () => {
    for (const w of ['นำโชค', 'น้ำ', '\u095e\u0940\u092e\u0947\u0932', '\u092b\u093c\u0940\u092e\u0947\u0932']) expect(halfWidth(`！${w}`)).toBe(`!${w}`);
  });
});
