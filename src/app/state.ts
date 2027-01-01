/* The settings: what they are, their defaults and limits, and how links hold them (see docs/compatibility.md). */
import type { KeepStars, RankBy } from '../engine';
import { n } from './num';

export type League = 'little' | 'great' | 'ultra' | 'master';
export interface Rule {
  league: League; maxLevel: 40 | 50; bestBuddy: boolean; mode: 'top' | 'stats'; rankBy: RankBy; topN: string;
  cpMin: string; atkMin: string; atkMax: string; defMin: string; defMax: string; hpMin: string; hpMax: string; productMin: string;
  bulkMin: string;    // custom limits: Def x HP at least (settings version 2)
  topAtkMin: string;  // top N: rank only among IVs with at least this Attack, e.g. a breakpoint (settings version 2)
}
export interface Target {
  species: string; family: boolean; rules: Rule[];
  /** Only in a setup for all species, where a card is an exception. how: no rules of its own but "keep none for PvP", or "leave it out
   * of the strings"; its rules then wait, unused. stars: keep its 3-star ones for raids, only those with
   * 15 Attack ('attack'), or none, whatever the raid list says. */
  how?: 'none' | 'leave'; stars?: KeepStars;
}
/** What a setup for all species goes by, beside its exceptions (settings version 6). */
export interface AllPart {
  leagues: League[];      // whose rankings count
  cups: string[];         // limited cups that do too, by their id in the rankings
  megas: boolean;         // whether Megas are ranked as well
  amount: Amount;         // how much to keep; 'own': the numbers below
  own: OwnNumbers;
  raid: RaidList;         // whose 3-star ones are kept: the best attackers of each type, none, or every species
  raidAttack: boolean;    // of those, only the ones with 15 Attack
  sort: Special[];        // Legendary, Mythical and Ultra Beast ones, sorted like the rest
  pastes: 'usual' | 'fewer';
}
export type Amount = 'most' | 'fewer' | 'fewest' | 'own';
/** Typed by the player, kept as typed. species: how many of a league's best count as its top. top, master: the best IVs kept for those.
 * rest: for the others, where they score at least `score`, or can reach `near` percent of the league's CP cap (0: that alone isn't enough). */
export interface OwnNumbers { species: string; top: string; master: string; rest: string; score: string; near: string }
export type RaidList = 'none' | '5' | '10' | '15' | 'all';
export type Special = 'legendary' | 'mythical' | 'ultrabeast';
export const AMOUNTS: Record<Exclude<Amount, 'own'>, OwnNumbers> = {
  most: { species: '100', top: '100', master: '20', rest: '20', score: '75', near: '90' },
  fewer: { species: '100', top: '50', master: '10', rest: '10', score: '75', near: '90' },
  fewest: { species: '100', top: '20', master: '5', rest: '5', score: '75', near: '90' },
};
export const SPECIAL_LABELS: [Special, string][] = [['legendary', 'Legendary'], ['mythical', 'Mythical'], ['ultrabeast', 'Ultra Beasts']];
export const allPart = (): AllPart => ({ leagues: ['great', 'ultra', 'master'], cups: [], megas: true, amount: 'most', own: { ...AMOUNTS.most }, raid: '10', raidAttack: false, sort: [], pastes: 'usual' });
/** Days a new setup for all species goes back: recent catches only, as it sorts nearly everything. */
export const ALL_DAYS = 30;
export interface State {
  targets: Target[];      // the species to sort, or in a setup for all species, its exceptions
  all?: AllPart;          // set in a setup for all species
  catchDays: number;      // only Pokemon caught in the last N days (0 = any time)
  fresh: boolean;         // ...and never powered up: keepers can only be at whole levels 1 to 35
  maxLen: number;         // characters per paste
  keepHundo: boolean; keepFunctional: boolean; keepNundo: boolean;
  guardsOff: string[];    // protection terms the user switched off
  guardsOn: string[];     // optional terms (OPTIONAL_GUARDS) the user switched on (settings version 5)
  extraGuards: string;    // extra terms to exclude, joined by "&"
  prefer: 'pastes' | 'left'; // with several species: fewest pastes, or fewest left to check
  lang: string;           // game language of the strings (advanced)
  words: Record<string, string>; // the player's corrections to that language's words
}

