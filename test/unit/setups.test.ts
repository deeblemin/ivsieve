import { describe, expect, it } from 'vitest';
import { prng } from '../helpers';
import {
  MAX_NAME, MAX_SETUPS, addSetup, autoName, byId, canonical, cleanName, deleteSetup, followName, fresh, isUntouchedExample, matchSetup,
  parseStore, renameSetup, restoreSetup, sameSettings, serialize, uniqueName, updateSetup, type Store,
  relabelName, addSetups, ownName, removeAdded,
} from '../../src/app/setups';
import { example, migrate, rule, type State } from '../../src/app/state';

const withSpecies = (...ids: string[]): State => ({ ...example(), targets: ids.map((species) => ({ species, family: true, rules: [rule('great')] })) });
const names: Record<string, string> = { azumarill: 'Azumarill', medicham: 'Medicham', registeel: 'Registeel', lanturn: 'Lanturn', bastiodon: 'Bastiodon' };
const lookup = (id: string) => names[id];
const three = (): Store => {
  let s = fresh(withSpecies('azumarill'));
  s = addSetup(s, withSpecies('medicham'), 'Medicham').store;
  s = addSetup(s, withSpecies('registeel'), 'Registeel').store;
  return s;
};

describe('reading saved setups', () => {
  it('starts empty, or wraps older saved settings as "My setup"', () => {
    expect(parseStore(null, null).store).toBeNull();
    const { store } = parseStore(null, JSON.stringify(withSpecies('medicham')));
    expect(store!.setups).toHaveLength(1);
    expect(store!.setups[0].name).toBe('My setup');
    expect(store!.setups[0].state.targets[0].species).toBe('medicham');
  });
  it('round-trips', () => {
    const s = three();
    const back = parseStore(serialize(s), JSON.stringify(byId(s, s.current)!.state)).store!;
    expect(back).toEqual(s);
  });
  it('repairs damaged lists without throwing, and flags them', () => {
    for (const raw of ['{', '[]', '"x"', '{"setups":5}', 'null']) {
      const r = parseStore(raw, JSON.stringify(withSpecies('lanturn')));
      expect(r.store!.setups[0].state.targets[0].species, raw).toBe('lanturn');
    }
    expect(parseStore('{', null).corrupt).toBe(true);
    const odd = parseStore(JSON.stringify({ current: 'zzz', setups: [
      { id: 'BAD ID!', name: '  <b>A</b>\u0000\n ', state: { targets: 'x' } },
      { id: 'same', name: '', state: withSpecies('medicham') },
      { id: 'same', name: 'Dup id', state: withSpecies('lanturn') },
      null, 7,
    ] }), null).store!;
    expect(odd.setups).toHaveLength(3);
    expect(new Set(odd.setups.map((s) => s.id)).size).toBe(3);
    for (const s of odd.setups) expect(s.id).toMatch(/^[a-z0-9-]{1,40}$/);
    expect(odd.setups[0].name).toBe('<b>A</b>'); // kept as text; the page escapes it
    expect(odd.setups[1].name).toBe('Setup 2');
    expect(odd.current).toBe(odd.setups[0].id);
  });
  it('keeps at most 100 setups, with unique names', () => {
    const many = { current: 'a0', setups: Array.from({ length: MAX_SETUPS + 5 }, (_, i) => ({ id: `a${i}`, name: 'Same', state: example() })) };
    const s = parseStore(JSON.stringify(many), null).store!;
    expect(s.setups).toHaveLength(MAX_SETUPS);
    expect(new Set(s.setups.map((x) => x.name.toLowerCase())).size).toBe(MAX_SETUPS);
  });
  it('leaves a name the player typed alone, whatever it looks like, until they clear it', () => {
    const en = (id: string) => ({ medicham: 'Medicham', azumarill: 'Azumarill' })[id];
    const med = withSpecies('medicham'), azu = withSpecies('azumarill');
    let s = fresh(med, 'Medicham');
    const id = s.current;
    s = parseStore(serialize(renameSetup(s, id, 'Medicham (2026)', true)), null).store!;
    expect(followName(s.setups[0], med, azu, en, [])).toBe('Medicham (2026)');
    expect(relabelName(s.setups[0], med, en, () => 'Charmina', [])).toBe('Medicham (2026)');
    s = parseStore(serialize(renameSetup(s, id, 'Medicham')), null).store!;
    expect(followName(s.setups[0], med, azu, en, [])).toBe('Azumarill');
  });
  it('takes changes an older version of the page saved to the single settings slot', () => {
    const s = three();
    const changed = withSpecies('bastiodon');
    const back = parseStore(serialize(s), JSON.stringify(changed)).store!;
    expect(byId(back, back.current)!.state.targets[0].species).toBe('bastiodon');
    expect(back.setups.filter((x) => x.id !== back.current).map((x) => x.state.targets[0].species)).toEqual(['azumarill', 'medicham']);
  });
  it('never pollutes object prototypes or keeps junk', () => {
    const raw = `{"current":"a","setups":[{"id":"a","name":"x","state":{"__proto__":{"polluted":1},"junk":"${'x'.repeat(50_000)}","words":{"__proto__":"y","hp":"ps"},"targets":[{"species":"azumarill","rules":[{"league":"x","cpMin":5,"maxLevel":"40"}]}]}}]}`;
    const s = parseStore(raw, null).store!;
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    const st = s.setups[0].state;
    expect(serialize(s).length).toBeLessThan(3000);
    expect(st.words).toEqual({ hp: 'ps' });
    expect(st.targets[0].rules[0]).toMatchObject({ league: 'great', cpMin: '5', maxLevel: 40 });
  });
  it('treats a device with only the untouched example as having nothing saved', () => {
    expect(isUntouchedExample(fresh())).toBe(true);
    expect(isUntouchedExample(fresh(withSpecies('medicham')))).toBe(false);
    expect(isUntouchedExample(three())).toBe(false);
  });
});

