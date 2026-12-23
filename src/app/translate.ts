/** Word-by-word translation of IV Sieve's search strings (no word tables here, so the worker stays small). */
const SEP = /([&|,:;])/;
const RANGE = '(\\d+-\\d*|-?\\d+)';
const NUMS = new RegExp(`^${RANGE}\\*?$`);
const PREFIXED = new RegExp(`^(age|cp|hp|buddy|mega)${RANGE}$`);
const SUFFIXED = new RegExp(`^${RANGE}(attack|defense|hp)$`);

/**
 * Rewrites an English search string into another game language using `words` (English word -> that language).
 * Symbols, numbers, Pokédex numbers, stars and tags stay as they are, and so does any term in `keep`
 * (terms the player typed themselves). Throws on a word it has no translation for, so nothing is silently left in English.
 */
export function translateWith(text: string, words: Readonly<Record<string, string>>, keep: ReadonlySet<string> = new Set()): string {
  const word = (w: string) => { const v = words[w]; if (!v) throw new Error(`no word for "${w}"`); return v; };
  return text.split(SEP).map((tok) => {
    if (SEP.test(tok) || tok === '') return tok;
    const neg = tok.startsWith('!') ? '!' : '';
    const body = neg ? tok.slice(1) : tok;
    // A term the player typed stays as typed, unless it is one of IV Sieve's own English words: the strings use those
    // too (a typed "!alola" must not leave the generated "!alola" form exclusions in English, which match everything).
    if (keep.has(tok) && !isOwnWord(body, words)) return tok;
    let m: RegExpExecArray | null;
    if (body.startsWith('#')) return tok; // tags are the player's own words
    if (body === '@special') return `${neg}@${word('special')}`;
    if (NUMS.test(body)) return tok; // Pokédex numbers and stars
    if ((m = PREFIXED.exec(body))) return `${neg}${word(m[1])}${m[2]}`;
    if ((m = SUFFIXED.exec(body))) return `${neg}${m[1]}${word(m[2])}`;
    if (/^[a-z]+$/.test(body)) return `${neg}${word(body)}`;
    throw new Error(`can't translate "${tok}"`);
  }).join('');
}

/** The site word a term (without "!") is written with, if any: "cp1500-" -> "cp", "4attack" -> "attack", "@special" -> "special". */
export function keywordOf(body: string): string | null {
  if (body === '@special') return 'special';
  const m = PREFIXED.exec(body) ?? SUFFIXED.exec(body);
  if (m) return PREFIXED.test(body) ? m[1] : m[2];
  return /^[a-z]+$/.test(body) ? body : null;
}
/** Whether a term (without "!") is one IV Sieve itself writes in English and translates. */
const isOwnWord = (body: string, words: Readonly<Record<string, string>>) => {
  const w = keywordOf(body);
  return w !== null && Object.prototype.hasOwnProperty.call(words, w);
};

/** Every token of the terms the player typed, which pass through translation untouched. */
export const keepTokens = (terms: readonly string[]) => new Set(terms.flatMap((t) => t.split(SEP)).filter((t) => t && !SEP.test(t)));
