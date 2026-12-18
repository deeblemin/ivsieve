import type { RankBy } from '../engine';

export type League = 'little' | 'great' | 'ultra' | 'master';
export interface Rule {
  league: League; maxLevel: 40 | 50; bestBuddy: boolean; mode: 'top' | 'stats'; rankBy: RankBy; topN: string;
  cpMin: string; atkMin: string; atkMax: string; defMin: string; defMax: string; hpMin: string; hpMax: string; productMin: string;
}
export interface Target { species: string; family: boolean; rules: Rule[] }
export interface State {
  targets: Target[];
  catchDays: number;      // only Pokemon caught in the last N days (0 = any time)
  fresh: boolean;         // ...and never powered up: keepers can only be at whole levels 1 to 35
  maxLen: number;         // characters per paste
  keepHundo: boolean; keepFunctional: boolean; keepNundo: boolean;
  guardsOff: string[];    // protection terms the user switched off
  extraGuards: string;    // extra terms to exclude, joined by "&"
  prefer: 'pastes' | 'left'; // with several species: fewest pastes, or fewest left to check
  lang: string;           // game language of the strings (advanced)
  words: Record<string, string>; // the player's corrections to that language's words
}

export const GUARD_LABELS: [term: string, label: string][] = [
  ['!shiny', 'Shiny'], ['!lucky', 'Lucky'], ['!shadow', 'Shadow'], ['!purified', 'Purified'],
  ['!@special', 'Knows a special move (Community Day, legacy, Elite TM)'], ['!favorite', 'Favorited'],
  ['!#', 'Tagged (any tag)'], ['!costume', 'Costume'],
  ['!xxl', 'XXL'], ['!xxs', 'XXS'], // All three words: in English, !background alone misses some special backgrounds (device test, Dec 2026).
  ['!background&!specialbackground&!locationbackground', 'Any background (special or location)'],
  ['!dynamax', 'Dynamax'], ['!gigantamax', 'Gigantamax'], ['!hypertraining', 'Hyper trained'],
];

export const CAPS = { little: 500, great: 1500, ultra: 2500, master: null } as const;
export const LEAGUES = Object.keys(CAPS) as League[];
export const LEAGUE_NAMES: Record<League, string> = { little: 'Little (500)', great: 'Great (1,500)', ultra: 'Ultra (2,500)', master: 'Master (no cap)' };
export const SHORT: Record<League, string> = { little: 'Little', great: 'Great', ultra: 'Ultra', master: 'Master' };

/** Pokémon GO's search box on Android silently drops everything after 5,000 characters; stay one under. */
export const ANDROID_SAFE = 4999;
export const LEN_PRESETS = [ANDROID_SAFE, 10000, 20000] as const;
export const MIN_LEN = 60;
export const MAX_LEN = 100000;
export const MAX_DAYS = 3650;
export const clampDays = (n: number) => (Number.isFinite(n) && n >= 1 ? Math.min(MAX_DAYS, Math.floor(n)) : 0);
/** Search term for "caught in the last N days": age counts whole days since the catch, so today is age0. */
export const ageTerm = (days: number): string | null => (days >= 1 ? (days === 1 ? 'age0' : `age0-${days - 1}`) : null);
export const clampLen = (n: number) => (Number.isFinite(n) && n > 0 ? Math.min(MAX_LEN, Math.max(MIN_LEN, Math.floor(n))) : ANDROID_SAFE);

/** Short name of one spread: "Great", or "Great #2" when a species has several Great League spreads. */
export function spreadName(rules: Rule[], ri: number): string {
  const r = rules[ri];
  const same = rules.filter((x) => x.league === r.league);
  return same.length > 1 ? `${SHORT[r.league]} #${rules.slice(0, ri + 1).filter((x) => x.league === r.league).length}` : SHORT[r.league];
}

export const rule = (league: League = 'great'): Rule => ({ league, maxLevel: 50, bestBuddy: true, mode: 'top', rankBy: 'product', topN: '100', cpMin: '', atkMin: '', atkMax: '', defMin: '', defMax: '', hpMin: '', hpMax: '', productMin: '' });
export const blankTarget = (): Target => ({ species: '', family: true, rules: [rule('great')] });
export const EXAMPLE: State = {
  targets: [{ species: 'azumarill', family: true, rules: [rule('great')] }],
  catchDays: 0, fresh: false, maxLen: ANDROID_SAFE,
  keepHundo: true, keepFunctional: true, keepNundo: true, guardsOff: [], extraGuards: '', prefer: 'pastes', lang: 'english', words: {},
};
export const example = (): State => JSON.parse(JSON.stringify(EXAMPLE));

