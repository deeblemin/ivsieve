/* The species table, and what can be asked of it: names, forms, evolutions and Megas. */
import raw from './species.json';
import type { DexInfo } from '../engine/levels';
import { cellKey, formKey, formPasses, formsOf, tellApart, type Form } from '../engine/forms';

export interface SpeciesRow {
  id: string; name: string; dex: number; base: { atk: number; def: number; hp: number }; family: string | null;
  /** Set on Mega and Primal forms: the id of the form the game stores them as. */
  mega?: string;
  /** The species this one evolves from, if any. */
  from?: number; // Pokedex number it evolves from
  /** Size classes this form comes in, where the forms of its number differ (Pumpkaboo's pumpkin sizes; from the game's size settings). */
  sizes?: string[];
  /** Counts as a costume in the game's search, and has stats of its own (Armored Mewtwo; from the game's data). */
  costume?: true;
  /** Which of its types tell it apart ("steel", "ghost", "flying", or none), on forms with different stats that nothing else
   * tells apart in a search (Rotom's, Zacian's; from pvpoke's types). */
  types?: string[];
  /** Set on species the game never lets a player transfer (Mew). */
  stays?: true;
  /** The gender needed to evolve into this species, where only one can (only female Snorunt become Froslass). */
  needs?: 'male' | 'female';
  /** The forms that evolve into this one, where only some of those of the number it evolves from do (Plant Cloak Burmy to Plant Cloak Wormadam). */
  fromForms?: string[];
}
const ROWS = raw as SpeciesRow[];
/** Every row, in order: what the page hands its background workers (they don't ship their own copy). */
export const ALL_ROWS: readonly SpeciesRow[] = ROWS;
/** Forms that exist in storage. Mega and Primal forms are only ever ranking targets. */
export const SPECIES = ROWS.filter((s) => !s.mega);
const byDex = new Map<number, SpeciesRow[]>();
for (const s of SPECIES) byDex.set(s.dex, [...(byDex.get(s.dex) ?? []), s]);
/** Mega and Primal forms. */
export const MEGAS = ROWS.filter((s) => s.mega);

/** The form the game stores this species as: the regular form for a Mega, otherwise itself. */
export function storageForm(s: SpeciesRow): SpeciesRow {
  return s.mega ? SPECIES.find((x) => x.id === s.mega) ?? s : s;
}

/** Dex numbers in the same family as this species (all forms collapse to their dex number). */
export function familyDex(s: SpeciesRow): number[] {
  if (!s.family) return [s.dex];
  return [...new Set(SPECIES.filter((x) => x.family === s.family).map((x) => x.dex))].sort((a, b) => a - b);
}

const fromDex = new Map(ROWS.filter((r) => r.from).map((r) => [r.dex, r.from!]));

/** Pokedex numbers this species evolves from, nearest first (Shelgon: Bagon). Later evolutions are left out: a Pokemon can't evolve back. */
export function earlierDex(s: SpeciesRow): number[] {
  const out: number[] = [];
  for (let d = s.from ?? fromDex.get(s.dex); d && d !== s.dex && !out.includes(d) && out.length < 5; d = fromDex.get(d)) out.push(d);
  return out;
}

/** Pokedex numbers a string for this species covers with "earlier evolutions" on: its own and those it evolves from. */
export function lineDex(s: SpeciesRow): number[] {
  return [s.dex, ...earlierDex(s)].sort((a, b) => a - b);
}

/**
 * The numbers a string for this species covers with "earlier evolutions" on: lineDex, less any number none of whose
 * forms the string's form terms let through (Pikachu for an Alolan Raichu, Cubone for an Alolan Marowak). The one
 * rule for both the strings and what the page says they cover.
 */
export function coveredLine(s: SpeciesRow): number[] {
  const line = lineDex(s), terms = formTerms(s, line);
  return line.filter((d) => d === s.dex || formBases(d, terms).length > 0);
}

/** Every number and form a string for this species covers, each as one key. */
export function coveredCells(s: SpeciesRow, family: boolean): string[] {
  const line = family ? lineDex(s) : [s.dex], terms = formTerms(s, line);
  return line.flatMap((dex) => formsOf(dexInfo(dex), true).filter((form) => formPasses(dex, form, terms)).map((form) => cellKey({ dex, form })));
}

/** Other forms sharing this dex number but with different base stats (a search by number can't tell them apart). */
export function formsWithOtherStats(s: SpeciesRow): SpeciesRow[] {
  return SPECIES.filter((x) => x.dex === s.dex && x.id !== s.id &&
    (x.base.atk !== s.base.atk || x.base.def !== s.base.def || x.base.hp !== s.base.hp));
}

