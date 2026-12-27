/* The game's languages: each one's search words, and what the player is told about them. */
import TERMS from '../data/terms.json';
import { hasOwn } from './own';
import { TYPES, translateWith } from './translate';
export { translateOwn, translatePiece, translateWith } from './translate';

export interface Language { name: string; terms: Record<string, string>; notes: string[]; fromRegionName?: string[]; blocked?: boolean }
/** Without a prototype: a link can name any language, and "constructor" must be as unknown as any other. */
export const LANGUAGES: Record<string, Language> = Object.assign(Object.create(null), TERMS.languages);
export const TERMS_BUILT = TERMS.built;
/** The default protections (same as the engine's DEFAULT_GUARDS; a test keeps them in step), here so the check page stays small. */
export const CHECK_GUARDS = ['!shiny', '!lucky', '!favorite', '!shadow', '!purified', '!costume', '!#', '!xxs', '!xxl', '!background', '!specialbackground', '!locationbackground', '!hypertraining', '!gigantamax', '!dynamax', '!@special', '!adventureeffect', 'buddy0', '!candyxl', '@3move', 'mega0'];

/** Rewrites an English search string into one of the game's languages, using the built-in word table. */
export function translate(text: string, lang: string): string {
  if (!LANGUAGES[lang]) throw new Error(`unknown language ${lang}`);
  try { return translateWith(text, wordsFor(lang)); } catch (e) { throw new Error(`${lang}: ${(e as Error).message}`); }
}

/** Languages confirmed on a device with the language check, and when. */
export const VERIFIED: Record<string, string> = { english: 'built in', spanish: 'December 2026' };
/** Words added since a language's device check (genders and sizes): asked here even when its default words are trusted. */
export const ADDED_SINCE: Record<string, readonly string[]> = { spanish: ['mega'] }; // Spanish's gender and size words (20 Dec 2026), buddy (21 Dec 2026), candyxl (22 Dec 2026), traded and the 18 types (23 Dec 2026), adventureeffect (25 Dec 2026): checked on a device

/**
 * A language trusted without a check that shares its name with another (Español for Spain and for Latin America): the word to
 * confirm once in the game before relying on it, since one's protections mean nothing to the other. Null when there is no twin.
 */
