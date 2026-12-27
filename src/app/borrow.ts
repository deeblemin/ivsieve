/* Copying what another setup keeps into this one, so that these strings protect its keepers too. */
import { KEEPS } from './linkSafety';
import { clashingSetups, type Clash } from './plan';
import { MAX_RULES, MAX_TARGETS, type Rule, type State, type Target } from './state';

type Other = { name: string; state: State };
/** What to add: rules for cards here (by their place), cards for species that aren't here yet, and choices under What to keep. */
export interface Borrowed { rules: { i: number; rule: Rule }[]; cards: Target[]; keeps: (typeof KEEPS)[number][0][] }

const same = (a: Rule, b: Rule) => JSON.stringify(a) === JSON.stringify(b);
/**
 * Adds what the other setup keeps to a copy. It only ever adds, so nothing kept here is let go. A species that is here already
 * gets the rules on its own card, which goes on covering (or not) its earlier evolutions: a card beside it could sort more than
 * the player chose, so it gets one only if that isn't enough. False if there is no room.
 */
function take(st: State, other: State, clashes: Clash[]): boolean {
  for (const c of clashes) {
    for (const [k, label] of KEEPS) if (c.keeps.includes(label)) st[k] = true;
    for (const t of other.targets.filter((x) => x.species === c.species.id)) {
      const rules = t.rules.filter((r) => c.leagues.includes(r.league));
      if (!rules.length) continue;
      const here = st.targets.find((x) => x.species === t.species), fresh = rules.filter((r) => !here?.rules.some((x) => same(x, r)));
      // All there already, and still not enough: another card here sorts the Eevee that this species' own card leaves out.
      if (!here || !fresh.length) { st.targets.push({ ...t, rules: structuredClone(rules) }); continue; }
      here.rules.push(...structuredClone(fresh));
      if (here.rules.length > MAX_RULES) return false;
    }
  }
  return true;
}
/**
 * All it takes for these strings to leave the others' keepers alone, or null if that doesn't fit. A species added can share a
 * Pokémon with one more of theirs (Eevee), so it looks again until nothing is left, which takes a few times at most.
 */
export function borrow(state: State, others: Other[]): Borrowed | null {
  const st = structuredClone(state);
  for (let round = 0; ; round++) {
    const hits = clashingSetups(st, others);
    if (!hits.length) break;
    if (round > 4 || !hits.every((h) => take(st, others.find((o) => o.name === h.name)!.state, h.clashes))) return null;
  }
  const cards = st.targets.slice(state.targets.length);
  if (cards.length && st.targets.length > MAX_TARGETS) return null;
  return { cards, keeps: KEEPS.map(([k]) => k).filter((k) => st[k] && !state[k]),
    rules: state.targets.flatMap((t, i) => st.targets[i].rules.slice(t.rules.length).map((rule) => ({ i, rule }))) };
}