/** Text fields of a rule (numbers typed by the player, kept as typed). */
const RULE_TEXT = ['topN', 'cpMin', 'atkMin', 'atkMax', 'defMin', 'defMax', 'hpMin', 'hpMax', 'productMin'] as const;
export const MAX_TARGETS = 30;
export const MAX_RULES = 12;

/** A rule with every field present and of the right type, whatever was saved or linked. */
function cleanRule(input: unknown, mode?: Rule['mode']): Rule {
  const r = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const out = rule((LEAGUES as string[]).includes(r.league as string) ? (r.league as League) : 'great');
  out.maxLevel = r.maxLevel === 40 || r.maxLevel === '40' ? 40 : 50;
  out.bestBuddy = r.bestBuddy === undefined ? out.bestBuddy : r.bestBuddy === true;
  out.mode = mode ?? (r.mode === 'stats' ? 'stats' : 'top');
  out.rankBy = r.rankBy === 'bulk' ? 'bulk' : 'product';
  for (const k of RULE_TEXT) if (r[k] !== undefined && r[k] !== null) out[k] = String(r[k]).slice(0, 12);
  return out;
}

/**
 * Fill in missing fields, convert older saved shapes (one league per target, a stars toggle), and keep only
 * known fields of the right type and size. Saved settings and shared links both pass through here, so a
 * tampered or junk-filled link can't break the page or fill the device's storage.
 */
export function migrate(input: unknown): State {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const st = example();
  const bool = (k: keyof State) => { if (typeof raw[k] === 'boolean') (st as unknown as Record<string, unknown>)[k] = raw[k]; };
  st.catchDays = raw.catchDays === undefined && raw.age0 === true ? 1 : clampDays(Number(raw.catchDays)); // age0: the old "last 24 hours" checkbox
  if (Array.isArray(raw.targets)) {
    st.targets = raw.targets.filter((t) => t && typeof t === 'object').slice(0, MAX_TARGETS).map((t) => {
      const old = t as Record<string, unknown>;
      const base = { species: String(old.species ?? '').slice(0, 60), family: old.family !== false };
      if (Array.isArray(old.rules)) {
        const rules = old.rules.slice(0, MAX_RULES).map((r) => cleanRule(r));
        return { ...base, rules: rules.length ? rules : [rule('great')] };
      }
      return { ...base, rules: [cleanRule(old, 'stats')] }; // one league per target, from before spreads
    });
    if (!st.targets.length) st.targets = [blankTarget()];
  }
  st.maxLen = clampLen(Number(raw.maxLen));
  for (const k of ['fresh', 'keepHundo', 'keepFunctional', 'keepNundo'] as const) bool(k);
  // Legendary and mythical toggles were removed: a species either always is one or never is, so they did nothing useful.
  if (Array.isArray(raw.guardsOff)) st.guardsOff = [...new Set(raw.guardsOff.filter((g): g is string => typeof g === 'string' && g.length <= 80 && g !== '!legendary' && g !== '!mythical'))].slice(0, 40);
  if (typeof raw.extraGuards === 'string') st.extraGuards = raw.extraGuards.slice(0, 500);
  if (!st.catchDays) st.fresh = false;
  st.prefer = raw.prefer === 'left' ? 'left' : 'pastes';
  if (typeof raw.lang === 'string' && /^[a-z]{1,30}$/.test(raw.lang)) st.lang = raw.lang;
  if (raw.words && typeof raw.words === 'object' && !Array.isArray(raw.words)) {
    for (const [k, v] of Object.entries(raw.words).slice(0, 60)) if (/^[a-z]{1,30}$/.test(k) && typeof v === 'string' && v.trim()) st.words[k] = v.trim().toLowerCase().slice(0, 60);
  }
  return st;
}

/* ---------- Versioned settings (links and saved setups) ----------
 * SCHEMA is the version of the State shape and of the defaults links leave out. Change either and you must bump
 * SCHEMA, freeze the old defaults below, and add an upgrade step: see docs/compatibility.md. The contract test
 * (test/unit/compat.test.ts) fails until you do.
 */
export const SCHEMA = 1;

/** Version 1 defaults, frozen as literals: links leave these out, so they must never change. */
const RULE_V1: Readonly<Rule> = Object.freeze({ league: 'great', maxLevel: 50, bestBuddy: true, mode: 'top', rankBy: 'product', topN: '100', cpMin: '', atkMin: '', atkMax: '', defMin: '', defMax: '', hpMin: '', hpMax: '', productMin: '' });
const TARGET_V1 = Object.freeze({ species: '', family: true });
const TOP_V1: Readonly<Omit<State, 'targets'>> = Object.freeze({ catchDays: 0, fresh: false, maxLen: 4999, keepHundo: true, keepFunctional: true, keepNundo: true, guardsOff: [], extraGuards: '', prefer: 'pastes', lang: 'english', words: {} });
/** For the contract test. */
export const FROZEN_V1 = { rule: RULE_V1, target: TARGET_V1, top: TOP_V1 };