/** Size classes this form comes in, if its Pokedex number's forms are told apart by size ("m" means no size label). */
export const sizesOf = (s: SpeciesRow): string[] | undefined => s.sizes;

/** Search terms that pick out these size classes: "xl", "xxs,xs", or for unlabelled ones what they aren't ("!xxs&!xs&!xl&!xxl"). */
function sizeTerms(sizes: string[]): string[] {
  const labels = ['xxs', 'xs', 'xl', 'xxl'];
  if (sizes.includes('m')) return labels.filter((x) => !sizes.includes(x)).map((x) => `!${x}`);
  return [sizes.join(',')];
}

/**
 * "male" or "female" for a form the game keeps apart by gender with its own entry (Indeedee, Oinkologne,
 * Meowstic), else undefined. Nidoran Female and Male are separate species, so they have none.
 */
export function genderOf(s: SpeciesRow): 'male' | 'female' | undefined {
  const female = (x: SpeciesRow) => /_female$/.test(x.id);
  const twins = (byDex.get(s.dex) ?? []).filter((x) => x.id !== s.id && variantRegion(x) === variantRegion(s));
  if (female(s)) return twins.some((x) => !female(x)) ? 'female' : undefined;
  return twins.some(female) ? 'male' : undefined;
}

/** "costume" for a costume form with its own stats, "plain" for the others of its number and region, else undefined (nothing to tell apart). */
export function costumeOf(s: SpeciesRow): 'costume' | 'plain' | undefined {
  if (s.costume) return 'costume';
  return (byDex.get(s.dex) ?? []).some((x) => x.costume && variantRegion(x) === variantRegion(s)) ? 'plain' : undefined;
}

/** What the search can tell about this row's Pokemon: one form for each size class it comes in. The one place a row becomes a form. */
export function rowForms(s: SpeciesRow): Form[] {
  const gender = genderOf(s), costume = costumeOf(s);
  return (sizesOf(s) ?? [undefined]).map((size) => ({ region: regionOf(s), ...(gender ? { gender } : {}), ...(size ? { size } : {}), ...(costume ? { costume } : {}), ...(s.types ? { types: s.types } : {}) }));
}

/**
 * Base stats used to simulate a Pokedex number. When forms differ, any form's stats work for
 * appraisal-only strings (they never look at CP or HP); verification checks every form anyway.
 */
export function dexInfo(dex: number): DexInfo {
  const s = SPECIES.find((x) => x.dex === dex);
  if (!s) throw new Error(`unknown dex ${dex}`);
  const rows = SPECIES.filter((x) => x.dex === dex);
  const variants = [...new Set(rows.map(variantRegion).filter((r): r is Region => r !== null))];
  const megas = MEGAS.filter((x) => x.dex === dex).map((x) => regionOf(storageForm(x)));
  return { base: s.base, family: familyDex(s), native: nativeRegion(dex), variants, ...(megas.length ? { megas } : {}), forms: rows.flatMap((x) => rowForms(x).map((f) => ({ ...f, base: x.base }))) };
}

/** The Megas of this dex number that a Pokemon these form terms let through can become (none for Armored Mewtwo's). */
export const megasOf = (dex: number, terms: readonly string[]): SpeciesRow[] =>
  MEGAS.filter((m) => m.dex === dex && rowForms(storageForm(m)).some((f) => formPasses(dex, f, terms)));

/** Base stats of every form of this dex number that the form terms let through. */
export function formBases(dex: number, terms: string[]): { atk: number; def: number; hp: number }[] {
  const seen = new Set<string>();
  return SPECIES.filter((x) => x.dex === dex && rowForms(x).some((f) => formPasses(dex, f, terms)))
    .map((x) => x.base)
    .filter((b) => { const k = `${b.atk},${b.def},${b.hp}`; if (seen.has(k)) return false; seen.add(k); return true; });
}

export const REGIONS = ['kanto', 'johto', 'hoenn', 'sinnoh', 'unova', 'kalos', 'alola', 'galar', 'hisui', 'paldea'] as const;
export type Region = (typeof REGIONS)[number];

const NATIVE: [number, Region][] = [[151, 'kanto'], [251, 'johto'], [386, 'hoenn'], [493, 'sinnoh'], [649, 'unova'], [721, 'kalos'], [809, 'alola'], [898, 'galar'], [905, 'hisui'], [9999, 'paldea']];

/** Regional variant of a form ("galar" for "stunfisk_galarian"), or null for the original form. */
export function variantRegion(s: SpeciesRow): Region | null {
  if (/_alolan(_|$)/.test(s.id)) return 'alola';
  if (/_galarian(_|$)/.test(s.id)) return 'galar';
  if (/_hisuian(_|$)/.test(s.id)) return 'hisui';
  if (/_paldean(_|$)/.test(s.id) || /^tauros_(aqua|blaze|combat)$/.test(s.id)) return 'paldea';
  return null;
}
export const nativeRegion = (dex: number): Region => NATIVE.find(([max]) => dex <= max)![1];
export const regionOf = (s: SpeciesRow): Region => variantRegion(s) ?? nativeRegion(s.dex);

