/**
 * Compatibility: links people shared and setups people saved must keep opening as the same settings, release after
 * release. If a test here fails after you changed the settings, read docs/compatibility.md before touching the test.
 */
import { describe, expect, it } from 'vitest';
import links1 from '../fixtures/links-v1.json';
import saved1 from '../fixtures/setups-v1.json';
import links2 from '../fixtures/links-v2.json';
import saved2 from '../fixtures/setups-v2.json';
import links3 from '../fixtures/links-v3.json';
import saved3 from '../fixtures/setups-v3.json';
import links4 from '../fixtures/links-v4.json';
import saved4 from '../fixtures/setups-v4.json';
import links5 from '../fixtures/links-v5.json';
import saved5 from '../fixtures/setups-v5.json';
import links6 from '../fixtures/links-v6.json';
import saved6 from '../fixtures/setups-v6.json';
import {
  readCompact,  FROZEN_V1, FROZEN_V2, FROZEN_V3, FROZEN_V4, FROZEN_V5, FROZEN_V6, SCHEMA, allPart, blankTarget, compact, decodeState, encodeState, example, expandV1, linkValue, migrate, rule, upgradeState, type State,
} from '../../src/app/state';
import { loadState, parseStore, serialize, type Store } from '../../src/app/setups';

/** Golden fixtures of every version: written once when that version shipped, never edited. */
const LINKS: Record<number, { name: string; link: string; settings: unknown }[]> = { 1: links1, 2: links2, 3: links3, 4: links4, 5: links5, 6: links6 };
const SAVED: Record<number, { stamped: string; expected: unknown }> = { 1: saved1, 2: saved2, 3: saved3, 4: saved4, 5: saved5, 6: saved6 };
const saved = saved1;
/** What settings saved by version v must open as today: that version's settings run through the upgrade steps. */
const today = (settings: unknown, v: number) => migrate(upgradeState(settings, v));
const storeToday = (store: unknown, v: number) => { const s = store as Store; return { ...s, setups: s.setups.map((x) => ({ ...x, state: today(x.state, v) })) }; };

const HOW = 'The settings shape or its defaults changed. Bump SCHEMA, freeze the old defaults, add an upgrade step and new fixtures: see docs/compatibility.md.';

