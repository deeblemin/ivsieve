import { describe, expect, it } from 'vitest';
import { addLeague, dropRules, setSpecies, snapshot } from '../../src/app/cards';
import { decodeState, encodeState, example, migrate, rule, setOptional, setShadows, BUILT, MAX_RULES, ONLY_SHADOW, TRADED, guardsFor, minCp, ownTerms, GUARD_LABELS, shadowsOf, type State, type Target } from '../../src/app/state';
import { inUse } from '../../src/app/fields';
import { byStatsAlone } from '../../src/engine/simulate';

const card = (species: string, ...rules: Target['rules']): Target => ({ species, family: true, rules: rules.length ? rules : [rule('great')] });

describe('a card whose species changes', () => {
  it("drops the last one's limits and choice about earlier evolutions, and brings them back with it", () => {
    const t = card('medicham');
    Object.assign(t.rules[0], { topAtkMin: '105', cpMin: '1400', topN: '37' });
    t.family = false;
    setSpecies(t, 'azumarill');
    expect(t).toMatchObject({ species: 'azumarill', family: true });
    expect(t.rules[0]).toMatchObject({ topAtkMin: '', cpMin: '1400', topN: '37' }); // about the league, not the species
    setSpecies(t, 'medicham');
    expect(t.family).toBe(false);
    expect(t.rules[0].topAtkMin).toBe('105');
  });
  it('does so for a league that is off meanwhile', () => {
    const t = card('medicham', rule('great'), { ...rule('ultra'), topAtkMin: '120', topN: '37' });
    dropRules(t, (r) => r.league === 'ultra');
    setSpecies(t, 'azumarill');
    addLeague(t, 'ultra');
    expect(t.rules[1]).toMatchObject({ league: 'ultra', topN: '37', topAtkMin: '' });
    setSpecies(t, 'medicham');
    expect(t.rules[1].topAtkMin).toBe('120');
  });
});

describe('a league turned off and on again', () => {
  it('has its spreads as they were, all of them', () => {
    const t = card('medicham', rule('great'), { ...rule('ultra'), topN: '37' }, { ...rule('ultra'), mode: 'stats', atkMin: '120' });
    const was = structuredClone(t.rules);
    dropRules(t, (r) => r.league === 'ultra');
    expect(t.rules).toHaveLength(1);
    addLeague(t, 'ultra');
    expect(t.rules).toEqual(was);
  });
  it('is new when it was never on, and once a spread was removed from a league still on', () => {
    const t = card('medicham', rule('great'), { ...rule('great'), topN: '5' });
    dropRules(t, (_, i) => i === 1);
    addLeague(t, 'ultra');
    expect(t.rules).toEqual([rule('great'), rule('ultra')]);
    dropRules(t, (r) => r.league === 'great');
    addLeague(t, 'great');
    expect(t.rules.map((r) => `${r.league} ${r.topN}`)).toEqual(['ultra 100', 'great 100']); // not the one removed for itself
  });
  it('never goes over the limit of spreads', () => {
    const t = card('medicham', rule('great'), rule('ultra'), rule('ultra'));
    dropRules(t, (r) => r.league === 'ultra');
    while (t.rules.length < MAX_RULES - 1) t.rules.push(rule('great'));
    addLeague(t, 'ultra');
    expect(t.rules).toHaveLength(MAX_RULES);
  });
});

describe('Undo', () => {
  it('puts everything back, with what the cards remember', () => {
    const st: State = { ...example(), targets: [card('medicham', rule('great'), { ...rule('ultra'), topAtkMin: '120' }), card('umbreon')] };
    const was = structuredClone(st), [t] = st.targets;
    setSpecies(t, 'azumarill');
    const back = snapshot(st);
    dropRules(t, (r) => r.league === 'ultra');
    st.targets.pop();
    st.guardsOff.push('!shiny');
    t.rules[0].topN = '5';
    const now = back();
    expect(now.targets[0]).toBe(t);
    expect(now.guardsOff).toEqual(was.guardsOff);
    setSpecies(now.targets[0], 'medicham');
    expect(now).toEqual(was);
  });
  it('can be done after another change was undone', () => {
    const st: State = { ...example(), targets: [card('medicham'), card('umbreon')] }, was = structuredClone(st);
    const first = snapshot(st);
    st.targets.pop();
    first();
    expect(first()).toEqual(was);
  });
});