/**
 * Search terms (AND-ed) that pin a string to this form within its Pokedex numbers.
 * A regional form gets its region ("galar"); an original form excludes every regional
 * variant that exists in its scope ("!galar", "!alola"), so those are never touched, unless it
 * evolves from one of them (Obstagoon: "galar").
 */
export function formTerms(s: SpeciesRow, scope: number[]): string[] {
  // Gender stays the same through evolution: a female Espurr becomes a female Meowstic.
  // So does pumpkin size: a Large Pumpkaboo becomes a Large Gourgeist.
  const gender = genderOf(s), sizes = sizesOf(s), costume = costumeOf(s);
  return [...regionTerms(s, scope), ...(gender ? [gender] : []), ...(sizes ? sizeTerms(sizes) : []), ...(costume ? [costume === 'costume' ? 'costume' : '!costume'] : []), ...typeTerms(s)];
}

/** Terms that leave out the forms of its number that a type tells apart from this one, for that number only (an evolution
 * keeps no type: Burmy's Trash Cloak is no Steel type, though Wormadam's is): "!479,!ghost" for Rotom's appliances. */
function typeTerms(s: SpeciesRow): string[] {
  if (!s.types) return [];
  const cells = (rows: SpeciesRow[]) => [...new Map(rows.flatMap(rowForms).map((form) => [formKey(form), { dex: s.dex, form }])).values()];
  const mine = kindOf(s), ids = new Set(mine.map((x) => x.id));
  const others = formGroup(s).filter((x) => !ids.has(x.id));
  return others.length ? tellApart(cells(others), [...cells(mine), ...cells(others)]).map((x) => `!${s.dex},${x.words.join(',')}`) : [];
}

function regionTerms(s: SpeciesRow, scope: number[]): string[] {
  const own = variantRegion(s);
  if (own) return [own];
  const others = new Set<Region>();
  for (const x of SPECIES) if (scope.includes(x.dex)) { const r = variantRegion(x); if (r) others.add(r); }
  // A species only found in a region that its earlier forms have a variant for evolves from that variant:
  // Obstagoon from Galarian Linoone and Zigzagoon, never the original ones. Its region term picks out exactly that line.
  const native = nativeRegion(s.dex);
  if (others.has(native)) return [native];
  return [...others].sort().map((r) => `!${r}`);
}

/** Forms that differ in stats and that the search can't tell from this one (Deoxys formes). */
export function inseparableForms(s: SpeciesRow): SpeciesRow[] {
  const kind = new Set(kindOf(s).map((x) => x.id));
  return formsWithOtherStats(s).filter((x) => kind.has(x.id));
}

/**
 * The forms picked together with this one: same Pokedex number, region, gender, size classes and costume. Most can't be told
 * apart by a search (Giratina Altered and Origin); a type tells some (Rotom's), and those are then judged apart (kindsOf).
 */
export function formGroup(s: SpeciesRow): SpeciesRow[] {
  if (s.mega) return [s];
  return (groups ??= groupForms()).get(groupKey(s)) ?? [s];
}
export const sameStats = (a: SpeciesRow, b: SpeciesRow) => a.base.atk === b.base.atk && a.base.def === b.base.def && a.base.hp === b.base.hp;
/** The forms picked with this one, in the parts the strings judge apart: forms with other stats that a type tells from the rest. */
export function kindsOf(s: SpeciesRow): SpeciesRow[][] {
  let kinds: SpeciesRow[][] = [];
  for (const x of formGroup(s)) {
    const near = kinds.filter((k) => k.some((y) => sameStats(x, y) || (x.types ?? []).join() === (y.types ?? []).join()));
    kinds = [...kinds.filter((k) => !near.includes(k)), [...near.flat(), x]];
  }
  return kinds;
}
/** The part of those this form is in. */
const kindOf = (s: SpeciesRow) => kindsOf(s).find((k) => k.some((x) => x.id === s.id)) ?? [s];
/** What a search can tell this form apart by, within its number. */
const formMark = (x: SpeciesRow) => `${variantRegion(x)}|${genderOf(x)}|${(x.sizes ?? []).join()}|${costumeOf(x)}`;
const groupKey = (x: SpeciesRow) => `${x.dex}|${formMark(x)}`;
let groups: Map<string, SpeciesRow[]> | undefined;
function groupForms() {
  const m = new Map<string, SpeciesRow[]>();
  for (const x of SPECIES) { const k = groupKey(x); m.set(k, [...(m.get(k) ?? []), x]); }
  return m;
}

