/**
 * What a new setup keeps on this device, when the player chose something other than the site's defaults. Used only where a
 * setup starts anew here (a blank one, "Start fresh", "Clear"), and copied into it: from then on the setup holds its own
 * choices, like any other. Links, saved setups and imports are always read with the site's defaults, never with these.
 */
import { translateOwn, usableLang, wordsFor } from './i18n';
import { KEEPS, list, lowerFirst } from './linkSafety';
import { get, set } from './setupStore';
import { GUARD_LABELS, MAX_EXTRA, ONLY_SHADOW, OPTIONAL_GUARDS, SCHEMA, SPECIAL_LABELS, example, extraTerms, keepsStars, migrate, readCompact, typedTerms, type State } from './state';

export const STARTS_KEY = 'ivsieve-starts';
export type Starts = Pick<State, 'keepHundo' | 'keepFunctional' | 'keepNundo' | 'guardsOff' | 'guardsOn' | 'extraGuards'>;

/** What these settings keep, always written the same way. Which Shadow Pokémon to sort is chosen with the catches, for one batch,
 * so it never carries over: new setups always start with them protected. */
export const startsOf = (st: Starts): Starts => ({
  keepHundo: st.keepHundo, keepFunctional: st.keepFunctional, keepNundo: st.keepNundo,
  guardsOff: GUARD_LABELS.map(([t]) => t).filter((t) => t !== '!shadow' && st.guardsOff.includes(t)),
  guardsOn: st.guardsOn.filter((t) => t !== ONLY_SHADOW),
  extraGuards: st.extraGuards,
});
const key = (s: Starts) => JSON.stringify({ ...startsOf(s), extraGuards: [...new Set(extraTerms(s.extraGuards))].sort() });
export const sameStarts = (a: Starts, b: Starts) => key(a) === key(b);

/** For this visit, where the device can't keep it. */
let unsaved: Starts | null | undefined;
/** The player's own choices, or null for the site's defaults (also when what is saved can't be read). */
export function readStarts(): Starts | null {
  if (unsaved !== undefined) return unsaved;
  try {
    const { schema, ...raw } = JSON.parse(get(STARTS_KEY) || 'null') ?? {};
    if (!Number.isInteger(schema) || schema < 1) return null;
    // Upgraded and checked like a link of that version: its defaults for the rest, as the upgrade steps take whole settings.
    const own = startsOf(schema > SCHEMA ? migrate(raw) : readCompact(schema, { ...raw, t: [] }));
    return sameStarts(own, example()) ? null : own;
  } catch { return null; }
}
/** Null goes back to the site's defaults. False if they last only for this visit. */
export function writeStarts(own: Starts | null): boolean {
  if (own && sameStarts(own, example())) own = null;
  unsaved = set(STARTS_KEY, own ? JSON.stringify({ schema: SCHEMA, ...own }) : '') ? undefined : own;
  return unsaved === undefined;
}

/** How they differ from the site's defaults: "not kept: XXS and nundos; also kept: traded". asTyped: how the player's own terms are written into it. */
export function describeStarts(s: Starts, asTyped = (terms: string) => terms): string {
  const short = (l: string) => lowerFirst(l.replace(/ \(.*\)$/, ''));
  const off = [...GUARD_LABELS.filter(([t]) => s.guardsOff.includes(t)).map(([, l]) => short(l)), ...KEEPS.filter(([k]) => !s[k]).map(([, l]) => short(l))];
  const on = [...OPTIONAL_GUARDS.filter(([t]) => s.guardsOn.includes(t)).map(([, l]) => short(l)), ...(keepsStars(s.extraGuards) ? ['3 stars or better'] : [])];
  const typed = extraTerms(typedTerms(s.extraGuards)).join('&');
  return [...(off.length ? [`not kept: ${list(off)}`] : []), ...(on.length ? [`also kept: ${list(on)}`] : []), ...(typed ? [`with your search terms ${asTyped(typed.length > 60 ? `${typed.slice(0, 60)}…` : typed)}`] : [])].join('; ');
}

/** Tells whether a protection ("!traded") is also among the terms the player typed: in English, in their game's language or
 * with a word they corrected. Compared as the strings write it, so it says yes only for the very term they hold: of the background
 * protection's three, the first, which finds every background by itself. */
export function typedToo(st: State): (term: string) => boolean {
  const words = wordsFor(usableLang(st.lang), st.words), written = (t: string) => translateOwn(t, words).toLowerCase();
  const own = extraTerms(st.extraGuards).map(written);
  return (term) => own.includes(written(term.split('&')[0]));
}

/** Which of the two marks a player gives by hand, a favorite and a tag, these settings protect: only those can be suggested to keep one. */
export function marksKept(st: State): { favorite: boolean; tag: boolean } {
  const typed = typedToo(st), on = (g: string) => !st.guardsOff.includes(g) || typed(g);
  return { favorite: on('!favorite'), tag: on('!#') };
}

/** The usual protections that are off here, by label. What the player chose for every new setup is said plainly, so that a warning
 * stays worth reading. Favorites and tags always count as unexpected: this page tells players to protect a keeper with them.
 * Shadow isn't among them: it is chosen with the catches. */
export function offHere(st: State): { unexpected: string[]; chosen: string[] } {
  const own = readStarts(), typed = typedToo(st); // one typed by hand is on all the same
  const lost = [
    ...GUARD_LABELS.filter(([g]) => g !== '!shadow' && st.guardsOff.includes(g) && !typed(g)).map(([g, l]) => ({ l, chose: !!own?.guardsOff.includes(g) && g !== '!favorite' && g !== '!#' })),
    ...KEEPS.filter(([k]) => !st[k]).map(([k, l]) => ({ l, chose: !!own && !own[k] })),
    ...SPECIAL_LABELS.filter(([k]) => st.all?.sort.includes(k)).map(([, l]) => ({ l, chose: false })),
  ];
  return { unexpected: lost.filter((x) => !x.chose).map((x) => x.l), chosen: lost.filter((x) => x.chose).map((x) => x.l) };
}

/** "Start fresh": back to what new setups start with, but never keeping less than these settings do now. A protection turned off
 * for the last batch comes back, unless new setups go without it too, and optional ones and typed terms here stay. */
export function restart(st: State, start: Starts = readStarts() ?? example()): State {
  const have = extraTerms(st.extraGuards), missing = extraTerms(start.extraGuards).filter((t) => !have.includes(t));
  const extra = missing.length ? [...have, ...missing].join('&') : st.extraGuards;
  return {
    ...st, keepHundo: start.keepHundo || st.keepHundo, keepFunctional: start.keepFunctional || st.keepFunctional, keepNundo: start.keepNundo || st.keepNundo,
    guardsOff: start.guardsOff.filter((t) => st.guardsOff.includes(t)),
    guardsOn: OPTIONAL_GUARDS.map(([t]) => t).filter((t) => start.guardsOn.includes(t) || st.guardsOn.includes(t)),
    extraGuards: typedTerms(extra).length <= MAX_EXTRA ? extra : st.extraGuards,
  };
}
