// @vitest-environment jsdom
/** Two evolutions with the same stats (Gardevoir and Gallade) rank the same IVs best: the page must not say one's aren't protected when
 * they are, nor that they are when a Min Attack or stat limits leave some out. */
import { beforeAll, describe, expect, it } from 'vitest';
import { encodeState, example, rule, type Rule } from '../../src/app/state';
import { keptAlready } from '../../src/app/plan';
import { $$, boot, reopen } from './setup';

const st = (species: string, ...rules: Rule[]) => ({ ...example(), targets: [{ species, family: true, rules }] });
const great = (over: Partial<Rule> = {}): Rule => ({ ...rule('great'), ...over });
const note = () => $$('#result .same-best')[0], warning = () => $$('#result .warn').find((p) => /^Kirlia's best for/.test(p.textContent!));
const open = (...rules: Rule[]) => reopen(`#s=${encodeState(st('gallade', ...rules))}`);
beforeAll(() => boot(`#s=${encodeState(st('gallade', great()))}`), 60_000);

describe('beside the strings for Gallade', () => {
  it('says quietly that the best for Gardevoir are kept too, and that a player may want others', () => {
    expect(warning()).toBeUndefined();
    expect(note().textContent).toMatch(/^These strings also keep Kirlia's top-ranked IVs for Gardevoir.*add it with your own\. Add Gardevoir$/);
    expect(note().className).toContain('hint');
  });
  it.each<[string, Rule[]]>([
    ['a Min Attack', [great({ topAtkMin: '137' })]],
    ['stat limits', [great({ mode: 'stats', atkMin: '137' })]],
  ])('warns when %s leaves some of the best out', async (_, rules) => {
    await open(...rules);
    expect(warning()?.textContent).toMatch(/^Kirlia's best for Gardevoir isn't protected\./);
    expect(note()).toBeUndefined();
  });
  it.each<[string, Rule[]]>([
    ['a second rule with a Min Attack', [great(), great({ topAtkMin: '137' })]],
    ['a second rule with stat limits', [great(), great({ mode: 'stats', atkMin: '137' })]],
  ])('stays a warning, but a true one, with %s', async (_, rules) => {
    await open(...rules);
    expect(warning()).toBeUndefined();
    expect(note().textContent).toContain('But you set limits of your own');
    expect(note().className).toContain('warn');
  });
});

describe('what is kept already', () => {
  const card = (species: string, r: Rule) => st(species, r).targets[0];
  it('goes by the IVs, whatever the pair', () => {
    for (const [a, b] of [['gallade', 'gardevoir'], ['slowbro', 'slowking'], ['solgaleo', 'lunala']]) for (const l of ['great', 'master'] as const) {
      expect(keptAlready(st(a, rule(l)), card(b, rule(l))), `${a}, ${b}`).toBe(true);
      expect(keptAlready(st(a, rule(l)), card(b, { ...rule(l), topN: '300' })), 'a longer list').toBe(false);
    }
    expect(keptAlready(st('gallade', great()), card('gardevoir', rule('ultra')))).toBe(false);
    expect(keptAlready(st('umbreon', great()), card('espeon', great()))).toBe(false); // other stats
    expect(keptAlready(st('gallade_mega', great()), card('gardevoir', great()))).toBe(false); // ranked by its Mega's stats
    expect(keptAlready(st('gallade', great()), card('gardevoir', great({ topN: '' })))).toBe(false); // a field being typed
  });
});
