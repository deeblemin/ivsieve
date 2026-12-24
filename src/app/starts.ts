/**
 * What a new setup keeps on this device, when the player chose something other than the site's defaults. Used only where a
 * setup starts anew here (a blank one, a reset, "Start fresh"), and copied into it: from then on the setup holds its own
 * choices, like any other. Links, saved setups and imports are always read with the site's defaults, never with these.
 */
import { KEEPS, list, lowerFirst } from './linkSafety';
import { get, set } from './setupStore';
import { loadState } from './setups';
import { GUARD_LABELS, MAX_EXTRA, ONLY_SHADOW, OPTIONAL_GUARDS, SCHEMA, example, extraTerms, keepsStars, shadowsOf, typedTerms, type State } from './state';

export const STARTS_KEY = 'ivsieve-starts';
export type Starts = Pick<State, 'keepHundo' | 'keepFunctional' | 'keepNundo' | 'guardsOff' | 'guardsOn' | 'extraGuards'>;

/** What these settings keep, always written the same way. Sorting only Shadow Pokémon is about one batch, so it never carries
 * over: whether they are protected stays as in `now`, what new setups start with today. */
export function startsOf(st: Starts, now: Starts = example()): Starts {
  const shadowOff = (shadowsOf(st) === 'only' ? now : st).guardsOff.includes('!shadow');
  return {
    keepHundo: st.keepHundo, keepFunctional: st.keepFunctional, keepNundo: st.keepNundo,
    guardsOff: GUARD_LABELS.map(([t]) => t).filter((t) => (t === '!shadow' ? shadowOff : st.guardsOff.includes(t))),
    guardsOn: st.guardsOn.filter((t) => t !== ONLY_SHADOW),
    extraGuards: st.extraGuards,
  };
}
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
    const own = startsOf(loadState(raw, schema)); // upgraded and checked like any saved settings
    return sameStarts(own, example()) ? null : own;
  } catch { return null; }
}
/** Null goes back to the site's defaults. */
export function writeStarts(own: Starts | null) {
  if (own && sameStarts(own, example())) own = null;
  unsaved = set(STARTS_KEY, own ? JSON.stringify({ schema: SCHEMA, ...own }) : '') ? undefined : own;
}

/** How they differ from the site's defaults: "not kept: XXS and nundos; also kept: traded". */
export function describeStarts(s: Starts): string {
  const short = (l: string) => lowerFirst(l.replace(/ \(.*\)$/, ''));
  const off = [...GUARD_LABELS.filter(([t]) => s.guardsOff.includes(t)).map(([, l]) => short(l)), ...KEEPS.filter(([k]) => !s[k]).map(([, l]) => short(l))];
  const on = [...OPTIONAL_GUARDS.filter(([t]) => s.guardsOn.includes(t)).map(([, l]) => short(l)), ...(keepsStars(s.extraGuards) ? ['3 stars or better'] : [])];
  const typed = typedTerms(s.extraGuards).trim();
  return [...(off.length ? [`not kept: ${list(off)}`] : []), ...(on.length ? [`also kept: ${list(on)}`] : []), ...(typed ? ['with your own search terms'] : [])].join('; ');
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
    extraGuards: extra.length <= MAX_EXTRA ? extra : st.extraGuards,
  };
}
