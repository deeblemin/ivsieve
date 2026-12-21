/**
 * Which forms of a Pokedex number a string's form terms let through. A form is a region (native or a
 * regional variant) and, where it matters, a gender: Indeedee and Oinkologne males and females have
 * different stats, and the game's search tells them apart ("male", "female").
 */
export interface Form { region: string; gender?: string }

export const GENDERS = ['male', 'female'] as const;
const isGender = (w: string) => (GENDERS as readonly string[]).includes(w);

/** Whether a gender word appears as a search term in these terms or strings. */
export const mentionsGender = (texts: readonly string[]) => texts.some((t) => /(^|[&|,:;!])(male|female)(?=$|[&|,:;])/i.test(t));

/**
 * Whether a Pokemon of this dex and form passes AND-ed form terms: "galar", "!alola", "female", or terms for
 * one dex only, "!105,!kanto" or "!876,!galar,!male" (not this dex, or not that form). A form without a
 * gender could be either, so it passes gender terms: the cautious answer for the stats a string might meet.
 */
export function formPasses(dex: number, f: Form, terms: readonly string[]): boolean {
  const is = (w: string) => (isGender(w) ? f.gender === undefined || f.gender === w : f.region === w);
  return terms.every((t) => {
    const one = /^!(\d+)((?:,!\w+)+)$/.exec(t);
    if (one) return +one[1] !== dex || !one[2].slice(2).split(',!').every((w) => (isGender(w) ? f.gender === w : f.region === w));
    if (!t.startsWith('!')) return is(t);
    const w = t.slice(1);
    return isGender(w) ? f.gender === undefined || f.gender !== w : f.region !== w;
  });
}

/** A form as one string, for sets and messages ("galar", "galar female"). */
export const formKey = (f: Form) => (f.gender ? `${f.region} ${f.gender}` : f.region);