/** The fields of each settings version, recorded when that version shipped. */
const FIELDS: Record<number, { state: string[]; target: string[]; rule: string[]; all?: string[]; own?: string[] }> = {
  1: {
    state: ['catchDays', 'extraGuards', 'fresh', 'guardsOff', 'keepFunctional', 'keepHundo', 'keepNundo', 'lang', 'maxLen', 'prefer', 'targets', 'words'],
    target: ['family', 'rules', 'species'],
    rule: ['atkMax', 'atkMin', 'bestBuddy', 'cpMin', 'defMax', 'defMin', 'hpMax', 'hpMin', 'league', 'maxLevel', 'mode', 'productMin', 'rankBy', 'topN'],
  },
  2: {
    state: ['catchDays', 'extraGuards', 'fresh', 'guardsOff', 'keepFunctional', 'keepHundo', 'keepNundo', 'lang', 'maxLen', 'prefer', 'targets', 'words'],
    target: ['family', 'rules', 'species'],
    rule: ['atkMax', 'atkMin', 'bestBuddy', 'bulkMin', 'cpMin', 'defMax', 'defMin', 'hpMax', 'hpMin', 'league', 'maxLevel', 'mode', 'productMin', 'rankBy', 'topAtkMin', 'topN'],
  },
  3: {
    state: ['catchDays', 'extraGuards', 'fresh', 'guardsOff', 'keepFunctional', 'keepHundo', 'keepNundo', 'lang', 'maxLen', 'prefer', 'targets', 'words'],
    target: ['family', 'rules', 'species'],
    rule: ['atkMax', 'atkMin', 'bestBuddy', 'bulkMin', 'cpMin', 'defMax', 'defMin', 'hpMax', 'hpMin', 'league', 'maxLevel', 'mode', 'productMin', 'rankBy', 'topAtkMin', 'topN'],
  },
  4: {
    state: ['catchDays', 'extraGuards', 'fresh', 'guardsOff', 'keepFunctional', 'keepHundo', 'keepNundo', 'lang', 'maxLen', 'prefer', 'targets', 'words'],
    target: ['family', 'rules', 'species'],
    rule: ['atkMax', 'atkMin', 'bestBuddy', 'bulkMin', 'cpMin', 'defMax', 'defMin', 'hpMax', 'hpMin', 'league', 'maxLevel', 'mode', 'productMin', 'rankBy', 'topAtkMin', 'topN'],
  },
  5: {
    state: ['catchDays', 'extraGuards', 'fresh', 'guardsOff', 'guardsOn', 'keepFunctional', 'keepHundo', 'keepNundo', 'lang', 'maxLen', 'prefer', 'targets', 'words'],
    target: ['family', 'rules', 'species'],
    rule: ['atkMax', 'atkMin', 'bestBuddy', 'bulkMin', 'cpMin', 'defMax', 'defMin', 'hpMax', 'hpMin', 'league', 'maxLevel', 'mode', 'productMin', 'rankBy', 'topAtkMin', 'topN'],
  },
  // `all`, and a target's `how` and `stars`, are there only in a setup for all species.
  6: {
    state: ['catchDays', 'extraGuards', 'fresh', 'guardsOff', 'guardsOn', 'keepFunctional', 'keepHundo', 'keepNundo', 'lang', 'maxLen', 'prefer', 'targets', 'words'],
    target: ['family', 'rules', 'species'],
    rule: ['atkMax', 'atkMin', 'bestBuddy', 'bulkMin', 'cpMin', 'defMax', 'defMin', 'hpMax', 'hpMin', 'league', 'maxLevel', 'mode', 'productMin', 'rankBy', 'topAtkMin', 'topN'],
    all: ['amount', 'cups', 'leagues', 'megas', 'own', 'pastes', 'raid', 'raidAttack', 'sort'],
    own: ['master', 'near', 'rest', 'score', 'species', 'top'],
  },
};
const FROZEN: Record<number, { rule: object; target: object; top: object; all?: object }> = { 1: FROZEN_V1, 2: FROZEN_V2, 3: FROZEN_V3, 4: FROZEN_V4, 5: FROZEN_V5, 6: FROZEN_V6 };
const sorted = (o: object) => Object.keys(o).sort();

describe('settings contract (fails when the settings change without a new version)', () => {
  it('has the fields recorded for this version', () => {
    const st = example();
    expect(sorted(st), HOW).toEqual(FIELDS[SCHEMA].state);
    expect(sorted(st.targets[0]), HOW).toEqual(FIELDS[SCHEMA].target);
    expect(sorted(rule()), HOW).toEqual(FIELDS[SCHEMA].rule);
    expect(sorted(allPart()), HOW).toEqual(FIELDS[SCHEMA].all);
    expect(sorted(allPart().own), HOW).toEqual(FIELDS[SCHEMA].own);
  });
  it("leaves out exactly the app's current defaults", () => {
    const { targets, ...top } = example();
    const { rules, ...target } = blankTarget();
    expect(top, HOW).toEqual(FROZEN[SCHEMA].top);
    expect(target, HOW).toEqual(FROZEN[SCHEMA].target);
    expect(rules, HOW).toEqual([FROZEN[SCHEMA].rule]);
    expect(allPart(), HOW).toEqual(FROZEN[SCHEMA].all);
    expect(targets[0].rules[0], HOW).toEqual(FROZEN[SCHEMA].rule);
  });
  it('freezes the defaults so nothing can change them at run time', () => {
    for (const f of Object.values(FROZEN)) expect(Object.isFrozen(f.rule) && Object.isFrozen(f.top) && Object.isFrozen(f.target)).toBe(true);
  });
  it('has fixtures and frozen defaults for every version up to this one', () => {
    for (let v = 1; v <= SCHEMA; v++) { expect(LINKS[v], `links-v${v}.json`).toBeDefined(); expect(SAVED[v], `setups-v${v}.json`).toBeDefined(); expect(FROZEN[v]).toBeDefined(); expect(FIELDS[v]).toBeDefined(); }
  });
});