export const GUARD_LABELS: [term: string, label: string][] = [
  ['!shiny', 'Shiny'], ['!lucky', 'Lucky'], ['!shadow', 'Shadow'], ['!purified', 'Purified'],
  ['!@special', 'Knows a special move (Community Day, legacy, Elite TM)'],
  ['!adventureeffect', 'Has an Adventure Effect (such as Origin Forme Dialga)'], // the game's own word (device test, Dec 2026)
  ['!favorite', 'Favorited'],
  ['!#', 'Tagged (any tag)'], ['!costume', 'Costume'],
  ['!xxl', 'XXL'], ['!xxs', 'XXS'],
  // !background leaves out as many as the other two together (device test, Dec 2026, with no location backgrounds to try). They are a
  // backup: a tag named "background" breaks it.
  ['!background&!specialbackground&!locationbackground', 'Any background (special or location)'],
  ['!dynamax', 'Dynamax'], ['!gigantamax', 'Gigantamax'], ['!hypertraining', 'Being hyper trained (favorite it when it finishes)'],
  ['buddy0', 'Ever your buddy (now or before)'], // buddy0: never been a buddy (Pokémon GO help, Dec 2026)
  ['!candyxl', 'Above level 40'], // candyxl: past level 40, where power-ups take Candy XL (a best buddy's extra level doesn't count), Mighty Pokémon caught there included (device test, Dec 2026)
  ['@3move', 'Has a second charged attack'], // @3move: a third move is still missing, so "!" would find the opposite (device test, Dec 2026)
  ['mega0', 'Ever Mega Evolved'], // mega0: never Mega Evolved (device test, Dec 2026); the builder writes it only for species with a Mega
];

/** Terms a player can switch on: what some want kept and others sort. The strings carry them like the player's own terms:
 * they only narrow a search, and nothing relies on them. */
export const TRADED = '!traded';
/** Close under a league's cap: powered up for that league, or just caught there. A search only sees the CP, so the page says no more than that. */
export const BUILT = 'cp-1449,cp1501-2449,cp2501-';
export const ONLY_SHADOW = 'shadow';
export const OPTIONAL_GUARDS: [term: string, label: string][] = [[TRADED, 'Traded'], [BUILT, 'Near the Great or Ultra League CP cap (1,450–1,500 or 2,450–2,500)']];
const ON_TERMS = [...OPTIONAL_GUARDS.map(([t]) => t), ONLY_SHADOW];
/** The one way an optional term is switched, always in the same order: the same choices give the same strings, however they were made. */
export function setOptional(st: Pick<State, 'guardsOn'>, term: string, on: boolean) { st.guardsOn = ON_TERMS.filter((t) => (t === term ? on : st.guardsOn.includes(t))); }

/** Which Shadow Pokémon are sorted: none (protected), as well as normal ones, or nothing else. */
export type Shadows = 'none' | 'both' | 'only';
export const shadowsOf = (st: Pick<State, 'guardsOff' | 'guardsOn'>): Shadows => (!st.guardsOff.includes('!shadow') ? 'none' : st.guardsOn.includes(ONLY_SHADOW) ? 'only' : 'both');
export function setShadows(st: State, to: Shadows) {
  st.guardsOff = [...st.guardsOff.filter((x) => x !== '!shadow'), ...(to === 'none' ? [] : ['!shadow'])];
  setOptional(st, ONLY_SHADOW, to === 'only');
}

export const CAPS = { little: 500, great: 1500, ultra: 2500, master: null } as const;
export const LEAGUES = Object.keys(CAPS) as League[];
export const SHORT: Record<League, string> = { little: 'Little', great: 'Great', ultra: 'Ultra', master: 'Master' };

/** Pokémon GO's search box on Android silently drops everything after 5,000 characters; stay one under. */
export const ANDROID_SAFE = 5000; // the Android app keeps exactly 5,000 characters (checked with Latin, Cyrillic and Japanese text)
export const LEN_PRESETS = [ANDROID_SAFE, 10000, 20000, 30000, 50000, 100000] as const; // an iPad took 100,000: about 3 seconds to paste, 2 to search (checked Dec 2026). Saved there as a favorite, it ran whole on an Android phone (Jan 2027)
export const MIN_LEN = 1000; // below about 500 nothing useful fits: the protections alone take about 200 characters
export const MAX_LEN = 100000;
export const MAX_DAYS = 3650;
export const clampDays = (n: number) => (Number.isFinite(n) && n >= 1 ? Math.min(MAX_DAYS, Math.floor(n)) : 0);
/** Search term for "caught in the last N days": age counts whole days since the catch, so today is age0. */
export const ageTerm = (days: number): string | null => (days >= 1 ? (days === 1 ? 'age0' : `age0-${days - 1}`) : null);
export const clampLen = (n: number) => (Number.isFinite(n) && n > 0 ? Math.min(MAX_LEN, Math.max(MIN_LEN, Math.floor(n))) : ANDROID_SAFE);

/** A league, or one of its spreads, by its full name: "Great League", "Great League #2"; the game says "Little Cup". */
export const inLeague = (name: string) => name.replace(/^\w+/, (l) => `${l} ${l === 'Little' ? 'Cup' : 'League'}`);

/** Short name of one spread: "Great", or "Great #2" when a species has several Great League spreads. */
export function spreadName(rules: Rule[], ri: number): string {
  const r = rules[ri];
  const same = rules.filter((x) => x.league === r.league);
  return same.length > 1 ? `${SHORT[r.league]} #${rules.slice(0, ri + 1).filter((x) => x.league === r.league).length}` : SHORT[r.league];
}