describe('comparing settings', () => {
  it('ignores the order protections and words were set in', () => {
    const a = { ...example(), guardsOff: ['!shiny', '!lucky'], words: { hp: 'ps', cp: 'pc' } };
    const b = { ...example(), guardsOff: ['!lucky', '!shiny'], words: { cp: 'pc', hp: 'ps' } };
    expect(sameSettings(a, b)).toBe(true);
    expect(sameSettings(a, { ...b, guardsOff: ['!lucky'] })).toBe(false);
  });
  it('finds the matching setup, preferring this tab\'s own when two are identical', () => {
    let s = three();
    const dup = addSetup(s, byId(s, s.setups[1].id)!.state, 'Medicham copy');
    s = dup.store;
    expect(matchSetup(s, withSpecies('medicham'))!.id).toBe(s.setups[1].id);
    expect(matchSetup(s, withSpecies('medicham'), [dup.id])!.id).toBe(dup.id);
    expect(matchSetup(s, withSpecies('lanturn'))).toBeUndefined();
  });
  it('compares like the page saves (any state, any order)', () => {
    const { rand } = prng(7);
    const all = ['!shiny', '!lucky', '!shadow', '!#', '!costume', '!xxl'];
    for (let i = 0; i < 200; i++) {
      const offs = all.filter(() => rand() < 0.5).sort(() => rand() - 0.5);
      const a = { ...example(), guardsOff: offs };
      const b = { ...example(), guardsOff: [...offs].reverse() };
      expect(canonical(a)).toBe(canonical(b));
      expect(canonical(migrate(JSON.parse(JSON.stringify(a))))).toBe(canonical(a));
    }
  });
});