/** A form's own label within its group: "Origin" for Giratina (Origin), "Normal" for plain Rotom. */
export const formLabel = (s: SpeciesRow) => /\(([^)]*)\)$/.exec(s.name)?.[1] ?? 'Normal';

/** One name for forms picked together: "Giratina (Altered & Origin)", or past three, "Rotom (all 6 forms)". */
function groupName(g: SpeciesRow[]): string {
  const labels = [...new Set(g.map(formLabel))];
  if (labels.length < 2) return g[0].name; // the same form listed twice in the source data (Swalot)
  const region = variantRegion(g[0]);
  // Paldean Tauros breeds are named only by breed ("Tauros (Aqua)"): say which Tauros they are
  const lead = region ? `${REGION_ADJ[region]}: ` : '';
  const base = g[0].name.replace(/ \(.*\)$/, '');
  return `${base} (${lead}${labels.length > 3 ? `all ${labels.length} forms` : `${labels.slice(0, -1).join(', ')} & ${labels[labels.length - 1]}`})`;
}
const REGION_ADJ: Record<string, string> = { alola: 'Alolan', galar: 'Galarian', hisui: 'Hisuian', paldea: 'Paldean' };

/**
 * Everything a user can pick as the species to sort for. Forms a search can't tell apart are one entry, named for
 * all of them, under the first form's id: strings for one would sort the others too, so they're chosen together.
 */
const GROUPED = new WeakSet<SpeciesRow>();
export const PICKABLE: SpeciesRow[] = ROWS.flatMap((s) => {
  const g = formGroup(s);
  if (g.length < 2) return [s];
  if (g[0] !== s) return [];
  const e = { ...s, name: groupName(g) };
  GROUPED.add(e);
  return [e];
});

/** For a picked entry that stands for several forms, those forms (else just itself). */
export const pickedForms = (s: SpeciesRow): SpeciesRow[] => (s.mega ? [s] : formGroup(SPECIES.find((x) => x.id === s.id) ?? s));

/** The name for one form and the forms picked with it that share its stats: "Wormadam (Plant & Sandy)". */
export function sameStatsName(f: SpeciesRow, picked: SpeciesRow): string {
  const same = pickedForms(picked).filter((x) => x.base.atk === f.base.atk && x.base.def === f.base.def && x.base.hp === f.base.hp);
  return same.length < 2 ? displayName(f) : namedTogether(same) ?? f.name;
}

/** "Base (A, B & C)" for forms named together: in the game language when every label is known there, else English. */
function namedTogether(g: SpeciesRow[], short = false): string | undefined {
  const local = names ? g.map((x) => names!.l[x.id]) : [];
  const inLang = !!names && local.every(Boolean) && !!names.b[g[0].dex];
  const labels = [...new Set(inLang ? local : g.map(formLabel))];
  if (labels.length < 2) return undefined;
  const base = inLang ? names!.b[g[0].dex] : g[0].name.replace(/ \(.*\)$/, '');
  return `${base} (${short && labels.length > 3 ? `all ${labels.length} forms` : `${labels.slice(0, -1).join(', ')} & ${labels[labels.length - 1]}`})`;
}

/** Species names in the player's game language: b by Pokédex number, w whole names and l form labels by id. */
export interface Names { b: Record<number, string>; w: Record<string, string>; l: Record<string, string> }
let names: Names | null = null;
/** Set (or with null, clear) the game-language names. */
export const setNames = (n: Names | null) => { names = n; };
/** A row's name in the game language, if every part of it is known there. */
function localRow(s: SpeciesRow): string | undefined {
  if (!names) return undefined;
  if (names.w[s.id]) return names.w[s.id];
  const base = names.b[s.dex];
  const label = names.l[s.id];
  // a row with a form label needs that label too ("Mime (Jr)" is pvpoke's way of writing Mime Jr.)
  return base && (label ? `${base} (${label})` : /\)$/.test(s.name) && s.id !== 'mime_jr' ? undefined : base);
}
/** The name to show for a species or picked entry: in the game language where it's known, else English. */
export function displayName(s: SpeciesRow): string {
  if (!names) return s.name;
  if (GROUPED.has(s)) {
    const g = pickedForms(s);
    return g.every((x) => names!.l[x.id]) && names.b[s.dex] ? namedTogether(g, true) ?? s.name : s.name;
  }
  return localRow(s) ?? s.name;
}
/** Both names where one species is read on its own: "Cheniselle (Cape Plante) · Wormadam (Plant)". */
export const bothNames = (s: SpeciesRow) => { const d = displayName(s); return d === s.name ? d : `${d} · ${s.name}`; };
