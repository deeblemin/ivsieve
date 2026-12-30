/**
 * Named setups: several saved sets of settings on one device. Pure functions only (no storage, no DOM),
 * so every rule here is unit tested; src/app/setupStore.ts reads and writes them.
 */
import { example, migrate, SCHEMA, upgradeState, UPGRADES, type State } from './state';

/** rev counts the changes to a setup, so tabs can tell which of two versions is newer. None: written by an older release.
 * typed: the player typed its name, so it stays whatever it looks like. Otherwise the page gave it, and it follows the species. */
export interface Setup { id: string; name: string; state: State; rev?: number; typed?: true }
type Named = Pick<Setup, 'name' | 'typed'>;
/** In memory, settings are always the current SCHEMA; on the device the list also records which SCHEMA wrote it. */
export interface Store { v: 1; current: string; setups: Setup[] }

/** Settings saved by settings version `from`, upgraded to this one. Never throws: if an upgrade fails, keeps what still fits. */
export function loadState(raw: unknown, from: number, ver: Versions = CURRENT): State {
  try { return migrate(upgradeState(raw, from, ver.steps, ver.to)); } catch { return migrate(raw); }
}
/** The upgrade steps and the version they lead to: the real ones, or made-up ones in tests. */
export interface Versions { steps: typeof UPGRADES; to: number }
const CURRENT: Versions = { steps: UPGRADES, to: SCHEMA };

/** Enough to never be in the way, and far from what a browser stores for a site (a setup takes about 2 KB of some 5 MB). */
export const MAX_SETUPS = 100;
export const MAX_NAME = 40;
const ID = /^[a-z0-9-]{1,40}$/;