describe('names', () => {
  it('cleans names', () => {
    expect(cleanName('  a\tb\n\u2028c  ')).toBe('a b c');
    expect(cleanName('x'.repeat(100))).toHaveLength(MAX_NAME);
    expect(cleanName(null)).toBe('');
  });
  it('numbers repeated names, case-insensitively, within the length limit', () => {
    expect(uniqueName('GL', [])).toBe('GL');
    expect(uniqueName('GL', ['gl', 'GL (2)'])).toBe('GL (3)');
    const long = 'y'.repeat(MAX_NAME);
    expect(uniqueName(long, [long]).length).toBeLessThanOrEqual(MAX_NAME);
    expect(uniqueName(long, [long])).toMatch(/ \(2\)$/);
  });
  it('names a setup after its species', () => {
    expect(autoName(withSpecies('azumarill', 'medicham'), lookup, [])).toBe('Azumarill, Medicham');
    expect(autoName(withSpecies('azumarill', 'medicham', 'registeel', 'lanturn', 'bastiodon'), lookup, [])).toBe('Azumarill, Medicham, Registeel +2');
    expect(autoName(withSpecies('azumarill'), lookup, ['Azumarill'])).toBe('Azumarill (2)');
    expect(autoName(withSpecies(''), lookup, [])).toBe('New setup');
    expect(autoName(withSpecies('azumarill'), lookup, [], 'Shared: ')).toBe('Shared: Azumarill');
  });
  it('lets a name the page gave follow the species, never one the player typed', () => {
    const azu = withSpecies('azumarill'), med = withSpecies('medicham'), none = withSpecies('');
    expect(followName({ name: 'My setup' }, azu, azu, lookup, [])).toBe('Azumarill'); // the old placeholder takes its species' name
    expect(followName({ name: 'My setup' }, none, none, lookup, [])).toBe('My setup'); // nothing to name it after yet
    expect(followName({ name: 'New setup' }, none, med, lookup, [])).toBe('Medicham');
    expect(followName({ name: 'Azumarill (2)' }, azu, med, lookup, ['Azumarill'])).toBe('Medicham'); // a copy, once changed
    expect(followName({ name: 'Azumarill (2)' }, azu, azu, lookup, ['Azumarill'])).toBe('Azumarill (2)'); // unchanged: kept
    expect(followName({ name: 'Azumarill' }, azu, med, lookup, ['Medicham'])).toBe('Medicham (2)');
    expect(followName({ name: 'Shared: Azumarill' }, azu, med, lookup, [])).toBe('Shared: Medicham');
    expect(followName({ name: 'GL sweep' }, azu, med, lookup, [])).toBe('GL sweep');
    // Its only species removed: back to the placeholder, so the next species picked names it again.
    expect(followName({ name: 'Azumarill' }, azu, none, lookup, [])).toBe('New setup');
    expect(followName({ name: 'New setup' }, none, med, lookup, [])).toBe('Medicham');
    expect(followName({ name: 'GL sweep' }, azu, none, lookup, [])).toBe('GL sweep');
  });
  it('moves a name the page gave in English to the game language, never one the player typed', () => {
    const med = withSpecies('medicham'), azu = withSpecies('azumarill');
    const fr = (id: string) => ({ medicham: 'Charmina', azumarill: 'Azumarill' } as Record<string, string>)[id];
    expect(followName({ name: 'Medicham' }, med, med, fr, [], lookup)).toBe('Charmina');
    expect(followName({ name: 'Shared: Medicham' }, med, med, fr, [], lookup)).toBe('Shared: Charmina');
    expect(followName({ name: 'Charmina' }, med, azu, fr, [], lookup)).toBe('Azumarill');
    expect(followName({ name: 'Medicham' }, med, azu, fr, [], lookup)).toBe('Azumarill');
    expect(followName({ name: 'GL sweep' }, med, med, fr, [], lookup)).toBe('GL sweep');
  });
});

describe('changing setups', () => {
  it('adds, opening the new one, up to the limit', () => {
    let s = fresh();
    for (let i = 1; i < MAX_SETUPS; i++) s = addSetup(s, example(), 'X').store;
    expect(s.setups).toHaveLength(MAX_SETUPS);
    expect(s.current).toBe(s.setups.at(-1)!.id);
    expect(() => addSetup(s, example(), 'X')).toThrow();
  });
  it('renames, keeping the old name when the new one is blank', () => {
    const s = three();
    const id = s.setups[1].id;
    expect(byId(renameSetup(s, id, ' GL sweep '), id)!.name).toBe('GL sweep');
    expect(renameSetup(s, id, '   ')).toBe(s);
    expect(byId(renameSetup(s, id, 'registeel'), id)!.name).toBe('registeel (2)');
  });
  it('deletes and opens the one before; the last one stays', () => {
    const s = three();
    const r = deleteSetup({ ...s, current: s.setups[1].id }, s.setups[1].id)!;
    expect(r.store.setups.map((x) => x.name)).toEqual(['My setup', 'Registeel']);
    expect(r.store.current).toBe(s.setups[0].id);
    expect(deleteSetup(r.store, r.store.setups[0].id)!.store.current).toBe(s.setups[2].id);
    expect(deleteSetup(fresh(), fresh().current)).toBeNull();
  });
  it('undoing a delete puts it back in place without losing setups added since', () => {
    const s = three();
    const r = deleteSetup(s, s.setups[1].id)!;
    const later = addSetup(r.store, withSpecies('lanturn'), 'Lanturn').store; // e.g. in another tab
    const back = restoreSetup(later, r.removed, r.index);
    expect(back.setups.map((x) => x.name)).toEqual(['My setup', 'Medicham', 'Registeel', 'Lanturn']);
    expect(restoreSetup(back, r.removed, r.index)).toBe(back); // twice is harmless
  });
  it('saves only the setup being edited', () => {
    const s = three();
    const next = updateSetup(s, s.setups[2].id, withSpecies('bastiodon'));
    expect(next.setups.map((x) => x.state.targets[0].species)).toEqual(['azumarill', 'medicham', 'bastiodon']);
  });
});