describe('the same choices', () => {
  it('are the same settings in whatever order they were made, and after a reload', () => {
    const orders = [[TRADED, BUILT, 'only'], [BUILT, 'only', TRADED], ['only', BUILT, TRADED], [BUILT, TRADED, 'only']];
    const all = orders.map((o) => {
      const st = example();
      for (const x of o) if (x === 'only') setShadows(st, 'only'); else setOptional(st, x, true);
      return st;
    });
    for (const st of all) {
      expect(st.guardsOn).toEqual(all[0].guardsOn);
      expect(migrate(JSON.parse(JSON.stringify(st)))).toEqual(st);
      expect(decodeState(encodeState(st)).guardsOn).toEqual(st.guardsOn);
    }
    expect(all[0].guardsOn).toContain(ONLY_SHADOW);
    setOptional(all[0], BUILT, false);
    expect(all[0].guardsOn).not.toContain(BUILT);
  });
  it('are the same spread whatever is typed in fields its kind does not use', () => {
    const top = { ...rule('great'), atkMin: '1', defMax: '3', productMin: '9' };
    expect(inUse(top)).toEqual(rule('great'));
    expect(inUse({ ...top, mode: 'stats', topN: '5', topAtkMin: '100' })).toEqual({ ...rule('great'), mode: 'stats', atkMin: '1', defMax: '3', productMin: '9' });
    expect(inUse({ ...rule('great'), topAtkMin: '100' })).not.toEqual(rule('great'));
  });
});

describe('what the IV checker can answer', () => {
  it('counts terms that go by IVs, CP and HP, and no others', () => {
    for (const t of ['!3*', '!4*', '!3*&!4*', '!cp1400-1500', 'hp-100', '0-1defense,3hp']) expect(byStatsAlone(t), t).toBe(true);
    for (const t of ['!shiny', '!#', '!hatched', '!3*,shiny', '!kanto', '@3move', '!4attack', '!somethingnew']) expect(byStatsAlone(t), t).toBe(false);
  });
});

describe('settings behind a control of their own', () => {
  it('choosing which Shadow Pokémon to sort leaves every other protection as it was', () => {
    const st: State = { ...example(), guardsOff: ['!shiny', '!xxs'], guardsOn: [TRADED] };
    const seen = (['both', 'only', 'both', 'none', 'only', 'only', 'none'] as const).map((to) => { setShadows(st, to); return [shadowsOf(st), [...st.guardsOff], [...st.guardsOn]]; });
    const off = ['!shiny', '!xxs'], both = ['both', [...off, '!shadow'], [TRADED]], only = ['only', [...off, '!shadow'], [TRADED, ONLY_SHADOW]], none = ['none', off, [TRADED]];
    expect(seen).toEqual([both, only, both, none, only, only, none]);
  });
  it('a least CP left from another league doesn\'t count in Master League, which shows no field for it', () => {
    expect([minCp({ ...rule('master'), cpMin: '1400' }), minCp({ ...rule('great'), cpMin: '1400' }), minCp(rule('great')), minCp({ ...rule('great'), cpMin: 'x' })]).toEqual([0, 1400, 0, 0]);
  });
  it('every protection that is on is written into the strings: the usual ones, the optional ones and the typed ones', () => {
    const st: State = { ...example(), guardsOff: ['!shiny'], guardsOn: [TRADED, BUILT], extraGuards: '!hatched&!traded | !kanto' };
    expect(guardsFor(st)).toEqual(guardsFor(example()).filter((t) => t !== '!shiny'));
    expect(guardsFor(example())).toEqual(GUARD_LABELS.map(([t]) => t));
    expect(ownTerms(st)).toEqual([TRADED, BUILT, '!hatched', '!kanto']);
  });
});