export function newId(): string {
  try { if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID(); } catch { /* not a secure context */ }
  return `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

/** The start of a text, never ending in half of an emoji. */
const start = (s: string, max: number) => s.slice(0, max).replace(/[\ud800-\udbff]$/, '');
/** A name as shown and saved: no control characters, single spaces, at most 40 characters. */
export function cleanName(name: unknown): string {
  // eslint-disable-next-line no-control-regex
  return start(String(name ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim(), MAX_NAME).trim();
}

/** Settings written the same way whatever order fields, protections or words were set in, for comparing. */
export function canonical(st: State): string {
  const s = migrate(st);
  // The game language, word fixes and paste limit belong to the device, not the setup, so they don't make settings different.
  return JSON.stringify({ ...s, guardsOff: [...s.guardsOff].sort(), lang: undefined, words: undefined, maxLen: undefined });
}
export const sameSettings = (a: State, b: State) => canonical(a) === canonical(b);

/** The first-visit example, untouched: a device with only this has nothing worth protecting from a shared link. */
export const isUntouchedExample = (store: Store) => store.setups.length === 1 && sameSettings(store.setups[0].state, example());

export const fresh = (st: State = example(), name = 'My setup'): Store => {
  const id = newId();
  return { v: 1, current: id, setups: [{ id, name, state: migrate(st), rev: 1 }] };
};

/**
 * Reads a saved list of setups, repairing anything odd. `legacy` is the single saved settings of older versions
 * (and of this version, which keeps writing it): when it differs from the open setup, an older version of the
 * page changed it since, so it wins. Never throws.
 */
export function parseStore(raw: string | null, legacy: string | null, ver: Versions = CURRENT): { store: Store | null; corrupt: boolean; schema: number } {
  let legacyState: State | null = null;
  // The single slot always holds version 1 settings when an older page wrote it (and it only counts then).
  try { if (legacy) legacyState = loadState(JSON.parse(legacy), 1, ver); } catch { legacyState = null; }
  let data: unknown = null;
  let corrupt = false;
  try { if (raw) data = JSON.parse(raw); } catch { corrupt = true; }
  const list = data && typeof data === 'object' && Array.isArray((data as Store).setups) ? (data as Store).setups : null;
  if (raw && !list) corrupt = true;
  // Lists saved before the version stamp are version 1.
  const stamp = list ? (data as { schema?: unknown }).schema : undefined;
  const schema = typeof stamp === 'number' && Number.isInteger(stamp) && stamp >= 1 ? stamp : 1;
  const seen = new Set<string>();
  const names = new Set<string>();
  const setups: Setup[] = [];
  for (const s of list ?? []) {
    if (!s || typeof s !== 'object' || setups.length >= MAX_SETUPS) continue;
    let id = typeof s.id === 'string' && ID.test(s.id) && !(s.id in {}) ? s.id : newId(); // "constructor" would be found in every record kept by id
    if (seen.has(id)) id = newId();
    seen.add(id);
    const name = uniqueName(cleanName(s.name) || `Setup ${setups.length + 1}`, names);
    names.add(name);
    setups.push({ id, name, state: loadState(s.state, schema, ver), ...(Number.isSafeInteger(s.rev) && s.rev! >= 0 ? { rev: s.rev } : {}), ...(s.typed === true ? { typed: true } : {}) });
  }
  if (!setups.length) return { store: legacyState ? fresh(legacyState) : null, corrupt, schema };
  const cur = (data as Store).current;
  const current = setups.some((s) => s.id === cur) ? cur : setups[0].id;
  const store: Store = { v: 1, current, setups };
  if (legacyState) {
    const open = store.setups.find((s) => s.id === current)!;
    if (!sameSettings(open.state, legacyState)) Object.assign(open, changed(open), { state: legacyState });
  }
  return { store, corrupt, schema };
}

export const serialize = (store: Store) => JSON.stringify({ ...store, schema: SCHEMA });
/** The setup as changed once more. seen: the newest version this tab knows of, in case the list holds an older one. */
const changed = (s: Setup, seen = 0): Setup => ({ ...s, rev: Math.max(s.rev ?? 0, seen) + 1 });

/**
 * What a tab does about its open setup when the saved list changes. Only the count decides, never what the settings are:
 * a player who puts a setting back in another tab made a newer version that happens to equal an older one.
 * - 'same': nothing new there.
 * - 'keep': this tab has a change of its own that is about to be saved, on top of the other one.
 * - 'rewrite': another tab saved the list from before this tab's last change, and lost it: save ours again.
 * - 'follow': show what is saved.
 */
export function reconcile(saved: Setup, mine: { key: string; rev: number; unsaved: boolean }): 'same' | 'keep' | 'rewrite' | 'follow' {
  if (canonical(saved.state) === mine.key) return 'same';
  if (mine.unsaved) return 'keep';
  return saved.rev !== undefined && saved.rev < mine.rev ? 'rewrite' : 'follow';
}

/** Setups of the same kind as these settings: the list shows only those, and the switch at the top goes to the other kind's. */
export const ofKind = (setups: readonly Setup[], all: boolean) => setups.filter((s) => !!s.state.all === all);

export const byId = (store: Store, id: string) => store.setups.find((s) => s.id === id);

/** A name that fits, cut after a whole word with "…" when it has to be. */
function shorten(name: string, max: number): string {
  if (name.length <= max) return name;
  const cut = start(name, max - 1), at = cut.lastIndexOf(' ');
  return `${(at > max / 2 ? cut.slice(0, at) : cut).replace(/[\s,(&]+$/, '')}…`;
}
/** Whether a setup's name is this one, as given by the page: whole, or cut to fit (by this release or an earlier one, which left out the "…"). */
const isGiven = (bare: string, whole: string) => bare === whole || (bare.length > MAX_NAME / 2 - 1 && whole.length > MAX_NAME - 6 && whole.startsWith(bare.replace(/…$/, '')));

/** "Azumarill", "Azumarill (2)", ...: a name not already taken. */
export function uniqueName(name: string, taken: Iterable<string>): string {
  const used = new Set([...taken].map((t) => t.toLowerCase()));
  name = shorten(name, MAX_NAME);
  if (!used.has(name.toLowerCase())) return name;
  for (let i = 2; ; i++) {
    const suffix = ` (${i})`;
    const cand = shorten(name, MAX_NAME - suffix.length) + suffix;
    if (!used.has(cand.toLowerCase())) return cand;
  }
}

/** A name from the species in a setup: "Azumarill, Medicham", "Azumarill, Medicham, Registeel +2". */
export function autoName(st: State, speciesName: (id: string) => string | undefined, taken: Iterable<string>, prefix = ''): string {
  return uniqueName(prefix + autoBase(st, speciesName), taken);
}
/** A setup's name from its species, before it is made unique ("Medicham, Registeel"; "New setup" with none). */
function autoBase(st: State, speciesName: (id: string) => string | undefined): string {
  if (st.all) return 'All species';
  const names = [...new Set(st.targets.map((t) => speciesName(t.species)).filter((x): x is string => !!x))];
  return names.slice(0, 3).join(', ') + (names.length > 3 ? ` +${names.length - 3}` : '') || 'New setup';
}

/**
 * A name the page gave (the first setup's "My setup", "New setup", or one taken from its species) follows the
 * species as they change, until the player types their own. Returns the name to keep.
 */
export function followName({ name, typed }: Named, prev: State, next: State, speciesName: (id: string) => string | undefined, taken: Iterable<string>, englishName?: (id: string) => string | undefined): string {
  if (typed) return name;
  const bare = name.replace(/ \(\d+\)$/, '');
  // A name the page gave in English (before the game language's names loaded) also counts as given, and follows.
  const was = autoBase(prev, speciesName), now = autoBase(next, speciesName), wasEn = englishName ? autoBase(prev, englishName) : was;
  for (const prefix of ['', 'Shared: ']) {
    const placeholder = !prefix && (bare === 'My setup' || bare === 'New setup');
    const given = isGiven(bare, prefix + was) || isGiven(bare, prefix + wasEn);
    if (!placeholder && !given) continue;
    // Nothing left to name it after (its species removed): back to the placeholder, which follows the next one picked.
    if (now === 'New setup') return placeholder ? name : uniqueName('New setup', taken);
    if (!placeholder && !isGiven(bare, prefix + was)) return autoName(next, speciesName, taken, prefix);
    if (!placeholder && now === was) return name; // no change
    return autoName(next, speciesName, taken, prefix);
  }
  return name;
}

/**
 * A name the page gave from the species in one language ("from"), given again in another ("to"): switching the game
 * language renames every setup still named after its species. Other names stay as they are.
 */
export function relabelName({ name, typed }: Named, st: State, from: (id: string) => string | undefined, to: (id: string) => string | undefined, taken: Iterable<string>): string {
  const bare = name.replace(/ \(\d+\)$/, '');
  const was = autoBase(st, from);
  if (typed || was === 'New setup') return name;
  for (const prefix of ['', 'Shared: ']) if (isGiven(bare, prefix + was)) return autoName(st, to, taken, prefix);
  return name;
}

export function addSetup(store: Store, st: State, name: string): { store: Store; id: string } {
  if (store.setups.length >= MAX_SETUPS) throw new Error('too many setups');
  const id = newId();
  const setup = { id, name: uniqueName(cleanName(name) || 'New setup', store.setups.map((s) => s.name)), state: migrate(st), rev: 1 };
  return { store: { ...store, current: id, setups: [...store.setups, setup] }, id };
}

/** Renames a setup; an empty name keeps the old one. typed: by the player, not by the page. */
export function renameSetup(store: Store, id: string, name: string, typed = false): Store {
  const clean = cleanName(name);
  if (!clean) return store;
  const others = store.setups.filter((s) => s.id !== id).map((s) => s.name);
  return { ...store, setups: store.setups.map((s) => (s.id === id ? changed({ ...s, name: uniqueName(clean, others), typed: typed || undefined }) : s)) };
}

/** Removes a setup and opens the one before it (or the new first). The last setup can't be deleted. */
export function deleteSetup(store: Store, id: string): { store: Store; removed: Setup; index: number } | null {
  const index = store.setups.findIndex((s) => s.id === id);
  if (index < 0 || store.setups.length < 2) return null;
  const setups = store.setups.filter((s) => s.id !== id);
  const current = store.current === id ? setups[Math.max(0, index - 1)].id : store.current;
  return { store: { ...store, current, setups }, removed: store.setups[index], index };
}

/** Puts a deleted setup back where it was (undo), unless the list is full or it already came back. */
export function restoreSetup(store: Store, removed: Setup, index: number): Store {
  if (byId(store, removed.id) || store.setups.length >= MAX_SETUPS) return store;
  const setups = [...store.setups];
  setups.splice(Math.min(index, setups.length), 0, { ...removed, name: uniqueName(removed.name, setups.map((s) => s.name)) });
  return { ...store, setups };
}

/** Saves the open setup's settings (only that setup changes). seen: the newest version of it this tab knows of. */
export function updateSetup(store: Store, id: string, st: State, seen = 0): Store {
  return { ...store, setups: store.setups.map((s) => (s.id === id ? changed({ ...s, state: migrate(st) }, seen) : s)) };
}

/** The setup with these settings, preferring the given ids in order (this tab's setup, then the last open). */
export function matchSetup(store: Store, st: State, prefer: (string | null | undefined)[] = []): Setup | undefined {
  const key = canonical(st);
  for (const id of prefer) { const s = id ? byId(store, id) : undefined; if (s && canonical(s.state) === key) return s; }
  return store.setups.find((s) => canonical(s.state) === key);
}

/* ---------- several setups at once (see bundle.ts) ---------- */

/** The name the player gave a setup, or '' for one the page gave: that one is given again, in the language of whoever gets it. */
export function ownName({ name, typed }: Named, st: State, speciesName: (id: string) => string | undefined, englishName: (id: string) => string | undefined): string {
  if (typed) return name;
  const bare = name.replace(/ \(\d+\)$/, '').replace(/^Shared: /, '');
  if (bare === 'My setup' || bare === 'New setup') return '';
  return [speciesName, englishName].some((f) => isGiven(name.replace(/ \(\d+\)$/, ''), `Shared: ${autoBase(st, f)}`) || isGiven(bare, autoBase(st, f))) ? '' : name;
}

/** What a setup asks for, whoever has it: "never powered up" is about one player's catches, so it is never sent and never tells two apart. */
export const sentKey = (st: State) => canonical({ ...st, fresh: false });

/** An untouched example the player never named: it gives up its place to the first setup added. */
export const placeholder = (store: Store | null) => (store && isUntouchedExample(store) && !store.setups[0].typed ? store.setups[0] : null);
/** How many more setups fit. */
export const roomFor = (store: Store | null) => MAX_SETUPS - (store && !placeholder(store) ? store.setups.length : 0);

/** A setup to add, its settings already checked (migrate): a name the player typed, or '' to name it after its species. */
export interface Incoming { name: string; state: State }

/**
 * Adds setups to the list, as many as fit, and never changes one that is there. An untouched example has nothing to keep:
 * the first setup takes its place. Which one is open is left to the caller, unless there was none.
 */
export function addSetups(store: Store | null, list: Incoming[], speciesName: (id: string) => string | undefined): { store: Store | null; added: Setup[] } {
  const example = placeholder(store);
  const kept = store && !example ? store.setups : [];
  const names = new Set(kept.map((s) => s.name));
  const added = list.slice(0, MAX_SETUPS - kept.length).map(({ name, state }, i): Setup => {
    const given = cleanName(name), nm = given ? uniqueName(given, names) : autoName(state, speciesName, names);
    names.add(nm);
    const as = i === 0 && example ? { id: example.id, rev: (example.rev ?? 0) + 1 } : { id: newId(), rev: 1 };
    return { ...as, name: nm, state, ...(given ? { typed: true as const } : {}) };
  });
  if (!added.length) return { store, added };
  return { store: { v: 1, current: kept.length ? store!.current : added[0].id, setups: [...kept, ...added] }, added };
}

/** Takes added setups out again (undo), except any changed or named by the player since. before: the list from before, for when
 * nothing else is left. An example that comes back counts as changed once more, or another tab would save the setup that took
 * its place over it (see reconcile). */
export function removeAdded(store: Store, added: Setup[], before: Store | null): Store {
  const setups = store.setups.filter((s) => { const a = added.find((x) => x.id === s.id); return !a || canonical(a.state) !== canonical(s.state) || (!!s.typed && s.name !== a.name); });
  if (!setups.length) return before ? { ...before, setups: before.setups.map((s) => changed(s, byId(store, s.id)?.rev)) } : fresh(example(), 'My setup');
  return { ...store, current: setups.some((s) => s.id === store.current) ? store.current : setups[0].id, setups };
}