describe('links people already shared', () => {
  for (const [v, list] of Object.entries(LINKS)) {
    for (const f of list) {
      it(`opens version ${v} link "${f.name}" as the same settings`, () => {
        expect(decodeState(f.link)).toEqual(today(f.settings, +v));
      });
    }
  }
  // Said without the upgrade steps themselves: the tests above run them on both sides, so a step that lost something would pass.
  it.each(Object.entries(LINKS).flatMap(([v, list]) => list.map((f) => [v, f.name, f] as const)))('keeps every choice of a version %s link: %s', (_, __, f) => {
    const st = decodeState(f.link), { targets, maxLen: _own, ...rest } = f.settings as State;
    expect(st).toMatchObject(rest);
    expect(st.targets).toHaveLength(targets.length);
    targets.forEach((t, i) => {
      const { rules: _rules, ...rest } = t;
      expect(st.targets[i]).toMatchObject(rest);
      expect(st.targets[i].rules).toHaveLength(t.rules.length);
      t.rules.forEach((r, j) => expect(st.targets[i].rules[j]).toMatchObject(r));
    });
  });
  it('never writes the paste length into a link: it is each device\'s own', () => {
    for (const maxLen of [300, 4999, 10000, 20000]) {
      const v = encodeState({ ...example(), maxLen });
      expect(v).toBe(encodeState(example()));
      expect(JSON.stringify(compact({ ...example(), maxLen }))).not.toContain('maxLen');
    }
  });
  it('writes links of this version exactly as its fixtures recorded', () => {
    for (const f of LINKS[SCHEMA]) expect(encodeState(f.settings as State), f.name).toBe(f.link);
  });
  it('upgrades the old 4,999-character default to 5,000, and keeps any other length', () => {
    expect(decodeState(links2[0].link).maxLen).toBe(5000);
    expect(decodeState(links1[0].link).maxLen).toBe(5000);
    expect(upgradeState({ maxLen: 4998 }, 2).maxLen).toBe(4998);
    expect(upgradeState({ maxLen: 10000 }, 1).maxLen).toBe(10000);
  });
  it('upgrades version 1 spreads with the new limits blank, so they keep the same IVs', () => {
    const st = decodeState(links1[2].link);
    for (const r of st.targets.flatMap((t) => t.rules)) expect([r.bulkMin, r.topAtkMin]).toEqual(['', '']);
  });
});

describe('setups people already saved', () => {
  for (const [v, f] of Object.entries(SAVED)) {
    it(`opens a list saved by version ${v}`, () => {
      const { store, corrupt, schema } = parseStore(f.stamped, null);
      expect(corrupt).toBe(false);
      expect(schema).toBe(+v);
      expect(store).toEqual(storeToday(f.expected, +v));
    });
  }
  it.each(Object.keys(SAVED))('keeps every setup and every choice in a list saved by version %s', (v) => {
    const { store } = parseStore(SAVED[+v].stamped, null), was = SAVED[+v].expected as Store;
    expect(store!.current).toBe(was.current);
    expect(store!.setups.map((s) => [s.id, s.name])).toEqual(was.setups.map((s) => [s.id, s.name]));
    was.setups.forEach(({ state: { targets, maxLen: _own, ...rest } }, i) => {
      expect(store!.setups[i].state).toMatchObject(rest);
      expect(store!.setups[i].state.targets).toMatchObject(targets);
    });
  });
  it('opens a list saved before lists carried a version (they are version 1)', () => {
    const { store, schema } = parseStore(saved.unstamped, null);
    expect(schema).toBe(1);
    expect(store).toEqual(storeToday(saved.expected, 1));
  });
  it('reads the single settings slot an older page wrote (always version 1)', () => {
    const { store } = parseStore(null, saved.legacySlot);
    expect(store!.setups[0].state).toEqual(today(JSON.parse(saved.legacySlot), 1));
  });
  it('stamps the version on every save', () => {
    expect(JSON.parse(serialize(saved.expected as never)).schema).toBe(SCHEMA);
  });
});