export function twinWord(lang: string, ask: readonly string[]): { twin: string; word: string } | null {
  const base = (c: string) => (LANGUAGES[c]?.name ?? c).replace(/\s*\(.*$/, '');
  const twin = Object.keys(LANGUAGES).find((c) => c !== lang && !LANGUAGES[c].blocked && base(c) === base(lang));
  const word = twin && WORD_LIST.find(([w]) => ask.includes(w) && LANGUAGES[twin].terms[w] && LANGUAGES[twin].terms[w] !== LANGUAGES[lang].terms[w])?.[0];
  return twin && word ? { twin, word } : null;
}

/** The words a player can correct, in the order shown, with what each means in English. */
export const WORD_LIST: [word: string, meaning: string][] = [
  ['shiny', 'shiny'], ['lucky', 'lucky'], ['favorite', 'favorite'], ['shadow', 'shadow'], ['purified', 'purified'], ['costume', 'costume'],
  ['xxs', 'XXS'], ['xxl', 'XXL'], ['background', 'background'], ['specialbackground', 'special background'], ['locationbackground', 'location background'],
  ['hypertraining', 'being hyper trained'], ['gigantamax', 'Gigantamax'], ['dynamax', 'Dynamax'], ['special', 'special move (after @)'], ['buddy', 'buddy (before a level, 0 to 5)'],
  ['age', 'age (days since caught)'], ['cp', 'CP'], ['hp', 'HP (value and bar)'], ['attack', 'attack bar'], ['defense', 'defense bar'],
  ['kanto', 'Kanto'], ['johto', 'Johto'], ['hoenn', 'Hoenn'], ['sinnoh', 'Sinnoh'], ['unova', 'Unova'], ['kalos', 'Kalos'],
  ['alola', 'Alola'], ['galar', 'Galar'], ['hisui', 'Hisui'], ['paldea', 'Paldea'], ['male', 'male'], ['female', 'female'],
  ['xs', 'XS'], ['xl', 'XL'], ['mega', 'Mega Level (before a level, 0 to 4)'], ['candyxl', 'above level 40 (needs Candy XL)'],
  ['steel', 'Steel type'], ['ghost', 'Ghost type'], ['flying', 'Flying type'], ['traded', 'traded'],
  ...TYPES.filter((t) => !['steel', 'ghost', 'flying'].includes(t)).map((t): [string, string] => [t, `${t[0].toUpperCase()}${t.slice(1)} type`]),
  ['adventureeffect', 'has an Adventure Effect'], // new words go last: old answers are read by position
];

/** The words for a language with the player's corrections applied (blank corrections are ignored). */
export function wordsFor(lang: string, fixes: Record<string, string> = {}): Record<string, string> {
  const base = { ...(LANGUAGES[lang] ?? LANGUAGES.english).terms };
  for (const [w, v] of Object.entries(fixes)) { const t = String(v).trim().toLowerCase(); if (t && hasOwn(base, w)) base[w] = t; }
  return base;
}

/** A language with its words, as one string: a confirmation in the game holds only while this stays the same. */
export const langSig = (lang: string, fixes: Record<string, string> = {}) => { const w = wordsFor(lang, fixes); return `${lang}:${WORD_LIST.map(([k]) => w[k]).join('|')}`; };

/** Languages the strings can be written in: English and every language whose words can be typed. */
export const usableLang = (lang: string) => (LANGUAGES[lang] && !LANGUAGES[lang].blocked ? lang : 'english');
/** A game language's name in English ("English" for the default, or an unknown code as is). */
/** The game language a phone language suggests ("es-MX" -> Latin American Spanish), if the game has it. */
export function phoneLang(tag: string): string | undefined {
  const [l, r = ''] = tag.toLowerCase().split(/[-_]/);
  const pick: Record<string, string> = { es: r === 'es' || r === '' ? 'spanish' : 'latinamericanspanish', pt: 'brazilianportuguese', de: 'german', fr: 'french', it: 'italian', ja: 'japanese', ko: 'korean', zh: r === 'tw' || r === 'hk' || r === 'hant' ? 'chinesetraditional' : '', ru: 'russian', id: 'indonesian', tr: 'turkish', th: 'thai', hi: 'hindi' };
  const c = pick[l];
  return c && LANGUAGES[c] && !LANGUAGES[c].blocked ? c : undefined;
}
export const langName = (lang: string) => (lang === 'english' ? 'English' : LANGUAGES[lang]?.name ?? lang);

/* The word-by-word check's texts live here, in the chunk shared with the language check page, to keep the main script small. */
export type Group = 'Protections' | 'Regional forms' | 'Numbers and bars' | 'Genders and sizes' | 'Types';
/** Every word the check can ask about: its group, sample searches (English) and what they should find. */
export const WORD_INFO: Record<string, { group: Group; samples: string[]; finds: string }> = {
  shiny: { group: 'Protections', samples: ['shiny'], finds: 'Your shiny Pokémon (different colors, with a sparkle icon)' },
  lucky: { group: 'Protections', samples: ['lucky'], finds: 'Your lucky Pokémon (from trades, with a gold background)' },
  shadow: { group: 'Protections', samples: ['shadow'], finds: 'Your Shadow Pokémon (purple flames)' },
  purified: { group: 'Protections', samples: ['purified'], finds: 'Pokémon you purified from Shadow' },
  special: { group: 'Protections', samples: ['@special'], finds: "Pokémon that know a move they can't normally learn now (Community Day, event or Elite TM moves)" },
  adventureeffect: { group: 'Protections', samples: ['adventureeffect'], finds: 'Pokémon whose special attack has an Adventure Effect, such as Origin Forme Dialga and Palkia' },
  buddy: { group: 'Protections', samples: ['buddy0'], finds: 'Pokémon that have never been your buddy. Your buddy, and any Pokémon that was one before, should not appear' },
  mega: { group: 'Protections', samples: ['mega0'], finds: 'Pokémon that could Mega Evolve but never have. Any you have Mega Evolved should not appear' },
  candyxl: { group: 'Protections', samples: ['candyxl'], finds: 'Pokémon above level 40, where power-ups take Candy XL. None yet? Check again when you power one up past 40' },
  traded: { group: 'Protections', samples: ['traded'], finds: 'Pokémon you got in a trade' },
  favorite: { group: 'Protections', samples: ['favorite'], finds: 'Pokémon you starred as favorites' },
  costume: { group: 'Protections', samples: ['costume'], finds: 'Pokémon wearing an event costume or hat' },
  xxl: { group: 'Protections', samples: ['xxl'], finds: 'Pokémon of size XXL' },
  xxs: { group: 'Protections', samples: ['xxs'], finds: 'Pokémon of size XXS' },
  background: { group: 'Protections', samples: ['background'], finds: 'Pokémon with a background (location or special)' },
  specialbackground: { group: 'Protections', samples: ['specialbackground'], finds: 'Pokémon with a special (event) background, not a location one' },
  locationbackground: { group: 'Protections', samples: ['locationbackground'], finds: 'Pokémon with a location background (a place name on their page)' },
  dynamax: { group: 'Protections', samples: ['dynamax'], finds: 'Pokémon that can Dynamax (not Gigantamax ones: they have their own word)' },
  gigantamax: { group: 'Protections', samples: ['gigantamax'], finds: 'Pokémon that can Gigantamax (G-Max)' },
  hypertraining: { group: 'Protections', samples: ['hypertraining'], finds: 'Pokémon being hyper trained right now. None yet? Check again when you start one' },
  alola: { group: 'Regional forms', samples: ['alola'], finds: 'Alolan forms (like Alolan Vulpix) and Pokémon first found in Alola (like Rowlet)' },
  galar: { group: 'Regional forms', samples: ['galar'], finds: 'Galarian forms (like Galarian Ponyta) and Pokémon first found in Galar (like Grookey)' },
  hisui: { group: 'Regional forms', samples: ['hisui'], finds: 'Hisuian forms (like Hisuian Growlithe) and Pokémon first found in Hisui (like Wyrdeer)' },
  paldea: { group: 'Regional forms', samples: ['paldea'], finds: 'Paldean forms (like Paldean Wooper) and Pokémon first found in Paldea (like Sprigatito)' },
  cp: { group: 'Numbers and bars', samples: ['cp1500-'], finds: 'Pokémon with CP 1,500 or more' },
  hp: { group: 'Numbers and bars', samples: ['hp100-', '4hp'], finds: 'First: Pokémon with 100 HP or more. Second: Pokémon whose appraisal shows a full HP bar' },
  attack: { group: 'Numbers and bars', samples: ['4attack'], finds: 'Pokémon whose appraisal shows a full attack bar' },
  defense: { group: 'Numbers and bars', samples: ['4defense'], finds: 'Pokémon whose appraisal shows a full defense bar' },
  age: { group: 'Numbers and bars', samples: ['age0-6'], finds: 'Pokémon caught in the last 7 days' },
  male: { group: 'Genders and sizes', samples: ['male'], finds: 'Male Pokémon (♂ on their page)' },
  female: { group: 'Genders and sizes', samples: ['female'], finds: 'Female Pokémon (♀ on their page)' },
  xs: { group: 'Genders and sizes', samples: ['xs'], finds: 'Pokémon of size XS (not XXS)' },
  xl: { group: 'Genders and sizes', samples: ['xl'], finds: 'Pokémon of size XL (not XXL)' },
  ...Object.fromEntries(TYPES.map((t) => { const name = t[0].toUpperCase() + t.slice(1); return [t, { group: 'Types', samples: [t, `@1${t}`], finds: `First: ${name}-type Pokémon. Second: Pokémon whose fast attack is ${name} type` }]; })),
};

/** Finds nothing when every type's word is right, as each fast attack has one of the types: 18 words checked at once. */
export const TYPES_AT_ONCE = TYPES.map((t) => `!@1${t}`).join('&');

/** The English searches that check a word. A word written with a hyphen or a space also gets a range ("0-1…"), as the
 * strings use ranges and the game could read the word differently next to one. */
export function samplesFor(w: string, inUse = ''): string[] {
  const base = WORD_INFO[w]?.samples ?? [w];
  // Only for words the strings use in ranges: "buddy0" and "mega0" stand alone.
  if (!/[- ]/.test(inUse) || w === 'buddy' || w === 'mega') return base;
  const range = base.map((t) => t.replace(/^\d+([a-z]+)$/, '0-1$1').replace(/^([a-z]+)\d+$/, '$10-1')).filter((t, i) => t !== base[i] && !base.includes(t));
  return [...base, ...range];
}
