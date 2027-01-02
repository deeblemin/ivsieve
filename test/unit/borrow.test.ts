import { describe, expect, it } from 'vitest';
import { borrow, clashingSetups, lend, type Borrowed } from '../../src/app/plan';
import { SPECIES, storageForm } from '../../src/data';
import { example, MAX_RULES, MAX_TARGETS, rule, type State } from '../../src/app/state';
import { randomTools } from '../integration/random';

const setup = (...targets: State['targets']): State => ({ ...example(), targets });
const card = (species: string, ...rules: State['targets'][0]['rules']) => ({ species, family: true, rules });
const other = (state: State) => [{ name: 'There', state }];
const apply = (st: State, b: Borrowed): State => {
  const out = structuredClone(st);
  lend(out, b);
  return out;
};

describe('protecting the keepers of another setup', () => {
  it('adds rules to the card that is here, beside its own', () => {
    const bulk = { ...rule('great'), topN: '300', rankBy: 'bulk' as const };
    const here = setup({ ...card('medicham', rule('great')), family: false }), was = structuredClone(here);
    expect(borrow(here, other(setup(card('medicham', bulk, rule('great')))))).toEqual({ cards: [], from: ['There'], keeps: [], rules: [{ i: 0, rule: bulk }] });
    expect(here).toEqual(was);
  });
  it('adds a card for another evolution, with only the leagues that need it', () => {
    const b = borrow(setup(card('poliwrath', rule('great'))), other(setup(card('politoed', rule('great')))))!;
    expect(b.cards.map((t) => [t.species, t.rules.map((r) => r.league)])).toEqual([['politoed', ['great']]]);
  });
  it('turns on only the choices that are in question, and no protection', () => {
    const there = setup(card('medicham', rule('great')));
    expect(borrow({ ...there, keepHundo: false, guardsOff: ['!shiny'] }, other(there))).toEqual({ cards: [], from: ['There'], rules: [], keeps: ['keepHundo'] });
  });
  it('offers nothing that would not fit', () => {
    const many = Array.from({ length: MAX_RULES }, (_, i) => ({ ...rule('great'), topN: String(i + 1) }));
    expect(borrow(setup(card('medicham', ...many)), other(setup(card('medicham', rule('ultra')))))).toBeNull();
  });
  it('takes from each of several setups only what is in question', () => {
    const ultra = { name: 'Ultra', state: { ...setup(card('medicham', rule('ultra')), card('lanturn', rule('ultra'))), keepFunctional: false, keepNundo: false } };
    const nundos = { name: 'Nundos', state: { ...setup(card('medicham', rule('great'))), keepFunctional: false } };
    const b = borrow({ ...setup(card('medicham', rule('great'))), keepFunctional: false, keepNundo: false }, [ultra, nundos])!;
    expect(b).toEqual({ cards: [], from: ['Ultra', 'Nundos'], keeps: ['keepNundo'], rules: [{ i: 0, rule: rule('ultra') }] }); // no card for Lanturn, which these strings don't sort
  });
  it('offers nothing where there is no room for another card', () => {
    const ids = SPECIES.filter((s) => s.id === storageForm(s).id && !['politoed', 'poliwrath'].includes(s.id)).slice(0, MAX_TARGETS - 1).map((s) => s.id);
    const full = setup(card('poliwrath', rule('great')), ...ids.map((id) => card(id, rule('great'))));
    expect(full.targets).toHaveLength(MAX_TARGETS);
    expect(borrow(full, other(setup(card('politoed', rule('great')))))).toBeNull();
    full.targets.pop();
    expect(borrow(full, other(setup(card('politoed', rule('great')))))!.cards).toHaveLength(1);
  });
  it('leaves nothing to warn about, whatever the two setups', () => {
    const { rand, pick } = randomTools(11);
    const lines = [['umbreon', 'espeon', 'vaporeon', 'jolteon', 'flareon', 'sylveon'], ['gallade', 'gardevoir'], ['medicham'], ['poliwrath', 'politoed'], ['slowbro', 'slowking'], ['stunfisk', 'stunfisk_galarian'], ['raichu', 'raichu_alolan']];
    const any = (first: string[]): State => {
      const ids = new Set([pick(first), ...Array.from({ length: Math.floor(rand() * 3) }, () => pick(pick(lines)))]);
      return { ...setup(...[...ids].map((species) => ({ species, family: rand() < 0.8, rules: [...new Set([pick(['great', 'ultra', 'master'] as const), pick(['great', 'ultra', 'master'] as const)])].map((l) => ({ ...rule(l), topN: pick(['20', '100', '300']) })) }))),
        keepHundo: rand() < 0.8, keepFunctional: rand() < 0.8, keepNundo: rand() < 0.8 };
    };
    for (let n = 0; n < 300;) {
      const line = pick(lines), here = any(line), there = other(any(line));
      if (!clashingSetups(here, there).length) continue;
      n++;
      const brief = (x: ReturnType<typeof clashingSetups>) => x.map(({ name, species }) => [name, species.map((s) => s.id)]);
      expect(brief(clashingSetups(here, there, false))).toEqual(brief(clashingSetups(here, there))); // the same setups and species without the causes
      const b = borrow(here, there);
      expect(b && clashingSetups(apply(here, b), there), JSON.stringify([here, there])).toEqual([]);
    }
  }, 120_000);
});