export const rule = (league: League = 'great'): Rule => ({ league, maxLevel: 50, bestBuddy: true, mode: 'top', rankBy: 'product', topN: '100', cpMin: '', atkMin: '', atkMax: '', defMin: '', defMax: '', hpMin: '', hpMax: '', productMin: '', bulkMin: '', topAtkMin: '' });
/** The least CP a rule asks for. Master League has none: the page shows no field for it, so one left from another league doesn't count. */
export const minCp = (r: Rule): number => (r.league === 'master' ? 0 : Number(r.cpMin) || 0);
export const blankTarget = (): Target => ({ species: '', family: true, rules: [rule('great')] });
export const EXAMPLE: State = {
  targets: [{ species: 'azumarill', family: true, rules: [rule('great')] }],
  catchDays: 0, fresh: false, maxLen: ANDROID_SAFE,
  keepHundo: true, keepFunctional: true, keepNundo: true, guardsOff: [], guardsOn: [], extraGuards: '', prefer: 'pastes', lang: 'english', words: {},
};
export const example = (): State => JSON.parse(JSON.stringify(EXAMPLE));
/** What a first visit shows: all species, by the usual rules. The example is what it shows once the player goes to species they pick. */
export const firstForAll = (): State => migrate({ ...example(), targets: [], catchDays: ALL_DAYS, all: allPart() });

/**
 * A word the game could use in a search: letters, accents and marks, spaces, hyphens, and the private-use glyphs
 * some languages' game text has. Never search syntax (, : ; & | ! @ # * digits, or a + in front, which asks for a family; Spanish has "caramelo++"), so a corrected word can't add an
 * OR, a negation or a number to a string. Every word in the game's own text files passes (tested).
 */
export const isGameWord = (v: string) => /^[\p{L}\p{M}\p{Zs}\p{Co}+-]{1,60}$/u.test(v) && v.trim() === v && !/^[-+]|-$/.test(v);

/** Text fields of a rule (numbers typed by the player, kept as typed). */
const RULE_TEXT = ['topN', 'cpMin', 'atkMin', 'atkMax', 'defMin', 'defMax', 'hpMin', 'hpMax', 'productMin', 'bulkMin', 'topAtkMin'] as const;
/** Exceptions in a setup for all species: far more than there are species to make one for. */
export const MAX_EXCEPTIONS = 2000;
/** The time to build strings sets this one: after a change, about 3 seconds for 30 species in two leagues and 7 for 50, on a
 * computer (measured Dec 2026); a phone is slower. More species go in another setup. */
export const MAX_TARGETS = 30;
/** Three rules for each of the four leagues. More would cost little for one species, but the time adds up over a full list. */
export const MAX_RULES = 12;

/** A rule with every field present and of the right type, whatever was saved or linked. */
function cleanRule(input: unknown, mode?: Rule['mode'], cut?: () => void): Rule {
  const r = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const out = rule((LEAGUES as string[]).includes(r.league as string) ? (r.league as League) : 'great');
  out.maxLevel = r.maxLevel === 40 || r.maxLevel === '40' ? 40 : 50;
  out.bestBuddy = r.bestBuddy === undefined ? out.bestBuddy : r.bestBuddy === true;
  out.mode = mode ?? (r.mode === 'stats' ? 'stats' : 'top');
  out.rankBy = r.rankBy === 'bulk' ? 'bulk' : 'product';
  for (const k of RULE_TEXT) if (r[k] !== undefined && r[k] !== null) { const v = String(r[k]); if (v.length > 12) cut?.(); out[k] = v.slice(0, 12); }
  return out;
}

const oneOf = <T extends string>(xs: readonly T[], v: unknown, otherwise: T): T => ((xs as readonly unknown[]).includes(v) ? (v as T) : otherwise);
const someOf = <T extends string>(xs: readonly T[], v: unknown): T[] => xs.filter((x) => Array.isArray(v) && v.includes(x));
/** The part for all species with every field present and of the right type. */
function cleanAll(input: unknown): AllPart {
  const a = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>, out = allPart();
  if (Array.isArray(a.leagues)) out.leagues = someOf(LEAGUES, a.leagues);
  if (Array.isArray(a.cups)) out.cups = [...new Set(a.cups.filter((c): c is string => typeof c === 'string' && /^[a-z0-9-]{1,60}$/.test(c)))].sort().slice(0, 100);
  if (typeof a.megas === 'boolean') out.megas = a.megas;
  out.amount = oneOf(['most', 'fewer', 'fewest', 'own'], a.amount, out.amount);
  const own = (a.own && typeof a.own === 'object' ? a.own : {}) as Record<string, unknown>;
  for (const k of Object.keys(out.own) as (keyof OwnNumbers)[]) if (typeof own[k] === 'string' || typeof own[k] === 'number') out.own[k] = String(own[k]).slice(0, 12);
  out.raid = oneOf(['none', '5', '10', '15', 'all'], a.raid, out.raid);
  if (typeof a.raidAttack === 'boolean') out.raidAttack = a.raidAttack;
  out.sort = someOf(SPECIAL_LABELS.map(([k]) => k), a.sort);
  out.pastes = oneOf(['usual', 'fewer'], a.pastes, out.pastes);
  return out;
}

