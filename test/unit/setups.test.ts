import { describe, expect, it } from 'vitest';
import { prng } from '../helpers';
import {
  MAX_NAME, MAX_SETUPS, addSetup, autoName, byId, canonical, cleanName, deleteSetup, followName, fresh, isUntouchedExample, matchSetup,
  parseStore, renameSetup, restoreSetup, sameSettings, serialize, uniqueName, updateSetup, type Store,
  relabelName, addSetups, ownName, placeholder, reconcile, removeAdded, roomFor, sentKey,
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
    const one = fresh();
    expect(deleteSetup(one, one.current)).toBeNull();
    expect(deleteSetup(s, 'not there')).toBeNull();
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

describe('a setup open in two tabs', () => {
  const saved = (rev?: number) => ({ id: 'a', name: 'A', state: withSpecies('medicham'), rev }), key = canonical(withSpecies('lanturn'));
  it('has nothing new when the settings are the same, whatever the count', () => {
    for (const unsaved of [true, false]) for (const rev of [1, 5, 9]) expect(reconcile(saved(rev), { key: canonical(withSpecies('medicham')), rev: 5, unsaved })).toBe('same');
  });
  it('keeps a change of this tab that is about to be saved', () => {
    for (const rev of [1, 5, 9]) expect(reconcile(saved(rev), { key, rev: 5, unsaved: true })).toBe('keep');
  });
  it('saves this tab\'s again only over an older one', () => {
    expect([4, 5, 6, undefined].map((rev) => reconcile(saved(rev), { key, rev: 5, unsaved: false }))).toEqual(['rewrite', 'follow', 'follow', 'follow']);
  });
  it('counts each change on top of the newest version this tab has seen', () => {
    const s = fresh(withSpecies('azumarill'));
    expect(updateSetup(s, s.current, withSpecies('medicham')).setups[0].rev).toBe(2);
    expect(updateSetup(s, s.current, withSpecies('medicham'), 7).setups[0].rev).toBe(8);
    const { rev: _, ...old } = s.setups[0]; // saved before setups were counted
    expect(updateSetup({ ...s, setups: [old] }, s.current, withSpecies('medicham')).setups[0].rev).toBe(1);
  });
});

describe('a saved list read back', () => {
  const list = (s: object, more: object = {}) => JSON.stringify({ schema: 5, current: 'a', setups: [{ id: 'a', name: 'A', state: withSpecies('medicham'), ...s }], ...more });
  it('is damaged when it isn\'t a list, and not when nothing was saved', () => {
    expect(['{', '[]', '5', '{"setups":5}'].map((raw) => parseStore(raw, null).corrupt)).toEqual([true, true, true, true]);
    expect([null, '', list({})].map((raw) => parseStore(raw, null).corrupt)).toEqual([false, false, false]);
  });
  it('takes only whole counts from 0 up, and only real version numbers', () => {
    expect([0, 3, -1, 1.5, '4', null].map((rev) => parseStore(list({ rev }), null).store!.setups[0].rev)).toEqual([0, 3, undefined, undefined, undefined, undefined]);
    expect([1, 5, 9, 0, -2, 1.5, '3', null].map((schema) => parseStore(list({}, { schema }), null).schema)).toEqual([1, 5, 9, 1, 1, 1, 1, 1]);
  });
  it('gives an id that isn\'t text or has other signs in it a new one', () => {
    for (const id of [5, null, 'a b', '"><b>', 'a\n', 'x'.repeat(41), '']) expect(parseStore(list({ id }), null).store!.setups[0].id, String(id)).toMatch(/^[a-z0-9-]{8,40}$/);
  });
  it('keeps the setups when the single slot is damaged', () => {
    expect(parseStore(list({}), '{').store!.setups[0].state.targets[0].species).toBe('medicham');
  });
});

describe('room and names, at the edges', () => {
  it('a full list takes no deleted setup back', () => {
    let s = three();
    const gone = deleteSetup(s, s.setups[1].id)!;
    s = gone.store;
    while (s.setups.length < MAX_SETUPS) s = addSetup(s, example(), 'X').store;
    expect(restoreSetup(s, gone.removed, gone.index)).toBe(s);
    const room = deleteSetup(s, s.setups.at(-1)!.id)!.store;
    expect(restoreSetup(room, gone.removed, gone.index).setups).toHaveLength(MAX_SETUPS);
  });
  it('says how many more fit: an untouched example gives up its place, unless the player named it', () => {
    const ex = fresh(example(), 'Azumarill');
    expect([roomFor(null), roomFor(ex), roomFor(renameSetup(ex, ex.current, 'Mine', true)), roomFor(three())]).toEqual([MAX_SETUPS, MAX_SETUPS, MAX_SETUPS - 1, MAX_SETUPS - 3]);
    expect([placeholder(null), placeholder(three())]).toEqual([null, null]);
  });
  it('tells setups apart by everything but "never powered up"', () => {
    const st = { ...withSpecies('medicham'), catchDays: 3 };
    expect(sentKey({ ...st, fresh: true })).toBe(sentKey(st));
    expect(sentKey({ ...st, guardsOff: ['!shiny'] })).not.toBe(sentKey(st));
    expect(sentKey(withSpecies('lanturn'))).not.toBe(sentKey(withSpecies('medicham')));
  });
  it('undoing an import leaves out only what it added, and a setup the player named since stays', () => {
    const s = three(), { store, added } = addSetups(s, [{ name: 'A', state: withSpecies('lanturn') }, { name: 'B', state: withSpecies('bastiodon') }], lookup);
    const named = renameSetup(store!, added[0].id, 'Mine', true);
    const open = { ...named, current: added[1].id };
    const back = removeAdded(open, added, s);
    expect(back.setups.map((x) => x.name)).toEqual(['My setup', 'Medicham', 'Registeel', 'Mine']);
    expect(back.current).toBe(s.setups[0].id); // the open one is gone
    expect(removeAdded({ ...named, current: s.setups[1].id }, added, s).current).toBe(s.setups[1].id);
  });
  it('gives a long name from the species with "..." at its end, and still knows it as given', () => {
    const long: Record<string, string> = { a: 'Fletchinder Superlong', b: 'Crabominable Superlong', c: 'Medicham' }, name = (id: string) => long[id];
    const nm = autoName(withSpecies('a', 'b'), name, []);
    expect(nm).toBe('Fletchinder Superlong, Crabominable\u2026');
    expect(followName({ name: nm }, withSpecies('a', 'b'), withSpecies('c'), name, [])).toBe('Medicham');
    expect(followName({ name: 'Fletchinder' }, withSpecies('a', 'b'), withSpecies('c'), name, [])).toBe('Fletchinder'); // too short to be a cut one: the player's
    expect(uniqueName('x'.repeat(60), [])).toHaveLength(MAX_NAME);
  });
});

describe('a change to one setup', () => {
  it('leaves which one is open, and every other setup, as they were', () => {
    const s = three(), first = s.setups[0].id, open = s.current, gone = deleteSetup(s, s.setups[1].id)!;
    const after = [renameSetup(s, first, 'New'), updateSetup(s, first, withSpecies('lanturn')), gone.store, restoreSetup(gone.store, gone.removed, gone.index)];
    for (const x of after) {
      expect([x.v, x.current]).toEqual([1, open]);
      expect(byId(x, open)).toEqual(byId(s, open));
    }
    expect(after[3]).toEqual(s);
  });
  it('may give a setup its own name again', () => {
    const s = three();
    expect(renameSetup(s, s.setups[1].id, 'Medicham').setups[1].name).toBe('Medicham');
  });
  it('names a new one without a name "New setup"', () => {
    expect(addSetup(fresh(), example(), ' ').store.setups[1]).toMatchObject({ name: 'New setup', rev: 1 });
  });
  it('prefers a setup for a link only when its settings are the link\'s', () => {
    const s = three();
    expect(matchSetup(s, withSpecies('medicham'), [s.setups[0].id, null, undefined, 'gone'])!.id).toBe(s.setups[1].id);
  });
  it('is named after the species there are, however many cards are still blank', () => {
    expect(autoName(withSpecies('', 'azumarill', ''), lookup, [])).toBe('Azumarill');
    expect(autoName(withSpecies('azumarill', 'medicham', 'lanturn'), lookup, [])).toBe('Azumarill, Medicham, Lanturn');
  });
  it('keeps the number in a given name while its species stay', () => {
    const azu = withSpecies('azumarill');
    expect(followName({ name: 'Azumarill (2)' }, azu, { ...azu, catchDays: 3 }, lookup, [])).toBe('Azumarill (2)');
  });
});
