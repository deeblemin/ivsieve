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

/** Fill in missing fields and convert older saved shapes (one league per target, a stars toggle). */
export function migrate(input: unknown): State {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const st = { ...example(), ...raw } as State & { stars?: unknown; age0?: unknown };
  delete st.stars; // stars are now chosen automatically
  if (raw.catchDays === undefined && raw.age0 === true) st.catchDays = 1; // the old "last 24 hours" checkbox
  delete st.age0;
  st.catchDays = clampDays(Number(st.catchDays));
  if (!Array.isArray(st.targets)) st.targets = example().targets;
  st.targets = st.targets.filter((t) => t && typeof t === 'object').map((t) => {
    const old = t as unknown as Rule & { species?: string; family?: boolean; rules?: Rule[] };
    if (Array.isArray(old.rules)) return { species: String(old.species ?? ''), family: old.family !== false, rules: old.rules.map((r) => ({ ...rule(), ...r })) };
    const { species, family, ...r } = old;
    return { species: String(species ?? ''), family: family !== false, rules: [{ ...rule(), ...r, mode: 'stats' as const }] };
  });
  if (!st.targets.length) st.targets = [blankTarget()];
  st.maxLen = clampLen(Number(st.maxLen));
  if (!Array.isArray(st.guardsOff)) st.guardsOff = [];
  // Legendary and mythical toggles were removed: a species either always is one or never is, so they did nothing useful.
  st.guardsOff = st.guardsOff.filter((g) => g !== '!legendary' && g !== '!mythical');
  if (typeof st.extraGuards !== 'string') st.extraGuards = '';
  if (!st.catchDays) st.fresh = false;
  if (st.prefer !== 'left') st.prefer = 'pastes';
  if (typeof st.lang !== 'string' || !/^[a-z]+$/.test(st.lang)) st.lang = 'english';
  const words: Record<string, string> = {};
  if (st.words && typeof st.words === 'object') for (const [k, v] of Object.entries(st.words)) if (/^[a-z]+$/.test(k) && typeof v === 'string' && v.trim()) words[k] = v.trim().toLowerCase().slice(0, 60);
  st.words = words;
  return st;
}

export function encodeState(st: State): string {
  return btoa(unescape(encodeURIComponent(JSON.stringify(st)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function decodeState(s: string): State {
  return migrate(JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))))));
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
