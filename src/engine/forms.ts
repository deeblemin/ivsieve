/**
 * Which forms of a Pokedex number a string's form terms let through. A form is a region (native or a
 * regional variant) and, where it matters, a gender and a size class: Indeedee males and females have
 * different stats, and so do Pumpkaboo's pumpkin sizes, each of which only comes in some size classes
 * (Small: XXS or XS, Average: none, Large: XL, Super: XXL). The game's search tells all of these apart.
 */
import type { DexInfo } from './levels';

export interface Form { region: string; gender?: string; size?: string }

export const GENDERS = ['male', 'female'] as const;
/** Size classes; "m" (no label) is what the game shows for most Pokemon, and has no search word. */
export const SIZES = ['xxs', 'xs', 'm', 'xl', 'xxl'] as const;
const isGender = (w: string) => (GENDERS as readonly string[]).includes(w);
const isSize = (w: string) => (SIZES as readonly string[]).includes(w);

/** Whether a gender word appears as a search term in these terms or strings. */
export const mentionsGender = (texts: readonly string[]) => texts.some((t) => /(^|[&|,:;!])(male|female)(?=$|[&|,:;])/i.test(t));

/**
 * One search word against a form: true, false, or undefined when the form doesn't say (a gender or size
 * that isn't modelled, which could be anything).
 */
function atom(dex: number, f: Form, w: string): boolean | undefined {
  if (/^\d+$/.test(w)) return +w === dex;
  if (isGender(w)) return f.gender === undefined ? undefined : f.gender === w;
  if (isSize(w)) return f.size === undefined ? undefined : f.size === w;
  return f.region === w;
}

/**
 * Whether a Pokemon of this dex and form passes AND-ed form terms. Each term is one or more words joined
 * by "," (or): "galar", "!alola", "female", "xxs,xs", or for one dex only "!105,!kanto" and
 * "!876,!galar,!male" (not this dex, or not that form). A word the form doesn't say could go either way,
 * so it counts as passing: the cautious answer for which stats a string might meet.
 */
export function formPasses(dex: number, f: Form, terms: readonly string[]): boolean {
  return terms.every((t) => t.split(',').some((w) => {
    const neg = w.startsWith('!');
    const v = atom(dex, f, neg ? w.slice(1) : w);
    return v === undefined ? true : neg ? !v : v;
  }));
}

/** A form as one string, for sets and messages ("galar", "galar female", "kalos xl"). */
export const formKey = (f: Form) => [f.region, f.gender, f.size].filter(Boolean).join(' ');

/** Search flags a form shows: its size class, if it has a label. */
export const sizeFlag = (f: Form) => (f.size && f.size !== 'm' ? f.size : undefined);

/**
 * Every form a Pokemon of this dex can have: its regions, each size class its forms come in (Pumpkaboo),
 * and both genders when the strings or terms use them.
 */
export function formsOf(info: DexInfo, genders: boolean): Form[] {
  const out: Form[] = [];
  for (const region of [info.native, ...info.variants]) {
    const sizes = [...new Set(info.forms.filter((x) => x.region === region && x.size).map((x) => x.size!))];
    for (const size of sizes.length ? sizes : [undefined]) {
      for (const gender of genders ? GENDERS : [undefined]) out.push({ region, ...(gender ? { gender } : {}), ...(size ? { size } : {}) });
    }
  }
  return out;
}
