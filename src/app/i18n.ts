import TERMS from '../data/terms.json';

export interface Language { name: string; terms: Record<string, string>; notes: string[]; fromRegionName?: string[]; blocked?: boolean }
export const LANGUAGES = TERMS.languages as Record<string, Language>;
export const TERMS_BUILT = TERMS.built;
/** The default protections (same as the engine's DEFAULT_GUARDS; a test keeps them in step), here so the check page stays small. */
export const CHECK_GUARDS = ['!shiny', '!lucky', '!favorite', '!shadow', '!purified', '!costume', '!#', '!xxs', '!xxl', '!background', '!specialbackground', '!locationbackground', '!hypertraining', '!gigantamax', '!dynamax', '!@special'];

const SEP = /([&|,:;])/;
const RANGE = '(\\d+-\\d*|-?\\d+)';

/**
 * Rewrites an English search string word by word into another game language. Symbols, numbers and
 * Pokédex numbers stay as they are. Throws on a word it has no translation for, so nothing is silently left in English.
 */
export function translate(text: string, lang: string): string {
  const l = LANGUAGES[lang];
  if (!l) throw new Error(`unknown language ${lang}`);
  const t = l.terms;
  const word = (w: string) => { const v = t[w]; if (!v) throw new Error(`no ${lang} word for "${w}"`); return v; };
  return text.split(SEP).map((tok) => {
    if (SEP.test(tok) || tok === '') return tok;
    const neg = tok.startsWith('!') ? '!' : '';
    const body = neg ? tok.slice(1) : tok;
    let m: RegExpExecArray | null;
    if (body.startsWith('#')) return tok; // tags are the player's own words
    if (body === '@special') return `${neg}@${word('special')}`;
    if (new RegExp(`^${RANGE}\\*?$`).test(body)) return tok; // Pokédex numbers and stars
    if ((m = new RegExp(`^(age|cp|hp)${RANGE}$`).exec(body))) return `${neg}${word(m[1])}${m[2]}`;
    if ((m = new RegExp(`^${RANGE}(attack|defense|hp)$`).exec(body))) return `${neg}${m[1]}${word(m[2])}`;
    if (/^[a-z]+$/.test(body)) return `${neg}${word(body)}`;
    throw new Error(`can't translate "${tok}"`);
  }).join('');
}
