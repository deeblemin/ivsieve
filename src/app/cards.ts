/**
 * A species card and what its player set there: limits that belong to one species, leagues turned off for a moment, and
 * Undo. All of it is remembered by the card and spread objects themselves, so they are the same objects for as long as the
 * card is on screen: everything here changes them in place, and Undo puts them back rather than copies of them.
 */
import { MAX_RULES, rule, type League, type Rule, type State, type Target } from './state';

/** Stat limits, which only make sense for the species they were set for. (Min CP stays: it is about the league.) */
export const NO_LIMITS = { atkMin: '', atkMax: '', defMin: '', defMax: '', hpMin: '', hpMax: '', productMin: '', bulkMin: '', topAtkMin: '' };
const limitsFor = new WeakMap<Rule, Record<string, Partial<Rule>>>();
const familyFor = new WeakMap<Target, Record<string, boolean>>();
/** Spreads of leagues that are off on a card, to come back as they were. */
const parked = new WeakMap<Target, Rule[]>();

/**
 * The one way a card's species changes. What was set for the last one goes (its limits, and leaving its earlier evolutions
 * out), or the strings would sort the new one by it; it comes back with its species in this visit, so typing through another
 * name ("Mew" on the way to "Mewtwo") loses nothing.
 */
export function setSpecies(t: Target, id: string) {
  if (t.species && t.species !== id) {
    for (const r of new Set([...t.rules, ...(parked.get(t) ?? [])])) {
      const seen = limitsFor.get(r) ?? {};
      seen[t.species] = { ...r };
      limitsFor.set(r, seen);
      for (const k of Object.keys(NO_LIMITS) as (keyof typeof NO_LIMITS)[]) r[k] = seen[id]?.[k] ?? '';
    }
    const seen = { ...familyFor.get(t), [t.species]: t.family };
    familyFor.set(t, seen);
    t.family = seen[id] ?? true;
  }
  t.species = id;
}

/** Takes spreads off a card. Those of a league it then has none of are kept aside, for when it is turned on again. */
export function dropRules(t: Target, drop: (r: Rule, i: number) => boolean) {
  const gone = t.rules.filter(drop);
  t.rules = t.rules.filter((r) => !gone.includes(r));
  const off = gone.filter((r) => !t.rules.some((x) => x.league === r.league));
  parked.set(t, [...(parked.get(t) ?? []).filter((r) => !off.some((x) => x.league === r.league)), ...off]);
}
/** Turns a league on: with its spreads from before, if it was on in this visit, or else a new one. */
export function addLeague(t: Target, l: League) {
  const kept = parked.get(t) ?? [], back = kept.filter((r) => r.league === l && !t.rules.includes(r));
  parked.set(t, kept.filter((r) => r.league !== l));
  t.rules.push(...(back.length ? back : [rule(l)]).slice(0, MAX_RULES - t.rules.length));
}

/** The settings as they are now, to go back to: the same cards and spreads, each with what it held. */
export function snapshot(st: State): () => State {
  const top = structuredClone({ ...st, targets: [] as Target[] });
  const cards = st.targets.map((t) => ({ t, was: { ...t }, rules: t.rules.map((r) => ({ r, was: { ...r } })) }));
  return () => ({ ...top, targets: cards.map(({ t, was, rules }) => Object.assign(t, was, { rules: rules.map((x) => Object.assign(x.r, x.was)) })) });
}