/**
 * What extra protections may hold: what a search can use (letters in any script, digits, spaces, ! & | , ; : - + # @ * . ').
 * Anything else can't be part of a search term, and keeps a link from carrying a web address or other text to show.
 * "3 stars or better" is kept among them but isn't typed, so its two terms don't count toward the length.
 */
export const MAX_EXTRA = 500;
/** The terms typed there, one per "&" or "|". */
export const extraTerms = (typed: string): string[] => typed.split(/[&|]/).map((g) => g.trim()).filter(Boolean);
/**
 * Terms typed as something to leave out that would do the opposite: with no "!" anywhere, "traded" makes a string select
 * only traded Pokémon. buddy0, mega0 and @3move (or @move) are the game's own way to say "never a buddy",
 * "never Mega Evolved" and "no second charged attack": with "!" they say the opposite (see turnedAround).
 */
export const onlyTerms = (typed: string): string[] => extraTerms(typed).filter((t) => turnedAround(t) !== null || starsApart(t) !== null || bangIgnored(t) || (!t.includes('!') && !/^(buddy0|mega0|@3?move)$/i.test(t)));
/**
 * "!buddy0" and "!@3move" (or "!@move") as a whole term, which select only what their protection keeps: that protection, else null.
 * Only these two, as this page itself writes them, a range of stars (see starsApart), and those where the game ignores the "!" (see bangIgnored): any other term
 * with a "!" is the player's own, in any language, and is used as typed (looseOr only adds a warning).
 */
export const turnedAround = (term: string): 'buddy0' | '@3move' | null => (/^!buddy0$/i.test(term) ? 'buddy0' : /^!@3?move$/i.test(term) ? '@3move' : null);
/** The parts of a term, "," being "or". */
const orParts = (term: string) => term.split(/[,;:]/).map((x) => x.trim()).filter(Boolean);
/** "3-4*": the game can't read a range of stars (device test), so "!3-4*" leaves nothing out. */
const STAR_RANGE = /^!?([0-4])-([0-4])\*$/;
/** A term with a "!" on a range of stars, written with each number of stars instead: "!3-4*" becomes "!3*&!4*". Null for any other. */
export const starsApart = (term: string): string | null => (term.startsWith('!') && STAR_RANGE.test(term) ? leftOut(term.slice(1)) : null);
/** Appraisal bars ("4attack", in any language) and Megas ("mega1"): the game ignores a "!" on these. */
const BANG_IGNORED = /^!?(\d(-\d)?[\p{L}\p{M} -]+$|(mega|méga|メガ|메가|超級|เมก้า|мега|मेगा)\d)/iu;
/** Whether a "!" typed here does nothing, so the term selects just what it was meant to leave out. ("!mega0" does no harm.) */
export const bangIgnored = (term: string): boolean => orParts(term).some((x) => x.startsWith('!') && !/^!mega0$/i.test(x) && BANG_IGNORED.test(x));
/** Terms that keep every Pokémon with 3 stars or better, whatever its league: good ones for raids and gyms. */
export const KEEP_STARS = ['!3*', '!4*'];
/** Whether both are among the player's terms, where they are kept (so links and setups from before the checkbox work with it). */
export const keepsStars = (typed: string) => KEEP_STARS.every((t) => extraTerms(typed).includes(t));
/** The terms the player typed, without those two while their checkbox stands for them. */
export const typedTerms = (typed: string): string => (keepsStars(typed) ? extraTerms(typed).filter((t) => !KEEP_STARS.includes(t)).join('&') : typed);
/** The player's terms with those two switched on or off. */
export const withStars = (typed: string, on: boolean): string => { const rest = extraTerms(typed).filter((t) => !KEEP_STARS.includes(t)); return (on ? [...rest, ...KEEP_STARS] : rest).join('&'); };
/**
 * A term with a slip in its signs, written as most likely meant: "&" left out ("!traded !hatched", "!3*!4*"), a comma with nothing
 * beside it ("!traded,"), "!!" or a space after "!". No search word has a "!" in it. Null for any other term, and where the game
 * ignores the "!" (asked about already). Like looseOr, only a warning.
 */
