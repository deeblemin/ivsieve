import TERMS from '../data/terms.json';
import { translateWith } from './translate';
export { translateWith, keepTokens } from './translate';

export interface Language { name: string; terms: Record<string, string>; notes: string[]; fromRegionName?: string[]; blocked?: boolean }
export const LANGUAGES = TERMS.languages as Record<string, Language>;
export const TERMS_BUILT = TERMS.built;
/** The default protections (same as the engine's DEFAULT_GUARDS; a test keeps them in step), here so the check page stays small. */
export const CHECK_GUARDS = ['!shiny', '!lucky', '!favorite', '!shadow', '!purified', '!costume', '!#', '!xxs', '!xxl', '!background', '!specialbackground', '!locationbackground', '!hypertraining', '!gigantamax', '!dynamax', '!@special'];

/** Rewrites an English search string into one of the game's languages, using the built-in word table. */
export function translate(text: string, lang: string): string {
  const l = LANGUAGES[lang];
  if (!l) throw new Error(`unknown language ${lang}`);
  try { return translateWith(text, l.terms); } catch (e) { throw new Error(`${lang}: ${(e as Error).message}`); }
}

/** Languages confirmed on a device with the language check, and when. */
export const VERIFIED: Record<string, string> = { english: 'built in', spanish: 'December 2026' };

/** The words a player can correct, in the order shown, with what each means in English. */
export const WORD_LIST: [word: string, meaning: string][] = [
  ['shiny', 'shiny'], ['lucky', 'lucky'], ['favorite', 'favorite'], ['shadow', 'shadow'], ['purified', 'purified'], ['costume', 'costume'],
  ['xxs', 'XXS'], ['xxl', 'XXL'], ['background', 'background'], ['specialbackground', 'special background'], ['locationbackground', 'location background'],
  ['hypertraining', 'being hyper trained'], ['gigantamax', 'Gigantamax'], ['dynamax', 'Dynamax'], ['special', 'special move (after @)'],
  ['age', 'age (days since caught)'], ['cp', 'CP'], ['hp', 'HP (value and bar)'], ['attack', 'attack bar'], ['defense', 'defense bar'],
  ['kanto', 'Kanto'], ['johto', 'Johto'], ['hoenn', 'Hoenn'], ['sinnoh', 'Sinnoh'], ['unova', 'Unova'], ['kalos', 'Kalos'],
  ['alola', 'Alola'], ['galar', 'Galar'], ['hisui', 'Hisui'], ['paldea', 'Paldea'],
];

/** The words for a language with the player's corrections applied (blank corrections are ignored). */
export function wordsFor(lang: string, fixes: Record<string, string> = {}): Record<string, string> {
  const base = { ...(LANGUAGES[lang] ?? LANGUAGES.english).terms };
  for (const [w, v] of Object.entries(fixes)) { const t = String(v).trim().toLowerCase(); if (t && w in base) base[w] = t; }
  return base;
}

/** A language with its words, as one string: a confirmation in the game holds only while this stays the same. */
export const langSig = (lang: string, fixes: Record<string, string> = {}) => { const w = wordsFor(lang, fixes); return `${lang}:${WORD_LIST.map(([k]) => w[k]).join('|')}`; };

/** Languages the strings can be written in: English and every language whose words can be typed. */
export const usableLang = (lang: string) => (LANGUAGES[lang] && !LANGUAGES[lang].blocked ? lang : 'english');
/** A game language's name in English ("English" for the default, or an unknown code as is). */
export const langName = (lang: string) => (lang === 'english' ? 'English' : LANGUAGES[lang]?.name ?? lang);
