/* Sorting for a species that can still evolve: which Pokémon it evolves into, and whether it can reach a league's cap
   at all. A player who types Charcadet for Great League most likely means its evolutions. */
import { cpOf } from '../engine/stats';
import { formPasses } from '../engine/forms';
import { MEGAS, PICKABLE, SPECIES, earlierDex, formGroup, formTerms, genderOf, lineDex, pickedForms, regionOf, rowForms, storageForm, variantRegion, type SpeciesRow } from '../data';
import { CAPS, type League, type Rule } from './state';

/** The entry a player picks for this form: for forms the search sorts together, the one for all of them. */
const picked = (x: SpeciesRow) => { const id = formGroup(x)[0].id; return PICKABLE.find((p) => p.id === id) ?? x; };

/** An answer about a species that comes from the species table alone, worked out once: the page asks on every redraw. */
function perSpecies<T>(work: (s: SpeciesRow) => readonly T[]): (s: SpeciesRow) => readonly T[] {
  const known = new WeakMap<SpeciesRow, readonly T[]>();
  return (s) => { let v = known.get(s); if (!v) known.set(s, v = work(s)); return v; };
}

/** The forms this species can evolve into (never a Mega), the final evolution first. A regional form only leads to its
 * own region's evolutions: Galarian Zigzagoon to Obstagoon, the original Zigzagoon to Linoone only. */
export const laterForms = perSpecies((s): SpeciesRow[] => {
  const own = storageForm(s);
  if (s.mega) return [];
  // The terms a string for the evolution uses also say which of this species' forms it evolves from.
  const mine = rowForms(own);
  return SPECIES
    .filter((x) => !x.mega && earlierDex(x).includes(own.dex)) // what evolves into what: the game's own data, one source
    .filter((x) => { const terms = formTerms(x, lineDex(x)); return mine.some((f) => formPasses(own.dex, f, terms)); })
    .filter((x) => !(x.fromForms && x.from === own.dex) || x.fromForms.includes(own.id)) // Plant Cloak Burmy: Plant Cloak Wormadam
    .map(picked) // forms the search sorts together are one choice (Pikachu's costumes)
    .filter((x, k, xs) => xs.indexOf(x) === k)
    .sort((a, b) => earlierDex(b).length - earlierDex(a).length || a.dex - b.dex);
});

/** Later forms by stage: those it evolves into directly, then the rest ([[Shelgon], [Salamence]]; [[Gardevoir, Gallade]]). */
export function evolutionStages(s: SpeciesRow, later = laterForms(s)): (readonly SpeciesRow[])[] {
  const own = storageForm(s).dex;
  const next = later.filter((x) => earlierDex(x)[0] === own), rest = later.filter((x) => !next.includes(x));
  return next.length && rest.length ? [next, rest] : [later];
}

/** The highest level a spread allows, best buddy included. */
export const topLevel = (r: Rule) => r.maxLevel + (r.bestBuddy ? 1 : 0);

/** The highest CP this species (any form sorted with it) can reach under a spread's level limit, with perfect IVs. */
export function topCp(s: SpeciesRow, r: Rule): number {
  const forms = s.mega ? [s] : pickedForms(s);
  return Math.max(...forms.map((f) => cpOf(f.base, [15, 15, 15], topLevel(r))));
}

/** A spread whose league cap this species can't reach: its best CP, or null if it can reach the cap (or there is none). */
export function shortOfCap(s: SpeciesRow, r: Rule): number | null {
  const cap = CAPS[r.league];
  if (cap === null) return null;
  const top = topCp(s, r);
  return top < cap ? top : null;
}

/** Leagues where strings wait for a tap: the species can still evolve and can't reach the cap. Little League is left
 * out: it's played with Pokémon that haven't evolved, so there the species is most likely meant as it is. */
export function askLeagues(s: SpeciesRow, rules: Rule[]): League[] {
  if (!laterForms(s).length) return [];
  return [...new Set(rules.filter((r) => r.league !== 'little' && shortOfCap(s, r) !== null).map((r) => r.league))];
}

/** Evolutions the game allows only during some events, which its data files don't list. Kept by hand: at GO Tour: Alola
 * (February 2027), these three evolve into their Alolan forms. */
const EVENT_ONLY: [from: string, to: string][] = [['pikachu', 'raichu_alolan'], ['exeggcute', 'exeggutor_alolan'], ['cubone', 'marowak_alolan']];
export const eventOnly = (x: SpeciesRow) => EVENT_ONLY.some(([, to]) => to === x.id);
/** What this species' earlier evolutions, or itself, can become during some events, beside its own line. */
export function eventBranches(s: SpeciesRow): SpeciesRow[] {
  const line = lineDex(s);
  return EVENT_ONLY.flatMap(([from, to]) => (to !== s.id && !variantRegion(s) && line.includes(SPECIES.find((x) => x.id === from)?.dex ?? -1) ? SPECIES.filter((x) => x.id === to) : []));
}

/** What can become this one during some events only, itself or once evolved (Alolan Raichu: Pikachu and Pichu): the
 * numbers, and the terms for their form. Its own strings don't sort them, but others may. */
export function eventSources(s: SpeciesRow): { scope: number[]; formTerms: string[] } | null {
  const froms = EVENT_ONLY.filter(([, to]) => to === s.id).map(([from]) => SPECIES.find((x) => x.id === from)!);
  const scope = [...new Set(froms.flatMap(lineDex))];
  return scope.length ? { scope, formTerms: [...new Set(froms.flatMap((x) => formTerms(x, scope)))] } : null;
}

/** Other species what this one evolves from can become instead (Snorunt: Glalie, for Froslass), never this one's own
 * earlier or later evolutions. */
export const otherBranches = perSpecies((s): SpeciesRow[] => {
  const own = storageForm(s);
  const line = lineDex(own);
  const out = new Map<string, SpeciesRow>();
  for (const pre of SPECIES.filter((r) => r.dex !== own.dex && line.includes(r.dex) && laterForms(r).some((x) => x.id === own.id))) {
    for (const x of laterForms(pre)) if (x.id !== own.id && !line.includes(x.dex) && !earlierDex(x).includes(own.dex)) out.set(x.id, x);
  }
  for (const x of own.from ? eventBranches(own) : []) out.set(x.id, x);
  return [...out.values()];
});

/** The forms this one evolves from, nearest first (Salamence: Shelgon, Bagon). Each form that evolves into it, as one
 * choice per group the search sorts together: Mothim comes from all three cloaks of Burmy. */
export const earlierStages = perSpecies((s): SpeciesRow[] => {
  const own = storageForm(s);
  return earlierDex(own).flatMap((d) => SPECIES.filter((x) => x.dex === d && laterForms(x).some((y) => y.id === own.id)))
    .map(picked).filter((x, k, xs) => xs.indexOf(x) === k);
});

/** What becomes either this one or x, the nearest first: Applin for Hydrapple and Flapple, as Dipplin never becomes Flapple. */
export const branchesAt = (s: SpeciesRow, x: SpeciesRow) => { const before = earlierStages(s); return before.find((p) => laterForms(p).some((y) => y.id === x.id)) ?? before[0]; };

/** These species, each followed by its Megas (Charizard: Charizard, Mega X, Mega Y). */
export function withMegas(xs: readonly SpeciesRow[]): SpeciesRow[] {
  return xs.flatMap((x) => [x, ...MEGAS.filter((m) => m.mega === x.id)]);
}