export const tidied = (term: string): string | null => {
  if (!term.includes('!') || bangIgnored(term)) return null;
  const out = term.replace(/![!\s]+/g, '!').replace(/([^\s,;:!])\s*!/g, '$1&!').split('&')
    .map((x) => (orParts(x).length < x.split(/[,;:]/).length ? orParts(x).filter((y) => y !== '!').join(',') : x.trim())).filter((x) => /[^!]/.test(x)).join('&');
  return out && out !== term ? out : null;
};
/** The same term, leaving out what it finds: "traded,hatched" (or "!traded,!hatched") becomes "!traded&!hatched". Null where the game ignores "!". */
export const leftOut = (term: string): string | null => {
  const meant = turnedAround(term) ?? starsApart(term) ?? tidied(term);
  if (meant) return meant;
  const parts = orParts(term).flatMap((x) => {
    const [, a, b] = STAR_RANGE.exec(x) ?? [];
    return a ? [0, 1, 2, 3, 4].filter((k) => k >= Math.min(+a, +b) && k <= Math.max(+a, +b)).map((k) => `!${k}*`) : [turnedAround(x) ?? `!${x.replace(/^!/, '')}`];
  });
  return parts.some((x) => BANG_IGNORED.test(x)) ? null : parts.join('&');
};
/**
 * Whether a term most likely protects less than was meant: "," is "or", so "!traded,!hatched" leaves out only what is both, and
 * "!3*,!4*" nothing at all. Said beside the strings, never in their way. Only where every part has a "!", or all are numbers of
 * stars ("!3*,4*"): "!shadow,4*" is how players write "Shadows only with 4 stars". Needs no word of any language.
 */
