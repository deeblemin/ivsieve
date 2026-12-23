/**
 * What a game search can tell apart within one Pokedex number, and how to say it. A form is a region (native or a
 * regional variant) and, where it matters, a gender, a size class, costume and types: Indeedee males and females have
 * different stats, and so do Pumpkaboo's pumpkin sizes, each of which only comes in some size classes
 * (Small: XXS or XS, Average: none, Large: XL, Super: XXL), Armored Mewtwo (the game counts it as a costume) and
 * Rotom's appliances (no longer Ghost types).
 */
import type { DexInfo } from './levels';

/**
 * costume: "costume" or "plain" where a number has a costume form with its own stats. types: the telling ones of its types
 * ("steel", "ghost", "flying", or none of these) where a number's forms differ in stats and in these. Else left out.
 */
export interface Form { region: string; gender?: string; size?: string; costume?: 'costume' | 'plain'; types?: readonly string[] }

export const GENDERS = ['male', 'female'] as const;
/** Size classes; "m" (no label) is what the game shows for most Pokemon, and has no search word. */
export const SIZES = ['xxs', 'xs', 'm', 'xl', 'xxl'] as const;
/** Every type, as the game's own text names it in each language. */
export const TYPES = ['normal', 'fighting', 'flying', 'poison', 'ground', 'rock', 'bug', 'ghost', 'steel', 'fire', 'water', 'grass', 'electric', 'psychic', 'ice', 'dragon', 'dark', 'fairy'];
/** The types that tell forms apart, as search words (TYPE_WORDS in scripts/data-lib.mjs). */
export const TYPE_WORDS = ['steel', 'ghost', 'flying'] as const;
const ALL_REGIONS = ['kanto', 'johto', 'hoenn', 'sinnoh', 'unova', 'kalos', 'alola', 'galar', 'hisui', 'paldea'] as const;
/** The regions with variants of older species: the only region words the strings need, and the ones the word check asks about. */
const VARIANT_REGIONS = ['alola', 'galar', 'hisui', 'paldea'] as const;
const has = (list: readonly string[], w: string) => list.includes(w);

/** Whether a gender word appears as a search term in these terms or strings. */
export const mentionsGender = (texts: readonly string[]) => texts.some((t) => /(^|[&|,:;!])(male|female)(?=$|[&|,:;])/i.test(t));

/**
 * One search word (with or without "!") against a form: true, false, or undefined when the form doesn't say (a gender or
 * size that isn't modelled, or a word that has nothing to do with forms), which could be either.
 */
export function wordHolds(dex: number, f: Form, word: string): boolean | undefined {
  if (word.startsWith('!')) { const v = wordHolds(dex, f, word.slice(1)); return v === undefined ? undefined : !v; }
  const range = /^(\d+)(?:-(\d+))?$/.exec(word);
  if (range) return dex >= +range[1] && dex <= +(range[2] ?? range[1]);
  if (has(GENDERS, word)) return f.gender === undefined ? undefined : f.gender === word;
  if (has(SIZES, word)) return f.size === undefined ? undefined : f.size === word;
  if (word === 'costume') return f.costume === undefined ? undefined : f.costume === 'costume';
  if (has(TYPE_WORDS, word)) return f.types === undefined ? undefined : f.types.includes(word);
  return has(ALL_REGIONS, word) ? f.region === word : undefined;
}

/**
 * Whether a Pokemon of this dex and form passes AND-ed form terms. Each term is one or more words joined
 * by "," (or): "galar", "!alola", "female", "xxs,xs", or for one dex only "!105,alola" and
 * "!413,steel" (not this dex, or that form). A word the form doesn't say could go either way,
 * so it counts as passing: the cautious answer for which stats a string might meet.
 */
export function formPasses(dex: number, f: Form, terms: readonly string[]): boolean {
  return terms.every((t) => t.split(',').some((w) => wordHolds(dex, f, w.trim().toLowerCase()) !== false));
}

/** A form as one string, for sets and messages ("galar", "galar female", "kalos xl"). */
export const formKey = (f: Form) => [f.region, f.gender, f.size, f.costume, ...(f.types ? [f.types.join('+') || 'other types'] : [])].filter(Boolean).join(' ');

/** Search flags a form shows: its size class, if it has a label, and costume. */
export const flagsOf = (f: Form): string[] => [...(f.size && f.size !== 'm' ? [f.size] : []), ...(f.costume === 'costume' ? ['costume'] : [])];

/**
 * Every form a Pokemon of this dex can have: its regions, each size class its forms come in (Pumpkaboo), a costume form
 * with its own stats (Armored Mewtwo), forms told apart by type (Rotom), and both genders when the strings or terms use them.
 */
export function formsOf(info: DexInfo, genders: boolean): Form[] {
  const out: Form[] = [];
  for (const region of [info.native, ...info.variants]) {
    const here = info.forms.filter((x) => x.region === region);
    const kinds = new Map(here.filter((x) => x.size || x.costume || x.types).map(({ size, costume, types }) => [formKey({ region, size, costume, types }), { size, costume, types }]));
    for (const { size, costume, types } of kinds.size ? kinds.values() : [{} as Partial<Form>]) {
      for (const gender of genders ? GENDERS : [undefined]) out.push({ region, ...(gender ? { gender } : {}), ...(size ? { size } : {}), ...(costume ? { costume } : {}), ...(types ? { types } : {}) });
    }
  }
  return out;
}