describe('links', () => {
  it('leave out every default: the example is a short link', () => {
    expect(encodeState(example()).length).toBeLessThan(60);
    expect(compact(example())).toEqual({ t: [{ species: 'azumarill' }] });
  });
  it('stay far below the size limit for a large but realistic setup', () => {
    const st = example();
    st.targets = Array.from({ length: 12 }, (_, i) => ({ species: `species${i}`, family: true, rules: [rule('great'), rule('ultra'), { ...rule('little'), mode: 'stats', atkMax: '2', defMin: '13', hpMin: '13' }] }));
    st.extraGuards = '!#pvp&!traded&!4*';
    const len = encodeState(st).length;
    expect(len).toBeLessThan(4000); // short enough to paste anywhere
    expect(decodeState(encodeState(st))).toEqual(st);
  });
  it('round-trip any settings that pass migrate', () => {
    const st = migrate({ targets: [{ species: 'x', family: false, rules: [{ league: 'master', maxLevel: 40, bestBuddy: false, mode: 'stats', rankBy: 'bulk', topN: '', cpMin: '1' }, {}] }, {}], words: { a: 'b' }, guardsOff: ['!shiny'] });
    expect(decodeState(encodeState(st))).toEqual(st);
  });
  it('fill a missing target list and rule list from the defaults', () => {
    expect(expandV1({}).targets).toEqual([]);
    expect(expandV1({ t: [{}] }).targets).toEqual([{ species: '', family: true, rules: [FROZEN_V1.rule] }]);
    expect(expandV1(null)).toMatchObject({ maxLen: 4999 });
    expect(expandV1({ t: [null, { r: [null] }] }).targets).toHaveLength(2);
  });
  it.each([
    ['no version', 'eyJ0IjpbXX0'],
    ['an unknown version', '9.eyJ0IjpbXX0'],
    ['a newer version', `${SCHEMA + 1}.eyJ0IjpbXX0`],
    ['junk after the version', '1.@@@'],
    ['text that is not JSON', '1.bm90IGpzb24'],
  ])('reject a link with %s (the page then ignores it)', (_, link) => {
    expect(() => decodeState(link)).toThrow();
  });
});

describe('upgrade steps (tested with made-up versions 1 to 3)', () => {
  const steps = {
    1: (st: Record<string, unknown>) => ({ ...st, renamed: st.old, old: undefined }),
    2: (st: Record<string, unknown>) => ({ ...st, added: 'default' }),
  };
  it('run in order from the saved version', () => {
    expect(upgradeState({ old: 1 }, 1, steps, 3)).toEqual({ renamed: 1, old: undefined, added: 'default' });
    expect(upgradeState({ renamed: 1 }, 2, steps, 3)).toEqual({ renamed: 1, added: 'default' });
    expect(upgradeState({ x: 1 }, 3, steps, 3)).toEqual({ x: 1 });
  });
  it('fail loudly when a step is missing', () => {
    expect(() => upgradeState({}, 1, { 1: steps[1] }, 3)).toThrow(/version 2/);
  });
  it('run on every saved setup, and on the single slot', () => {
    const ver = { steps: { 1: (st: Record<string, unknown>) => ({ ...st, maxLen: 6000 }) }, to: 2 };
    const { store, schema } = parseStore(saved.unstamped, saved.legacySlot, ver);
    expect(schema).toBe(1);
    expect(store!.setups.every((s) => s.state.maxLen === 6000)).toBe(true);
    // A list already at version 2 is not upgraded again.
    const v2 = JSON.stringify({ ...JSON.parse(saved.stamped), schema: 2 });
    expect(parseStore(v2, null, ver).store!.setups.map((s) => s.state.maxLen)).toEqual(saved.expected.setups.map((s) => s.state.maxLen));
  });
  it('keep what still fits when an upgrade fails, rather than lose the setup', () => {
    const ver = { steps: { 1: () => { throw new Error('bug'); } }, to: 2 };
    expect(loadState({ maxLen: 7000 }, 1, ver).maxLen).toBe(7000);
  });
});