export const looseOr = (term: string): boolean => {
  const parts = orParts(term), bangs = parts.filter((x) => x.startsWith('!')).length;
  return !tidied(term) && new Set(parts).size > 1 && bangs > 0 && (bangs === parts.length || parts.every((x) => /^!?[0-4](-[0-4])?\*$/.test(x))) && leftOut(term) !== null;
};
export const EXTRA_OK = /^[\p{L}\p{M}\p{N} !&|,;:+#@*.'-]*$/u;

/**
 * Fill in missing fields, convert older saved shapes (one league per target, a stars toggle), and keep only
 * known fields of the right type and size. Saved settings and shared links both pass through here, so a
 * tampered or junk-filled link can't break the page or fill the device's storage.
 * Whatever had to be left out or changed to fit is described in `report`, so a link never loses part of itself quietly.
 */
export function migrate(input: unknown, report: string[] = []): State {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const st = example();
  const bool = (k: keyof State) => { if (typeof raw[k] === 'boolean') (st as unknown as Record<string, unknown>)[k] = raw[k]; };
  st.catchDays = raw.catchDays === undefined && raw.age0 === true ? 1 : clampDays(Number(raw.catchDays)); // age0: the old "last 24 hours" checkbox
  if (Number(raw.catchDays) > MAX_DAYS) report.push(`"Caught within (days)" was ${String(raw.catchDays).slice(0, 12)}, more than the ${n(MAX_DAYS)} this page goes up to, so it is ${n(MAX_DAYS)}.`);
  if (raw.all && typeof raw.all === 'object') st.all = cleanAll(raw.all);
  if (Array.isArray(raw.targets)) {
    const all = raw.targets.filter((t) => t && typeof t === 'object'), most = st.all ? MAX_EXCEPTIONS : MAX_TARGETS;
    if (all.length > most) report.push(`This link had ${all.length} ${st.all ? 'exceptions' : 'species'}, more than the ${n(most)} one setup holds: only the first ${n(most)} are here.`);
    let extraRules = 0, cut = false;
    st.targets = all.slice(0, most).map((t) => {
      const old = t as Record<string, unknown>;
      const base: Omit<Target, 'rules'> = { species: String(old.species ?? '').slice(0, 60), family: old.family !== false };
      if (st.all && (old.how === 'none' || old.how === 'leave')) base.how = old.how;
      if (st.all && (typeof old.stars === 'boolean' || old.stars === 'attack')) base.stars = old.stars;
      if (Array.isArray(old.rules)) {
        extraRules += Math.max(0, old.rules.length - MAX_RULES);
        const rules = old.rules.slice(0, MAX_RULES).map((r) => cleanRule(r, undefined, () => { cut = true; }));
        return { ...base, rules: rules.length ? rules : [rule('great')] };
      }
      return { ...base, rules: [cleanRule(old, 'stats', () => { cut = true; })] }; // one league per target, from before spreads
    });
    if (extraRules) report.push(`${extraRules === 1 ? 'A league rule was' : `${extraRules} league rules were`} left out: one species holds at most ${MAX_RULES}.`);
    if (cut) report.push('Some numbers in the league rules were too long and were cut to 12 characters: check them.');
    if (!st.targets.length && !st.all) st.targets = [blankTarget()];
  } else if (st.all) st.targets = [];
  st.maxLen = clampLen(Number(raw.maxLen));
  for (const k of ['fresh', 'keepHundo', 'keepFunctional', 'keepNundo'] as const) bool(k);
  // Legendary and mythical toggles were removed: a species either always is one or never is, so they did nothing useful.
  if (Array.isArray(raw.guardsOff)) st.guardsOff = [...new Set(raw.guardsOff.filter((g): g is string => typeof g === 'string' && g.length <= 80 && g !== '!legendary' && g !== '!mythical'))].slice(0, 40);
  if (Array.isArray(raw.guardsOn)) st.guardsOn = ON_TERMS.filter((t) => (raw.guardsOn as unknown[]).includes(t) && (t !== ONLY_SHADOW || st.guardsOff.includes('!shadow')));
  if (typeof raw.extraGuards === 'string') {
    const terms = raw.extraGuards.split('&'), kept = terms.filter((t) => EXTRA_OK.test(t)), dropped = terms.length - kept.length;
    // The terms themselves aren't repeated: a link must not get to put its own words on the page.
    if (dropped) report.push(`${dropped === 1 ? 'An extra protection' : `${dropped} extra protections`} had characters a search can't use, so ${dropped === 1 ? 'it was' : 'they were'} left out. Check them under What to keep.`);
    const ok = kept.join('&');
    // Cut only between terms: half a term could protect something else, or nothing.
    const typed = typedTerms(ok), fits = typed.length <= MAX_EXTRA ? typed : typed.slice(0, typed.lastIndexOf('&', MAX_EXTRA) + 1).replace(/&$/, '');
    st.extraGuards = ok.length <= MAX_EXTRA ? ok : keepsStars(ok) ? withStars(fits, true) : fits;
    if (fits !== typed) report.push(`The extra protections were longer than ${MAX_EXTRA} characters: only the first ones are kept. Check them under What to keep.`);
  }
  if (!st.catchDays || st.all) st.fresh = false; // sorting nearly everything, nobody can say that of all of it, and those strings never look at CP
  st.prefer = raw.prefer === 'left' ? 'left' : 'pastes';
  if (typeof raw.lang === 'string' && /^[a-z]{1,30}$/.test(raw.lang)) st.lang = raw.lang;
  if (raw.words && typeof raw.words === 'object' && !Array.isArray(raw.words)) {
    for (const [k, v] of Object.entries(raw.words).slice(0, 60)) if (/^[a-z]{1,30}$/.test(k) && !(k in {}) && typeof v === 'string' && isGameWord(v.trim().toLowerCase().slice(0, 60))) st.words[k] = v.trim().toLowerCase().slice(0, 60);
  }
  return st;
}

/* ---------- Versioned settings (links and saved setups) ----------
 * SCHEMA is the version of the State shape and of the defaults links leave out. Change either and you must bump
 * SCHEMA, freeze the old defaults below, and add an upgrade step: see docs/compatibility.md. The contract test
 * (test/unit/compat.test.ts) fails until you do.
 */
export const SCHEMA = 6;

/** Version 1 defaults, frozen as literals: links leave these out, so they must never change. */
const RULE_V1 = Object.freeze({ league: 'great', maxLevel: 50, bestBuddy: true, mode: 'top', rankBy: 'product', topN: '100', cpMin: '', atkMin: '', atkMax: '', defMin: '', defMax: '', hpMin: '', hpMax: '', productMin: '' });
const TARGET_V1 = Object.freeze({ species: '', family: true });
const TOP_V1: Readonly<Omit<State, 'targets' | 'guardsOn'>> = Object.freeze({ catchDays: 0, fresh: false, maxLen: 4999, keepHundo: true, keepFunctional: true, keepNundo: true, guardsOff: [], extraGuards: '', prefer: 'pastes', lang: 'english', words: {} });
/** For the contract test. */
export const FROZEN_V1 = { rule: RULE_V1, target: TARGET_V1, top: TOP_V1 };

/** Version 2 (Dec 2026): spreads gained bulkMin and topAtkMin, both blank by default. */
const RULE_V2: Readonly<Rule> = Object.freeze({ league: 'great', maxLevel: 50, bestBuddy: true, mode: 'top', rankBy: 'product', topN: '100', cpMin: '', atkMin: '', atkMax: '', defMin: '', defMax: '', hpMin: '', hpMax: '', productMin: '', bulkMin: '', topAtkMin: '' });
const TARGET_V2 = Object.freeze({ species: '', family: true });
const TOP_V2: Readonly<Omit<State, 'targets' | 'guardsOn'>> = Object.freeze({ catchDays: 0, fresh: false, maxLen: 4999, keepHundo: true, keepFunctional: true, keepNundo: true, guardsOff: [], extraGuards: '', prefer: 'pastes', lang: 'english', words: {} });
export const FROZEN_V2 = { rule: RULE_V2, target: TARGET_V2, top: TOP_V2 };

/** Version 3 (Dec 2026): 5,000 characters per paste by default, the Android app's exact limit (it was one under). */
const RULE_V3: Readonly<Rule> = RULE_V2;
const TARGET_V3 = TARGET_V2;
const TOP_V3: Readonly<Omit<State, 'targets' | 'guardsOn'>> = Object.freeze({ catchDays: 0, fresh: false, maxLen: 5000, keepHundo: true, keepFunctional: true, keepNundo: true, guardsOff: [], extraGuards: '', prefer: 'pastes', lang: 'english', words: {} });
export const FROZEN_V3 = { rule: RULE_V3, target: TARGET_V3, top: TOP_V3 };
/** Version 4 (Dec 2026): links no longer carry the paste length (each device keeps its own). Defaults as version 3. */
const FROZEN_V4 = { rule: RULE_V3, target: TARGET_V3, top: TOP_V3 };
export { FROZEN_V4 };
/** Version 5 (Dec 2026): optional protections (guardsOn), all off by default. */
const TOP_V5: Readonly<Omit<State, 'targets'>> = Object.freeze({ catchDays: 0, fresh: false, maxLen: 5000, keepHundo: true, keepFunctional: true, keepNundo: true, guardsOff: [], guardsOn: [], extraGuards: '', prefer: 'pastes', lang: 'english', words: {} });
export const FROZEN_V5 = { rule: RULE_V3, target: TARGET_V3, top: TOP_V5 };
/** Version 6 (Dec 2026): setups for all species (`all`), and exceptions there (`how` and `stars` on a card). Other setups are as before. */
const ALL_V6: Readonly<AllPart> = Object.freeze({ leagues: ['great', 'ultra', 'master'], cups: [], megas: true, amount: 'most', own: { species: '100', top: '100', master: '20', rest: '20', score: '75', near: '90' }, raid: '10', raidAttack: false, sort: [], pastes: 'usual' }) as Readonly<AllPart>;
export const FROZEN_V6 = { rule: RULE_V3, target: TARGET_V3, top: TOP_V5, all: ALL_V6 };
/** The defaults links of the current version leave out. */
const CUR = FROZEN_V6;
/** Fields that describe the device, not the setup: never written into a link. */
const DEVICE_ONLY = ['maxLen'] as const;

type Raw = Record<string, unknown>;
/** Steps that turn version n settings (expanded, every field present) into version n + 1. Never edit or remove one. */
export const UPGRADES: Record<number, (st: Raw) => Raw> = {
  // 1 -> 2: new spread fields, blank (no limit), so every spread keeps exactly the same keepers.
  1: (st) => ({
    ...st,
    targets: Array.isArray(st.targets) ? st.targets.map((t) => (t && typeof t === 'object' && Array.isArray((t as Raw).rules)
      ? { ...(t as Raw), rules: ((t as Raw).rules as unknown[]).map((r) => (r && typeof r === 'object' ? { ...(r as Raw), bulkMin: '', topAtkMin: '' } : r)) }
      : t)) : st.targets,
  }),
  // 2 -> 3: 4,999 was the default, one under the Android limit; 5,000 has since been shown to fit, so it moves up
  // to the new default. Any other length (a player's own choice) stays as it was.
  2: (st) => (st.maxLen === 4999 ? { ...st, maxLen: 5000 } : st),
  // 3 -> 4: nothing changes in meaning; version 4 links just leave the paste length out.
  3: (st) => st,
  // 4 -> 5: no optional protections, as before there were any.
  4: (st) => ({ ...st, guardsOn: [] }),
  // 5 -> 6: nothing changes; no setup was for all species before.
  5: (st) => st,
};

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

/** The settings with every default value of the current version left out: what goes in a link. */
export function compact(st: State): Raw {
  const { targets, all, ...rest } = migrate(st);
  const top: Partial<typeof rest> = { ...rest };
  for (const k of DEVICE_ONLY) delete top[k];
  const card = ({ rules, ...t }: Target): Raw => {
    const out: Raw = diff(t, CUR.target);
    if (!(rules.length === 1 && same(rules[0], CUR.rule))) out.r = rules.map((r) => diff(r, CUR.rule));
    return out;
  };
  if (!all) return { t: targets.map(card), ...diff(top, CUR.top) };
  // Exceptions in a row that ask for the same are written once, with their species: a link holds hundreds.
  const x: [string[], Raw][] = [];
  for (const t of targets) {
    const { species, ...asks } = card(t), last = x[x.length - 1];
    if (last && same(last[1], asks)) last[0].push(String(species ?? '')); else x.push([[String(species ?? '')], asks]);
  }
  return { ...(x.length ? { x } : {}), all: diff(all, CUR.all), ...diff(top, CUR.top) };
}

/** Undoes compact for one version, from that version's frozen defaults. */
function expandWith(d: { rule: object; target: object; top: object; all?: object }) {
  return (c: unknown): Raw => {
    const raw = (c && typeof c === 'object' ? c : {}) as Raw;
    const { t, x: same, all, ...top } = d.all ? raw : { ...raw, x: undefined, all: undefined };
    const alike = (Array.isArray(same) ? same : []).flatMap((g) => (Array.isArray(g) && Array.isArray(g[0]) && g[1] && typeof g[1] === 'object' ? g[0].map((species: unknown) => ({ ...g[1], species })) : []));
    const targets = (Array.isArray(t) ? t : all ? alike : []).map((x) => {
      const { r, ...rest } = (x && typeof x === 'object' ? x : {}) as Raw;
      const rules = Array.isArray(r) ? r : [{}];
      return { ...d.target, ...rest, rules: rules.map((y) => ({ ...d.rule, ...(y && typeof y === 'object' ? y : {}) })) };
    });
    return { ...JSON.parse(JSON.stringify(d.top)), ...top, targets, ...(all && typeof all === 'object' ? { all: { ...JSON.parse(JSON.stringify(d.all)), ...all } } : {}) };
  };
}
export const expandV1 = expandWith(FROZEN_V1);
export const expandV2 = expandWith(FROZEN_V2);
export const expandV3 = expandWith(FROZEN_V3);
export const expandV4 = expandWith(FROZEN_V4);
export const expandV5 = expandWith(FROZEN_V5);
export const expandV6 = expandWith(FROZEN_V6);

/** How each link version is read. Keep every entry forever: links outlive releases. */
const EXPANDERS: Record<number, (c: unknown) => Raw> = { 1: expandV1, 2: expandV2, 3: expandV3, 4: expandV4, 5: expandV5, 6: expandV6 };


const b64 = (s: string) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s: string) => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));