/** A Pokedex number in one of its forms: the finest thing a string's own terms can pick out. */
export interface Cell { dex: number; form: Form }
export const cellKey = (c: Cell) => `${c.dex}:${formKey(c.form)}`;

/** Every word that could tell these cells apart by form. */
function formWords(cells: readonly Cell[]): string[] {
  const words = new Set<string>();
  for (const { form: f } of cells) {
    if (has(VARIANT_REGIONS, f.region)) words.add(f.region);
    if (f.gender) words.add(f.gender);
    if (f.size && f.size !== 'm') words.add(f.size);
    if (f.costume === 'costume') words.add('costume');
    f.types?.forEach((t) => words.add(t));
  }
  return [...words].flatMap((w) => [`!${w}`, w]);
}
/** A word that, not being the game's own (a wrong translation), would let everything through. The others then let nothing through. */
const risky = (w: string) => /^![^\d]/.test(w);

/** Sorted numbers as search terms, consecutive ones as a range: [258, 259, 260, 300] gives "258-260", "300". */
export function dexTerms(dexes: Iterable<number>): string[] {
  const ds = [...new Set(dexes)].sort((a, b) => a - b), out: string[] = [];
  for (let i = 0; i < ds.length;) {
    let j = i;
    while (ds[j + 1] === ds[j] + 1) j++;
    if (j - i >= 2) out.push(`${ds[i]}-${ds[j]}`); else out.push(...ds.slice(i, j + 1).map(String));
    i = j + 1;
  }
  return out;
}

/**
 * Words (to be OR-ed) that say "not one of these cells" among all the cells a string's scope lets through: every other one
 * matches at least one word, and none of these matches any, each for certain. That is how a string keeps a group of terms,
 * or an exclusion, to some Pokemon only: "!26,alola,..." asks nothing of any number but 26, nor of Alolan ones.
 * An empty list means there are no others; null, that no such list of words exists.
 */
export function wordsForOthers(these: readonly Cell[], all: readonly Cell[]): string[] | null {
  const mine = new Set(these.map(cellKey)), others = all.filter((c) => !mine.has(cellKey(c)));
  if (!others.length) return [];
  const dexes = new Set(these.map((c) => c.dex));
  // numbers in the scope that none of these has, as runs with none of theirs in between: "7-9", "184"
  const runs: string[] = [];
  let run: number[] = [];
  const flush = () => { if (run.length) runs.push(run.length > 1 ? `${run[0]}-${run[run.length - 1]}` : `${run[0]}`); run = []; };
  for (const d of [...new Set(all.map((c) => c.dex))].sort((a, b) => a - b)) if (dexes.has(d)) flush(); else run.push(d);
  flush();
  const words = [...formWords([...these, ...all]), ...(dexes.size === 1 ? [`!${[...dexes][0]}`] : []), ...runs]
    .filter((w) => these.every((c) => wordHolds(c.dex, c.form, w) === false))
    .map((w) => ({ w, hits: others.map((c) => wordHolds(c.dex, c.form, w) === true) }));
  const whole = words.filter((x) => x.hits.every(Boolean)).sort((a, b) => +risky(a.w) - +risky(b.w) || a.w.length - b.w.length)[0];
  if (whole) return [whole.w];
  // the most still unmatched per character, until all are
  const open = others.map(() => true), picked: typeof words = [];
  while (open.some(Boolean)) {
    let best: (typeof words)[number] | undefined, score = 0;
    for (const x of words) {
      const v = x.hits.filter((h, i) => h && open[i]).length / (x.w.length + 1) / (risky(x.w) ? 4 : 1);
      if (v > score) { best = x; score = v; }
    }
    if (!best) return null;
    picked.push(best);
    best.hits.forEach((h, i) => { if (h) open[i] = false; });
  }
  for (let i = picked.length - 1; i >= 0; i--) if (others.every((_, k) => picked.some((x, j) => j !== i && x.hits[k]))) picked.splice(i, 1);
  return picked.map((x) => x.w).sort((a, b) => +/^!?\d/.test(b) - +/^!?\d/.test(a)); // numbers first
}

/** These cells in as few parts as can each be told from all the others in the scope, with the words for each part. */
export function tellApart(these: readonly Cell[], all: readonly Cell[]): { cells: Cell[]; words: string[] }[] {
  if (!these.length) return [];
  const words = wordsForOthers(these, all);
  if (words) return [{ cells: [...these], words }];
  const dexes = [...new Set(these.map((c) => c.dex))];
  if (dexes.length > 1) return dexes.flatMap((d) => tellApart(these.filter((c) => c.dex === d), all));
  if (these.length > 1) return these.flatMap((c) => tellApart([c], all));
  throw new Error(`no words tell #${these[0].dex} (${formKey(these[0].form)}) apart`); // cannot happen: a form is what words can tell
}