describe('names in another game language', () => {
  const st: State = { ...example(), targets: [{ species: 'medicham', family: true, rules: [rule('great')] }] };
  const fr = (id: string) => (id === 'medicham' ? 'Charmina' : undefined), en = (id: string) => (id === 'medicham' ? 'Medicham' : undefined);
  it('renames a name the page gave, keeping its prefix and making it unique', () => {
    expect(relabelName({ name: 'Charmina' }, st, fr, en, [])).toBe('Medicham');
    expect(relabelName({ name: 'Charmina (2)' }, st, fr, en, ['Medicham'])).toBe('Medicham (2)');
    expect(relabelName({ name: 'Shared: Charmina' }, st, fr, en, [])).toBe('Shared: Medicham');
  });
  it('leaves typed names and placeholders alone', () => {
    expect(relabelName({ name: 'My medicham' }, st, fr, en, [])).toBe('My medicham');
    expect(relabelName({ name: 'New setup' }, { ...st, targets: [] }, fr, en, [])).toBe('New setup');
  });
});

describe('several setups at once', () => {
  const inc = (name: string, ...ids: string[]) => ({ name, state: withSpecies(...ids) });
  it('adds them after the ones here, which stay as they are, and keeps the open one open', () => {
    const s = three(), { store, added } = addSetups(s, [inc('GL', 'lanturn'), inc('', 'medicham'), inc('gl', 'bastiodon'), inc('', 'medicham', 'lanturn')], lookup);
    expect(store!.setups.slice(0, 3)).toEqual(s.setups);
    expect(store!.current).toBe(s.current);
    expect(added.map((x) => x.name)).toEqual(['GL', 'Medicham (2)', 'gl (2)', 'Medicham, Lanturn']);
    expect(added.map((x) => x.typed)).toEqual([true, undefined, true, undefined]);
    expect(new Set(store!.setups.map((x) => x.id)).size).toBe(7);
    expect(removeAdded(store!, added, s)).toEqual(s);
  });
  it('fills the list and no further', () => {
    let s = three();
    while (s.setups.length < MAX_SETUPS - 2) s = addSetup(s, withSpecies('lanturn'), 'L').store;
    const r = addSetups(s, [inc('a', 'medicham'), inc('b', 'medicham'), inc('c', 'medicham')], lookup);
    expect([r.added.length, r.store!.setups.length]).toEqual([2, MAX_SETUPS]);
    expect(addSetups(r.store, [inc('d', 'medicham')], lookup)).toEqual({ store: r.store, added: [] });
  });
  it('starts the list on a new device, and takes the place of the untouched example, under its id', () => {
    const none = addSetups(null, [inc('A', 'medicham'), inc('B', 'lanturn')], lookup);
    expect(none.store!.current).toBe(none.added[0].id);
    const ex = fresh(example(), 'Azumarill'), r = addSetups(ex, [inc('A', 'medicham'), inc('B', 'lanturn')], lookup);
    expect(r.store!.setups.map((x) => x.name)).toEqual(['A', 'B']);
    expect(r.store!.setups[0]).toMatchObject({ id: ex.current, rev: 2 });
    expect(removeAdded(r.store!, r.added, ex)).toEqual({ ...ex, setups: [{ ...ex.setups[0], rev: 3 }] }); // back as the newest version, for other tabs
    expect(removeAdded(none.store!, none.added, null).setups).toHaveLength(1); // never an empty list
    const named = renameSetup(ex, ex.current, 'Mine', true); // named by the player: worth keeping
    expect(addSetups(named, [inc('A', 'medicham')], lookup).store!.setups.map((x) => x.name)).toEqual(['Mine', 'A']);
  });
  it('is undone without losing a setup changed since', () => {
    const s = three(), r = addSetups(s, [inc('A', 'lanturn'), inc('B', 'bastiodon')], lookup);
    const later = updateSetup(renameSetup(r.store!, r.added[0].id, 'A2'), r.added[1].id, withSpecies('registeel'));
    expect(removeAdded(later, r.added, s).setups.map((x) => x.name)).toEqual(['Azumarill', 'Medicham', 'Registeel', 'B'].map((x, i) => (i ? x : 'My setup')));
  });
  it('sends only names the player gave', () => {
    const own = (name: string, st: State, typed?: true) => ownName({ name, typed }, st, (id) => ({ medicham: 'Meditalis' })[id] ?? lookup(id), lookup);
    for (const nm of ['My setup', 'New setup (2)', 'Medicham', 'Meditalis', 'Meditalis (3)', 'Shared: Medicham', 'Shared: Meditalis (2)']) expect(own(nm, withSpecies('medicham')), nm).toBe('');
    expect(own('GL sweep', withSpecies('medicham'))).toBe('GL sweep'); // typed in a release that didn't note it
    expect(own('Medicham', withSpecies('medicham'), true)).toBe('Medicham');
    const long = withSpecies('azumarill', 'medicham', 'registeel', 'lanturn', 'bastiodon');
    expect(own(autoName(long, lookup, [], 'Shared: '), long)).toBe('');
  });
});