/** The `s` value of a link: "1." (the settings version) and the compact settings, as URL-safe base64 JSON. */
export function encodeState(st: State): string {
  return `${SCHEMA}.${b64(JSON.stringify(compact(st)))}`;
}

/** Reads any link version this or an earlier release made. Throws on anything else (the page then ignores the link). */
export function decodeState(s: string, report?: string[]): State {
  // A link copied out of a sentence or a chat often picks up a ")" or "." at its end: never part of a link.
  const m = /^(\d{1,4})\.([A-Za-z0-9_-]*)$/.exec(s.trim().replace(/[).,;:!?'"\]>]+$/, ''));
  if (!m) throw new Error('Not a settings link');
  return readCompact(Number(m[1]), JSON.parse(unb64(m[2])), report);
}

/** Settings as compact wrote them in settings version v, as settings of today. Throws on a version this release doesn't know. */
export function readCompact(v: number, compacted: unknown, report?: string[]): State {
  const expand = EXPANDERS[v];
  if (!expand || v > SCHEMA) throw new Error(`Unknown settings version ${v}`);
  return migrate(upgradeState(expand(compacted), v), report);
}

/** The settings part of a pasted link (a whole address, or just its "1.…" value), if it opens as settings. */
export function linkValue(text: string): string | null {
  const t = text.trim();
  const m = /[#&]s=([^&#\s]+)/.exec(t) ?? /^(\d{1,4}\.[A-Za-z0-9_-]+)$/.exec(t);
  if (!m) return null;
  try { decodeState(m[1]); return m[1]; } catch { return null; }
}

/** Every link in a pasted text, once each: "s" holds one setup, "z" one in short form (see zip.ts), "b" several (see bundle.ts). */
export interface PastedLink { kind: 's' | 'z' | 'b'; value: string }
export function linksIn(text: string): PastedLink[] {
  const found = [...text.matchAll(/[#&]([szb])=(\d{1,4}\.[A-Za-z0-9_-]*)/g)].map((m) => ({ kind: m[1] as PastedLink['kind'], value: m[2] }));
  return found.filter((x, i) => found.findIndex((y) => y.kind === x.kind && y.value === x.value) === i);
}

/** Terms AND-ed onto every string to protect Pokemon the user never wants transferred; the player's own come after these. */
export const guardsFor = (st: State): string[] => GUARD_LABELS.map(([t]) => t).filter((t) => !st.guardsOff.includes(t));

/** The terms the player added to those, optional protections first: they only ever narrow what a string selects. */
export const ownTerms = (st: Pick<State, 'guardsOn' | 'extraGuards'>): string[] => [...new Set([...st.guardsOn, ...extraTerms(st.extraGuards)])];

/** Levels a catch that was never powered up can show: whole levels 1 to 35, and those of a Mighty Pokémon (caught at 35 to 40,
 * or 40 to 45 weather boosted, in GO Wild Area events), halves too in case. For every IV: a Mighty Pokémon is caught with 13 or
 * more in each, but a trade gives it new ones. One more, as the player's current best buddy shows its CP a level higher. */
export const FRESH_LEVELS: readonly number[] = [...Array.from({ length: 34 }, (_, i) => i + 1), ...Array.from({ length: 24 }, (_, i) => 34.5 + i / 2)];