describe('settings that are not whole', () => {
  it('give a species without spreads the usual one, rather than none', () => {
    expect(migrate({ targets: [{ species: 'medicham', rules: [] }] }).targets[0].rules).toEqual([rule('great')]);
  });
  it('say what was cut or left out of a link', () => {
    const said = (raw: unknown) => { const report: string[] = []; migrate(raw, report); return report.join(' '); };
    const target = (rules: unknown[]) => ({ targets: [{ species: 'medicham', rules }] }), many = (n: number) => target(Array.from({ length: n }, () => rule('great')));
    expect(said(target([{ ...rule('great'), cpMin: '1234567890123' }]))).toMatch(/too long and were cut/);
    expect(said(target([{ ...rule('great'), cpMin: '123456789012' }]))).toBe('');
    expect(said(many(12))).toBe('');
    expect(said(many(13))).toMatch(/^A league rule was left out/);
    expect(said(many(14))).toMatch(/^2 league rules were left out/);
    expect(said({ catchDays: 3651 })).toMatch(/more than the 3,650/);
    expect(said({ catchDays: 3650 })).toBe('');
  });
  it('keep only protections that are text of a sane length, and "only Shadow" only where they are sorted', () => {
    expect(migrate({ guardsOff: [5, null, { length: 3 }, 'x'.repeat(81), '!shiny', '!legendary'] }).guardsOff).toEqual(['!shiny']);
    expect(migrate({ guardsOn: ['shadow', '!traded'] }).guardsOn).toEqual(['!traded']);
    expect(migrate({ guardsOff: ['!shadow'], guardsOn: ['shadow', '!traded'] }).guardsOn).toEqual(['!traded', 'shadow']);
  });
  it('keep extra terms up to the limit whole, and cut longer ones between two terms', () => {
    const term = `!${'a'.repeat(99)}`, five = Array(5).fill(term).join('&');
    const exact = five.slice(0, 500); // the last term a little shorter
    expect(migrate({ extraGuards: exact }).extraGuards).toBe(exact);
    expect(migrate({ extraGuards: five }).extraGuards).toBe(Array(4).fill(term).join('&'));
    expect(migrate({ extraGuards: `${exact}&!3*&!4*` }).extraGuards).toBe(`${exact}&!3*&!4*`); // the two for the checkbox don't count
  });
  it('leave out what is not exceptions, in a link for all species whose list of them is damaged', () => {
    const good = [['azumarill', 'medicham'], { how: 'none' }];
    for (const bad of [null, 5, 'ab', {}, [], ['azumarill'], [['azumarill']], ['azumarill', {}], [['azumarill'], 'x'], [['azumarill'], null], [5, {}]]) {
      const st = readCompact(SCHEMA, { x: [bad, good], all: {} });
      expect(st.targets.map((t) => [t.species, t.how]), JSON.stringify(bad)).toEqual([['azumarill', 'none'], ['medicham', 'none']]);
    }
    for (const x of ['ab', 5, null, {}]) expect(readCompact(SCHEMA, { x, all: {} }).targets).toEqual([]);
  });
  it('read corrected words whatever their case, as the game does', () => {
    expect(migrate({ words: { shiny: ' Brillante ' } }).words).toEqual({ shiny: 'brillante' });
  });
});

describe('pasted links', () => {
  const v = encodeState(example());
  it.each([
    [`https://ivsieve.com/#s=${v}`, v],
    [`Try my setup: https://ivsieve.com/#s=${v} (great league)`, v],
    [`https://ivsieve.com/?x=1#x=1&s=${v}`, v],
    [`  ${v}  `, v],
  ])('finds the settings in %s', (text, want) => { expect(linkValue(text)).toBe(want); });
  it.each(['', 'hello', 'https://ivsieve.com/', 'https://ivsieve.com/#s=eyJ0IjpbXX0', `https://ivsieve.com/?s=${v}`, '1.@@@'])('rejects %j', (text) => {
    expect(linkValue(text)).toBeNull();
  });
});
