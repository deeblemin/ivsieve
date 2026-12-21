/* Sorting for a species that can still evolve: which Pokémon it evolves into, and whether it can reach a league's cap
   at all. A player who types Charcadet for Great League most likely means its evolutions. */
import { cpOf } from '../engine/stats';
import { formPasses } from '../engine/forms';
import { MEGAS, SPECIES, earlierDex, formTerms, genderOf, lineDex, pickedForms, regionOf, sizesOf, storageForm, type SpeciesRow } from '../data';
import { CAPS, type League, type Rule } from './state';

/** The forms this species can evolve into (never a Mega), the final evolution first. A regional form only leads to its
 * own region's evolutions: Galarian Zigzagoon to Obstagoon, the original Zigzagoon to Linoone only. */
export function laterForms(s: SpeciesRow): SpeciesRow[] {
  const own = storageForm(s);
  if (s.mega || !own.family) return [];
  // The terms a string for the evolution uses also say which of this species' forms it evolves from.
  const mine = (sizesOf(own) ?? [undefined]).map((size) => ({ region: regionOf(own), gender: genderOf(own), size }));
  return SPECIES
    .filter((x) => x.family === own.family && earlierDex(x).includes(own.dex))
    .filter((x) => { const terms = formTerms(x, lineDex(x)); return mine.some((f) => formPasses(own.dex, f, terms)); })
    .filter((x) => !(x.fromForms && x.from === own.dex) || x.fromForms.includes(own.id)) // Plant Cloak Burmy: Plant Cloak Wormadam
    .sort((a, b) => earlierDex(b).length - earlierDex(a).length || a.dex - b.dex);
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

/** Other species what this one evolves from can become instead (Snorunt: Glalie, for Froslass), never this one's own
 * earlier or later evolutions. */
export function otherBranches(s: SpeciesRow): SpeciesRow[] {
  const own = storageForm(s);
  const line = lineDex(own);
  const out = new Map<string, SpeciesRow>();
  for (const pre of SPECIES.filter((r) => r.dex !== own.dex && line.includes(r.dex) && laterForms(r).some((x) => x.id === own.id))) {
    for (const x of laterForms(pre)) if (x.id !== own.id && !line.includes(x.dex) && !earlierDex(x).includes(own.dex)) out.set(x.id, x);
  }
  return [...out.values()];
}

/** The forms this one evolves from, nearest first (Salamence: Shelgon, Bagon), one per Pokedex number. */
export function earlierStages(s: SpeciesRow): SpeciesRow[] {
  const own = storageForm(s);
  const out = new Map<number, SpeciesRow>();
  for (const d of earlierDex(own)) {
    const r = SPECIES.find((x) => x.dex === d && !x.mega && laterForms(x).some((y) => y.id === own.id));
    if (r) out.set(d, r);
  }
  return [...out.values()];
}

/** These species, each followed by its Megas (Charizard: Charizard, Mega X, Mega Y). */
export function withMegas(xs: SpeciesRow[]): SpeciesRow[] {
  return xs.flatMap((x) => [x, ...MEGAS.filter((m) => m.mega === x.id)]);
}