type Raw = Record<string, unknown>;
/** Steps that turn version n settings (expanded, every field present) into version n + 1. Never edit or remove one. */
export const UPGRADES: Record<number, (st: Raw) => Raw> = {};

/** Runs the upgrade steps from version `from` up to SCHEMA. `steps` is replaceable for tests. */
export function upgradeState(raw: unknown, from: number, steps: Record<number, (st: Raw) => Raw> = UPGRADES, to = SCHEMA): Raw {
  let st = (raw && typeof raw === 'object' ? raw : {}) as Raw;
  for (let v = from; v < to; v++) {
    const step = steps[v];
    if (!step) throw new Error(`No upgrade from settings version ${v}`);
    st = step(st);
  }
  return st;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
function diff<T extends object>(value: T, defaults: Readonly<Partial<T>>): Partial<T> {
  const out: Partial<T> = {};
  for (const k of Object.keys(value) as (keyof T)[]) if (!(k in defaults) || !same(value[k], defaults[k])) out[k] = value[k];
  return out;
}

/** The settings with every default value left out (version 1 defaults): what goes in a link. */
export function compact(st: State): Raw {
  const { targets, ...top } = migrate(st);
  return {
    t: targets.map((t) => {
      const out: Raw = diff({ species: t.species, family: t.family }, TARGET_V1);
      if (!(t.rules.length === 1 && same(t.rules[0], RULE_V1))) out.r = t.rules.map((r) => diff(r, RULE_V1));
      return out;
    }),
    ...diff(top, TOP_V1),
  };
}

/** Undoes compact: the full version 1 settings. */
export function expandV1(c: unknown): Raw {
  const raw = (c && typeof c === 'object' ? c : {}) as Raw;
  const { t, ...top } = raw;
  const targets = (Array.isArray(t) ? t : []).map((x) => {
    const { r, ...rest } = (x && typeof x === 'object' ? x : {}) as Raw;
    const rules = Array.isArray(r) ? r : [{}];
    return { ...TARGET_V1, ...rest, rules: rules.map((y) => ({ ...RULE_V1, ...(y && typeof y === 'object' ? y : {}) })) };
  });
  return { ...JSON.parse(JSON.stringify(TOP_V1)), ...top, targets };
}

/** How each link version is read. Keep every entry forever: links outlive releases. */
const EXPANDERS: Record<number, (c: unknown) => Raw> = { 1: expandV1 };

/** Links longer than this aren't kept in the address bar (servers refuse very long addresses). */
export const MAX_LINK = 8000;

const b64 = (s: string) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s: string) => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));

/** The `s` value of a link: "1." (the settings version) and the compact settings, as URL-safe base64 JSON. */
export function encodeState(st: State): string {
  return `${SCHEMA}.${b64(JSON.stringify(compact(st)))}`;
}

/** Reads any link version this or an earlier release made. Throws on anything else (the page then ignores the link). */
export function decodeState(s: string): State {
  const m = /^(\d{1,4})\.([A-Za-z0-9_-]*)$/.exec(s);
  if (!m) throw new Error('Not a settings link');
  const v = Number(m[1]);
  const expand = EXPANDERS[v];
  if (!expand || v > SCHEMA) throw new Error(`Unknown settings version ${v}`);
  return migrate(upgradeState(expand(JSON.parse(unb64(m[2]))), v));
}

/** The settings part of a pasted link (a whole address, or just its "1.…" value), if it opens as settings. */
export function linkValue(text: string): string | null {
  const t = text.trim();
  const m = /[?&]s=([^&#\s]+)/.exec(t) ?? /^(\d{1,4}\.[A-Za-z0-9_-]+)$/.exec(t);
  if (!m) return null;
  try { decodeState(m[1]); return m[1]; } catch { return null; }
}

/** Terms AND-ed onto every string to protect Pokemon the user never wants transferred. */
export function guardsFor(st: State): string[] {
  return [
    ...GUARD_LABELS.map(([t]) => t).filter((t) => !st.guardsOff.includes(t)),
    ...st.extraGuards.split(/[&|]/).map((g) => g.trim()).filter(Boolean),
  ];
}

/** Whole levels a wild catch, raid, egg or research reward can arrive at. */
export const FRESH_LEVELS: readonly number[] = Array.from({ length: 35 }, (_, i) => i + 1);
